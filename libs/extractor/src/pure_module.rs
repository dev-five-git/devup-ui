//! Whether evaluating a module can be skipped without anyone noticing: it
//! imports nothing and its top level only declares bindings from values that
//! build nothing but themselves

use oxc_ast::ast::{
    ArrayExpressionElement, Declaration, ExportDefaultDeclarationKind, Expression,
    ObjectPropertyKind, Program, Statement, VariableDeclaration,
};
use rustc_hash::FxHashSet;

/// Whether `program` only declares: no import, no call, no code that runs
/// beyond creating its values
pub(crate) fn is_pure(program: &Program<'_>) -> bool {
    let mut declared = FxHashSet::default();
    program
        .body
        .iter()
        .all(|statement| statement_is_pure(statement, &mut declared))
}

fn statement_is_pure<'a>(statement: &Statement<'a>, declared: &mut FxHashSet<&'a str>) -> bool {
    match statement {
        Statement::VariableDeclaration(declaration) => variables_are_pure(declaration, declared),
        Statement::ExportDeclaration(export) => declaration_is_pure(&export.declaration, declared),
        Statement::ExportDefaultDeclaration(export) => match &export.declaration {
            ExportDefaultDeclarationKind::FunctionDeclaration(_)
            | ExportDefaultDeclarationKind::TSInterfaceDeclaration(_) => true,
            ExportDefaultDeclarationKind::ClassDeclaration(_) => false,
            kind => kind
                .as_expression()
                .is_some_and(|expression| expression_is_pure(expression, declared)),
        },
        Statement::ExportNamedDeclaration(_)
        | Statement::FunctionDeclaration(_)
        | Statement::TSTypeAliasDeclaration(_)
        | Statement::TSInterfaceDeclaration(_)
        | Statement::EmptyStatement(_) => true,
        _ => false,
    }
}

fn declaration_is_pure<'a>(
    declaration: &Declaration<'a>,
    declared: &mut FxHashSet<&'a str>,
) -> bool {
    match declaration {
        Declaration::VariableDeclaration(declaration) => variables_are_pure(declaration, declared),
        Declaration::FunctionDeclaration(_)
        | Declaration::TSTypeAliasDeclaration(_)
        | Declaration::TSInterfaceDeclaration(_) => true,
        _ => false,
    }
}

/// Each binding read is one declared before, so reading it cannot throw
fn variables_are_pure<'a>(
    declaration: &VariableDeclaration<'a>,
    declared: &mut FxHashSet<&'a str>,
) -> bool {
    declaration.declarations.iter().all(|declarator| {
        let pure = declarator
            .init
            .as_ref()
            .is_none_or(|init| expression_is_pure(init, declared));
        let name = declarator.id.get_identifier_name();
        if let Some(name) = name.filter(|_| pure) {
            declared.insert(name.as_str());
        }
        pure && name.is_some()
    })
}

fn expression_is_pure(expression: &Expression<'_>, declared: &FxHashSet<&str>) -> bool {
    match expression.without_parentheses() {
        Expression::BooleanLiteral(_)
        | Expression::NullLiteral(_)
        | Expression::NumericLiteral(_)
        | Expression::BigIntLiteral(_)
        | Expression::StringLiteral(_)
        | Expression::ArrowFunctionExpression(_)
        | Expression::FunctionExpression(_) => true,
        Expression::Identifier(identifier) => {
            identifier.name == "undefined" || declared.contains(identifier.name.as_str())
        }
        Expression::TemplateLiteral(template) => template.expressions.is_empty(),
        Expression::UnaryExpression(unary) => {
            unary.operator.is_arithmetic()
                && matches!(unary.argument, Expression::NumericLiteral(_))
        }
        Expression::ArrayExpression(array) => array.elements.iter().all(|element| match element {
            ArrayExpressionElement::SpreadElement(_) => false,
            ArrayExpressionElement::Elision(_) => true,
            element => element
                .as_expression()
                .is_some_and(|element| expression_is_pure(element, declared)),
        }),
        Expression::ObjectExpression(object) => {
            object.properties.iter().all(|property| match property {
                ObjectPropertyKind::SpreadProperty(_) => false,
                // A computed key runs code to name the property; a method's
                // function is a value like a function expression's
                property => {
                    property
                        .key()
                        .is_some_and(|key| key.as_expression().is_none())
                        && property
                            .as_property()
                            .is_none_or(|property| expression_is_pure(&property.value, declared))
                }
            })
        }
        Expression::TSAsExpression(expression) => {
            expression_is_pure(&expression.expression, declared)
        }
        Expression::TSSatisfiesExpression(expression) => {
            expression_is_pure(&expression.expression, declared)
        }
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use oxc_allocator::Allocator;
    use oxc_parser::Parser;
    use oxc_span::SourceType;
    use rstest::rstest;

    use super::is_pure;

    #[rstest]
    #[case::constants(
        "export const a = 'x', b = 1, c = -2, d = true, e = null, f = 1n;",
        true
    )]
    #[case::objects_and_arrays(
        "const base = 4;\nexport const space = { s: base, 'm': [8, , 12], 1: `t` } as const satisfies object;",
        true
    )]
    #[case::functions(
        "export function f() { g(); }\nexport const h = () => g();\nexport default function () {}\nlet later;\nvar x = undefined;",
        true
    )]
    #[case::types_and_lists(
        "type T = string;\ninterface I {}\nexport interface J {}\nexport type U = T;\nconst a = 1;\nexport { a, a as b };\n;",
        true
    )]
    #[case::default_value("export default { a: 1 };", true)]
    #[case::default_interface("export default interface I {}", true)]
    #[case::import("import './side';\nexport const a = 1;", false)]
    #[case::export_from("export { a } from './t';", false)]
    #[case::call("export const a = make();", false)]
    #[case::statement("console.log(1);", false)]
    #[case::class("export class A { static { run(); } }", false)]
    #[case::default_class("export default class {}", false)]
    #[case::default_call("export default make();", false)]
    #[case::enum_("export enum E { A }", false)]
    #[case::unknown_global("export const a = window;", false)]
    #[case::before_declared("export const a = b;\nconst b = 1;", false)]
    #[case::destructured("export const { a } = { a: 1 };", false)]
    #[case::template_expression("const a = 1;\nexport const b = `${a}`;", false)]
    #[case::unary("export const a = -b;", false)]
    #[case::not_arithmetic("export const a = typeof 1;", false)]
    #[case::array_spread("export const a = [...b];", false)]
    #[case::object_spread("export const a = { ...b };", false)]
    #[case::methods("export const a = { m() { g(); }, get n() { return g(); } };", true)]
    #[case::computed_key("export const a = { [k()]: 1 };", false)]
    #[case::computed_method_key("export const a = { [k()]() {} };", false)]
    #[case::getter_call("export const a = { b: c() };", false)]
    #[case::member("export const a = b.c;", false)]
    fn only_a_module_that_declares_is_pure(#[case] source: &str, #[case] pure: bool) {
        // Given a module's code.
        let allocator = Allocator::default();
        let program = Parser::new(&allocator, source, SourceType::ts())
            .parse()
            .program;
        // Then it is pure only where evaluating it runs nothing.
        assert_eq!(is_pure(&program), pure);
    }
}
