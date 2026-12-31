//! Imported constants inlined where styles read them, so a value another
//! module declares with `const` becomes a static class instead of a CSS
//! variable set at runtime.

use std::cell::{Cell, OnceCell};
use std::collections::BTreeSet;
use std::rc::Rc;

use oxc_allocator::{Address, Allocator, CloneIn, FromIn, GetAddress, GetAllocator};
use oxc_ast::ast::{
    Argument, ArrayExpressionElement, Expression, IdentifierReference, ImportDeclarationSpecifier,
    JSXAttributeItem, JSXElementName, ObjectPropertyKind, Program, Statement, Str,
    VariableDeclarationKind,
};
use oxc_ast::builder::AstBuilder;
use oxc_ast_visit::{Visit, VisitMut, walk, walk_mut};
use oxc_parser::Parser;
use oxc_semantic::{Scoping, SemanticBuilder};
use oxc_span::{GetSpan, SPAN, SourceType};
use oxc_syntax::operator::{BinaryOperator, LogicalOperator};
use oxc_syntax::symbol::SymbolId;
use rustc_hash::{FxHashMap, FxHashSet};

use crate::composition::{Composition, set_prop_order};
use crate::css_prop::{CssProp, CssTakers, binding_of, reads_top_level, root_reference};
use crate::extractor::extract_style_from_expression::LiteralHandling;
use crate::stylex::StylexFunction;
use crate::{ExtractOption, ExtractStyleValue, ModuleResolver};

mod initialization;
mod leaves;
pub(crate) use leaves::reset as reset_leaves;
mod lexical;
#[cfg(test)]
#[path = "local_capture_coverage_tests.rs"]
mod local_capture_coverage_tests;

#[cfg(test)]
#[path = "imported_constants_join_tests.rs"]
mod imported_constants_join_tests;

#[path = "consumed_references.rs"]
mod consumed_references;
use consumed_references::ConsumedReferences;
#[cfg(test)]
#[path = "imported_constants_px_tests.rs"]
mod px_tests;
#[cfg(test)]
mod require_tests;
#[cfg(test)]
mod safety_tests;

#[path = "imported_css_root.rs"]
mod imported_css_root;

mod change_presence;
mod choices;
mod stylesheet_exports;

#[derive(Clone, Debug)]
enum Constant {
    String(String),
    Number(f64),
    Null,
    Bool(bool),
    Undefined,
    /// A function an object literal holds: styles only call it, which only
    /// running the module does
    Function,
    /// The properties known of an object, a module namespace or an enum
    Object(Rc<FxHashMap<String, Constant>>),
    /// An object literal every property of which is known, in source order
    Record(Rc<Vec<(String, Constant)>>),
    Array(Rc<Vec<Constant>>),
    /// `StyleX` custom properties by key, which read as their `var()`
    Vars(Rc<FxHashMap<String, String>>),
    /// The class a `StyleX` theme applies
    Theme(String),
    /// What another style API gives: a class, a component or a keyframes
    /// name, never rules; for a `css()` class, the styles behind it when
    /// they are known
    Style(Option<Rc<Vec<ExtractStyleValue>>>),
    /// A native chain's defining argument and located refusal.
    Failed(String),
    /// A lookup failure retained only while resolving native rule metadata.
    Unavailable(ChainReason),
    /// An object or array code changes, or a value read from one
    Changed(Rc<Change>),
}

#[derive(Clone, Debug)]
enum ChainReason {
    Cycle,
    Module(String),
    Export(String),
    Constant,
    Static,
}

impl ChainReason {
    fn requirement(&self) -> String {
        match self {
            Self::Cycle => "native css chain must not be cyclic".to_string(),
            Self::Module(source) => format!("native css chain needs module `{source}`"),
            Self::Export(name) => format!("native css chain needs export `{name}`"),
            Self::Constant => "native css rules must be constant at build time".to_string(),
            Self::Static => "native css chain needs complete static rule metadata".to_string(),
        }
    }
}

impl Constant {
    /// Retain a failed upstream edge, including one inside a rule object.
    fn failure(&self) -> Option<Self> {
        match self {
            Self::Failed(_) | Self::Unavailable(_) => Some(self.clone()),
            Self::Object(object) => object
                .iter()
                .filter_map(|(key, value)| value.failure().map(|failure| (key, failure)))
                .min_by(|left, right| left.0.cmp(right.0))
                .map(|(_, failure)| failure),
            Self::Record(entries) => entries.iter().find_map(|(_, value)| value.failure()),
            Self::Array(values) => values.iter().find_map(Self::failure),
            Self::String(_)
            | Self::Number(_)
            | Self::Null
            | Self::Bool(_)
            | Self::Undefined
            | Self::Function
            | Self::Vars(_)
            | Self::Theme(_)
            | Self::Style(_)
            | Self::Changed(_) => None,
        }
    }
    /// Whether code can change what it holds
    const fn is_mutable(&self) -> bool {
        matches!(self, Self::Object(_) | Self::Record(_) | Self::Array(_))
    }

    /// Whether this value or one it holds is a function
    fn has_function(&self) -> bool {
        match self {
            Self::Function => true,
            Self::Object(object) => object.values().any(Self::has_function),
            Self::Record(entries) => entries.iter().any(|(_, value)| value.has_function()),
            Self::Array(values) => values.iter().any(Self::has_function),
            _ => false,
        }
    }

    /// This value as JavaScript source, when every part of it is known
    fn js_literal(&self) -> Option<String> {
        match self {
            Self::String(text) => serde_json::to_string(text).ok(),
            Self::Number(number) => Some(if number.to_bits() == (-0.0_f64).to_bits() {
                "-0".to_string()
            } else {
                crate::utils::js_number_string(*number)
            }),
            Self::Null => Some("null".to_string()),
            Self::Bool(value) => Some(value.to_string()),
            Self::Undefined => Some("undefined".to_string()),
            Self::Record(entries) => {
                let mut properties = Vec::with_capacity(entries.len());
                for (key, value) in entries.iter() {
                    properties.push(format!(
                        "{}: {}",
                        serde_json::to_string(key).ok()?,
                        value.js_literal()?
                    ));
                }
                Some(format!("({{ {} }})", properties.join(", ")))
            }
            Self::Array(values) => {
                let values: Option<Vec<String>> = values.iter().map(Self::js_literal).collect();
                Some(format!("[{}]", values?.join(", ")))
            }
            _ => None,
        }
    }

    /// Where code changes this value or one it holds
    fn change(&self) -> Option<Rc<Change>> {
        match self {
            Self::Changed(change) => Some(change.clone()),
            Self::Object(object) => object
                .iter()
                .filter_map(|(key, value)| value.change().map(|change| (key, change)))
                .min_by(|left, right| left.0.cmp(right.0))
                .map(|(_, change)| change),
            Self::Record(entries) => entries.iter().find_map(|(_, value)| value.change()),
            Self::Array(values) => values.iter().find_map(Self::change),
            _ => None,
        }
    }

    /// Whether what `path` leads to (`None` for any key) holds nothing code can
    /// change
    fn reaches_only_primitives(&self, path: &[Option<String>]) -> bool {
        match path.split_first() {
            None => !self.is_mutable(),
            Some((Some(key), rest)) => match member_of(self, key) {
                Some(member) => member.reaches_only_primitives(rest),
                // A key the build knows is missing reads `undefined`
                None => !matches!(self, Self::Object(_)),
            },
            Some((None, rest)) => match self {
                Self::Record(entries) => entries
                    .iter()
                    .all(|(_, value)| value.reaches_only_primitives(rest)),
                Self::Array(values) => values
                    .iter()
                    .all(|value| value.reaches_only_primitives(rest)),
                value => !value.is_mutable(),
            },
        }
    }
}

/// Where code changes the object or array a binding holds, or hands it to code
/// that may change it
#[derive(Debug)]
pub(crate) struct Change {
    /// The binding, as the module changing it names it
    pub name: String,
    pub site: ChangeSite,
    /// Handed on rather than changed there
    pub handed: bool,
}

#[derive(Debug)]
pub(crate) enum ChangeSite {
    /// An offset in the file extracted
    Here(u32),
    /// `file:line:column` in a module it imports
    In(String),
}

/// What inlining found: the files read, and the `StyleX` values imported from
/// other modules, by the name the program binds them to
#[derive(Default)]
pub(crate) struct Inlined {
    pub disposition: ErrorDisposition,
    pub dependencies: BTreeSet<String>,
    pub stylex_vars: FxHashMap<String, FxHashMap<String, String>>,
    pub stylex_themes: FxHashMap<String, String>,
    /// The styles behind imported `css()` classes
    pub css_styles: FxHashMap<String, Vec<ExtractStyleValue>>,
    pub css_failures: Vec<String>,
    /// Module-level style calls lowered to a single-write let or var by a bundler.
    pub bundled_results: FxHashSet<SymbolId>,
    pub unknown: Unknown,
    pub changed: Changed,
    /// Conditional JSX spreads containing a proven constant rule object, by authored offset.
    pub rule_spreads: FxHashSet<u32>,
    /// The names imported from modules other than the style package that
    /// styles read and the build knows the value of
    pub imported: FxHashSet<String>,
    /// The sources of those imports whose modules evaluate nothing
    pub pure_sources: FxHashSet<String>,
    /// Style objects declared below the top level that styles read, which
    /// code elsewhere reads too, so the build cannot tell they are unchanged
    pub errors: Vec<(u32, String)>,
    /// The semantic analysis of the program as parsed, so the visitor reuses
    /// it: constants inlined later leave the ids of surviving references as
    /// they are. `None` when no analysis was needed
    pub scoping: Option<Rc<Scoping>>,
}

#[derive(Default)]
pub(crate) enum ErrorDisposition {
    #[default]
    Recoverable,
    TerminalInitialization,
}

/// A `const` below the top level of the module holding an object or array
/// literal that is all written out, which styles read as they read top-level
/// constants when nothing else reads it
struct LocalConstant {
    name: String,
    /// Where its binding is written
    binding: u32,
    end: u32,
    value: Option<Constant>,
}

/// All simple `const` declarations, in declaration order, evaluated only after
/// semantic scoping has resolved their dependencies.
#[derive(Default)]
struct LocalConstants {
    bindings: FxHashMap<u32, u32>,
}

/// `expression` as the value it writes out, when every part of it is written
/// out as a literal
fn written_out(expression: &Expression<'_>) -> Option<Constant> {
    match expression {
        Expression::StringLiteral(literal) => literal
            .value
            .as_str()
            .map(|text| Constant::String(text.to_string())),
        Expression::BooleanLiteral(literal) => Some(Constant::Bool(literal.value)),
        Expression::NullLiteral(_) => Some(Constant::Null),
        Expression::ParenthesizedExpression(inner) => written_out(&inner.expression),
        Expression::ArrayExpression(array) => array
            .elements
            .iter()
            .map(|element| written_out(element.as_expression()?))
            .collect::<Option<Vec<_>>>()
            .map(|values| Constant::Array(Rc::new(values))),
        Expression::ObjectExpression(object) => object
            .properties
            .iter()
            .map(|property| {
                let ObjectPropertyKind::ObjectProperty(property) = property else {
                    return None;
                };
                let key = crate::utils::get_str_by_property_key(&property.key)?;
                if key == "__proto__" && !property.key.is_computed() {
                    return None;
                }
                Some((key.to_string(), written_out(&property.value)?))
            })
            .collect::<Option<Vec<_>>>()
            .map(|entries| Constant::Record(Rc::new(entries))),
        expression => crate::utils::js_number_literal(expression).map(Constant::Number),
    }
}

impl<'a> Visit<'a> for LocalConstants {
    fn visit_variable_declaration(&mut self, declaration: &oxc_ast::ast::VariableDeclaration<'a>) {
        if declaration.kind == VariableDeclarationKind::Const {
            for declarator in &declaration.declarations {
                if let oxc_ast::ast::BindingPattern::BindingIdentifier(binding) = &declarator.id
                    && let Some(init) = &declarator.init
                {
                    self.bindings.insert(binding.span.start, init.span().end);
                }
            }
        }
        walk::walk_variable_declaration(self, declaration);
    }
}

struct ScopedLocals<'s, 'p, 'a, 'r> {
    scope: &'s mut ModuleScope<'p, 'a>,
    modules: &'s mut Modules<'r>,
    scoping: &'s Scoping,
    found: &'s mut Vec<LocalConstant>,
    builder: &'s AstBuilder<'a>,
    shapes: &'s mut FxHashMap<SymbolId, Expression<'a>>,
    ends: &'s FxHashMap<u32, u32>,
    invalid: &'s mut FxHashSet<SymbolId>,
}

impl<'a> Visit<'a> for ScopedLocals<'_, '_, 'a, '_> {
    fn visit_variable_declaration(&mut self, declaration: &oxc_ast::ast::VariableDeclaration<'a>) {
        if declaration.kind == VariableDeclarationKind::Const {
            for declarator in &declaration.declarations {
                if let oxc_ast::ast::BindingPattern::BindingIdentifier(binding) = &declarator.id
                    && let Some(init) = &declarator.init
                    && let Some(symbol) = binding.symbol_id.get()
                    && !self.scoping.get_resolved_reference_ids(symbol).is_empty()
                {
                    let written = self
                        .scoping
                        .get_resolved_reference_ids(symbol)
                        .iter()
                        .any(|reference| self.scoping.get_reference(*reference).is_write());
                    let value =
                        written_out(init).or_else(|| self.scope.evaluate(self.modules, init));
                    if let Some(value) = &value
                        && !written
                        && !value.is_mutable()
                        && value.js_literal().is_some()
                    {
                        self.scope
                            .exact
                            .insert(symbol, (init.span().end, value.clone()));
                    }
                    let exact = value.filter(|value| {
                        matches!(value, Constant::Record(_) | Constant::Array(_))
                            && value.js_literal().is_some()
                    });
                    let shape = if exact.is_none()
                        && matches!(
                            crate::utils::unwrap_syntax_only(init),
                            Expression::ObjectExpression(_) | Expression::ArrayExpression(_)
                        ) {
                        local_rule_shapes::prepare(self.builder, init, &mut |expression| {
                            constant_literal(
                                self.builder,
                                &self.scope.evaluate(self.modules, expression)?,
                                true,
                            )
                        })
                    } else {
                        None
                    };
                    if exact.is_some() || shape.is_some() {
                        let tdz = local_rule_shapes::has_tdz(init, self.scoping, self.ends);
                        if tdz {
                            self.invalid.insert(symbol);
                        } else if let Some(shape) = shape {
                            self.shapes.insert(symbol, shape);
                        }
                        self.found.push(LocalConstant {
                            name: binding.name.to_string(),
                            binding: binding.span.start,
                            end: init.span().end,
                            value: exact.filter(|_| !tdz),
                        });
                    }
                }
            }
        }
        walk::walk_variable_declaration(self, declaration);
    }
}

/// Bindings styles read that hold an object or array code changes, whole or
/// in some member
#[derive(Default, Clone)]
pub(crate) struct Changed {
    whole: FxHashMap<String, Rc<Change>>,
    holding: FxHashMap<String, Constant>,
}

impl Changed {
    pub(crate) fn is_empty(&self) -> bool {
        self.whole.is_empty() && self.holding.is_empty()
    }

    /// Whether `expression` (`x`, `x.y` or `x[y]`) reads, whole or in part, an
    /// object or array code changes, counting only the identifiers
    /// `reads_binding` accepts, so a local named like a binding of the module
    /// does not
    pub(crate) fn read_by_in(
        &self,
        expression: &Expression<'_>,
        reads_binding: &dyn Fn(&IdentifierReference<'_>) -> bool,
    ) -> bool {
        let mut path = Vec::new();
        let mut expression = expression;
        let identifier = loop {
            match expression {
                Expression::StaticMemberExpression(member) => {
                    path.push(Some(member.property.name.as_str()));
                    expression = &member.object;
                }
                Expression::ComputedMemberExpression(member) => {
                    path.push(None);
                    expression = &member.object;
                }
                Expression::Identifier(identifier) => break identifier,
                _ => return false,
            }
        };
        let name = identifier.name.as_str();
        if !reads_binding(identifier) {
            return false;
        }
        if self.whole.contains_key(name) {
            return true;
        }
        let Some(mut value) = self.holding.get(name) else {
            return false;
        };
        for key in path.iter().rev() {
            let Some(key) = key else {
                return true;
            };
            match member_value(value, key) {
                Some(member) => value = member,
                None => return false,
            }
        }
        value.has_change()
    }

    /// The changes of the bindings `message` names, by the name the module
    /// changing them uses
    pub(crate) fn named_in(&self, message: &str) -> Vec<Rc<Change>> {
        let is_part = |c: char| c.is_alphanumeric() || c == '_' || c == '$';
        let mut changes: Vec<Rc<Change>> = self
            .whole
            .iter()
            .map(|(name, change)| (name, Some(change.clone())))
            .chain(
                self.holding
                    .iter()
                    .map(|(name, value)| (name, value.change())),
            )
            .filter(|(name, _)| {
                message.match_indices(name.as_str()).any(|(index, _)| {
                    !message[..index].ends_with(is_part)
                        && !message[index + name.len()..].starts_with(is_part)
                })
            })
            .filter_map(|(_, change)| change)
            .collect();
        changes.sort_unstable_by(|a, b| a.name.cmp(&b.name));
        changes.dedup_by(|a, b| Rc::ptr_eq(a, b));
        changes
    }
}

/// Module-level bindings styles read whose value only running the module
/// gives, whole or in part
#[derive(Default, Clone)]
pub(crate) struct Unknown {
    names: FxHashSet<String>,
    /// Objects and namespaces the build knows some members of
    partial: FxHashMap<String, Constant>,
}

impl Unknown {
    pub(crate) fn is_empty(&self) -> bool {
        self.names.is_empty() && self.partial.is_empty()
    }

    /// Whether `expression` (`x`, `x.y.z`, `x[y]` or a call of one) reads what
    /// only running the module gives
    pub(crate) fn read_by(&self, expression: &Expression<'_>) -> bool {
        self.read_by_in(expression, &|_| true)
    }

    /// [`Self::read_by`] counting only the identifiers `reads_binding`
    /// accepts, so a local named like a binding of the module does not
    pub(crate) fn read_by_in(
        &self,
        expression: &Expression<'_>,
        reads_binding: &dyn Fn(&IdentifierReference<'_>) -> bool,
    ) -> bool {
        let mut path = Vec::new();
        let mut expression = expression;
        loop {
            match expression {
                Expression::StaticMemberExpression(member) => {
                    path.push(member.property.name.as_str());
                    expression = &member.object;
                }
                Expression::ComputedMemberExpression(member) => {
                    return root_reference(&member.object).is_some_and(|identifier| {
                        reads_binding(identifier)
                            && (self.names.contains(identifier.name.as_str())
                                || self.partial.contains_key(identifier.name.as_str()))
                    });
                }
                Expression::CallExpression(call) => {
                    return self.read_by_in(&call.callee, reads_binding);
                }
                Expression::Identifier(identifier) => {
                    if !reads_binding(identifier) {
                        return false;
                    }
                    let name = identifier.name.as_str();
                    if self.names.contains(name) {
                        return true;
                    }
                    let Some(mut value) = self.partial.get(name) else {
                        return false;
                    };
                    for key in path.iter().rev() {
                        match member_value(value, key) {
                            Some(member) => value = member,
                            None => break,
                        }
                    }
                    return matches!(value, Constant::Object(_)) || value.has_function();
                }
                _ => return false,
            }
        }
    }
}

fn member_value<'c>(value: &'c Constant, key: &str) -> Option<&'c Constant> {
    match value {
        Constant::Object(object) => object.get(key),
        Constant::Record(entries) => entries
            .iter()
            .find(|(name, _)| name == key)
            .map(|(_, value)| value),
        _ => None,
    }
}

enum Imported {
    Named(String),
    Namespace,
}

/// Inline the primitive constants `program` reads in styles, its own
/// module-level `const`s and those it imports, returning the files read.
/// A program with no style import and no `css` prop is left as it is, with no
/// semantic analysis.
pub(crate) fn inline_constants<'a>(
    ast_builder: &AstBuilder<'a>,
    program: &mut Program<'a>,
    filename: &str,
    option: &ExtractOption,
    resolver: Option<&ModuleResolver>,
    css_prop: CssProp,
    px: &crate::import_alias_visit::PxMarks,
) -> Inlined {
    if !imports_style_package(program, option) && css_prop == CssProp::Off {
        return Inlined::default();
    }
    let scoping = SemanticBuilder::new()
        .build(program)
        .semantic
        .into_scoping();
    inline_scoped(
        scoping,
        ast_builder,
        program,
        filename,
        option,
        resolver,
        (css_prop, px),
    )
}

/// Whether `program` imports the style package, which [`inline_constants`]
/// analyzes whatever its `css` prop
pub(crate) fn imports_style_package(program: &Program<'_>, option: &ExtractOption) -> bool {
    program.body.iter().any(|statement| {
        matches!(statement, Statement::ImportDeclaration(import)
            if import.source.value.as_str().is_some_and(|source| is_style_package(option, source)))
    })
}

/// [`inline_constants`] given `scoping`, the bindings of `program` as it is,
/// for a program it analyzes
pub(crate) fn inline_scoped<'a>(
    scoping: Scoping,
    ast_builder: &AstBuilder<'a>,
    program: &mut Program<'a>,
    filename: &str,
    option: &ExtractOption,
    resolver: Option<&ModuleResolver>,
    css_input: (CssProp, &crate::import_alias_visit::PxMarks),
) -> Inlined {
    let scoping = Rc::new(scoping);
    let mut inlined = inline_in(
        &scoping,
        ast_builder,
        program,
        filename,
        option,
        resolver,
        css_input,
    );
    inlined.scoping = Some(scoping);
    inlined
}

fn is_style_package(option: &ExtractOption, source: &str) -> bool {
    crate::package_specifier::is_package(source, &option.package) || source == crate::STYLEX_PACKAGE
}

fn inline_in<'a>(
    scoping: &Scoping,
    ast_builder: &AstBuilder<'a>,
    program: &mut Program<'a>,
    filename: &str,
    option: &ExtractOption,
    resolver: Option<&ModuleResolver>,
    css_input: (CssProp, &crate::import_alias_visit::PxMarks),
) -> Inlined {
    let (css_prop, px) = css_input;
    let compat = format!("{}/compat", option.package);
    let css_props = CssTakers::new(program, scoping, css_prop, &compat);
    let mut style = StyleSymbols::new(scoping);
    for statement in &program.body {
        if let Statement::ImportDeclaration(import) = statement
            && !import.import_kind.is_type()
            && import
                .source
                .value
                .as_str()
                .is_some_and(|source| is_style_package(option, source))
        {
            let stylex = import.source.value == crate::STYLEX_PACKAGE;
            for specifier in import.specifiers.iter().flatten() {
                if matches!(specifier, ImportDeclarationSpecifier::ImportSpecifier(specifier)
                    if specifier.import_kind.is_type())
                {
                    continue;
                }
                if matches!(specifier, ImportDeclarationSpecifier::ImportSpecifier(specifier)
                    if specifier.imported.name() == "ClassNames" && import.source.value == compat.as_str())
                {
                    continue;
                }
                if let Some(local) = specifier.local().symbol_id.get() {
                    style.roots.insert(local);
                    match specifier {
                        ImportDeclarationSpecifier::ImportSpecifier(specifier) => {
                            if !stylex && specifier.imported.name() == "css" {
                                style.css.insert(local);
                            }
                            if takes_style_objects(stylex, &specifier.imported.name()) {
                                style.functions.insert(local);
                            }
                        }
                        _ => {
                            style.namespaces.insert(local, stylex);
                        }
                    }
                }
            }
        }
    }
    style.visit_program(program);
    let mut read = StyleReads {
        style: &style,
        css_props: &css_props,
        names: FxHashSet::default(),
        symbols: FxHashSet::default(),
        references: FxHashSet::default(),
        object_references: FxHashSet::default(),
        css_argument: false,
        css_inputs: FxHashSet::default(),
        locals: FxHashSet::default(),
        depth: 0,
        class_names: Vec::new(),
    };
    read.visit_program(program);
    let (declarations, copies) = lexical::declarations(ast_builder, program, scoping);
    for reference in &copies {
        read.symbols
            .extend(scoping.get_reference(*reference).symbol_id());
    }
    loop {
        let before = read.symbols.len();
        for (symbol, init) in &declarations {
            if read.symbols.contains(symbol) {
                read.reading(true, |read| read.visit_expression(init));
            }
        }
        if read.symbols.len() == before {
            break;
        }
    }
    if read.names.is_empty() && read.locals.is_empty() && read.symbols.is_empty() && px.is_empty() {
        return Inlined::default();
    }
    let mut initialization = initialization::Initialization::new(program, scoping);
    let mut inlined = Inlined {
        errors: initialization.errors(&read.references, scoping, &declarations),
        ..Inlined::default()
    };
    if !inlined.errors.is_empty() {
        inlined.disposition = ErrorDisposition::TerminalInitialization;
        return inlined;
    }
    let names = read.names;
    let mut locals = LocalConstants::default();
    locals.visit_program(program);
    let mut found = Vec::new();
    let mut shapes = FxHashMap::default();
    let mut invalid = FxHashSet::default();
    let mut modules = Modules {
        resolver,
        option,
        exports: FxHashMap::default(),
        loading: Vec::new(),
        read: BTreeSet::new(),
        paths: FxHashMap::default(),
        pure: FxHashSet::default(),
    };
    let mut symbols: FxHashMap<SymbolId, Constant> = FxHashMap::default();
    let copy_symbols: FxHashSet<_> = declarations
        .keys()
        .copied()
        .filter(|symbol| {
            scoping
                .get_resolved_reference_ids(*symbol)
                .iter()
                .all(|reference| copies.contains(reference))
        })
        .collect();
    let style_object_symbols: FxHashSet<_> = read
        .locals
        .iter()
        .copied()
        .filter(|symbol| {
            scoping
                .get_resolved_reference_ids(*symbol)
                .iter()
                .all(|reference| read.object_references.contains(reference))
        })
        .collect();
    let deferred = local_capture_reads::deferred_reads(program, scoping);
    let local_ends: FxHashMap<_, _> = scoping
        .symbol_ids()
        .filter_map(|symbol| {
            locals
                .bindings
                .get(&scoping.symbol_span(symbol).start)
                .map(|end| (symbol, *end))
        })
        .collect();
    let reads_math = {
        let mut scope = ModuleScope::new(filename, program, None);
        scope.style_names.extend(
            style
                .roots
                .iter()
                .map(|symbol| scoping.symbol_name(*symbol).to_string()),
        );
        scope.css_prop = Some((css_prop, &compat));
        scope.shared_scoping = Some(scoping);
        let mut bindings: FxHashMap<&str, Vec<&Cell<Option<SymbolId>>>> = FxHashMap::default();
        let mut imports: FxHashMap<&str, &str> = FxHashMap::default();
        for statement in &program.body {
            let declaration = match statement {
                Statement::ImportDeclaration(import) => {
                    if !import
                        .source
                        .value
                        .as_str()
                        .is_some_and(|source| is_style_package(option, source))
                    {
                        scope.import(import);
                        for specifier in import.specifiers.iter().flatten() {
                            let local = specifier.local();
                            if let Some(source) = import.source.value.as_str() {
                                imports.insert(local.name.as_str(), source);
                            }
                            bindings
                                .entry(local.name.as_str())
                                .or_default()
                                .push(&local.symbol_id);
                        }
                    } else if import.source.value != crate::STYLEX_PACKAGE {
                        scope.style_imports.extend(
                            import
                                .specifiers
                                .iter()
                                .flatten()
                                .map(|specifier| specifier.local().name.to_string()),
                        );
                    }
                    continue;
                }
                Statement::VariableDeclaration(declaration) => declaration,
                Statement::ExportDeclaration(export) => match &export.declaration {
                    oxc_ast::ast::Declaration::VariableDeclaration(declaration) => declaration,
                    oxc_ast::ast::Declaration::TSEnumDeclaration(declaration) => {
                        scope.declare_enum(declaration);
                        bindings
                            .entry(declaration.id.name.as_str())
                            .or_default()
                            .push(&declaration.id.symbol_id);
                        continue;
                    }
                    _ => continue,
                },
                Statement::TSEnumDeclaration(declaration) => {
                    scope.declare_enum(declaration);
                    bindings
                        .entry(declaration.id.name.as_str())
                        .or_default()
                        .push(&declaration.id.symbol_id);
                    continue;
                }
                _ => continue,
            };
            scope.declare(declaration);
            // Only direct module statements are unconditional. A nested var
            // also has module scope but its initializer might never run.
            for declarator in &declaration.declarations {
                if matches!(
                    declaration.kind,
                    VariableDeclarationKind::Var | VariableDeclarationKind::Let
                ) && let Some(init) = &declarator.init
                    && let Some(id) = declarator.id.get_binding_identifier()
                    && let Some(symbol) = id.symbol_id.get()
                    && read.css_inputs.contains(&symbol)
                    && scoping.symbol_redeclarations(symbol).is_empty()
                    && !scoping.symbol_is_mutated(symbol)
                    && !scoping.root_scope_flags().contains_direct_eval()
                {
                    let init = crate::utils::unwrap_syntax_only(init);
                    match init {
                        Expression::CallExpression(_) | Expression::TaggedTemplateExpression(_) => {
                            inlined.bundled_results.insert(symbol);
                        }
                        Expression::StringLiteral(_)
                        | Expression::NumericLiteral(_)
                        | Expression::BooleanLiteral(_)
                        | Expression::NullLiteral(_) => {
                            symbols.extend(written_out(init).map(|value| (symbol, value)));
                        }
                        _ => {}
                    }
                }
                if let oxc_ast::ast::BindingPattern::BindingIdentifier(identifier) = &declarator.id
                {
                    bindings
                        .entry(identifier.name.as_str())
                        .or_default()
                        .push(&identifier.symbol_id);
                }
            }
        }
        let reads_math = names.contains("Math") && !scope.binds("Math");
        let mut sorted_names: Vec<&String> = names.iter().collect();
        sorted_names.sort_unstable();
        for name in sorted_names {
            let bound = scope.binds(name);
            let constant = scope.lookup(&mut modules, name);
            match &constant {
                Some(Constant::Changed(change)) => {
                    inlined.changed.whole.insert(name.clone(), change.clone());
                    continue;
                }
                Some(constant) if constant.has_change() => {
                    inlined
                        .changed
                        .holding
                        .insert(name.clone(), constant.clone());
                }
                _ => {}
            }
            match &constant {
                None | Some(Constant::Unavailable(_)) if bound => {
                    inlined.unknown.names.insert(name.clone());
                }
                Some(object)
                    if bound
                        && (matches!(object, Constant::Object(_)) || object.has_function()) =>
                {
                    inlined.unknown.partial.insert(name.clone(), object.clone());
                }
                _ => {}
            }
            let Some(constant) = constant else {
                continue;
            };
            if let Some(source) = imports.get(name.as_str())
                && !matches!(constant, Constant::Unavailable(_))
            {
                inlined.imported.insert(name.clone());
                if modules.is_pure(source, filename) {
                    inlined.pure_sources.insert((*source).to_string());
                }
            }
            match &constant {
                Constant::Vars(vars) => {
                    inlined
                        .stylex_vars
                        .insert(name.clone(), vars.as_ref().clone());
                }
                Constant::Theme(class) => {
                    inlined.stylex_themes.insert(name.clone(), class.clone());
                }
                Constant::Style(Some(styles)) => {
                    inlined
                        .css_styles
                        .insert(name.clone(), styles.as_ref().clone());
                }
                _ => {}
            }
            for symbol in bindings.get(name.as_str()).into_iter().flatten() {
                symbols.extend(symbol.get().map(|symbol| (symbol, constant.clone())));
            }
        }
        let mut pending: FxHashMap<_, _> = declarations
            .iter()
            .filter(|(symbol, _)| {
                read.symbols.contains(symbol)
                    && scoping.symbol_scope_id(**symbol) != scoping.root_scope_id()
            })
            .map(|(symbol, init)| (*symbol, init))
            .collect();
        loop {
            let values = ConstantReads {
                scoping,
                initialization: &initialization,
                symbols: &symbols,
                local_ends: &local_ends,
                deferred: &deferred,
            };
            let resolved: Vec<_> = pending
                .iter()
                .filter_map(|(symbol, init)| {
                    let value = if copy_symbols.contains(symbol) {
                        values.operand(init).or_else(|| {
                            let Expression::ObjectExpression(object) =
                                crate::utils::unwrap_syntax_only(init)
                            else {
                                return None;
                            };
                            let entries: Option<Vec<_>> = object
                                .properties
                                .iter()
                                .map(|property| {
                                    let ObjectPropertyKind::ObjectProperty(property) = property
                                    else {
                                        return None;
                                    };
                                    let key = crate::utils::get_str_by_property_key(&property.key)?
                                        .into_owned();
                                    if key == "__proto__" && !property.key.is_computed() {
                                        return None;
                                    }
                                    let value = values.operand(&property.value)?;
                                    matches!(
                                        value,
                                        Constant::String(_)
                                            | Constant::Number(_)
                                            | Constant::Null
                                            | Constant::Bool(_)
                                    )
                                    .then_some((key, value))
                                })
                                .collect();
                            Some(Constant::Record(Rc::new(entries?)))
                        })?
                    } else {
                        values.operand(init)?
                    };
                    if matches!(&value, Constant::Number(number) if !number.is_finite()) {
                        return None;
                    }
                    (matches!(
                        value,
                        Constant::String(_)
                            | Constant::Number(_)
                            | Constant::Null
                            | Constant::Bool(_)
                            | Constant::Undefined
                    ) || (copy_symbols.contains(symbol) && matches!(value, Constant::Record(_))))
                    .then_some((*symbol, value))
                })
                .collect();
            if resolved.is_empty() {
                break;
            }
            for (symbol, value) in resolved {
                pending.remove(&symbol);
                symbols.insert(symbol, value);
            }
        }
        scope.scoped = Some(scoping);
        scope.exact.extend(symbols.iter().map(|(symbol, value)| {
            (
                *symbol,
                (local_ends.get(symbol).copied().unwrap_or(0), value.clone()),
            )
        }));
        ScopedLocals {
            scope: &mut scope,
            modules: &mut modules,
            scoping,
            found: &mut found,
            builder: ast_builder,
            shapes: &mut shapes,
            ends: &locals.bindings,
            invalid: &mut invalid,
        }
        .visit_program(program);
        reads_math
    };
    inlined.dependencies = modules.files();
    let callbacks = bound_style_callbacks::rewrite(ast_builder, program, scoping, &option.package);
    inlined.errors.extend(callbacks.errors);
    let mut captures = callbacks.captures;
    shapes.retain(|symbol, shape| {
        if let Some(captured) = local_rule_shapes::collect_captures(shape, scoping) {
            captures.extend(captured);
            true
        } else {
            invalid.insert(*symbol);
            false
        }
    });
    let has_callbacks = !callbacks.sites.is_empty();
    let pixel_callbacks = callbacks
        .sites
        .into_iter()
        .filter_map(|(span, address)| px.contains_key(&(span.start, span.end)).then_some(address))
        .collect();
    // Before the objects declared below the top level join the constants: code
    // may change one, which only counting its reads tells
    let values = ConstantReads {
        scoping,
        initialization: &initialization,
        symbols: &symbols,
        local_ends: &local_ends,
        deferred: &deferred,
    };
    let choices: FxHashMap<_, _> = declarations
        .iter()
        .filter(|(symbol, _)| read.symbols.contains(symbol) && !symbols.contains_key(symbol))
        .filter_map(|(symbol, init)| {
            choices::Choice::read(init, &declarations, &values).map(|choice| (*symbol, choice))
        })
        .collect();
    let mut declared = Vec::new();
    for symbol in scoping.symbol_ids() {
        if scoping.symbol_scope_id(symbol) != scoping.root_scope_id()
            && scoping.symbol_flags(symbol).is_const_variable()
            && let Some(local) = found
                .iter()
                .find(|local| local.binding == scoping.symbol_span(symbol).start)
        {
            if let Some(value) = &local.value {
                symbols.insert(symbol, value.clone());
            }
            declared.push((symbol, local));
        }
    }
    if !symbols.is_empty()
        || !choices.is_empty()
        || !shapes.is_empty()
        || !invalid.is_empty()
        || reads_math
        || !px.is_empty()
        || !captures.is_empty()
        || has_callbacks
    {
        let aliases = local_capture_reads::aliases(program, scoping, &shapes, &captures);
        let mut inline = Inline {
            ast_builder,
            scoping,
            initialization: &initialization,
            symbols: &symbols,
            choices: &choices,
            copy_symbols: &copy_symbols,
            style_object_symbols: &style_object_symbols,
            shapes: &shapes,
            aliases: &aliases,
            deferred: &deferred,
            local_ends: declared
                .iter()
                .map(|(symbol, local)| (*symbol, local.end))
                .collect(),
            invalid: &invalid,
            style: &style,
            css_props: &css_props,
            css_failures: &mut inlined.css_failures,
            unknown: &mut inlined.unknown,
            rule_spreads: &mut inlined.rule_spreads,
            objects: false,
            styles: false,
            px: false,
            px_library: crate::library_arrays::Library::Emotion,
            numeric_role: NumericRole::Other,
            position: InlinePosition::Rules,
            marks: px,
            pixel_callbacks,
            replaced: ConsumedReferences::new(scoping),
            rejected: FxHashSet::default(),
            class_names: Vec::new(),
        };
        inline.visit_program(program);
        for (symbol, local) in declared {
            let read = inline.replaced.count(symbol);
            if inline.rejected.contains(&symbol)
                || (read > 0 && read < scoping.get_resolved_reference_ids(symbol).len())
            {
                inlined
                    .errors
                    .push((local.binding, crate::utils::local_style_error(&local.name)));
            }
        }
        local_capture_reads::Rename {
            builder: ast_builder,
            scoping,
            aliases: &aliases,
        }
        .visit_program(program);
    }
    inlined
}

/// Tells which top-level bindings of a program hold, whole or in some member,
/// an object or array code changes, reading only the modules they come from
pub(crate) struct ChangeCheck<'p, 'a, 'r> {
    scope: std::cell::RefCell<ModuleScope<'p, 'a>>,
    modules: std::cell::RefCell<Modules<'r>>,
}

impl<'p, 'a, 'r> ChangeCheck<'p, 'a, 'r> {
    pub(crate) fn new(
        program: &'p Program<'a>,
        filename: &'p str,
        option: &'r ExtractOption,
        resolver: Option<&'r ModuleResolver>,
    ) -> Self {
        let mut scope = ModuleScope::new(filename, program, None);
        for statement in &program.body {
            match statement {
                Statement::ImportDeclaration(import) => scope.import(import),
                Statement::VariableDeclaration(declaration) => {
                    scope.declare(declaration);
                }
                Statement::ExportDeclaration(export) => match &export.declaration {
                    oxc_ast::ast::Declaration::VariableDeclaration(declaration) => {
                        scope.declare(declaration);
                    }
                    oxc_ast::ast::Declaration::TSEnumDeclaration(declaration) => {
                        scope.declare_enum(declaration);
                    }
                    _ => {}
                },
                Statement::TSEnumDeclaration(declaration) => {
                    scope.declare_enum(declaration);
                }
                _ => {}
            }
        }
        Self {
            scope: std::cell::RefCell::new(scope),
            modules: std::cell::RefCell::new(Modules {
                resolver,
                option,
                exports: FxHashMap::default(),
                loading: Vec::new(),
                read: BTreeSet::new(),
                paths: FxHashMap::default(),
                pure: FxHashSet::default(),
            }),
        }
    }

    /// The value of `name` as JavaScript source, when the build knows all of
    /// it and no code changes it
    pub(crate) fn known(&self, name: &str) -> Option<String> {
        let mut modules = self.modules.borrow_mut();
        self.scope
            .borrow_mut()
            .lookup(&mut modules, name)?
            .js_literal()
    }

    /// The modules read for the values of imports
    pub(crate) fn dependencies(&self) -> BTreeSet<String> {
        self.modules.borrow().files()
    }

    /// The paths in what `name` holds that the module hands on where the
    /// build cannot read it, at which what the build runs must find no object
    pub(crate) fn handed(&self, name: &str) -> Vec<Vec<Option<String>>> {
        let mut modules = self.modules.borrow_mut();
        self.scope.borrow_mut().handed(&mut modules, name)
    }

    pub(crate) fn is_changed(&self, name: &str) -> bool {
        let mut modules = self.modules.borrow_mut();
        let mut scope = self.scope.borrow_mut();
        scope.change(&mut modules, name).is_some()
            || scope
                .lookup(&mut modules, name)
                .is_some_and(|value| value.has_change())
    }
}

/// What the imports of the style packages bind, told by the binding an
/// identifier reads and not by its spelling: a local named like an import is
/// not a style API
struct StyleSymbols<'s> {
    scoping: &'s Scoping,
    /// Everything the packages give
    roots: FxHashSet<SymbolId>,
    /// The style APIs that read style objects at build time
    functions: FxHashSet<SymbolId>,
    css: FxHashSet<SymbolId>,
    /// Namespace and default imports, `true` for `StyleX`
    namespaces: FxHashMap<SymbolId, bool>,
}

fn takes_style_objects(stylex: bool, export: &str) -> bool {
    if stylex {
        StylexFunction::from_export_name(export)
            .is_some_and(|function| function.requirement().is_some())
    } else {
        matches!(
            export,
            "css" | "globalCss" | "keyframes" | "createGlobalStyle" | "styled"
        )
    }
}

impl<'s> StyleSymbols<'s> {
    fn new(scoping: &'s Scoping) -> Self {
        Self {
            scoping,
            roots: FxHashSet::default(),
            functions: FxHashSet::default(),
            css: FxHashSet::default(),
            namespaces: FxHashMap::default(),
        }
    }

    /// Whether `identifier` reads something a style package gives
    fn has(&self, identifier: &IdentifierReference<'_>) -> bool {
        binding_of(self.scoping, identifier).is_some_and(|symbol| self.roots.contains(&symbol))
    }

    /// Whether `expression` is a style API: a root the package gives, or a
    /// member or call of one
    fn is_root(&self, expression: &Expression<'_>) -> bool {
        match expression {
            Expression::Identifier(identifier) => self.has(identifier),
            Expression::StaticMemberExpression(member) => self.is_root(&member.object),
            Expression::CallExpression(call) => self.is_root(&call.callee),
            _ => false,
        }
    }

    fn is_css(&self, expression: &Expression<'_>) -> bool {
        match expression {
            Expression::Identifier(identifier) => binding_of(self.scoping, identifier)
                .is_some_and(|symbol| self.css.contains(&symbol)),
            Expression::StaticMemberExpression(member) if member.property.name == "css" => {
                matches!(&member.object, Expression::Identifier(identifier)
                    if binding_of(self.scoping, identifier)
                        .and_then(|symbol| self.namespaces.get(&symbol)) == Some(&false))
            }
            _ => false,
        }
    }

    /// Whether `name` is a component of the packages: `<Box>` or `<Devup.Box>`
    fn is_component(&self, name: &JSXElementName<'_>) -> bool {
        jsx_root_identifier(name).is_some_and(|identifier| self.has(identifier))
    }

    /// Whether calling `callee` reads its arguments as style objects:
    /// `css(...)`, `styled.div(...)`, `styled(Link).attrs(...)`,
    /// `stylex.create(...)`
    fn reads(&self, callee: &Expression<'_>) -> bool {
        let mut expression = callee;
        let mut member = None;
        loop {
            match crate::utils::unwrap_syntax_only(expression) {
                Expression::Identifier(identifier) => {
                    return binding_of(self.scoping, identifier).is_some_and(|symbol| {
                        self.functions.contains(&symbol)
                            || self.namespaces.get(&symbol).is_some_and(|stylex| {
                                member.is_some_and(|member| takes_style_objects(*stylex, member))
                            })
                    });
                }
                Expression::StaticMemberExpression(inner) => {
                    member = Some(inner.property.name.as_str());
                    expression = &inner.object;
                }
                Expression::CallExpression(call) => {
                    member = None;
                    expression = &call.callee;
                }
                _ => return false,
            }
        }
    }
}
impl<'a> Visit<'a> for StyleSymbols<'_> {
    fn visit_variable_declarator(&mut self, declarator: &oxc_ast::ast::VariableDeclarator<'a>) {
        if let Some(Expression::Identifier(init)) = &declarator.init
            && let Some(from) = binding_of(self.scoping, init)
            && let Some(to) = declarator
                .id
                .get_binding_identifier()
                .and_then(|identifier| identifier.symbol_id.get())
        {
            for symbols in [&mut self.roots, &mut self.functions, &mut self.css] {
                if symbols.contains(&from) {
                    symbols.insert(to);
                }
            }
        }
        walk::walk_variable_declarator(self, declarator);
    }
}

/// Names read inside the props of the package's components and the arguments
/// of its functions
struct StyleReads<'s> {
    style: &'s StyleSymbols<'s>,
    css_props: &'s CssTakers<'s>,
    names: FxHashSet<String>,
    symbols: FxHashSet<SymbolId>,
    references: FxHashSet<oxc_syntax::reference::ReferenceId>,
    object_references: FxHashSet<oxc_syntax::reference::ReferenceId>,
    css_argument: bool,
    css_inputs: FxHashSet<SymbolId>,
    /// Local bindings demanded by genuine style positions, separate from
    /// the root names used for module lookup and diagnostics.
    locals: FxHashSet<SymbolId>,
    depth: usize,
    /// The bindings the `<ClassNames>` child functions around take `css` and
    /// `cx` by
    class_names: Vec<SymbolId>,
}

fn component_style_object_attribute(attribute: &JSXAttributeItem<'_>) -> bool {
    match attribute {
        JSXAttributeItem::Attribute(attribute) => {
            matches!(&attribute.name, oxc_ast::ast::JSXAttributeName::Identifier(name)
                if style_prop(&name.name))
        }
        JSXAttributeItem::SpreadAttribute(_) => true,
    }
}

/// Whether a component of the package reads the prop `name` as styles
fn style_prop(name: &str) -> bool {
    !css::is_special_property::is_special_property(name)
        && !matches!(name, "as" | "props" | "styleVars")
}

/// Whether a component of the package reads `property` among the props of a
/// `jsx()` call as styles, as it would the attribute
fn component_style_object_property(property: &ObjectPropertyKind<'_>) -> bool {
    // A spread may give any prop
    property.key().is_none_or(|key| {
        key.static_name()
            .and_then(oxc_ast::StaticPropertyName::into_cow_str)
            .is_some_and(|key| style_prop(&key))
    })
}

impl StyleReads<'_> {
    /// Note `expression` a component of the package reads as a style object
    fn object_reference(&mut self, expression: &Expression<'_>) {
        if let Expression::Identifier(identifier) = crate::utils::unwrap_syntax_only(expression) {
            self.object_references.extend(identifier.reference_id.get());
        }
    }

    fn reading<T>(&mut self, style: bool, walk: impl FnOnce(&mut Self) -> T) -> T {
        self.depth += usize::from(style);
        let result = walk(self);
        self.depth -= usize::from(style);
        result
    }
}

impl<'a> Visit<'a> for StyleReads<'_> {
    fn visit_identifier_reference(&mut self, identifier: &IdentifierReference<'a>) {
        if self.depth > 0 {
            self.references.extend(identifier.reference_id.get());
            let symbol = binding_of(self.style.scoping, identifier);
            self.symbols.extend(symbol);
            if self.css_argument
                && let Some(symbol) = symbol
                && !self.style.scoping.symbol_flags(symbol).is_const_variable()
            {
                self.css_inputs.insert(symbol);
            }
            if reads_top_level(self.style.scoping, identifier) {
                self.names.insert(identifier.name.to_string());
            } else if let Some(symbol) = binding_of(self.style.scoping, identifier) {
                self.locals.insert(symbol);
            }
        }
    }

    fn visit_jsx_element(&mut self, element: &oxc_ast::ast::JSXElement<'a>) {
        let calls = self.css_props.class_names_calls(element);
        let taken = calls.len();
        self.class_names.extend(calls);
        oxc_ast_visit::walk::walk_jsx_element(self, element);
        self.class_names.truncate(self.class_names.len() - taken);
    }

    fn visit_call_expression(&mut self, call: &oxc_ast::ast::CallExpression<'a>) {
        self.visit_expression(&call.callee);
        let style = self.style.is_root(&call.callee)
            || self
                .css_props
                .calls_class_names(&self.class_names, &call.callee);
        let css = self
            .css_props
            .property(call, |identifier| self.style.has(identifier));
        let component = self
            .css_props
            .builds_component(call, |identifier| self.style.has(identifier));
        let previous = self.css_argument;
        self.css_argument |= style && self.style.is_css(&call.callee);
        self.reading(style, |reads| {
            for (index, argument) in call.arguments.iter().enumerate() {
                match argument
                    .as_expression()
                    .map(crate::utils::unwrap_syntax_only)
                {
                    Some(Expression::ObjectExpression(props))
                        if index == 1 && (css.is_some() || component) =>
                    {
                        for (at, property) in props.properties.iter().enumerate() {
                            let styles = component && component_style_object_property(property);
                            // A method's value is no object it references
                            let value = match property {
                                ObjectPropertyKind::SpreadProperty(spread) => {
                                    Some(&spread.argument)
                                }
                                property => property.as_property().map(|property| &property.value),
                            };
                            if styles && let Some(value) = value {
                                reads.object_reference(value);
                            }
                            reads.reading(Some(at) == css || styles, |reads| {
                                reads.visit_object_property_kind(property);
                            });
                        }
                    }
                    _ => reads.visit_argument(argument),
                }
            }
        });
        self.css_argument = previous;
    }

    fn visit_tagged_template_expression(
        &mut self,
        tagged: &oxc_ast::ast::TaggedTemplateExpression<'a>,
    ) {
        self.visit_expression(&tagged.tag);
        let style = self.style.is_root(&tagged.tag)
            || self
                .css_props
                .calls_class_names(&self.class_names, &tagged.tag);
        self.reading(style, |reads| reads.visit_template_literal(&tagged.quasi));
    }

    fn visit_jsx_opening_element(&mut self, element: &oxc_ast::ast::JSXOpeningElement<'a>) {
        let style = self.style.is_component(&element.name);
        for attribute in &element.attributes {
            if style && component_style_object_attribute(attribute) {
                let expression = match attribute {
                    JSXAttributeItem::Attribute(attribute) => match &attribute.value {
                        Some(oxc_ast::ast::JSXAttributeValue::ExpressionContainer(container)) => {
                            container.expression.as_expression()
                        }
                        _ => None,
                    },
                    JSXAttributeItem::SpreadAttribute(spread) => Some(&spread.argument),
                };
                if let Some(expression) = expression {
                    self.object_reference(expression);
                }
            }
            let style = style
                || self
                    .css_props
                    .attribute(&element.name, attribute, |identifier| {
                        self.style.has(identifier)
                    });
            self.reading(style, |reads| match attribute {
                JSXAttributeItem::Attribute(attribute) => {
                    if let Some(value) = &attribute.value {
                        reads.visit_jsx_attribute_value(value);
                    }
                }
                JSXAttributeItem::SpreadAttribute(spread) => {
                    reads.visit_expression(&spread.argument);
                }
            });
        }
    }
}

/// The identifier `<Box>` or `<Devup.Box>` starts with
pub(crate) fn jsx_root_identifier<'n, 'a>(
    name: &'n JSXElementName<'a>,
) -> Option<&'n IdentifierReference<'a>> {
    match name {
        JSXElementName::IdentifierReference(identifier) => Some(identifier),
        JSXElementName::MemberExpression(member) => {
            let mut object = &member.object;
            while let oxc_ast::ast::JSXMemberExpressionObject::MemberExpression(inner) = object {
                object = &inner.object;
            }
            match object {
                oxc_ast::ast::JSXMemberExpressionObject::IdentifierReference(identifier) => {
                    Some(identifier)
                }
                _ => None,
            }
        }
        _ => None,
    }
}

/// The name `<Box>` or `<Devup.Box>` starts with
pub(crate) fn jsx_root<'n>(name: &'n JSXElementName<'_>) -> Option<&'n str> {
    jsx_root_identifier(name).map(|identifier| identifier.name.as_str())
}

/// The constant exports of the modules read, by path
struct Modules<'r> {
    resolver: Option<&'r ModuleResolver>,
    option: &'r ExtractOption,
    exports: FxHashMap<String, Rc<FxHashMap<String, Constant>>>,
    loading: Vec<String>,
    /// Files the stylesheets read for their exports read in turn
    read: BTreeSet<String>,
    /// The file each specifier imported resolved to, by specifier and importer
    paths: FxHashMap<(String, String), String>,
    /// The files read whose evaluation runs nothing
    pure: FxHashSet<String>,
}

impl Modules<'_> {
    /// Every file what the modules export was read from
    fn files(&self) -> BTreeSet<String> {
        self.exports.keys().chain(&self.read).cloned().collect()
    }

    /// Whether the module `importer` imports as `specifier` was read and
    /// evaluates nothing
    fn is_pure(&self, specifier: &str, importer: &str) -> bool {
        self.paths
            .get(&(specifier.to_string(), importer.to_string()))
            .is_some_and(|path| self.pure.contains(path))
    }

    fn exports(
        &mut self,
        specifier: &str,
        importer: &str,
    ) -> Option<Rc<FxHashMap<String, Constant>>> {
        self.resolve_exports(specifier, importer).ok()
    }

    fn resolve_exports(
        &mut self,
        specifier: &str,
        importer: &str,
    ) -> Result<Rc<FxHashMap<String, Constant>>, ChainReason> {
        let module = self
            .resolver
            .and_then(|resolver| resolver(specifier, importer))
            .ok_or_else(|| ChainReason::Module(specifier.to_string()))?;
        self.paths.insert(
            (specifier.to_string(), importer.to_string()),
            module.path.clone(),
        );
        if let Some(exports) = self.exports.get(&module.path) {
            return Ok(exports.clone());
        }
        let leaf = leaves::is_leaf(&module.path, &module.code);
        if leaf && let Some((exports, pure)) = leaves::cached(&module.path, &module.code) {
            if pure {
                self.pure.insert(module.path.clone());
            }
            self.exports.insert(module.path, exports.clone());
            return Ok(exports);
        }
        if self.loading.contains(&module.path) {
            return Err(ChainReason::Cycle);
        }
        self.loading.push(module.path.clone());
        let (code, compiled) = match stylesheet_exports::compiled(
            &module.path,
            &module.code,
            self.option,
            self.resolver,
        ) {
            Some(output) => {
                self.read.extend(output.dependencies);
                (output.code, true)
            }
            None => (module.code, false),
        };
        let exports = Rc::new(self.read(&module.path, &code, !compiled));
        if leaf {
            let pure = self.pure.contains(&module.path);
            leaves::keep(&module.path, &code, &exports, pure);
        }
        self.loading.pop();
        self.exports.insert(module.path, exports.clone());
        Ok(exports)
    }

    /// Reads what the module at `path` exports, noting whether evaluating it
    /// runs nothing where its code is its own (`authored`)
    fn read(&mut self, path: &str, code: &str, authored: bool) -> FxHashMap<String, Constant> {
        let allocator = Allocator::default();
        let source_type = crate::parsing::source_type(path).unwrap_or_else(|_| SourceType::ts());
        let parsed = Parser::new(&allocator, code, source_type).parse();
        if authored && parsed.diagnostics.is_empty() && crate::pure_module::is_pure(&parsed.program)
        {
            self.pure.insert(path.to_string());
        }
        let program = parsed.program;
        let mut scope = ModuleScope::new(path, &program, Some(code));
        let mut exports = FxHashMap::default();
        let mut exported: Vec<(String, String)> = Vec::new();
        let mut commonjs = CommonJs::new(&program);
        for statement in &program.body {
            match statement {
                Statement::ImportDeclaration(import) => scope.import(import),
                Statement::VariableDeclaration(declaration) => {
                    scope.require(declaration);
                    scope.declare(declaration);
                }
                Statement::ExpressionStatement(statement) => {
                    commonjs.assign(&mut scope, self, &statement.expression);
                }
                Statement::ExportDeclaration(export) => match &export.declaration {
                    oxc_ast::ast::Declaration::VariableDeclaration(declaration) => {
                        for name in scope.declare(declaration) {
                            exported.push((name.clone(), name));
                        }
                    }
                    oxc_ast::ast::Declaration::TSEnumDeclaration(declaration) => {
                        let name = scope.declare_enum(declaration);
                        exported.push((name.clone(), name));
                    }
                    _ => {}
                },
                Statement::TSEnumDeclaration(declaration) => {
                    scope.declare_enum(declaration);
                }
                Statement::ExportNamedDeclaration(export) => {
                    for specifier in &export.specifiers {
                        exported.push((
                            specifier.exported.name().to_string(),
                            specifier.local.name().to_string(),
                        ));
                    }
                }
                Statement::ExportFromDeclaration(export) => {
                    let from = export
                        .source
                        .value
                        .as_str()
                        .ok_or_else(|| {
                            ChainReason::Module(export.source.value.display().to_string())
                        })
                        .and_then(|source| self.resolve_exports(source, path));
                    for specifier in &export.specifiers {
                        let name = specifier.local.name();
                        let constant = match &from {
                            Ok(from) => from.get(name.as_str()).cloned().unwrap_or_else(|| {
                                Constant::Unavailable(ChainReason::Export(name.to_string()))
                            }),
                            Err(reason) => Constant::Unavailable(reason.clone()),
                        };
                        exports.insert(specifier.exported.name().to_string(), constant);
                    }
                }
                Statement::ExportAllDeclaration(export) => {
                    if let Some(from) = export
                        .source
                        .value
                        .as_str()
                        .and_then(|source| self.exports(source, path))
                    {
                        match &export.exported {
                            Some(exported) => {
                                exports.insert(exported.name().to_string(), Constant::Object(from));
                            }
                            None => {
                                for (name, constant) in from.iter() {
                                    if name != "default" {
                                        exports
                                            .entry(name.clone())
                                            .or_insert_with(|| constant.clone());
                                    }
                                }
                            }
                        }
                    }
                }
                Statement::ExportDefaultDeclaration(export) => {
                    if let Some(expression) = export.declaration.as_expression()
                        && let Some(constant) = scope.evaluate(self, expression)
                    {
                        exports.insert("default".to_string(), constant);
                    }
                }
                _ => {}
            }
        }
        for (exported, local) in exported {
            if let Some(constant) = scope.lookup(self, &local) {
                exports.insert(exported, constant);
            }
        }
        commonjs.finish(&mut exports);
        exports
    }
}
/// The exports of a `CommonJS` module, as its top-level statements leave
/// them in order: every importer reads them once the module has run. A
/// property assigned anywhere else, such as in a function, may change after it
/// is read, and so counts as unknown.
#[derive(Default)]
struct CommonJs {
    /// Assignments to each exported property anywhere in the module, `*` for
    /// `module.exports` itself; `void 0` placeholders do not count
    writes: FxHashMap<String, usize>,
    /// Of those, the ones a top-level statement makes, which run in order
    settled: FxHashMap<String, usize>,
    /// The properties assigned since `module.exports` was, with the value
    /// the build knows, or `None` for one it does not
    exports: FxHashMap<String, Option<Constant>>,
    /// What `module.exports` was last assigned
    whole: Whole,
    es_module: bool,
    seen: bool,
}

/// What `module.exports` of a `CommonJS` module was last assigned
#[derive(Default)]
enum Whole {
    #[default]
    Unassigned,
    /// A value the build does not know
    Unknown,
    Known(Constant),
}

impl CommonJs {
    fn new(program: &Program<'_>) -> Self {
        let mut commonjs = Self::default();
        commonjs.visit_program(program);
        for statement in &program.body {
            if let Statement::ExpressionStatement(statement) = statement
                && let Expression::AssignmentExpression(assignment) = &statement.expression
                && !is_placeholder(&assignment.right)
                && let Some((key, _)) = assignment
                    .left
                    .as_simple_assignment_target()
                    .and_then(|target| target.as_member_expression())
                    .and_then(commonjs_target)
            {
                *commonjs.settled.entry(key).or_default() += 1;
            }
        }
        commonjs
    }

    /// Whether every assignment to `key` is a top-level statement
    fn is_settled(&self, key: &str) -> bool {
        self.writes.get(key) == self.settled.get(key)
    }

    fn assign(
        &mut self,
        scope: &mut ModuleScope<'_, '_>,
        modules: &mut Modules<'_>,
        expression: &Expression<'_>,
    ) {
        if let Expression::CallExpression(call) = expression
            && is_define_es_module(call)
        {
            self.es_module = true;
            return;
        }
        let Expression::AssignmentExpression(assignment) = expression else {
            return;
        };
        let Some((key, through_module)) = assignment
            .left
            .as_simple_assignment_target()
            .and_then(|target| target.as_member_expression())
            .and_then(commonjs_target)
        else {
            return;
        };
        self.seen = true;
        if key == "__esModule" {
            self.es_module = true;
            return;
        }
        if is_placeholder(&assignment.right) {
            return;
        }
        // Once `module.exports` holds another object, `exports` names the one
        // no importer reads.
        if !through_module && !matches!(self.whole, Whole::Unassigned) {
            return;
        }
        let value = scope.evaluate(modules, &assignment.right);
        if key == "*" {
            // What `module.exports` holds becomes the module's exports
            self.whole = value.map_or(Whole::Unknown, |value| {
                Whole::Known(match value {
                    Constant::Record(entries) => {
                        Constant::Object(Rc::new(entries.iter().cloned().collect()))
                    }
                    value => value,
                })
            });
            self.exports.clear();
        } else {
            self.exports.insert(key, value);
        }
    }

    fn finish(self, exports: &mut FxHashMap<String, Constant>) {
        // What a function may set again, at any time, the build cannot read.
        if !self.seen || !self.is_settled("*") {
            return;
        }
        let mut properties = FxHashMap::default();
        if let Whole::Known(Constant::Object(object)) = &self.whole {
            for (key, value) in object.iter() {
                if !self.exports.contains_key(key) {
                    properties.insert(key.clone(), value.clone());
                }
            }
        }
        let unsettled: Vec<String> = self
            .writes
            .keys()
            .filter(|key| !self.is_settled(key))
            .cloned()
            .collect();
        for (key, value) in self.exports {
            if let Some(value) = value {
                properties.insert(key, value);
            }
        }
        for key in unsettled {
            properties.remove(&key);
        }
        let default = if self.es_module {
            properties.get("default").cloned()
        } else {
            match self.whole {
                Whole::Known(Constant::Object(_)) | Whole::Unassigned => {
                    Some(Constant::Object(Rc::new(
                        properties
                            .clone()
                            .into_iter()
                            .filter(|(key, _)| key != "default")
                            .collect(),
                    )))
                }
                Whole::Known(primitive) => Some(primitive),
                Whole::Unknown => None,
            }
        };
        exports.extend(properties);
        if let Some(default) = default {
            exports.insert("default".to_string(), default);
        }
    }
}

/// Whether `value` only declares a property, as `void 0` does
fn is_placeholder(mut value: &Expression<'_>) -> bool {
    while let Expression::AssignmentExpression(inner) = value {
        value = &inner.right;
    }
    matches!(value, Expression::UnaryExpression(unary)
        if unary.operator == oxc_syntax::operator::UnaryOperator::Void)
}

impl<'a> Visit<'a> for CommonJs {
    fn visit_assignment_expression(&mut self, assignment: &oxc_ast::ast::AssignmentExpression<'a>) {
        if !is_placeholder(&assignment.right)
            && let Some((key, _)) = assignment
                .left
                .as_simple_assignment_target()
                .and_then(|target| target.as_member_expression())
                .and_then(commonjs_target)
        {
            *self.writes.entry(key).or_default() += 1;
        }
        walk::walk_assignment_expression(self, assignment);
    }
}

/// `exports.x` / `module.exports.x` -> `x`, `module.exports` -> `*`, and
/// whether it is written through `module`
fn commonjs_target(member: &oxc_ast::ast::MemberExpression<'_>) -> Option<(String, bool)> {
    let key = member.static_property_name()?;
    let object = member.object();
    if matches!(object, Expression::Identifier(identifier) if identifier.name == "module") {
        return (key == "exports").then(|| ("*".to_string(), true));
    }
    let through_module = match object {
        Expression::Identifier(identifier) if identifier.name == "exports" => false,
        Expression::StaticMemberExpression(inner)
            if inner.property.name == "exports"
                && matches!(&inner.object, Expression::Identifier(identifier) if identifier.name == "module") =>
        {
            true
        }
        _ => return None,
    };
    key.as_str().map(|key| (key.to_string(), through_module))
}

/// `Object.defineProperty(exports, '__esModule', ...)`
fn is_define_es_module(call: &oxc_ast::ast::CallExpression<'_>) -> bool {
    matches!(&call.callee, Expression::StaticMemberExpression(callee)
        if callee.property.name == "defineProperty"
            && matches!(&callee.object, Expression::Identifier(object) if object.name == "Object"))
        && matches!(call.arguments.first(), Some(Argument::Identifier(target)) if target.name == "exports")
        && matches!(call.arguments.get(1), Some(Argument::StringLiteral(key)) if key.value == "__esModule")
}

/// The top-level constants and imports of a module, each constant evaluated
/// when first read
struct ModuleScope<'p, 'a> {
    path: &'p str,
    program: &'p Program<'a>,
    /// The code of an imported module, where changes are located as
    /// `file:line:column`; the file extracted keeps offsets
    source: Option<&'p str>,
    locals: FxHashMap<String, Constant>,
    declarations: FxHashMap<String, &'p Expression<'a>>,
    enums: FxHashMap<String, &'p oxc_ast::ast::TSEnumDeclaration<'a>>,
    enum_members: Option<(
        &'p oxc_ast::ast::TSEnumDeclaration<'a>,
        FxHashMap<String, Constant>,
    )>,
    active: FxHashSet<String>,
    resolving_css: bool,
    imports: FxHashMap<String, (String, Imported)>,
    style_imports: FxHashSet<String>,
    /// Style APIs besides the imports, which never run what they are given
    style_names: FxHashSet<String>,
    /// The `css` props of the file extracted, which never run what they hold,
    /// and the entry absorbing Emotion's own `jsx`
    css_prop: Option<(CssProp, &'p str)>,
    uses: Option<Rc<FxHashMap<String, Vec<crate::mutations::Use>>>>,
    /// The names whose references may change or hand on what they hold;
    /// the others have no uses
    touched: Option<FxHashSet<String>>,
    changes: FxHashMap<String, Option<Rc<Change>>>,
    /// Local rule evaluation resolves dependencies by symbol, never by name.
    scoped: Option<&'p Scoping>,
    exact: FxHashMap<SymbolId, (u32, Constant)>,
    /// The semantic analysis the program extracted already has, which the
    /// visitor reuses and building another over the same program would reset
    shared_scoping: Option<&'p Scoping>,
    /// The semantic analysis of a module read, built when a `StyleX` callee
    /// first needs the binding it reads told
    scoping: OnceCell<Scoping>,
}

impl<'p, 'a> ModuleScope<'p, 'a> {
    fn new(path: &'p str, program: &'p Program<'a>, source: Option<&'p str>) -> Self {
        Self {
            path,
            program,
            source,
            locals: FxHashMap::default(),
            declarations: FxHashMap::default(),
            enums: FxHashMap::default(),
            enum_members: None,
            active: FxHashSet::default(),
            resolving_css: false,
            imports: FxHashMap::default(),
            style_imports: FxHashSet::default(),
            style_names: FxHashSet::default(),
            css_prop: None,
            uses: None,
            touched: None,
            changes: FxHashMap::default(),
            scoped: None,
            exact: FxHashMap::default(),
            shared_scoping: None,
            scoping: OnceCell::new(),
        }
    }

    fn is_style_api(&self, modules: &Modules<'_>, callee: &Expression<'_>) -> bool {
        let mut expression = callee;
        let name = loop {
            match expression {
                Expression::Identifier(identifier) => break identifier.name.as_str(),
                Expression::StaticMemberExpression(member) => expression = &member.object,
                Expression::CallExpression(call) => expression = &call.callee,
                _ => return false,
            }
        };
        self.style_imports.contains(name)
            || self.imports.get(name).is_some_and(|(source, _)| {
                source != crate::STYLEX_PACKAGE
                    && (crate::package_specifier::is_package(source, &modules.option.package)
                        || modules.option.import_aliases.contains_key(source))
            })
    }

    /// Native named css definitions merge known parts in argument order.
    fn css_styles(
        &mut self,
        modules: &mut Modules<'_>,
        call: &oxc_ast::ast::CallExpression<'_>,
    ) -> Option<Constant> {
        let Expression::Identifier(callee) = &call.callee else {
            return None;
        };
        let (source, Imported::Named(export)) = self.imports.get(callee.name.as_str())? else {
            return None;
        };
        if export != "css" || !crate::package_specifier::is_package(source, &modules.option.package)
        {
            return None;
        }
        let code = self.source?;
        if matches!(call.arguments.as_slice(), [Argument::ArrayExpression(_)]) {
            return None;
        }
        let allocator = Allocator::default();
        let builder = AstBuilder::new_fresh(&allocator);
        let mut composition = Composition::default();
        for argument in &call.arguments {
            let previous = self.resolving_css;
            self.resolving_css = true;
            let value = argument
                .as_expression()
                .and_then(|expression| self.evaluate(modules, expression));
            self.resolving_css = previous;
            let failure = value.as_ref().and_then(Constant::failure);
            let reason = match failure {
                Some(Constant::Failed(message)) => return Some(Constant::Failed(message)),
                Some(Constant::Unavailable(reason)) => reason,
                _ => match value {
                    Some(Constant::Null | Constant::Undefined | Constant::Bool(false)) => continue,
                    Some(Constant::Style(Some(styles))) => {
                        composition.apply(
                            &builder,
                            styles
                                .iter()
                                .cloned()
                                .map(crate::ExtractStyleProp::Static)
                                .collect(),
                        );
                        continue;
                    }
                    Some(ref value @ Constant::Record(_)) => {
                        if let Some(mut rules @ Expression::ObjectExpression(_)) =
                            constant_literal(&builder, value, true)
                        {
                            let (result, mut authored) =
                                crate::extractor::style_order_projection::extract_with_order(
                                    (&builder).into(),
                                    None,
                                    &mut rules,
                                    0,
                                    &None,
                                    LiteralHandling::ExpandResponsiveThemeToken,
                                );
                            if let Some(order) = result.style_order {
                                for prop in &mut authored.0 {
                                    set_prop_order(prop, order);
                                }
                            }
                            authored
                                .registered(self.path)
                                .apply(&builder, &mut composition);
                            continue;
                        }
                        ChainReason::Constant
                    }
                    Some(Constant::Object(_)) | None => ChainReason::Constant,
                    Some(Constant::Array(_)) if call.arguments.len() == 1 => return None,
                    Some(_) => ChainReason::Static,
                },
            };
            let span = argument.span();
            let expression = &code[span.start as usize..span.end as usize];
            return Some(Constant::Failed(format!(
                "{}: {}",
                crate::locate(self.path, code, span.start as usize),
                crate::utils::build_time_error("css", expression, &reason.requirement())
            )));
        }
        composition
            .unconditional()
            .map(|styles| Constant::Style(Some(Rc::new(styles))))
    }

    fn is_style_import(&self, option: &ExtractOption, name: &str) -> bool {
        self.style_imports.contains(name)
            || self.style_names.contains(name)
            || self.imports.get(name).is_some_and(|(source, _)| {
                source == crate::STYLEX_PACKAGE
                    || crate::package_specifier::is_package(source, &option.package)
                    || option.import_aliases.contains_key(source)
            })
    }

    fn site(&self, name: &str, at: u32, handed: bool) -> Rc<Change> {
        Rc::new(Change {
            name: name.to_string(),
            site: match self.source {
                Some(code) => ChangeSite::In(crate::locate(self.path, code, at as usize)),
                None => ChangeSite::Here(at),
            },
            handed,
        })
    }

    /// Where code changes the object or array `name` holds, directly or
    /// through the `const` it is put in; handing on a value the build does
    /// not know, such as a function, does not count. A namespace import can
    /// only have its members changed
    fn change(&mut self, modules: &mut Modules<'_>, name: &str) -> Option<Rc<Change>> {
        if let Some(change) = self.changes.get(name) {
            return change.clone();
        }
        self.changes.insert(name.to_string(), None);
        let uses = self.uses_of(modules, name);
        let namespace = matches!(self.imports.get(name), Some((_, Imported::Namespace)));
        let value = self.lookup_raw(modules, name);
        let mut change = None;
        for found in uses.iter().filter_map(|uses| uses.get(name)).flatten() {
            change = match found {
                crate::mutations::Use::Changes { at, depth } => {
                    (!namespace || *depth > 1).then(|| self.site(name, *at, false))
                }
                crate::mutations::Use::Calls { at, path } => (!namespace
                    && value
                        .as_ref()
                        .is_some_and(|value| !value.reaches_only_primitives(path)))
                .then(|| self.site(name, *at, true)),
                crate::mutations::Use::Escapes { at, path, into } => {
                    let mut path = path.clone();
                    if namespace && path.is_empty() {
                        path.push(None);
                    }
                    if value
                        .as_ref()
                        .is_none_or(|value| value.reaches_only_primitives(&path))
                    {
                        continue;
                    }
                    match into {
                        Some(into) => self.change(modules, into),
                        None => Some(self.site(name, *at, true)),
                    }
                }
            };
            if change.is_some() {
                break;
            }
        }
        self.changes.insert(name.to_string(), change.clone());
        change
    }

    /// How code uses each top-level binding of the module, when it may use
    /// `name`: telling it may not is far cheaper than finding the uses
    fn uses_of(
        &mut self,
        modules: &Modules<'_>,
        name: &str,
    ) -> Option<Rc<FxHashMap<String, Vec<crate::mutations::Use>>>> {
        let option = modules.option;
        if self.touched.is_none() {
            let touched =
                crate::mutations::touched(self.program, &|name| self.is_style_import(option, name));
            self.touched = Some(touched);
        }
        self.touched
            .as_ref()
            .is_some_and(|touched| touched.contains(name))
            .then(|| self.uses(modules))
    }

    /// How code uses each top-level binding of the module
    fn uses(&mut self, modules: &Modules<'_>) -> Rc<FxHashMap<String, Vec<crate::mutations::Use>>> {
        if let Some(uses) = &self.uses {
            return uses.clone();
        }
        let option = modules.option;
        let uses = Rc::new(crate::mutations::uses(
            self.program,
            &|name| self.is_style_import(option, name),
            self.css_prop,
        ));
        self.uses = Some(uses.clone());
        uses
    }

    /// The paths in what `name` holds that code hands on or calls a method
    /// of while the build cannot read it here: the code the build runs may
    /// still find an object there, which that code could change
    fn handed(&mut self, modules: &mut Modules<'_>, name: &str) -> Vec<Vec<Option<String>>> {
        let uses = self.uses_of(modules, name);
        if matches!(self.imports.get(name), Some((_, Imported::Namespace))) {
            return Vec::new();
        }
        let paths: Vec<Vec<Option<String>>> = uses
            .iter()
            .filter_map(|uses| uses.get(name))
            .flatten()
            .filter_map(|found| match found {
                crate::mutations::Use::Escapes { path, .. }
                | crate::mutations::Use::Calls { path, .. } => Some(path.clone()),
                crate::mutations::Use::Changes { .. } => None,
            })
            .collect();
        if paths.is_empty() || self.lookup_raw(modules, name).is_some() {
            return Vec::new();
        }
        paths
    }

    fn binds(&self, name: &str) -> bool {
        self.declarations.contains_key(name)
            || self.enums.contains_key(name)
            || self.imports.contains_key(name)
            || self.locals.contains_key(name)
            || self
                .semantic_scoping()
                .get_root_binding(name.into())
                .is_some()
    }

    fn is_global_math(&self, expression: &Expression<'_>) -> bool {
        matches!(expression, Expression::Identifier(identifier)
            if identifier.name == "Math" && self.is_global(identifier))
    }

    fn is_global(&self, identifier: &oxc_ast::ast::IdentifierReference<'_>) -> bool {
        match self.scoped {
            Some(scoping) => identifier
                .reference_id
                .get()
                .is_some_and(|reference| scoping.get_reference(reference).symbol_id().is_none()),
            None => !self.binds(&identifier.name),
        }
    }

    /// Record an enum for lazy evaluation after module bindings are collected.
    fn declare_enum(&mut self, declaration: &'p oxc_ast::ast::TSEnumDeclaration<'a>) -> String {
        let name = declaration.id.name.to_string();
        if !declaration.declare {
            self.enums.insert(name.clone(), declaration);
        }
        name
    }

    fn evaluate_enum(
        &mut self,
        modules: &mut Modules<'_>,
        declaration: &'p oxc_ast::ast::TSEnumDeclaration<'a>,
    ) -> Constant {
        let name = declaration.id.name.to_string();
        let mut members = FxHashMap::default();
        let mut next = Some(0.0);
        let outer = self.enum_members.take();
        for member in &declaration.body.members {
            self.locals
                .insert(name.clone(), Constant::Object(Rc::new(members.clone())));
            self.enum_members = Some((declaration, members.clone()));
            let value = match &member.initializer {
                None => next.map(Constant::Number),
                Some(initializer) => self.evaluate(modules, initializer),
            };
            let Some(value @ (Constant::String(_) | Constant::Number(_))) = value else {
                break;
            };
            if matches!(&value, Constant::Number(number) if !number.is_finite()) {
                break;
            }
            next = match &value {
                Constant::Number(number) => Some(number + 1.0),
                _ => None,
            };
            let Some(key) = member.id.static_name().as_str() else {
                break;
            };
            members.insert(key.to_string(), value);
        }
        self.enum_members = outer;
        Constant::Object(Rc::new(members))
    }

    fn import(&mut self, import: &oxc_ast::ast::ImportDeclaration<'_>) {
        if import.import_kind.is_type() {
            return;
        }
        let Some(source) = import.source.value.as_str() else {
            return;
        };
        for specifier in import.specifiers.iter().flatten() {
            if matches!(specifier, ImportDeclarationSpecifier::ImportSpecifier(specifier)
                if specifier.import_kind.is_type())
            {
                continue;
            }
            let imported = match specifier {
                ImportDeclarationSpecifier::ImportSpecifier(specifier) => {
                    Imported::Named(specifier.imported.name().to_string())
                }
                ImportDeclarationSpecifier::ImportDefaultSpecifier(_) => {
                    Imported::Named("default".to_string())
                }
                ImportDeclarationSpecifier::ImportNamespaceSpecifier(_) => Imported::Namespace,
            };
            self.imports.insert(
                specifier.local().name.to_string(),
                (source.to_string(), imported),
            );
        }
    }
    /// `const x = require('m')` and `const { a, b: c } = require('m')`
    fn require(&mut self, declaration: &oxc_ast::ast::VariableDeclaration<'_>) {
        for declarator in &declaration.declarations {
            let Some(Expression::CallExpression(call)) = &declarator.init else {
                continue;
            };
            let (Expression::Identifier(callee), [Argument::StringLiteral(source)]) =
                (&call.callee, call.arguments.as_slice())
            else {
                continue;
            };
            let scoping = self.semantic_scoping();
            if callee.name != "require"
                || callee
                    .reference_id
                    .get()
                    .is_none_or(|reference| scoping.get_reference(reference).symbol_id().is_some())
            {
                continue;
            }
            let Some(source) = source.value.as_str().map(str::to_string) else {
                continue;
            };
            match &declarator.id {
                oxc_ast::ast::BindingPattern::BindingIdentifier(identifier) => {
                    self.imports
                        .insert(identifier.name.to_string(), (source, Imported::Namespace));
                }
                oxc_ast::ast::BindingPattern::ObjectPattern(pattern) => {
                    for property in &pattern.properties {
                        if let Some(key) = property
                            .key
                            .static_name()
                            .and_then(oxc_ast::StaticPropertyName::into_cow_str)
                            && let Some(local) = property.value.get_identifier_name()
                        {
                            self.imports.insert(
                                local.to_string(),
                                (source.clone(), Imported::Named(key.to_string())),
                            );
                        }
                    }
                }
                _ => {}
            }
        }
    }

    /// Record the `const`s of `declaration`, returning the names it binds
    fn declare(&mut self, declaration: &'p oxc_ast::ast::VariableDeclaration<'a>) -> Vec<String> {
        let mut names = Vec::new();
        if declaration.kind != VariableDeclarationKind::Const {
            return names;
        }
        for declarator in &declaration.declarations {
            if let Some(name) = declarator.id.get_identifier_name()
                && let Some(init) = &declarator.init
            {
                self.declarations.insert(name.to_string(), init);
                names.push(name.to_string());
            }
        }
        names
    }

    /// What `name` holds, or where code changes it when it is an object or
    /// array the module changes
    fn lookup(&mut self, modules: &mut Modules<'_>, name: &str) -> Option<Constant> {
        let value = self.lookup_raw(modules, name)?;
        if value.is_mutable()
            && let Some(change) = self.change(modules, name)
        {
            return Some(Constant::Changed(change));
        }
        Some(value)
    }

    fn lookup_raw(&mut self, modules: &mut Modules<'_>, name: &str) -> Option<Constant> {
        if let Some(constant) = self.locals.get(name) {
            return Some(constant.clone());
        }
        if let Some(declaration) = self.enums.remove(name) {
            let value = self.evaluate_enum(modules, declaration);
            self.locals.insert(name.to_string(), value.clone());
            return Some(value);
        }
        if self.active.contains(name) {
            return self
                .resolving_css
                .then_some(Constant::Unavailable(ChainReason::Cycle));
        }
        if let Some(init) = self.declarations.remove(name) {
            self.active.insert(name.to_string());
            let constant = self
                .marker_class(modules, name, init)
                .or_else(|| self.evaluate(modules, init));
            self.active.remove(name);
            if let Some(constant) = constant {
                self.locals.insert(name.to_string(), constant.clone());
                return Some(constant);
            }
        }
        let (source, imported) = self.imports.get(name)?;
        let exports = match modules.resolve_exports(source, self.path) {
            Ok(exports) => exports,
            Err(reason) => return self.resolving_css.then_some(Constant::Unavailable(reason)),
        };
        match imported {
            Imported::Named(export) => exports.get(export).cloned().or_else(|| {
                self.resolving_css
                    .then(|| Constant::Unavailable(ChainReason::Export(export.clone())))
            }),
            Imported::Namespace => Some(Constant::Object(exports)),
        }
    }

    /// The `StyleX` API `callee` reads, as the import it reads binds it and
    /// not as it is spelled: a local named like an import is not the API
    fn stylex_function(&self, callee: &Expression<'_>) -> Option<StylexFunction> {
        let (identifier, member) = match callee {
            Expression::Identifier(identifier) => (identifier, None),
            Expression::StaticMemberExpression(member) => match &member.object {
                Expression::Identifier(object) => (object, Some(member.property.name.as_str())),
                _ => return None,
            },
            _ => return None,
        };
        let export = match (self.imports.get(identifier.name.as_str())?, member) {
            ((source, _), _) if source != crate::STYLEX_PACKAGE => return None,
            ((_, Imported::Named(export)), None) => export.as_str(),
            ((_, Imported::Namespace), Some(export)) => export,
            ((_, Imported::Named(export)), Some(member)) if export == "default" => member,
            _ => return None,
        };
        let function = StylexFunction::from_export_name(export)?;
        self.reads_top_level_binding(identifier).then_some(function)
    }

    /// Whether `identifier` reads a binding of the module's top level, where
    /// the imports bind, and not a local of a function or block
    fn reads_top_level_binding(&self, identifier: &IdentifierReference<'_>) -> bool {
        let scoping = self.semantic_scoping();
        binding_of(scoping, identifier)
            .is_some_and(|symbol| scoping.symbol_scope_id(symbol) == scoping.root_scope_id())
    }

    fn semantic_scoping(&self) -> &Scoping {
        self.shared_scoping.unwrap_or_else(|| {
            self.scoping.get_or_init(|| {
                SemanticBuilder::new()
                    .build(self.program)
                    .semantic
                    .into_scoping()
            })
        })
    }

    /// The class of the marker `stylex.defineMarker()` binds to `name`, the
    /// one this module's own extraction writes in place of the call
    fn marker_class(
        &self,
        modules: &Modules<'_>,
        name: &str,
        init: &Expression<'_>,
    ) -> Option<Constant> {
        let Expression::CallExpression(call) = init else {
            return None;
        };
        (call.arguments.is_empty()
            && self.stylex_function(&call.callee) == Some(StylexFunction::DefineMarker))
        .then(|| {
            Constant::String(crate::stylex::define_marker_class(
                self.path,
                name,
                crate::css_bucket(self.path, modules.option).as_deref(),
            ))
        })
    }

    /// A value `StyleX` gives when this module's own extraction reads it, with
    /// the names that extraction generates
    fn evaluate_stylex(
        &mut self,
        modules: &mut Modules<'_>,
        call: &oxc_ast::ast::CallExpression<'_>,
    ) -> Option<Constant> {
        let function = self.stylex_function(&call.callee)?;
        let split_filename = crate::css_bucket(self.path, modules.option);
        match (function, call.arguments.as_slice()) {
            (
                function @ (StylexFunction::DefineVars | StylexFunction::CreateThemeContract),
                [Argument::ObjectExpression(object)],
            ) => {
                let mut vars = FxHashMap::default();
                for property in &object.properties {
                    if let ObjectPropertyKind::ObjectProperty(property) = property
                        && let Some(key) = self.property_key(modules, &property.key)
                        && (function == StylexFunction::CreateThemeContract
                            || self.variable_value(modules, &property.value))
                    {
                        let variable = crate::stylex::define_vars_variable(
                            self.path,
                            &key,
                            split_filename.as_deref(),
                        );
                        vars.insert(key, variable);
                    }
                }
                Some(Constant::Vars(Rc::new(vars)))
            }
            (StylexFunction::DefineConsts, [Argument::ObjectExpression(object)]) => {
                let mut values = FxHashMap::default();
                for property in &object.properties {
                    if let ObjectPropertyKind::ObjectProperty(property) = property
                        && let Some(key) = self.property_key(modules, &property.key)
                        && let Some(value) = self.literal_text(modules, &property.value)
                    {
                        values.insert(key, Constant::String(value));
                    }
                }
                Some(Constant::Object(Rc::new(values)))
            }
            (
                StylexFunction::CreateTheme,
                [
                    Argument::Identifier(contract),
                    Argument::ObjectExpression(_),
                ],
            ) => matches!(self.lookup(modules, &contract.name)?, Constant::Vars(_)).then(|| {
                Constant::Theme(crate::stylex::create_theme_class(
                    self.path,
                    &contract.name,
                    split_filename.as_deref(),
                ))
            }),
            _ => None,
        }
    }

    fn property_key(
        &mut self,
        modules: &mut Modules<'_>,
        key: &oxc_ast::ast::PropertyKey<'_>,
    ) -> Option<String> {
        match crate::utils::get_string_by_property_key(key) {
            Some(key) => Some(key),
            None => self.literal_text(modules, key.as_expression()?),
        }
    }

    /// Whether the module's own extraction reads `value` as the value of a
    /// `StyleX` variable, as [`crate::stylex::variable_values`] reads it once
    /// constants are inlined
    fn variable_value(&mut self, modules: &mut Modules<'_>, value: &Expression<'_>) -> bool {
        let value = crate::stylex::unwrap_types_call(value, &|callee| self.stylex_function(callee));
        if matches!(value, Expression::NullLiteral(_))
            || self.literal_text(modules, value).is_some()
        {
            return true;
        }
        let Expression::ObjectExpression(object) = value else {
            return false;
        };
        for property in &object.properties {
            let ObjectPropertyKind::ObjectProperty(property) = property else {
                return false;
            };
            let Some(key) = self.property_key(modules, &property.key) else {
                return false;
            };
            if (key != "default" && css::at_rule::split_at_rule_key(&key).is_none())
                || !self.variable_value(modules, &property.value)
            {
                return false;
            }
        }
        true
    }

    /// `value` as the text the module's own extraction reads it as, when that
    /// extraction knows it
    fn literal_text(
        &mut self,
        modules: &mut Modules<'_>,
        value: &Expression<'_>,
    ) -> Option<String> {
        match crate::utils::get_string_by_literal_expression(value) {
            Some(text) => Some(text.into_owned()),
            None => js_string(&self.evaluate(modules, value)?),
        }
    }

    fn evaluate(
        &mut self,
        modules: &mut Modules<'_>,
        expression: &Expression<'_>,
    ) -> Option<Constant> {
        match expression {
            Expression::StringLiteral(literal) => literal
                .value
                .as_str()
                .map(|text| Constant::String(text.to_string())),
            Expression::NumericLiteral(literal) => Some(Constant::Number(literal.value)),
            Expression::UnaryExpression(unary)
                if unary.operator == oxc_syntax::operator::UnaryOperator::UnaryNegation =>
            {
                match self.evaluate(modules, &unary.argument)? {
                    Constant::Number(number) => Some(Constant::Number(-number)),
                    _ => None,
                }
            }
            Expression::TemplateLiteral(template) => {
                let mut values = Vec::with_capacity(template.expressions.len());
                for expression in &template.expressions {
                    values.push(self.evaluate(modules, expression)?);
                }
                fold_template(template, &values)
            }
            Expression::BinaryExpression(binary) => {
                let left = self.evaluate(modules, &binary.left)?;
                let right = self.evaluate(modules, &binary.right)?;
                fold_binary(binary.operator, &left, &right)
            }
            Expression::NullLiteral(_) => Some(Constant::Null),
            Expression::BooleanLiteral(literal) => Some(Constant::Bool(literal.value)),
            Expression::Identifier(identifier)
                if matches!(identifier.name.as_str(), "undefined" | "NaN" | "Infinity")
                    && self.is_global(identifier) =>
            {
                Some(match identifier.name.as_str() {
                    "NaN" => Constant::Number(f64::NAN),
                    "Infinity" => Constant::Number(f64::INFINITY),
                    _ => Constant::Undefined,
                })
            }
            Expression::ObjectExpression(object) => Some(self.object(modules, object)),
            Expression::ArrayExpression(array) => {
                let mut values = Vec::with_capacity(array.elements.len());
                for element in &array.elements {
                    match element {
                        ArrayExpressionElement::SpreadElement(spread) => {
                            let Constant::Array(spread) =
                                self.evaluate(modules, &spread.argument)?
                            else {
                                return None;
                            };
                            values.extend(spread.iter().cloned());
                        }
                        element => values.push(self.evaluate(modules, element.as_expression()?)?),
                    }
                }
                Some(Constant::Array(Rc::new(values)))
            }
            Expression::ComputedMemberExpression(member) => {
                let key = js_string(&self.evaluate(modules, &member.expression)?)?;
                if self.is_global_math(&member.object) {
                    return math_constant(&key);
                }
                member_of(&self.evaluate(modules, &member.object)?, &key)
            }
            Expression::Identifier(identifier) => {
                if let Some((declaration, members)) = &self.enum_members
                    && declaration.span.contains_inclusive(identifier.span)
                    && declaration
                        .body
                        .members
                        .iter()
                        .any(|member| member.id.static_name() == identifier.name)
                {
                    return members.get(identifier.name.as_str()).cloned();
                }
                match self.scoped {
                    Some(scoping) => {
                        let reference = scoping.get_reference(identifier.reference_id.get()?);
                        let (end, value) = self.exact.get(&reference.symbol_id()?)?;
                        (identifier.span.start >= *end).then(|| value.clone())
                    }
                    None => self.lookup(modules, &identifier.name),
                }
            }
            Expression::StaticMemberExpression(member) if self.is_global_math(&member.object) => {
                math_constant(member.property.name.as_str())
            }
            Expression::StaticMemberExpression(member) => member_of(
                &self.evaluate(modules, &member.object)?,
                member.property.name.as_str(),
            ),
            Expression::CallExpression(call) => {
                if let Some(name) = math_member(&call.callee, &|object| self.is_global_math(object))
                {
                    let mut arguments = Vec::with_capacity(call.arguments.len());
                    for argument in &call.arguments {
                        arguments.push(self.evaluate(modules, argument.as_expression()?)?);
                    }
                    return fold_math(&name, &arguments);
                }
                if self.scoped.is_some() {
                    return None;
                }
                if self.is_style_api(modules, &call.callee) {
                    return Some(
                        self.css_styles(modules, call)
                            .unwrap_or(Constant::Style(None)),
                    );
                }
                self.evaluate_stylex(modules, call)
            }
            Expression::TaggedTemplateExpression(tagged)
                if self.scoped.is_none() && self.is_style_api(modules, &tagged.tag) =>
            {
                Some(Constant::Style(None))
            }
            Expression::TSAsExpression(inner) => self.evaluate(modules, &inner.expression),
            Expression::TSSatisfiesExpression(inner) => self.evaluate(modules, &inner.expression),
            Expression::ParenthesizedExpression(inner) => self.evaluate(modules, &inner.expression),
            _ => None,
        }
    }

    /// Every property of `object` when all are known, the known ones otherwise;
    /// a key written twice holds its last value at its first place, as in
    /// JavaScript, and what an unknown spread or key may replace is unknown
    fn object(
        &mut self,
        modules: &mut Modules<'_>,
        object: &oxc_ast::ast::ObjectExpression<'_>,
    ) -> Constant {
        let mut entries: Vec<(String, Constant)> = Vec::with_capacity(object.properties.len());
        let mut complete = true;
        for property in &object.properties {
            let own_proto = property
                .key()
                .is_some_and(oxc_ast::ast::PropertyKey::is_computed);
            let (key, value) = match property {
                ObjectPropertyKind::ObjectProperty(property) => {
                    let key = self.property_key(modules, &property.key);
                    let value = if matches!(
                        crate::utils::unwrap_syntax_only(&property.value),
                        Expression::ArrowFunctionExpression(_) | Expression::FunctionExpression(_)
                    ) {
                        Some(Constant::Function)
                    } else {
                        self.evaluate(modules, &property.value)
                    };
                    (key, value)
                }
                // An accessor's value is only known when it runs
                ObjectPropertyKind::MethodProperty(method) => (
                    self.property_key(modules, &method.key),
                    (!method.kind.is_accessor()).then_some(Constant::Function),
                ),
                ObjectPropertyKind::SpreadProperty(spread) => {
                    if let Some(Constant::Record(spread)) = self.evaluate(modules, &spread.argument)
                    {
                        for (key, value) in spread.iter() {
                            set_entry(&mut entries, key.clone(), value.clone());
                        }
                        continue;
                    }
                    (None, None)
                }
            };
            match (key, value) {
                (Some(key), Some(value)) if key != "__proto__" || own_proto => {
                    set_entry(&mut entries, key, value);
                }
                (Some(key), _) => {
                    complete = false;
                    entries.retain(|(existing, _)| *existing != key);
                }
                (None, _) => {
                    complete = false;
                    entries.clear();
                }
            }
        }
        if complete {
            Constant::Record(Rc::new(entries))
        } else {
            Constant::Object(Rc::new(entries.into_iter().collect()))
        }
    }
}

#[cfg(test)]
#[path = "local_exact_constants_tests.rs"]
mod local_exact_constants_tests;

#[path = "local_rule_shapes.rs"]
pub(crate) mod local_rule_shapes;

#[path = "local_capture_reads.rs"]
mod local_capture_reads;

#[path = "bound_style_callbacks.rs"]
mod bound_style_callbacks;

#[path = "bound_callback_captures.rs"]
mod bound_callback_captures;

#[cfg(test)]
#[path = "bound_style_callbacks_tests.rs"]
mod bound_style_callbacks_tests;

#[cfg(test)]
#[path = "bound_callback_alias_tests.rs"]
mod bound_callback_alias_tests;

fn set_entry(entries: &mut Vec<(String, Constant)>, key: String, value: Constant) {
    match entries.iter_mut().find(|(existing, _)| *existing == key) {
        Some(entry) => entry.1 = value,
        None => entries.push((key, value)),
    }
}

/// `value` as JavaScript turns it into a string
fn js_string(value: &Constant) -> Option<String> {
    match value {
        Constant::String(text) => Some(text.clone()),
        Constant::Number(number) => Some(crate::utils::js_number_string(*number)),
        Constant::Null => Some("null".to_string()),
        Constant::Bool(value) => Some(value.to_string()),
        Constant::Undefined => Some("undefined".to_string()),
        _ => None,
    }
}

/// A length as the number JavaScript gives
fn length(length: usize) -> Option<Constant> {
    u32::try_from(length)
        .ok()
        .map(|length| Constant::Number(f64::from(length)))
}

/// The array index `key` names, written as JavaScript writes it
fn array_index(key: &str) -> Option<usize> {
    key.parse::<usize>()
        .ok()
        .filter(|index| index.to_string() == key)
}

fn member_of(object: &Constant, key: &str) -> Option<Constant> {
    match object {
        Constant::Object(object) => object.get(key).cloned(),
        Constant::Record(entries) => entries
            .iter()
            .find(|(name, _)| name == key)
            .map(|(_, value)| value.clone()),
        Constant::Array(values) if key == "length" => length(values.len()),
        Constant::Array(values) => array_index(key).and_then(|index| values.get(index).cloned()),
        // A string has its length and its UTF-16 units; a unit half of a
        // surrogate pair is no text the build writes.
        Constant::String(text) if key == "length" => length(text.encode_utf16().count()),
        Constant::String(text) => array_index(key)
            .and_then(|index| text.encode_utf16().nth(index))
            .and_then(|unit| char::from_u32(u32::from(unit)))
            .map(|unit| Constant::String(unit.to_string())),
        Constant::Vars(vars) => vars
            .get(key)
            .map(|variable| Constant::String(format!("var({variable})"))),
        _ => None,
    }
}

fn fold_template(
    template: &oxc_ast::ast::TemplateLiteral<'_>,
    values: &[Constant],
) -> Option<Constant> {
    if !template.quasis.iter().any(|quasi| {
        quasi
            .value
            .cooked
            .is_some_and(|text| text.as_str().is_none())
    }) {
        let mut text = String::new();
        for (index, quasi) in template.quasis.iter().enumerate() {
            text.push_str(quasi.value.cooked?.as_str()?);
            if let Some(value) = values.get(index) {
                match value {
                    Constant::String(value) => text.push_str(value),
                    value => text.push_str(&js_string(value)?),
                }
            }
        }
        return Some(Constant::String(text));
    }
    let mut text = Vec::new();
    for (index, quasi) in template.quasis.iter().enumerate() {
        text.extend(quasi.value.cooked?.encode_utf16());
        if let Some(value) = values.get(index) {
            text.extend(js_string(value)?.encode_utf16());
        }
    }
    String::from_utf16(&text).ok().map(Constant::String)
}

fn math_constant(name: &str) -> Option<Constant> {
    crate::build_time_values::exact_math::evaluate(name, None).map(Constant::Number)
}

fn math_member<'a>(
    expression: &Expression<'a>,
    is_math: &dyn Fn(&Expression<'a>) -> bool,
) -> Option<String> {
    match expression {
        Expression::StaticMemberExpression(member) if is_math(&member.object) => {
            Some(member.property.name.to_string())
        }
        Expression::ComputedMemberExpression(member) if is_math(&member.object) => {
            crate::utils::get_string_by_literal_expression(&member.expression)
                .map(std::borrow::Cow::into_owned)
        }
        _ => None,
    }
}

/// `Math.{name}(...arguments)`, folded only where every engine computes the
/// same result, so the CSS never depends on the platform that builds it
fn fold_math(name: &str, arguments: &[Constant]) -> Option<Constant> {
    use crate::build_time_values::exact_math::{Operand, evaluate};
    if name == "pow" {
        let (Some(Constant::Number(base)), Some(Constant::Number(exponent))) =
            (arguments.first(), arguments.get(1))
        else {
            return None;
        };
        return exact_power(*base, *exponent).map(Constant::Number);
    }
    let mut operands = Vec::with_capacity(arguments.len());
    for argument in arguments {
        let operand = match argument {
            Constant::Number(number) => Operand::Number(*number),
            Constant::String(text) => Operand::String(text),
            Constant::Bool(value) => Operand::Bool(*value),
            Constant::Null => Operand::Null,
            Constant::Undefined => Operand::Undefined,
            _ => return None,
        };
        operands.push(operand);
    }
    evaluate(name, Some(&operands)).map(Constant::Number)
}

/// An integer raised to a whole power, when the result is an exact integer
fn exact_power(base: f64, exponent: f64) -> Option<f64> {
    const EXACT: f64 = 9_007_199_254_740_992.0;
    if base.fract() != 0.0 || exponent.fract() != 0.0 || !(0.0..=64.0).contains(&exponent) {
        return None;
    }
    let mut result = 1.0_f64;
    for _ in 0..exponent as u8 {
        result *= base;
        if result.abs() > EXACT {
            return None;
        }
    }
    Some(result)
}

fn fold_binary(operator: BinaryOperator, left: &Constant, right: &Constant) -> Option<Constant> {
    let number = match (operator, left, right) {
        (BinaryOperator::Addition, Constant::Number(a), Constant::Number(b)) => a + b,
        (BinaryOperator::Subtraction, Constant::Number(a), Constant::Number(b)) => a - b,
        (BinaryOperator::Multiplication, Constant::Number(a), Constant::Number(b)) => a * b,
        (BinaryOperator::Division, Constant::Number(a), Constant::Number(b)) => a / b,
        (BinaryOperator::Remainder, Constant::Number(a), Constant::Number(b)) => a % b,
        (BinaryOperator::Addition, Constant::String(_), _)
        | (BinaryOperator::Addition, _, Constant::String(_)) => {
            return Some(Constant::String(js_string(left)? + &js_string(right)?));
        }
        _ => return None,
    };
    number.is_finite().then_some(Constant::Number(number))
}
#[derive(Clone, Copy, PartialEq, Eq)]
enum NumericRole {
    ElementCssProp,
    Other,
}

#[derive(Clone, Copy)]
enum InlinePosition {
    Rules,
    Property,
}

/// Replaces reads of constants where styles read them: primitives in the
/// arguments of style APIs and in style props, objects and arrays where they
/// are read as style objects, as a copy elsewhere would change their identity.
/// Other code keeps reading the binding itself
struct Inline<'s, 'a> {
    ast_builder: &'s AstBuilder<'a>,
    scoping: &'s Scoping,
    initialization: &'s initialization::Initialization,
    symbols: &'s FxHashMap<SymbolId, Constant>,
    /// The bindings holding one of a few constants, which only running the
    /// code tells
    choices: &'s FxHashMap<SymbolId, choices::Choice>,
    /// Only bindings whose every original read is an object-copy site may be
    /// substituted into native pass-through spreads.
    copy_symbols: &'s FxHashSet<SymbolId>,
    style_object_symbols: &'s FxHashSet<SymbolId>,
    shapes: &'s FxHashMap<SymbolId, Expression<'a>>,
    aliases: &'s FxHashMap<SymbolId, String>,
    deferred: &'s FxHashSet<oxc_syntax::reference::ReferenceId>,
    local_ends: FxHashMap<SymbolId, u32>,
    invalid: &'s FxHashSet<SymbolId>,
    style: &'s StyleSymbols<'s>,
    css_props: &'s CssTakers<'s>,
    css_failures: &'s mut Vec<String>,
    unknown: &'s mut Unknown,
    rule_spreads: &'s mut FxHashSet<u32>,
    /// Inside what the build reads as style objects
    objects: bool,
    /// Inside the arguments of a style API or a style prop
    styles: bool,
    /// Inside a `css` prop, whose numbers Emotion reads as `px` lengths
    px: bool,
    /// The library reading the rules when `px`
    px_library: crate::library_arrays::Library,
    numeric_role: NumericRole,
    position: InlinePosition,
    /// Where a constant stands as a value or rules of a library reading
    /// numbers as `px` lengths
    marks: &'s crate::import_alias_visit::PxMarks,
    /// Clone identities retain per-use pixel context without changing source spans.
    pixel_callbacks: FxHashSet<Address>,
    /// Semantic references erased by style folding or constant selection.
    replaced: ConsumedReferences<'s>,
    rejected: FxHashSet<SymbolId>,
    /// The bindings the `<ClassNames>` child functions around take `css` and
    /// `cx` by
    class_names: Vec<SymbolId>,
}

/// Pure constant reads shared by dependency resolution and the mutating visit.
struct ConstantReads<'s> {
    scoping: &'s Scoping,
    initialization: &'s initialization::Initialization,
    symbols: &'s FxHashMap<SymbolId, Constant>,
    local_ends: &'s FxHashMap<SymbolId, u32>,
    deferred: &'s FxHashSet<oxc_syntax::reference::ReferenceId>,
}

impl ConstantReads<'_> {
    /// The binding `identifier` reads, unless it reads it before it holds its
    /// value
    fn initialized(&self, identifier: &IdentifierReference<'_>) -> Option<SymbolId> {
        let reference = identifier.reference_id.get()?;
        let symbol = self.scoping.get_reference(reference).symbol_id()?;
        (self.initialization.allows(identifier)
            && self.local_ends.get(&symbol).is_none_or(|end| {
                identifier.span.start >= *end || self.deferred.contains(&reference)
            }))
        .then_some(symbol)
    }

    fn constant(&self, expression: &Expression<'_>) -> Option<Constant> {
        match expression {
            Expression::Identifier(identifier) => {
                self.symbols.get(&self.initialized(identifier)?).cloned()
            }
            Expression::StaticMemberExpression(member) if self.is_global_math(&member.object) => {
                math_constant(member.property.name.as_str())
            }
            Expression::StaticMemberExpression(member) => member_of(
                &self.constant(&member.object)?,
                member.property.name.as_str(),
            ),
            Expression::CallExpression(call) => {
                let name = math_member(&call.callee, &|object| self.is_global_math(object))?;
                let arguments: Option<Vec<Constant>> = call
                    .arguments
                    .iter()
                    .map(|argument| self.operand(argument.as_expression()?))
                    .collect();
                fold_math(&name, &arguments?)
            }
            Expression::ComputedMemberExpression(member) => {
                let key = js_string(&self.operand(&member.expression)?)?;
                if self.is_global_math(&member.object) {
                    return math_constant(&key);
                }
                member_of(&self.constant(&member.object)?, &key)
            }
            // Folded only when they read a constant, leaving other code as written
            Expression::TemplateLiteral(template) => {
                let values: Option<Vec<Constant>> = template
                    .expressions
                    .iter()
                    .map(|expression| self.operand(expression))
                    .collect();
                fold_template(template, &values?)
            }
            Expression::BinaryExpression(binary) => fold_binary(
                binary.operator,
                &self.operand(&binary.left)?,
                &self.operand(&binary.right)?,
            ),
            Expression::UnaryExpression(unary)
                if unary.operator == oxc_syntax::operator::UnaryOperator::UnaryNegation =>
            {
                match self.constant(&unary.argument)? {
                    Constant::Number(number) => Some(Constant::Number(-number)),
                    _ => None,
                }
            }
            Expression::ParenthesizedExpression(inner) => self.constant(&inner.expression),
            Expression::TSAsExpression(inner) => self.operand(&inner.expression),
            Expression::TSSatisfiesExpression(inner) => self.operand(&inner.expression),
            _ => None,
        }
    }

    /// A constant read or a literal
    fn operand(&self, expression: &Expression<'_>) -> Option<Constant> {
        self.constant(expression).or_else(|| match expression {
            Expression::StringLiteral(literal) => literal
                .value
                .as_str()
                .map(|text| Constant::String(text.to_string())),
            Expression::BooleanLiteral(literal) => Some(Constant::Bool(literal.value)),
            Expression::NullLiteral(_) => Some(Constant::Null),
            Expression::Identifier(identifier)
                if binding_of(self.scoping, identifier).is_none() =>
            {
                match identifier.name.as_str() {
                    "undefined" => Some(Constant::Undefined),
                    "NaN" => Some(Constant::Number(f64::NAN)),
                    "Infinity" => Some(Constant::Number(f64::INFINITY)),
                    _ => None,
                }
            }
            _ => crate::utils::js_number_literal(expression).map(Constant::Number),
        })
    }

    /// Whether a condition reading `expression` holds, when it is a constant
    /// read or a literal
    fn holds(&self, expression: &Expression<'_>) -> Option<bool> {
        Some(match self.operand(expression)? {
            Constant::String(text) => !text.is_empty(),
            Constant::Number(number) => number != 0.0 && !number.is_nan(),
            Constant::Null | Constant::Undefined => false,
            Constant::Bool(value) => value,
            Constant::Style(Some(styles)) => styles
                .iter()
                .any(|style| !matches!(style, crate::ExtractStyleValue::LayerOrder(_))),
            Constant::Style(None) => return None,
            _ => true,
        })
    }

    fn is_global_math(&self, expression: &Expression<'_>) -> bool {
        matches!(expression, Expression::Identifier(identifier)
        if identifier.name == "Math"
            && identifier.reference_id.get().is_some_and(|reference| {
                self.scoping.get_reference(reference).symbol_id().is_none()
            }))
    }
}

impl<'a> Inline<'_, 'a> {
    const fn values(&self) -> ConstantReads<'_> {
        ConstantReads {
            scoping: self.scoping,
            initialization: self.initialization,
            symbols: self.symbols,
            local_ends: &self.local_ends,
            deferred: self.deferred,
        }
    }

    fn constant(&self, expression: &Expression<'a>) -> Option<Constant> {
        // Static templates already have literal readers; retain their authored diagnostics.
        if matches!(
            crate::utils::unwrap_syntax_only(expression),
            Expression::TemplateLiteral(template) if template.expressions.is_empty()
        ) {
            return None;
        }
        self.values().constant(expression)
    }

    fn proven_copy(&self, expression: &Expression<'a>) -> bool {
        matches!(crate::utils::unwrap_syntax_only(expression), Expression::Identifier(identifier)
            if binding_of(self.scoping, identifier)
                .is_some_and(|symbol| self.copy_symbols.contains(&symbol))
                && self.initialization.allows(identifier))
    }

    fn known_record_spread(&self, expression: &Expression<'a>) -> bool {
        let mut own_member = expression.span().start > 0
            && expression.span().end > expression.span().start
            && matches!(
                crate::utils::unwrap_syntax_only(expression),
                Expression::StaticMemberExpression(_) | Expression::ComputedMemberExpression(_)
            );
        let mut root = crate::utils::unwrap_syntax_only(expression);
        loop {
            root = match root {
                Expression::StaticMemberExpression(member) => {
                    own_member &= !member.optional;
                    crate::utils::unwrap_syntax_only(&member.object)
                }
                Expression::ComputedMemberExpression(member) => {
                    own_member &= !member.optional
                        && matches!(
                            crate::utils::unwrap_syntax_only(&member.expression),
                            Expression::StringLiteral(_)
                        );
                    crate::utils::unwrap_syntax_only(&member.object)
                }
                _ => break,
            };
        }
        matches!(self.constant(expression), Some(Constant::Record(_)))
            && root_reference(root)
                .and_then(|identifier| binding_of(self.scoping, identifier))
                .is_some_and(|symbol| {
                    !self.local_ends.contains_key(&symbol)
                        || (own_member
                            && root.span().start > 0
                            && matches!(self.constant(root), Some(Constant::Record(_))))
                        || (self.style_object_symbols.contains(&symbol)
                            && matches!(crate::utils::unwrap_syntax_only(expression), Expression::Identifier(identifier)
                                if self.initialization.allows(identifier)))
                })
    }

    /// Whether a side of `value` is a proven own-data record naming styles
    fn names_rules(&self, value: &Expression<'a>) -> bool {
        match crate::utils::unwrap_syntax_only(value) {
            Expression::ConditionalExpression(branch) => {
                self.names_rules(&branch.consequent) || self.names_rules(&branch.alternate)
            }
            Expression::LogicalExpression(branch) => {
                self.names_rules(&branch.left) || self.names_rules(&branch.right)
            }
            value => self.rules(value),
        }
    }

    fn rules(&self, value: &Expression<'a>) -> bool {
        (self.known_record_spread(value) || self.proven_copy(value))
            && matches!(self.constant(value), Some(Constant::Record(entries))
                if entries.iter().any(|(key, _)| !css::is_special_property::is_special_property(key)))
    }

    /// Inline only original, proven own-data arms; an opaque local stays opaque.
    fn spread_branch(&mut self, value: &mut Expression<'a>) -> bool {
        match crate::utils::unwrap_syntax_only_mut(value) {
            Expression::ConditionalExpression(branch) => {
                self.reading_objects(false, |inline| inline.visit_expression(&mut branch.test));
                let consequent = self.spread_branch(&mut branch.consequent);
                self.spread_branch(&mut branch.alternate) || consequent
            }
            Expression::LogicalExpression(branch) => {
                let left = self.spread_branch(&mut branch.left);
                self.spread_branch(&mut branch.right)
                    || (branch.operator != LogicalOperator::And && left)
            }
            value => {
                let own = !crate::visit::is_unknown_spread(value)
                    || self.known_record_spread(value)
                    || (self.proven_copy(value)
                        && matches!(self.constant(value), Some(Constant::Record(_))));
                let rules = self.rules(value);
                self.reading_objects(own, |inline| inline.visit_expression(value));
                rules
            }
        }
    }

    fn operand(&self, expression: &Expression<'a>) -> Option<Constant> {
        self.values().operand(expression)
    }

    fn holds(&self, expression: &Expression<'a>) -> Option<bool> {
        self.values().holds(expression)
    }

    /// The side of a condition or of `&&`, `||` or `??` a constant or literal
    /// chooses, taken out of `expression`
    fn chosen(&mut self, expression: &mut Expression<'a>) -> Option<Expression<'a>> {
        use oxc_allocator::TakeIn;

        let allocator = self.ast_builder;
        match expression {
            Expression::ConditionalExpression(conditional) => {
                let holds = self.holds(&conditional.test)?;
                self.replaced.consume(&conditional.test);
                // Only scan the erased side; the selected side is visited normally.
                Some(if holds {
                    self.replaced.consume(&conditional.alternate);
                    conditional.consequent.take_in(allocator)
                } else {
                    self.replaced.consume(&conditional.consequent);
                    conditional.alternate.take_in(allocator)
                })
            }
            Expression::LogicalExpression(logical) => {
                let left = self.operand(&logical.left)?;
                let keep_left = match logical.operator {
                    oxc_syntax::operator::LogicalOperator::And => !self.holds(&logical.left)?,
                    oxc_syntax::operator::LogicalOperator::Or => self.holds(&logical.left)?,
                    oxc_syntax::operator::LogicalOperator::Coalesce => {
                        !matches!(left, Constant::Null | Constant::Undefined)
                    }
                };
                Some(if keep_left {
                    self.replaced.consume(&logical.right);
                    logical.left.take_in(allocator)
                } else {
                    self.replaced.consume(&logical.left);
                    logical.right.take_in(allocator)
                })
            }
            _ => None,
        }
    }

    fn literal(&self, constant: &Constant) -> Option<Expression<'a>> {
        constant_literal(self.ast_builder, constant, self.objects)
    }

    /// Read the argument of a spread an element of the package takes, as a
    /// JSX attribute or among the props of a `jsx()` call
    fn style_spread(&mut self, argument: &mut Expression<'a>) {
        while self.styles
            && self.objects
            && let Some(chosen) = self.chosen(crate::utils::unwrap_syntax_only_mut(argument))
        {
            *argument = chosen;
        }
        if self.styles
            && self.objects
            && match crate::utils::unwrap_syntax_only(argument) {
                Expression::ConditionalExpression(_) => true,
                // Read for the styles it may give, as `rest || styles` would
                // otherwise hand them to the element as props
                Expression::LogicalExpression(_) => self.names_rules(argument),
                _ => false,
            }
        {
            let offset = crate::utils::unwrap_syntax_only(argument).span().start;
            if self.spread_branch(argument) {
                self.rule_spreads.insert(offset);
            }
            return;
        }
        if self.proven_copy(argument)
            || (self.styles && self.objects && self.known_record_spread(argument))
            || !crate::visit::is_unknown_spread(argument)
        {
            self.visit_expression(argument);
        } else {
            self.reading_styles(false, |inline| {
                inline.reading_objects(false, |inline| {
                    inline.visit_expression(argument);
                });
            });
            if !crate::visit::is_unknown_spread(argument) {
                self.visit_expression(argument);
            }
        }
    }

    fn reading_objects<T>(&mut self, objects: bool, visit: impl FnOnce(&mut Self) -> T) -> T {
        let outer = std::mem::replace(&mut self.objects, objects);
        let result = visit(self);
        self.objects = outer;
        result
    }

    fn reading_styles<T>(&mut self, styles: bool, visit: impl FnOnce(&mut Self) -> T) -> T {
        let outer = self.styles;
        self.styles |= styles;
        let result = visit(self);
        self.styles = outer;
        result
    }

    /// `visit` reading a `css` prop when `css`
    fn reading_css<T>(&mut self, css: bool, visit: impl FnOnce(&mut Self) -> T) -> T {
        let outer = std::mem::replace(&mut self.px, css);
        let outer_position = std::mem::replace(
            &mut self.position,
            if css {
                InlinePosition::Rules
            } else {
                InlinePosition::Property
            },
        );
        let result = self.reading_styles(css, |inline| inline.reading_objects(css, visit));
        self.position = outer_position;
        self.px = outer;
        result
    }
}

/// `value` as the `px` length Emotion reads it as when it is a number
fn px_number<'a>(ast_builder: &AstBuilder<'a>, value: &mut Expression<'a>) {
    if let Some(number) = crate::utils::js_number_literal(value)
        && number != 0.0
    {
        *value = Expression::new_string_literal(
            SPAN,
            Str::from_in(format!("{number}px").as_str(), ast_builder.allocator()),
            None,
            ast_builder,
        );
    }
}

/// `property` holding a number as the `px` length `library` reads it as, and
/// an array as what `library` declares for it
fn px_value<'a>(
    ast_builder: &AstBuilder<'a>,
    property: &mut oxc_ast::ast::ObjectProperty<'a>,
    library: crate::library_arrays::Library,
) {
    if let Some(key) = property
        .key
        .static_name()
        .and_then(oxc_ast::StaticPropertyName::into_cow_str)
        && let Expression::ArrayExpression(array) = &property.value
        && let Some(value) = crate::library_arrays::library_array(library, &key, array)
    {
        property.value = match value {
            crate::library_arrays::ArrayValue::Declarations(value) => {
                Expression::new_string_literal(
                    SPAN,
                    Str::from_in(value.as_str(), ast_builder.allocator()),
                    None,
                    ast_builder,
                )
            }
            crate::library_arrays::ArrayValue::Nothing => {
                Expression::new_null_literal(SPAN, ast_builder)
            }
        };
    }
    if property
        .key
        .static_name()
        .and_then(oxc_ast::StaticPropertyName::into_cow_str)
        .is_some_and(|key| !crate::utils::keeps_bare_number(&key))
    {
        px_number(ast_builder, &mut property.value);
    }
}

/// The rules `rules` with their numbers as the `px` lengths `library` reads
/// them as, nested rules included
fn px_rules<'a>(
    ast_builder: &AstBuilder<'a>,
    rules: &mut Expression<'a>,
    library: crate::library_arrays::Library,
) {
    let mut pending = vec![rules];
    while let Some(rules) = pending.pop() {
        if let Expression::ArrayExpression(array) = rules {
            pending.extend(
                array
                    .elements
                    .iter_mut()
                    .filter_map(|element| element.as_expression_mut()),
            );
        } else if let Expression::ObjectExpression(object) = rules {
            for property in &mut object.properties {
                if let ObjectPropertyKind::ObjectProperty(property) = property
                    && property.key.static_name().is_none_or(|key| key != "vars")
                {
                    px_value(ast_builder, property, library);
                    if matches!(property.value, Expression::ObjectExpression(_)) {
                        pending.push(&mut property.value);
                    }
                }
            }
        }
    }
}

/// A record entry's key, computed only for `__proto__`, which written as is
/// would set the prototype rather than an own property
fn record_key<'a>(builder: &AstBuilder<'a>, key: &str) -> oxc_ast::ast::PropertyKey<'a> {
    let text = oxc_ast::ast::StringLiteral::boxed(
        SPAN,
        Str::from_in(key, builder.allocator()),
        None,
        builder,
    );
    if key == "__proto__" {
        oxc_ast::ast::PropertyKey::StringLiteral(text)
    } else {
        oxc_ast::ast::PropertyKey::StaticStringLiteral(text)
    }
}

/// `constant` written as a literal, objects and arrays too when `objects`
fn constant_literal<'a>(
    builder: &AstBuilder<'a>,
    constant: &Constant,
    objects: bool,
) -> Option<Expression<'a>> {
    match constant {
        Constant::String(value) => Some(Expression::new_string_literal(
            SPAN,
            Str::from_in(value.as_str(), builder.allocator()),
            None,
            builder,
        )),
        Constant::Number(value) if value.is_finite() => {
            Some(Expression::new_numeric_literal(SPAN, *value, None, builder))
        }
        Constant::Null => Some(Expression::new_null_literal(SPAN, builder)),
        Constant::Bool(value) => Some(Expression::new_boolean_literal(SPAN, *value, builder)),
        Constant::Record(entries) if objects => {
            let mut properties = oxc_allocator::Vec::with_capacity_in(entries.len(), builder);
            for (key, value) in entries.iter() {
                properties.push(ObjectPropertyKind::new_object_property(
                    SPAN,
                    record_key(builder, key),
                    constant_literal(builder, value, objects)?,
                    false,
                    builder,
                ));
            }
            Some(Expression::new_object_expression(SPAN, properties, builder))
        }
        Constant::Array(values) if objects => {
            let mut elements = oxc_allocator::Vec::with_capacity_in(values.len(), builder);
            for value in values.iter() {
                elements.push(constant_literal(builder, value, objects)?.into());
            }
            Some(Expression::new_array_expression(SPAN, elements, builder))
        }
        _ => None,
    }
}

impl<'a> VisitMut<'a> for Inline<'_, 'a> {
    fn visit_jsx_spread_attribute(&mut self, spread: &mut oxc_ast::ast::JSXSpreadAttribute<'a>) {
        self.style_spread(&mut spread.argument);
    }

    fn visit_object_property_kind(&mut self, property: &mut ObjectPropertyKind<'a>) {
        if let ObjectPropertyKind::SpreadProperty(spread) = property
            && !self.styles
            && let Expression::Identifier(identifier) =
                crate::utils::unwrap_syntax_only(&spread.argument)
            && binding_of(self.scoping, identifier)
                .is_some_and(|symbol| self.copy_symbols.contains(&symbol))
            && let Some(value @ Constant::Record(_)) = self.constant(&spread.argument)
            && let Some(literal) = constant_literal(self.ast_builder, &value, true)
        {
            self.replaced.consume(&spread.argument);
            spread.argument = literal;
        } else {
            walk_mut::walk_object_property_kind(self, property);
        }
    }
    fn visit_formal_parameters(&mut self, parameters: &mut oxc_ast::ast::FormalParameters<'a>) {
        let outer_px = std::mem::replace(&mut self.px, false);
        let outer_role = std::mem::replace(&mut self.numeric_role, NumericRole::Other);
        let outer_position = std::mem::replace(&mut self.position, InlinePosition::Property);
        walk_mut::walk_formal_parameters(self, parameters);
        self.position = outer_position;
        self.numeric_role = outer_role;
        self.px = outer_px;
    }

    fn visit_arrow_function_expression(
        &mut self,
        arrow: &mut oxc_ast::ast::ArrowFunctionExpression<'a>,
    ) {
        let outer = std::mem::replace(&mut self.numeric_role, NumericRole::Other);
        let outer_position = std::mem::replace(&mut self.position, InlinePosition::Rules);
        walk_mut::walk_arrow_function_expression(self, arrow);
        self.position = outer_position;
        self.numeric_role = outer;
    }

    fn visit_function(
        &mut self,
        function: &mut oxc_ast::ast::Function<'a>,
        flags: oxc_syntax::scope::ScopeFlags,
    ) {
        let outer = std::mem::replace(&mut self.numeric_role, NumericRole::Other);
        let outer_position = std::mem::replace(&mut self.position, InlinePosition::Rules);
        walk_mut::walk_function(self, function, flags);
        self.position = outer_position;
        self.numeric_role = outer;
    }

    fn visit_expression(&mut self, expression: &mut Expression<'a>) {
        if self.styles {
            if let Expression::Identifier(identifier) = &*expression
                && let Some(reference) = identifier.reference_id.get()
                && let Some(symbol) = self.scoping.get_reference(reference).symbol_id()
                && (self.invalid.contains(&symbol)
                    || self.local_ends.get(&symbol).is_some_and(|end| {
                        identifier.span.start < *end && !self.deferred.contains(&reference)
                    }))
            {
                self.rejected.insert(symbol);
            }
            if self.objects
                && let Expression::Identifier(identifier) = &*expression
                && let Some(reference) = identifier.reference_id.get()
                && let Some(symbol) = self.scoping.get_reference(reference).symbol_id()
                && self.local_ends.get(&symbol).is_some_and(|end| {
                    identifier.span.start >= *end || self.deferred.contains(&reference)
                })
                && self.initialization.allows(identifier)
                && let Some(shape) = self.shapes.get(&symbol)
            {
                let root = match self.aliases.get(&symbol) {
                    Some(alias) => Expression::new_identifier(
                        identifier.span,
                        self.ast_builder.allocator().alloc_str(alias),
                        self.ast_builder,
                    ),
                    None => expression.clone_in_with_semantic_ids(self.ast_builder.allocator()),
                };
                self.replaced.consume(expression);
                *expression = local_rule_shapes::expand(self.ast_builder, shape, &root);
                let outer = (self.px, self.px_library);
                if let Some(library) = self.marks.get(&(root.span().start, root.span().end)) {
                    self.px = true;
                    self.px_library = *library;
                }
                if self.px {
                    px_rules(self.ast_builder, expression, self.px_library);
                }
                self.visit_expression(expression);
                (self.px, self.px_library) = outer;
                return;
            }
            if let Some(constant) = self.constant(expression) {
                if let Constant::Failed(message) = constant {
                    self.css_failures.push(message);
                    return;
                }
                if let Some(literal) = self.literal(&constant) {
                    let span = expression.span();
                    let mark = self.marks.get(&(span.start, span.end)).copied();
                    self.replaced.consume(expression);
                    *expression = literal;
                    if mark.is_some() {
                        px_number(self.ast_builder, expression);
                    }
                    if (self.px || mark.is_some())
                        && (matches!(self.position, InlinePosition::Rules)
                            || matches!(expression, Expression::ObjectExpression(_)))
                    {
                        px_rules(
                            self.ast_builder,
                            expression,
                            mark.unwrap_or(self.px_library),
                        );
                    }
                    return;
                }
            }
            if let Some(chosen) = self.chosen(expression) {
                *expression = chosen;
                self.visit_expression(expression);
                return;
            }
        }
        let span = expression.span();
        let mark = self
            .marks
            .get(&(span.start, span.end))
            .copied()
            .filter(|_| self.styles);
        let outer_px = self.px;
        if matches!(
            expression,
            Expression::ArrowFunctionExpression(_) | Expression::FunctionExpression(_)
        ) {
            self.px |= self.pixel_callbacks.contains(&expression.address());
        }
        walk_mut::walk_expression(self, expression);
        self.px = outer_px;
        if let Some(library) = mark
            && matches!(expression, Expression::ObjectExpression(_))
        {
            px_rules(self.ast_builder, expression, library);
        }
    }

    fn visit_tagged_template_expression(
        &mut self,
        tagged: &mut oxc_ast::ast::TaggedTemplateExpression<'a>,
    ) {
        self.visit_expression(&mut tagged.tag);
        if self
            .css_props
            .calls_class_names(&self.class_names, &tagged.tag)
        {
            self.reading_css(true, |inline| {
                inline.visit_template_literal(&mut tagged.quasi);
            });
            return;
        }
        let styles = self.style.is_root(&tagged.tag);
        let css = self.style.is_css(&tagged.tag);
        if !css {
            self.reading_styles(styles, |inline| {
                inline.visit_template_literal(&mut tagged.quasi);
            });
            return;
        }
        self.reading_styles(styles, |inline| {
            let mut before = None::<String>;
            for index in 0..tagged.quasi.expressions.len() {
                let (prior, rest) = tagged.quasi.expressions.split_at_mut(index);
                let expression = &mut rest[0];
                let value = inline.constant(expression);
                let candidate =
                    matches!(
                        crate::utils::unwrap_syntax_only(expression),
                        Expression::ObjectExpression(_)
                    ) || matches!(value, Some(Constant::Object(_) | Constant::Record(_)));
                if candidate && before.is_none() {
                    let mut text = String::new();
                    for (quasi, expression) in tagged.quasi.quasis.iter().zip(prior) {
                        text.push_str(&quasi.value.raw);
                        if let Some(value) =
                            crate::utils::get_string_by_literal_expression(expression)
                        {
                            text.push_str(&value);
                        }
                    }
                    before = Some(text);
                }
                if let Some(before) = &mut before {
                    before.push_str(&tagged.quasi.quasis[index].value.raw);
                }
                let objects = candidate
                    && before.as_ref().is_some_and(|before| {
                        matches!(
                            crate::css_utils::interpolation_place(
                                before,
                                &tagged.quasi.quasis[index + 1..]
                            ),
                            crate::css_utils::Place::Statement
                        )
                    });
                inline.reading_objects(objects, |inline| inline.visit_expression(expression));
                if objects
                    && value.is_some()
                    && let Some(name) = crate::utils::binding_root(expression)
                {
                    inline.unknown.names.insert(name.to_string());
                }
                if let Some(before) = &mut before
                    && let Some(text) = crate::utils::get_string_by_literal_expression(expression)
                {
                    before.push_str(&text);
                }
            }
        });
    }

    fn visit_member_expression(&mut self, member: &mut oxc_ast::ast::MemberExpression<'a>) {
        self.reading_objects(false, |inline| {
            walk_mut::walk_member_expression(inline, member);
        });
    }

    fn visit_jsx_element(&mut self, element: &mut oxc_ast::ast::JSXElement<'a>) {
        let calls = self.css_props.class_names_calls(element);
        let taken = calls.len();
        self.class_names.extend(calls);
        walk_mut::walk_jsx_element(self, element);
        self.class_names.truncate(self.class_names.len() - taken);
    }

    fn visit_call_expression(&mut self, call: &mut oxc_ast::ast::CallExpression<'a>) {
        // Calls consume application inputs; only explicit style APIs read rules.
        let outer_px = std::mem::replace(&mut self.px, false);
        let outer_role = std::mem::replace(&mut self.numeric_role, NumericRole::Other);
        let outer_position = std::mem::replace(&mut self.position, InlinePosition::Property);
        self.reading_objects(false, |inline| inline.visit_expression(&mut call.callee));
        if self
            .css_props
            .calls_class_names(&self.class_names, &call.callee)
        {
            self.reading_css(true, |inline| {
                for argument in &mut call.arguments {
                    inline.visit_argument(argument);
                }
            });
            self.px = outer_px;
            self.numeric_role = outer_role;
            self.position = outer_position;
            return;
        }
        let objects = self.style.reads(&call.callee);
        let styles = self.style.is_root(&call.callee);
        let css = self
            .css_props
            .property(call, |identifier| self.style.has(identifier));
        let component = self
            .css_props
            .builds_component(call, |identifier| self.style.has(identifier));
        self.position = if objects {
            InlinePosition::Rules
        } else {
            InlinePosition::Property
        };
        self.reading_styles(styles, |inline| {
            inline.reading_objects(objects, |inline| {
                for (index, argument) in call.arguments.iter_mut().enumerate() {
                    if (css.is_some() || component)
                        && index == 1
                        && let Some(Expression::ObjectExpression(props)) = argument
                            .as_expression_mut()
                            .map(crate::utils::unwrap_syntax_only_mut)
                    {
                        inline.element_props(props, css, component);
                    } else {
                        inline.visit_argument(argument);
                    }
                }
            });
        });
        self.px = outer_px;
        self.numeric_role = outer_role;
        self.position = outer_position;
    }

    fn visit_new_expression(&mut self, call: &mut oxc_ast::ast::NewExpression<'a>) {
        let outer = std::mem::replace(&mut self.numeric_role, NumericRole::Other);
        let outer_position = std::mem::replace(&mut self.position, InlinePosition::Property);
        self.reading_css(false, |inline| walk_mut::walk_new_expression(inline, call));
        self.position = outer_position;
        self.numeric_role = outer;
    }

    fn visit_jsx_opening_element(&mut self, element: &mut oxc_ast::ast::JSXOpeningElement<'a>) {
        let styled = self.style.is_component(&element.name);
        let element_name = &element.name;
        for attribute in &mut element.attributes {
            if self
                .css_props
                .attribute(element_name, attribute, |identifier| {
                    self.style.has(identifier)
                })
            {
                let outer = self.numeric_role;
                self.numeric_role = NumericRole::ElementCssProp;
                self.reading_css(true, |inline| inline.visit_jsx_attribute_item(attribute));
                self.numeric_role = outer;
                continue;
            }
            let objects = styled && component_style_object_attribute(attribute);
            if objects {
                self.choose_attribute(attribute);
            }
            self.reading_styles(objects, |inline| {
                inline
                    .reading_objects(objects, |inline| inline.visit_jsx_attribute_item(attribute));
            });
        }
    }

    fn visit_object_property(&mut self, property: &mut oxc_ast::ast::ObjectProperty<'a>) {
        let span = property.value.span();
        let mark = self.marks.get(&(span.start, span.end)).copied();
        let px = self.styles && (self.px || mark.is_some());
        let library = mark.unwrap_or(self.px_library);
        let outer = self.px;
        if property.key.static_name().is_some_and(|key| key == "vars") {
            self.px = false;
        }
        let outer_position = std::mem::replace(&mut self.position, InlinePosition::Property);
        walk_mut::walk_object_property(self, property);
        self.position = outer_position;
        self.px = outer;
        if property.shorthand && !matches!(property.value, Expression::Identifier(_)) {
            property.shorthand = false;
        }
        if px && property.key.static_name().is_none_or(|key| key != "vars") {
            px_value(self.ast_builder, property, library);
            if self.numeric_role == NumericRole::ElementCssProp
                && self.px
                && property
                    .key
                    .static_name()
                    .and_then(oxc_ast::StaticPropertyName::into_cow_str)
                    .is_some_and(|key| !crate::utils::keeps_bare_number(&key))
                && !matches!(
                    property.value,
                    Expression::ObjectExpression(_)
                        | Expression::ArrayExpression(_)
                        | Expression::ArrowFunctionExpression(_)
                        | Expression::FunctionExpression(_)
                )
                && written_out(&property.value).is_none()
            {
                use oxc_allocator::TakeIn;
                let value = property.value.take_in(self.ast_builder);
                property.value = local_rule_shapes::number_length(self.ast_builder, value);
            }
        }
    }
}

#[cfg(test)]
mod choices_tests;
#[cfg(test)]
mod exact_edge_tests;
#[cfg(test)]
mod exact_math_tests;
#[cfg(test)]
mod exact_tests;
#[cfg(test)]
mod numeric_semantics_tests;
#[cfg(test)]
#[path = "imported_constants_package_boundary_tests.rs"]
mod package_boundary_tests;
#[cfg(test)]
mod scope_tests;
#[cfg(test)]
mod stylex_scope_tests;

#[cfg(test)]
mod order_tests {
    use super::*;

    #[test]
    fn nested_change_uses_lowest_object_key_when_multiple_children_are_changed() {
        // Given object keys differ from change names and alpha holds a nested array.
        let alpha = Rc::new(Change {
            name: "zeta".into(),
            site: ChangeSite::Here(3),
            handed: false,
        });
        let beta = Rc::new(Change {
            name: "beta".into(),
            site: ChangeSite::Here(4),
            handed: false,
        });
        let object = Constant::Object(Rc::new(FxHashMap::from_iter([
            ("beta".into(), Constant::Changed(beta)),
            (
                "alpha".into(),
                Constant::Array(Rc::new(vec![
                    Constant::Null,
                    Constant::Changed(alpha.clone()),
                ])),
            ),
            ("aaa".into(), Constant::Null),
        ])));
        // When selecting the namespace's retained nested change.
        let selected = object.change();
        // Then the lowest key holding a change wins, not the change name or hash order.
        assert!(selected.is_some_and(|selected| Rc::ptr_eq(&selected, &alpha)));
    }

    #[test]
    fn nested_change_is_absent_when_object_children_are_unchanged() {
        // Given an object whose descendants hold no mutation.
        let object = Constant::Object(Rc::new(FxHashMap::from_iter([
            ("alpha".into(), Constant::Null),
            ("beta".into(), Constant::Array(Rc::new(vec![]))),
        ])));
        // When selecting a retained change.
        let selected = object.change();
        // Then there is no diagnostic origin to select.
        assert!(selected.is_none());
    }
}

#[cfg(test)]
mod tdz_tests;
