pub(crate) mod captured_render;
mod compatibility;
mod component_selector_extension;
mod component_selector_markers;
mod css_prop_captures;
mod css_prop_execution;
mod css_prop_markers;
mod css_prop_slot_edges;
mod css_prop_slot_members;
mod css_prop_slot_wrapped_keys;
mod css_prop_slots;
mod emotion_target_extension;
mod emotion_with_component;
mod emotion_with_component_selector;
mod execution;
mod finite_array_length;
mod finite_literal_keys;
mod finite_lookup;
mod finite_selection;
mod forward_ref_captures;
mod lowering;
pub(crate) mod namespace_module_execution;
mod scalar_lookup;
mod styled_component_base;

use crate::{ExtractOption, extract, utils::readable_code};
use css::{class_map::reset_class_map, file_map::reset_file_map};
use oxc_allocator::Allocator;
use oxc_ast::ast::{
    ArrowFunctionExpression, BindingPattern, BlockStatement, CallExpression, Expression,
    ImportDeclarationSpecifier, ObjectPropertyKind, Program, Statement, VariableDeclarator,
};
use oxc_ast_visit::{
    Visit,
    walk::{
        walk_arrow_function_expression, walk_block_statement, walk_call_expression,
        walk_variable_declarator,
    },
};
use oxc_parser::Parser;
use oxc_span::SourceType;
use oxc_syntax::reference::ReferenceId;
use rstest::rstest;
use serial_test::serial;

const IMPORT: &str = "import { styled, Box } from '@devup-ui/react';\n";

fn parse<'a>(arena: &'a Allocator, filename: &str, code: &'a str) -> Program<'a> {
    let source_type = match SourceType::from_path(filename) {
        Ok(source_type) => source_type,
        Err(error) => panic!("{filename}: {error}"),
    };
    let parsed = Parser::new(arena, code, source_type).parse();
    assert!(
        !crate::parsing::goal_policy::has_diagnostics(&parsed),
        "{filename}\n{code}\n{:?}",
        parsed.diagnostics
    );
    assert!(!parsed.fatal_error, "{filename}\n{code}");
    parsed.program
}

fn compile(filename: &str, source: &str, single_css: bool) -> String {
    let arena = Allocator::default();
    parse(&arena, filename, source);
    reset_class_map();
    reset_file_map();
    match extract(
        filename,
        source,
        ExtractOption {
            single_css,
            import_main_css: false,
            ..ExtractOption::default()
        },
    ) {
        Ok(output) => output.code,
        Err(error) => panic!("{filename}\n{source}\n{error}"),
    }
}

#[derive(Debug, PartialEq, Eq)]
enum Target {
    Tag(String),
    Component(String),
    Member(String),
}

#[derive(Debug)]
struct Render {
    helper: String,
    reference: Option<ReferenceId>,
    target: Target,
    props: Vec<(String, String)>,
}

#[derive(Default)]
struct Renders(Vec<Render>, Vec<Target>);

impl Renders {
    fn pattern(&mut self, pattern: &BindingPattern<'_>) {
        let pattern = match pattern {
            BindingPattern::ObjectPattern(pattern) => pattern,
            _ => return,
        };
        let keys: Vec<_> = pattern
            .properties
            .iter()
            .filter_map(|property| property.key.static_name())
            .collect();
        if keys.iter().any(|key| key == "style") && keys.iter().any(|key| key == "className") {
            assert_eq!(
                keys.iter()
                    .map(|key| key
                        .as_str()
                        .unwrap_or_else(|| panic!("expected UTF-8 render key")))
                    .collect::<Vec<_>>(),
                ["style", "className", "as", "forwardedAs"]
            );
            let targets: Vec<_> = pattern
                .properties
                .iter()
                .filter_map(|property| match &property.value {
                    BindingPattern::AssignmentPattern(value) => Some(&value.right),
                    _ => None,
                })
                .collect();
            if targets.is_empty() {
                return;
            }
            assert_eq!(targets.len(), 1);
            self.1.push(match targets[0] {
                Expression::StringLiteral(tag) => Target::Tag(
                    tag.value
                        .as_str()
                        .unwrap_or_else(|| panic!("expected UTF-8 tag"))
                        .to_string(),
                ),
                Expression::Identifier(component) => Target::Component(component.name.to_string()),
                expression => Target::Member(readable_code(expression)),
            });
            assert_eq!(
                pattern
                    .rest
                    .as_ref()
                    .and_then(|rest| rest.argument.get_binding_identifier())
                    .map(|id| id.name.as_str()),
                Some("rest")
            );
        }
    }
}

impl<'a> Visit<'a> for Renders {
    fn visit_arrow_function_expression(&mut self, arrow: &ArrowFunctionExpression<'a>) {
        let depth = self.1.len();
        for parameter in &arrow.params.items {
            self.pattern(&parameter.pattern);
        }
        walk_arrow_function_expression(self, arrow);
        self.1.truncate(depth);
    }

    fn visit_block_statement(&mut self, block: &BlockStatement<'a>) {
        let depth = self.1.len();
        walk_block_statement(self, block);
        self.1.truncate(depth);
    }

    fn visit_variable_declarator(&mut self, declarator: &VariableDeclarator<'a>) {
        self.pattern(&declarator.id);
        walk_variable_declarator(self, declarator);
    }

    fn visit_call_expression(&mut self, call: &CallExpression<'a>) {
        walk_call_expression(self, call);
        let (target, props) = match call.arguments.as_slice() {
            [target, props] => (target, props),
            _ => return,
        };
        let object = match props.as_expression() {
            Some(Expression::ObjectExpression(object)) => object,
            _ => return,
        };
        let props: Vec<_> = object
            .properties
            .iter()
            .map(|property| match property {
                ObjectPropertyKind::SpreadProperty(spread) => {
                    ("...".into(), readable_code(&spread.argument))
                }
                property => {
                    let Some(property) = property.as_property() else {
                        panic!("expected no method prop")
                    };
                    (
                        property.key.static_name().map_or_else(String::new, |name| {
                            name.into_cow_str()
                                .unwrap_or_else(|| panic!("expected UTF-8 prop"))
                                .into_owned()
                        }),
                        readable_code(&property.value),
                    )
                }
            })
            .collect();
        if !props.iter().any(|(key, _)| key == "...")
            || !props.iter().any(|(key, _)| key == "className")
            || !props.iter().any(|(key, _)| key == "style")
        {
            return;
        }
        assert!(
            matches!(target.as_expression(), Some(Expression::Identifier(identifier)) if identifier.name == "DevupAs")
        );
        let target = match &self.1[self.1.len() - 1] {
            Target::Tag(name) => Target::Tag(name.clone()),
            Target::Component(name) => Target::Component(name.clone()),
            Target::Member(name) => Target::Member(name.clone()),
        };
        let (helper, reference) = match &call.callee {
            Expression::Identifier(helper) => (helper.name.to_string(), helper.reference_id.get()),
            other => panic!("unexpected render helper: {other:?}"),
        };
        self.0.push(Render {
            helper,
            reference,
            target,
            props,
        });
    }
}

fn renders(program: &Program<'_>) -> Vec<Render> {
    let mut calls = Renders::default();
    calls.visit_program(program);
    calls.0
}

fn jsx_imports(program: &Program<'_>) -> Vec<String> {
    program
        .body
        .iter()
        .flat_map(|statement| match statement {
            Statement::ImportDeclaration(import) if import.source.value == "react/jsx-runtime" => {
                import
                    .specifiers
                    .iter()
                    .flatten()
                    .filter_map(|specifier| match specifier {
                        ImportDeclarationSpecifier::ImportSpecifier(named)
                            if named.imported.to_string() == "jsx"
                                && !import.import_kind.is_type()
                                && !named.import_kind.is_type() =>
                        {
                            Some(named.local.name.to_string())
                        }
                        _ => None,
                    })
                    .collect::<Vec<_>>()
            }
            _ => vec![],
        })
        .collect()
}
