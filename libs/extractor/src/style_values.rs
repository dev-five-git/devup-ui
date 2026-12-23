//! What the file binds a style API call to, such as
//! `const fadeIn = keyframes({ ... })`: the build gives it a name, so styles
//! reading the binding read that name

mod absence;
use std::rc::Rc;

use oxc_allocator::{CloneIn, FromIn, GetAllocator};
use oxc_ast::ast::{Argument, BindingPattern, Expression, Str, TemplateLiteral};
use oxc_ast::builder::AstBuilder;
use oxc_ast_visit::{VisitMut, walk_mut};
use oxc_semantic::Scoping;
use oxc_span::SPAN;
use oxc_syntax::symbol::SymbolId;
use rustc_hash::{FxHashMap, FxHashSet};

use crate::ExtractStyleValue;

#[path = "style_values_styled.rs"]
mod styled;

/// The name a style API call gives
#[derive(Clone)]
pub enum StyleValue {
    /// A class `css()` gives: in CSS text it is a mixin, composed rather than
    /// written as text, so it is read only outside CSS text. The styles behind
    /// it, when the build knows them, let a later style composed with it
    /// replace its declarations.
    Class(String, Option<Vec<ExtractStyleValue>>),
    /// A name `keyframes()` gives
    Keyframes(String),
    /// The selector of a styled component other styles select, read in CSS
    /// text and rule keys alike
    Component(String),
}

#[derive(Default)]
pub struct StyleValues<'a> {
    scoping: Option<Rc<Scoping>>,
    values: FxHashMap<SymbolId, StyleValue>,
    members: FxHashMap<SymbolId, FxHashMap<String, StyleValue>>,
    /// Known imported styles, including top-level constant aliases, by binding
    imported: FxHashMap<String, Vec<ExtractStyleValue>>,
    /// The `const`s the file binds to a string, which a `className` reads as
    /// the classes they hold
    texts: FxHashMap<SymbolId, String>,
    rules: FxHashMap<SymbolId, Expression<'a>>,
    calls: FxHashMap<u32, Expression<'a>>,
    absent_references: FxHashSet<oxc_span::Span>,
}

impl<'a> StyleValues<'a> {
    /// The values of the bindings `scoping`, which the other readers of the
    /// program share, tells
    pub fn new(scoping: Rc<Scoping>) -> Self {
        Self {
            scoping: Some(scoping),
            values: FxHashMap::default(),
            members: FxHashMap::default(),
            imported: FxHashMap::default(),
            texts: FxHashMap::default(),
            rules: FxHashMap::default(),
            calls: FxHashMap::default(),
            absent_references: FxHashSet::default(),
        }
    }

    pub const fn has_scoping(&self) -> bool {
        self.scoping.is_some()
    }

    pub fn import(&mut self, imported: FxHashMap<String, Vec<ExtractStyleValue>>) {
        self.imported = imported;
    }

    /// The `const` `id` binds, whose value no code changes
    pub fn constant(&self, id: &BindingPattern<'_>) -> Option<SymbolId> {
        let symbol = id.get_binding_identifier()?.symbol_id.get()?;
        self.scoping
            .as_ref()?
            .symbol_flags(symbol)
            .is_const_variable()
            .then_some(symbol)
    }

    /// The name the import `symbol` binds
    pub fn import_name(&self, symbol: SymbolId) -> Option<&str> {
        let scoping = self.scoping.as_ref()?;
        scoping
            .symbol_flags(symbol)
            .is_import()
            .then(|| scoping.symbol_name(symbol))
    }

    /// The top-level binding `name` names
    pub fn root_symbol(&self, name: &str) -> Option<SymbolId> {
        self.scoping.as_ref()?.get_root_binding(name.into())
    }

    /// Whether `symbol` is declared below the top level of the module, where
    /// the constants styles read are not
    pub fn is_local(&self, symbol: SymbolId) -> bool {
        self.scoping
            .as_ref()
            .is_some_and(|scoping| scoping.symbol_scope_id(symbol) != scoping.root_scope_id())
    }

    /// Whether code reads `symbol`
    pub fn is_read(&self, symbol: SymbolId) -> bool {
        self.scoping
            .as_ref()
            .is_some_and(|scoping| !scoping.get_resolved_reference_ids(symbol).is_empty())
    }

    /// Whether every read of `symbol` is one of `references`
    pub fn read_only_by(
        &self,
        symbol: SymbolId,
        references: &FxHashSet<oxc_syntax::reference::ReferenceId>,
    ) -> bool {
        self.scoping.as_ref().is_some_and(|scoping| {
            scoping
                .get_resolved_reference_ids(symbol)
                .iter()
                .all(|reference| references.contains(reference))
        })
    }

    pub fn insert(&mut self, symbol: SymbolId, value: StyleValue) {
        self.values.insert(symbol, value);
    }

    /// The selector of a member of an imported namespace, keyed by its binding.
    pub fn insert_member(&mut self, symbol: SymbolId, member: &str, selector: String) {
        self.members
            .entry(symbol)
            .or_default()
            .insert(member.to_string(), StyleValue::Component(selector));
    }

    /// The binding at the root of a JSX element's name.
    pub fn jsx_symbol(&self, name: &oxc_ast::ast::JSXElementName<'_>) -> Option<SymbolId> {
        match name {
            oxc_ast::ast::JSXElementName::IdentifierReference(reference) => {
                self.reference_symbol(reference)
            }
            oxc_ast::ast::JSXElementName::MemberExpression(member) => match &member.object {
                oxc_ast::ast::JSXMemberExpressionObject::IdentifierReference(reference) => {
                    self.reference_symbol(reference)
                }
                _ => None,
            },
            _ => None,
        }
    }

    pub fn remove(&mut self, symbol: SymbolId) {
        self.values.remove(&symbol);
    }

    /// The binding `expression` reads, when it reads one
    pub fn symbol(&self, expression: &Expression<'_>) -> Option<SymbolId> {
        let Expression::Identifier(identifier) = expression else {
            return None;
        };
        self.scoping
            .as_ref()?
            .get_reference(identifier.reference_id.get()?)
            .symbol_id()
    }

    /// The binding the JSX element name `identifier` reads
    pub fn reference_symbol(
        &self,
        identifier: &oxc_ast::ast::IdentifierReference<'_>,
    ) -> Option<SymbolId> {
        self.scoping
            .as_ref()?
            .get_reference(identifier.reference_id.get()?)
            .symbol_id()
    }

    /// The styles behind the `css()` class `expression` reads
    pub fn styles(&self, expression: &Expression<'_>) -> Option<&[ExtractStyleValue]> {
        let Expression::Identifier(identifier) = expression else {
            return None;
        };
        let symbol = self
            .scoping
            .as_ref()?
            .get_reference(identifier.reference_id.get()?)
            .symbol_id()?;
        let scoping = self.scoping.as_ref()?;
        match self.values.get(&symbol) {
            Some(StyleValue::Class(_, Some(styles))) => Some(styles),
            Some(_) => None,
            None => {
                let flags = scoping.symbol_flags(symbol);
                (flags.is_import()
                    || (flags.is_const_variable()
                        && scoping.symbol_scope_id(symbol) == scoping.root_scope_id()))
                .then(|| self.imported.get(scoping.symbol_name(symbol)))
                .flatten()
                .map(Vec::as_slice)
            }
        }
    }

    pub fn insert_text(&mut self, symbol: SymbolId, text: String) {
        self.texts.insert(symbol, text);
    }

    /// `expression`, a `className`, reading the strings the constants hold
    pub fn read_in_class(&self, ast: &AstBuilder<'a>, expression: &mut Expression<'a>) {
        if let Some(scoping) = self.scoping.as_ref().filter(|_| !self.texts.is_empty()) {
            ClassReads {
                ast,
                scoping,
                texts: &self.texts,
            }
            .visit_expression(expression);
        }
    }

    /// `expression` reading what the bindings recorded hold
    pub fn read_in(&self, ast: &AstBuilder<'a>, expression: &mut Expression<'a>) {
        self.read_in_order(ast, expression);
        crate::const_fold::fold(ast, expression);
    }

    /// `expression` reading what the bindings recorded hold, written as
    /// written otherwise, as a `styleOrder` is reported
    pub fn read_in_order(&self, ast: &AstBuilder<'a>, expression: &mut Expression<'a>) {
        if let Some(mut reads) = self.reads(ast, false) {
            reads.visit_expression(expression);
        }
    }

    /// `expression` as class names, which read a class in a template literal
    /// too: there it is a string to join, not CSS text
    pub fn read_in_class_names(&self, ast: &AstBuilder<'a>, expression: &mut Expression<'a>) {
        if let Some(mut reads) = self.reads(ast, true) {
            reads.visit_expression(expression);
        }
    }

    /// The CSS text `template` reading what the bindings recorded hold
    pub fn read_in_text(&self, ast: &AstBuilder<'a>, template: &mut TemplateLiteral<'a>) {
        if let Some(mut reads) = self.reads(ast, false) {
            reads.visit_template_literal(template);
        }
        self.fold_text(ast, template);
    }

    /// Fold the interpolations of the CSS text `template`, writing those that
    /// give no text as part of it
    pub(crate) fn fold_text(&self, ast: &AstBuilder<'a>, template: &mut TemplateLiteral<'a>) {
        crate::const_fold::fold_text(ast, template, |identifier| {
            self.scoping.as_ref().is_some_and(|scoping| {
                identifier
                    .reference_id
                    .get()
                    .is_some_and(|reference| scoping.get_reference(reference).symbol_id().is_none())
            })
        });
    }

    /// Retain the static source, not the generated class text, for nested reuse.
    pub fn record_rules(
        &mut self,
        ast: &AstBuilder<'a>,
        offset: u32,
        arguments: &[oxc_ast::ast::Argument<'a>],
    ) {
        let mut arguments = oxc_allocator::Vec::from_iter_in(
            arguments
                .iter()
                .map(|argument| argument.clone_in_with_semantic_ids(ast.allocator())),
            ast,
        );
        for argument in &mut arguments {
            let expression = match argument {
                Argument::SpreadElement(spread) => &mut spread.argument,
                argument => argument.to_expression_mut(),
            };
            if let Some(mut reads) = self.reads(ast, false) {
                reads.source = true;
                reads.visit_expression(expression);
            }
        }
        let rules = if crate::utils::reads_directly(&arguments) {
            arguments
                .first()
                .map(|argument| match argument {
                    Argument::SpreadElement(spread) => &spread.argument,
                    argument => argument.to_expression(),
                })
                .map(|rule| rule.clone_in_with_semantic_ids(ast.allocator()))
        } else {
            crate::utils::style_arguments(ast, &arguments)
                .filter(|parts| parts.classes.is_empty())
                .map(|parts| parts.rules)
        };
        if let Some(rules) = rules {
            self.calls.insert(offset, rules);
        }
    }

    pub fn bind_rules(&mut self, ast: &AstBuilder<'a>, symbol: SymbolId, value: &Expression<'a>) {
        let rules = match crate::utils::unwrap_syntax_only(value) {
            Expression::StringLiteral(text) => self.calls.get(&text.span.start),
            Expression::Identifier(identifier) => {
                let source = identifier.reference_id.get().and_then(|reference| {
                    self.scoping.as_ref()?.get_reference(reference).symbol_id()
                });
                if let Some(value) = source.and_then(|source| self.values.get(&source)).cloned() {
                    self.values.insert(symbol, value);
                }
                source.and_then(|source| self.rules.get(&source))
            }
            _ => None,
        };
        if let Some(rules) = rules {
            self.rules
                .insert(symbol, rules.clone_in_with_semantic_ids(ast.allocator()));
        }
    }

    /// `program` with each `name.getName()` on a `keyframes()` binding read as
    /// the name it gives, as styled-components' keyframes object returns it
    pub fn read_names(&self, ast: &AstBuilder<'a>, program: &mut oxc_ast::ast::Program<'a>) {
        let Some(scoping) = self.scoping.as_ref() else {
            return;
        };
        if self
            .values
            .values()
            .any(|value| matches!(value, StyleValue::Keyframes(_)))
        {
            Names {
                ast,
                scoping,
                values: &self.values,
            }
            .visit_program(program);
        }
    }

    fn reads<'s>(&'s self, ast: &'s AstBuilder<'a>, in_rules: bool) -> Option<Reads<'s, 'a>> {
        let scoping = self.scoping.as_ref()?;
        (!self.values.is_empty() || !self.members.is_empty() || !self.calls.is_empty()).then_some(
            Reads {
                ast,
                scoping,
                values: &self.values,
                members: &self.members,
                in_key: false,
                context: if in_rules {
                    ReadContext::Rules
                } else {
                    ReadContext::Value
                },
                rules: &self.rules,
                calls: &self.calls,
                source: false,
                nested_rules: !in_rules,
            },
        )
    }
}

/// The references that only render what they name, as the tag of a JSX
/// element given no `css`
pub fn rendered(
    program: &oxc_ast::ast::Program<'_>,
) -> FxHashSet<oxc_syntax::reference::ReferenceId> {
    #[derive(Default)]
    struct Rendered(FxHashSet<oxc_syntax::reference::ReferenceId>);
    impl<'a> oxc_ast_visit::Visit<'a> for Rendered {
        fn visit_jsx_element(&mut self, it: &oxc_ast::ast::JSXElement<'a>) {
            let css = it.opening_element.attributes.iter().any(|item| {
                matches!(item, oxc_ast::ast::JSXAttributeItem::Attribute(attribute)
                    if matches!(&attribute.name, oxc_ast::ast::JSXAttributeName::Identifier(name) if name.name == "css"))
            });
            if !css {
                for name in std::iter::once(&it.opening_element.name)
                    .chain(it.closing_element.as_ref().map(|closing| &closing.name))
                {
                    if let oxc_ast::ast::JSXElementName::IdentifierReference(id) = name
                        && let Some(reference) = id.reference_id.get()
                    {
                        self.0.insert(reference);
                    }
                }
            }
            oxc_ast_visit::walk::walk_jsx_element(self, it);
        }
    }
    let mut rendered = Rendered::default();
    oxc_ast_visit::Visit::visit_program(&mut rendered, program);
    rendered.0
}

/// The bindings styles read as selectors: interpolated in CSS text where a
/// value cannot stand, or as the computed key of a rule object
pub fn selected(program: &oxc_ast::ast::Program<'_>, values: &StyleValues) -> FxHashSet<SymbolId> {
    let mut symbols = FxHashSet::default();
    selectors(program, &mut |expression| {
        symbols.extend(values.symbol(expression));
    });
    symbols
}

/// Visit the expressions styles read as selectors: interpolated in CSS text
/// where a value cannot stand, or as the computed key of a rule object
pub fn selectors<'a>(program: &oxc_ast::ast::Program<'a>, found: &mut dyn FnMut(&Expression<'a>)) {
    oxc_ast_visit::Visit::visit_program(&mut Selected { found }, program);
}

struct Selected<'s, 'a> {
    found: &'s mut dyn FnMut(&Expression<'a>),
}

impl<'a> oxc_ast_visit::Visit<'a> for Selected<'_, 'a> {
    fn visit_tagged_template_expression(
        &mut self,
        it: &oxc_ast::ast::TaggedTemplateExpression<'a>,
    ) {
        let quasi = &it.quasi;
        let mut text = String::new();
        for (index, expression) in quasi.expressions.iter().enumerate() {
            text.push_str(quasi.quasis[index].value.raw.as_str());
            if matches!(
                crate::css_utils::interpolation_place(&text, &quasi.quasis[index + 1..]),
                crate::css_utils::Place::Other
            ) {
                (self.found)(expression);
            }
        }
        oxc_ast_visit::walk::walk_tagged_template_expression(self, it);
    }

    fn visit_object_property(&mut self, it: &oxc_ast::ast::ObjectProperty<'a>) {
        if it.key.is_computed()
            && let Some(key) = it.key.as_expression()
        {
            (self.found)(key);
            if let Expression::TemplateLiteral(template) = crate::utils::unwrap_syntax_only(key) {
                for expression in &template.expressions {
                    (self.found)(expression);
                }
            }
        }
        oxc_ast_visit::walk::walk_object_property(self, it);
    }
}

struct Names<'s, 'a> {
    ast: &'s AstBuilder<'a>,
    scoping: &'s Scoping,
    values: &'s FxHashMap<SymbolId, StyleValue>,
}

impl<'a> Names<'_, 'a> {
    fn visit_program(&self, program: &mut oxc_ast::ast::Program<'a>) {
        crate::utils::rewrite_program(program, &mut |it| {
            if let Expression::CallExpression(call) = it
                && call.arguments.is_empty()
                && let Expression::StaticMemberExpression(member) = &call.callee
                && member.property.name == "getName"
                && let Expression::Identifier(identifier) = &member.object
                && let Some(StyleValue::Keyframes(name)) = identifier
                    .reference_id
                    .get()
                    .and_then(|reference| self.scoping.get_reference(reference).symbol_id())
                    .and_then(|symbol| self.values.get(&symbol))
            {
                *it = Expression::new_string_literal(
                    SPAN,
                    Str::from_in(name.as_str(), self.ast.allocator()),
                    None,
                    self.ast,
                );
                return true;
            }
            false
        });
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum ReadContext {
    Value,
    CssText,
    Rules,
    RuleRecord,
}

struct Reads<'s, 'a> {
    ast: &'s AstBuilder<'a>,
    scoping: &'s Scoping,
    values: &'s FxHashMap<SymbolId, StyleValue>,
    members: &'s FxHashMap<SymbolId, FxHashMap<String, StyleValue>>,
    /// Inside the key of a rule, which a component is read in as its selector
    in_key: bool,
    context: ReadContext,
    rules: &'s FxHashMap<SymbolId, Expression<'a>>,
    calls: &'s FxHashMap<u32, Expression<'a>>,
    source: bool,
    nested_rules: bool,
}

/// A namespace member whose property name is written as an exact string.
pub fn component_member<'e, 'a>(
    expression: &'e Expression<'a>,
) -> Option<(&'e Expression<'a>, &'e str)> {
    match crate::utils::unwrap_syntax_only(expression) {
        Expression::StaticMemberExpression(member) => {
            Some((&member.object, member.property.name.as_str()))
        }
        Expression::ComputedMemberExpression(member) => {
            match crate::utils::unwrap_syntax_only(&member.expression) {
                Expression::StringLiteral(property) => {
                    Some((&member.object, property.value.as_str()?))
                }
                _ => None,
            }
        }
        _ => None,
    }
}

impl Reads<'_, '_> {
    fn value(&self, expression: &Expression<'_>) -> Option<&StyleValue> {
        let (identifier, member) = match crate::utils::unwrap_syntax_only(expression) {
            Expression::Identifier(identifier) => (identifier, None),
            expression => {
                let (object, member) = component_member(expression)?;
                match crate::utils::unwrap_syntax_only(object) {
                    Expression::Identifier(identifier) => (identifier, Some(member)),
                    _ => return None,
                }
            }
        };
        let symbol = self
            .scoping
            .get_reference(identifier.reference_id.get()?)
            .symbol_id()?;
        match member {
            Some(member) => self.members.get(&symbol)?.get(member),
            None => self.values.get(&symbol),
        }
    }
}

impl<'a> VisitMut<'a> for Reads<'_, 'a> {
    fn visit_property_key(&mut self, it: &mut oxc_ast::ast::PropertyKey<'a>) {
        // A component standing for the whole key selects it within the rule
        if let Some(expression) = it.as_expression()
            && let Some(StyleValue::Component(selector)) = self.value(expression)
        {
            *it = oxc_ast::ast::PropertyKey::StringLiteral(oxc_ast::ast::StringLiteral::boxed(
                SPAN,
                Str::from_in(format!("& {selector}").as_str(), self.ast.allocator()),
                None,
                self.ast,
            ));
            return;
        }
        let outer = std::mem::replace(&mut self.in_key, true);
        walk_mut::walk_property_key(self, it);
        self.in_key = outer;
    }

    fn visit_expression(&mut self, it: &mut Expression<'a>) {
        if self.source
            && let Expression::Identifier(identifier) = it
            && let Some(rules) = identifier
                .reference_id
                .get()
                .and_then(|reference| self.scoping.get_reference(reference).symbol_id())
                .and_then(|symbol| self.rules.get(&symbol))
        {
            *it = rules.clone_in_with_semantic_ids(self.ast.allocator());
            return;
        }
        if self.source
            && let Expression::StringLiteral(text) = it
            && let Some(rules) = self.calls.get(&text.span.start)
        {
            *it = rules.clone_in_with_semantic_ids(self.ast.allocator());
            return;
        }
        if let Some(value) = self.value(it) {
            let value = match value {
                StyleValue::Class(..) if self.context == ReadContext::CssText => return,
                // Elsewhere it is the component itself
                StyleValue::Component(_)
                    if self.context != ReadContext::CssText && !self.in_key =>
                {
                    return;
                }
                StyleValue::Class(value, _)
                | StyleValue::Keyframes(value)
                | StyleValue::Component(value) => value,
            };
            *it = Expression::new_string_literal(
                SPAN,
                Str::from_in(value.as_str(), self.ast.allocator()),
                None,
                self.ast,
            );
            return;
        }
        walk_mut::walk_expression(self, it);
    }

    fn visit_template_literal(&mut self, it: &mut TemplateLiteral<'a>) {
        let context = match self.context {
            ReadContext::Value | ReadContext::CssText => ReadContext::CssText,
            ReadContext::Rules | ReadContext::RuleRecord => ReadContext::Rules,
        };
        let outer = std::mem::replace(&mut self.context, context);
        walk_mut::walk_template_literal(self, it);
        self.context = outer;
    }

    /// A rule object holds strings, not CSS text: a template in its keys or
    /// values reads a class as the text it is
    fn visit_object_expression(&mut self, it: &mut oxc_ast::ast::ObjectExpression<'a>) {
        let context = match self.context {
            ReadContext::RuleRecord => ReadContext::RuleRecord,
            ReadContext::Value | ReadContext::CssText | ReadContext::Rules => ReadContext::Rules,
        };
        let outer = (
            std::mem::replace(&mut self.context, context),
            std::mem::replace(&mut self.source, false),
        );
        walk_mut::walk_object_expression(self, it);
        (self.context, self.source) = outer;
    }

    fn visit_object_property(&mut self, it: &mut oxc_ast::ast::ObjectProperty<'a>) {
        self.visit_property_key(&mut it.key);
        let key = crate::utils::get_str_by_property_key(&it.key);
        let nested = self.nested_rules
            && (self.context == ReadContext::RuleRecord
                || key.as_deref().is_some_and(|key| {
                    crate::extractor::extract_style_from_expression::is_nested_selector_key(key)
                        || key.starts_with(['_', '@'])
                        || key == "selectors"
                }));
        if !nested {
            self.visit_expression(&mut it.value);
            return;
        }
        if let Expression::Identifier(identifier) = &it.value
            && let Some(symbol) = identifier
                .reference_id
                .get()
                .and_then(|reference| self.scoping.get_reference(reference).symbol_id())
            && matches!(self.values.get(&symbol), Some(StyleValue::Class(..)))
            && !self.rules.contains_key(&symbol)
        {
            return;
        }
        let outer = std::mem::replace(&mut self.source, true);
        let context = std::mem::replace(
            &mut self.context,
            if key.as_deref().is_some_and(|key| {
                key == "selectors"
                    || key == "@layer"
                    || crate::extractor::extract_style_from_expression::at_rule_record_kind(key)
                        .is_some()
            }) {
                ReadContext::RuleRecord
            } else {
                ReadContext::Rules
            },
        );
        self.visit_expression(&mut it.value);
        self.context = context;
        self.source = outer;
    }
}

struct ClassReads<'s, 'a> {
    ast: &'s AstBuilder<'a>,
    scoping: &'s Scoping,
    texts: &'s FxHashMap<SymbolId, String>,
}

impl<'a> VisitMut<'a> for ClassReads<'_, 'a> {
    fn visit_expression(&mut self, it: &mut Expression<'a>) {
        crate::utils::rewrite_expression(it, &mut |it| {
            if let Expression::Identifier(identifier) = it
                && let Some(text) = identifier
                    .reference_id
                    .get()
                    .and_then(|reference| self.scoping.get_reference(reference).symbol_id())
                    .and_then(|symbol| self.texts.get(&symbol))
            {
                *it = Expression::new_string_literal(
                    SPAN,
                    Str::from_in(text.as_str(), self.ast.allocator()),
                    None,
                    self.ast,
                );
                return true;
            }
            false
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use oxc_allocator::Allocator;
    use oxc_ast::ast::{ObjectPropertyKind, Statement};
    use oxc_parser::Parser;
    use oxc_span::SourceType;
    use rstest::rstest;
    use std::rc::Rc;

    #[rstest]
    #[case("UI.Child")]
    #[case("UI['Child']")]
    fn namespace_selectors_when_nested_source_is_recovered_keep_both_rules(
        #[case] member: &str,
    ) -> Result<(), Box<dyn std::error::Error>> {
        // Given
        let allocator = Allocator::default();
        let ast = AstBuilder::new_fresh(&allocator);
        let source = format!(
            "import * as UI from './base'; const mixin = {{ color: 'red' }}; ({{ _hover: mixin, [{member}]: {{ color: 'blue' }} }});"
        );
        let parsed = Parser::new(&allocator, &source, SourceType::tsx()).parse();
        assert_eq!(parsed.diagnostics.len(), 0);
        let scoping = Rc::new(
            oxc_semantic::SemanticBuilder::new()
                .build(&parsed.program)
                .semantic
                .into_scoping(),
        );
        let namespace = scoping
            .get_root_binding("UI".into())
            .ok_or("missing namespace")?;
        let mixin = scoping
            .get_root_binding("mixin".into())
            .ok_or("missing mixin")?;
        let Statement::VariableDeclaration(declaration) = &parsed.program.body[1] else {
            panic!("expected mixin declaration");
        };
        let rules = declaration.declarations[0]
            .init
            .as_ref()
            .ok_or("missing rules")?;
        let Statement::ExpressionStatement(statement) = &parsed.program.body[2] else {
            panic!("expected rules expression");
        };
        let mut expression = statement.expression.clone_in_with_semantic_ids(&allocator);
        let mut values = StyleValues::new(scoping);
        values.insert_member(namespace, "Child", ".child".to_string());
        values.insert(mixin, StyleValue::Class("generated".to_string(), None));
        values
            .rules
            .insert(mixin, rules.clone_in_with_semantic_ids(&allocator));
        // When
        values.read_in(&ast, &mut expression);
        // Then
        let Expression::ObjectExpression(object) = crate::utils::unwrap_syntax_only(&expression)
        else {
            panic!("expected rule object");
        };
        let ObjectPropertyKind::ObjectProperty(hover) = &object.properties[0] else {
            panic!("expected hover rule");
        };
        let Expression::ObjectExpression(recovered) = &hover.value else {
            panic!("expected recovered source, not generated class text");
        };
        let ObjectPropertyKind::ObjectProperty(color) = &recovered.properties[0] else {
            panic!("expected recovered declaration");
        };
        let Expression::StringLiteral(red) = &color.value else {
            panic!("expected literal color");
        };
        assert_eq!(red.value, "red");
        let ObjectPropertyKind::ObjectProperty(selected) = &object.properties[1] else {
            panic!("expected component selector");
        };
        assert_eq!(
            crate::utils::get_str_by_property_key(&selected.key).as_deref(),
            Some("& .child")
        );
        Ok(())
    }
}
