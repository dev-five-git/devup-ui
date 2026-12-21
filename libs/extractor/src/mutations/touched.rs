//! The names whose references may change, or hand on, what they hold, told
//! from the syntax alone: a name left out has no [`super::Use`], so the
//! semantic analysis the uses need is skipped for it.
//!
//! Each reference is read as [`super::Context::classify`] reads it, but where
//! that needs the binding a name reads, this tells the name may be touched;
//! a style API counts only when its name is imported once and declared
//! nowhere else.

use oxc_ast::AstKind;
use oxc_ast::ast::{
    BindingIdentifier, Expression, IdentifierReference, JSXAttributeName, Program, Statement,
};
use oxc_ast_visit::{Visit, walk};
use oxc_span::{GetSpan, Span};
use oxc_syntax::operator::UnaryOperator;
use rustc_hash::{FxHashMap, FxHashSet};

use super::style_root;
use crate::imported_constants::jsx_root_identifier;

/// What a reference may do with what its name holds
enum Verdict<'a> {
    /// Nothing
    Untouched,
    /// Nothing when one of these style APIs is the one the module imports
    InStyle(Vec<&'a str>),
    /// Anything
    Touched,
}

/// The names in `program` a reference of which may change or hand on what
/// the name holds; `style` tells the names of the style APIs
pub(crate) fn touched(program: &Program<'_>, style: &dyn Fn(&str) -> bool) -> FxHashSet<String> {
    let mut references = References {
        style,
        ancestors: Vec::new(),
        declared: FxHashMap::default(),
        touched: FxHashSet::default(),
        in_style: Vec::new(),
    };
    references.visit_program(program);
    let imported: FxHashSet<&str> = program
        .body
        .iter()
        .filter_map(|statement| match statement {
            Statement::ImportDeclaration(import) => import.specifiers.as_ref(),
            _ => None,
        })
        .flatten()
        .map(|specifier| specifier.local().name.as_str())
        .collect();
    let References {
        declared,
        mut touched,
        in_style,
        ..
    } = references;
    let only_import = |name: &&str| imported.contains(name) && declared.get(name) == Some(&1);
    for (name, styles) in in_style {
        if !styles.iter().any(only_import) {
            touched.insert(name);
        }
    }
    touched.into_iter().map(str::to_string).collect()
}

struct References<'a, 's> {
    style: &'s dyn Fn(&str) -> bool,
    /// The nodes around the one visited, innermost last
    ancestors: Vec<AstKind<'a>>,
    /// How many times each name is declared
    declared: FxHashMap<&'a str, usize>,
    touched: FxHashSet<&'a str>,
    /// Names read only by the style APIs among these, when they are imported
    in_style: Vec<(&'a str, Vec<&'a str>)>,
}

impl<'a> Visit<'a> for References<'a, '_> {
    fn enter_node(&mut self, kind: AstKind<'a>) {
        self.ancestors.push(kind);
    }

    fn leave_node(&mut self, _: AstKind<'a>) {
        self.ancestors.pop();
    }

    fn visit_binding_identifier(&mut self, identifier: &BindingIdentifier<'a>) {
        *self
            .declared
            .entry(self.alloc(identifier).name.as_str())
            .or_default() += 1;
    }

    fn visit_identifier_reference(&mut self, identifier: &IdentifierReference<'a>) {
        let name = self.alloc(identifier).name.as_str();
        match self.verdict(identifier.span) {
            Verdict::Untouched => {}
            Verdict::InStyle(styles) => self.in_style.push((name, styles)),
            Verdict::Touched => {
                self.touched.insert(name);
            }
        }
        walk::walk_identifier_reference(self, identifier);
    }
}

impl<'a> References<'a, '_> {
    /// The parent of the ancestor at `at`
    fn parent(&self, at: usize) -> Option<AstKind<'a>> {
        at.checked_sub(1).map(|parent| self.ancestors[parent])
    }

    /// What the reference spanning `span`, below every ancestor, may do
    fn verdict(&self, mut span: Span) -> Verdict<'a> {
        let mut depth = 0;
        let found = (0..self.ancestors.len()).rev().find_map(|at| {
            let found = match self.ancestors[at] {
                AstKind::StaticMemberExpression(member) if member.object.span() == span => {
                    depth += 1;
                    None
                }
                AstKind::ComputedMemberExpression(member) if member.object.span() == span => {
                    depth += 1;
                    None
                }
                AstKind::ConditionalExpression(conditional) if conditional.test.span() == span => {
                    Some(Verdict::Untouched)
                }
                AstKind::SequenceExpression(sequence)
                    if sequence.expressions.last().map(GetSpan::span) != Some(span) =>
                {
                    Some(Verdict::Untouched)
                }
                AstKind::ParenthesizedExpression(_)
                | AstKind::TSAsExpression(_)
                | AstKind::TSSatisfiesExpression(_)
                | AstKind::TSNonNullExpression(_)
                | AstKind::TSTypeAssertion(_)
                | AstKind::ChainExpression(_)
                | AstKind::ConditionalExpression(_)
                | AstKind::LogicalExpression(_)
                | AstKind::SequenceExpression(_)
                | AstKind::AwaitExpression(_) => None,
                kind => Some(self.use_in(kind, at, span, depth)),
            };
            span = self.ancestors[at].span();
            found
        });
        found.unwrap_or(Verdict::Touched)
    }

    /// What a reference `depth` members deep in `kind`, the ancestor at `at`,
    /// may do, as [`super::Context::use_in`] reads it
    fn use_in(&self, kind: AstKind<'a>, at: usize, span: Span, depth: usize) -> Verdict<'a> {
        let changes = || {
            if depth == 0 {
                Verdict::Untouched
            } else {
                Verdict::Touched
            }
        };
        match kind {
            AstKind::AssignmentExpression(assignment) if assignment.left.span() == span => {
                changes()
            }
            AstKind::AssignmentTargetWithDefault(target) if target.binding.span() == span => {
                changes()
            }
            AstKind::ForInStatement(statement) if statement.left.span() == span => changes(),
            AstKind::ForOfStatement(statement) if statement.left.span() == span => changes(),
            AstKind::UpdateExpression(_)
            | AstKind::ArrayAssignmentTarget(_)
            | AstKind::ObjectAssignmentTarget(_)
            | AstKind::AssignmentTargetRest(_)
            | AstKind::AssignmentTargetPropertyProperty(_) => changes(),
            AstKind::UnaryExpression(unary) if unary.operator == UnaryOperator::Delete => changes(),
            AstKind::CallExpression(call) if call.callee.span() == span => changes(),
            // A global function may change its argument, an imported style API
            // only reads it
            AstKind::CallExpression(call) => match self.style_root(&call.callee) {
                Some(name) => Verdict::InStyle(vec![name]),
                None => Verdict::Touched,
            },
            AstKind::ObjectProperty(property) if property.value.span() != span => {
                Verdict::Untouched
            }
            AstKind::JSXExpressionContainer(_) => match self.parent(at) {
                Some(AstKind::JSXAttribute(attribute)) if matches!(&attribute.name, JSXAttributeName::Identifier(name) if name.name == "ref") => {
                    self.in_style(at)
                }
                _ => Verdict::Untouched,
            },
            AstKind::ForOfStatement(_)
            | AstKind::SpreadElement(_)
            | AstKind::ObjectProperty(_)
            | AstKind::ArrayExpression(_)
            | AstKind::VariableDeclarator(_)
            | AstKind::AssignmentExpression(_)
            | AstKind::AssignmentTargetWithDefault(_)
            | AstKind::AssignmentPattern(_)
            | AstKind::FormalParameter(_)
            | AstKind::NewExpression(_)
            | AstKind::ReturnStatement(_)
            | AstKind::YieldExpression(_)
            | AstKind::ExportDefaultDeclaration(_)
            | AstKind::TaggedTemplateExpression(_)
            | AstKind::ArrowFunctionExpression(_) => self.in_style(at),
            AstKind::TemplateLiteral(_)
                if matches!(self.parent(at), Some(AstKind::TaggedTemplateExpression(_))) =>
            {
                self.in_style(at)
            }
            _ => Verdict::Untouched,
        }
    }

    /// The style APIs that read the code at `at` or around it
    fn in_style(&self, at: usize) -> Verdict<'a> {
        let styles = self.style_roots(at);
        Verdict::InStyle(styles)
    }

    /// The names of the style APIs that read the code at `at` or around it
    fn style_roots(&self, at: usize) -> Vec<&'a str> {
        self.ancestors[..=at]
            .iter()
            .filter_map(|kind| match kind {
                AstKind::CallExpression(call) => self.style_root(&call.callee),
                AstKind::TaggedTemplateExpression(tagged) => self.style_root(&tagged.tag),
                AstKind::JSXOpeningElement(element) => jsx_root_identifier(&element.name)
                    .map(|identifier| identifier.name.as_str())
                    .filter(|name| (self.style)(name)),
                _ => None,
            })
            .collect()
    }

    /// The name of the style API `callee` calls, when its name is one
    fn style_root(&self, callee: &'a Expression<'a>) -> Option<&'a str> {
        style_root(callee)
            .map(|identifier| identifier.name.as_str())
            .filter(|name| (self.style)(name))
    }
}
