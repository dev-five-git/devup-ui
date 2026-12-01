//! `__devupStyled(__devupForwardRef(({ style, className, as: DevupAs = "tag",
//! forwardedAs, ...rest }, __devupRef) => <DevupAs ... />))`, the wrapper a
//! styled component rendering a tag with classes the build computed compiles
//! to, written as one call of the component the package exports for it:
//! `__devupStyledComponent("tag", "classes")`. Both render the same element
//! with the same props; the classes are still written by the build.
//!
//! A wrapper extending a component, `as: DevupAs = Base.__devupBase || Base`,
//! passes a function giving it instead: `__devupStyledComponent(() => Base,
//! "classes")`. The component calls it only when a render has no `as`, as the
//! wrapper read `Base` only then, so `Base` may still be declared later or
//! come from a module importing this one.

use oxc_allocator::{CloneIn, FromIn, GetAllocator, Vec};
use oxc_ast::{
    ast::{
        Argument, ArrayExpressionElement, BinaryOperator, BindingPattern, BindingProperty,
        CallExpression, Expression, FormalParameter, FormalParameterKind, FormalParameterRest,
        FormalParameters, IdentifierReference, JSXAttributeItem, JSXAttributeName,
        JSXAttributeValue, JSXElement, JSXElementName, LogicalOperator, ObjectPattern, Program,
        PropertyKey, Statement, Str, TSTypeAnnotation, TSTypeParameterDeclaration,
    },
    builder::AstBuilder,
};
use oxc_ast_visit::{Visit, VisitMut, walk_mut};
use oxc_span::SPAN;

use super::{
    omit::{Filter, filter},
    unwrapped,
};
use crate::extractor::extract_style_from_styled::{BASE, FORWARD_REF, STYLED_MARK};

/// The subpath of the package exporting the component
pub(crate) const STYLED_COMPONENT_SUBPATH: &str = "styled-component";

/// What the component is exported as
pub(crate) const STYLED_COMPONENT: &str = "__devupStyledComponent";

/// The props the exported component leaves out when it is told none
const OMITTED: &[&str] = &["theme"];

/// The names the wrapper's render function binds, which the component it
/// renders by default must not read to be read outside it
const BOUND: &[&str] = &[
    "style",
    "className",
    "DevupAs",
    "forwardedAs",
    "rest",
    "__devupRef",
];

/// What a wrapper renders when a render has no `as`
enum Default<'s, 'a> {
    /// The tag of this name
    Tag(String),
    /// The component this expression gives, read at render time
    Base(&'s Expression<'a>),
}

/// What a wrapper the exported component renders alike passes it
struct Parts<'s, 'a> {
    tag: Default<'s, 'a>,
    classes: String,
    omitted: std::vec::Vec<String>,
}

/// Write each wrapper the component `helper` renders alike as a call of it,
/// leaving out the bindings only the wrappers read
pub(super) fn share<'a>(ast: &AstBuilder<'a>, program: &mut Program<'a>, helper: &str) {
    let mut calls = Calls {
        ast,
        helper,
        written: false,
    };
    calls.visit_program(program);
    if calls.written {
        prune(program);
    }
}

struct Calls<'s, 'a> {
    ast: &'s AstBuilder<'a>,
    helper: &'s str,
    written: bool,
}

impl<'a> VisitMut<'a> for Calls<'_, 'a> {
    fn visit_expression(&mut self, it: &mut Expression<'a>) {
        walk_mut::walk_expression(self, it);
        if let Expression::CallExpression(call) = it
            && let Some(parts) = wrapper(call)
        {
            *it = call_of(self.ast, self.helper, parts);
            self.written = true;
        }
    }
}

/// `helper(tag, classes)`, or `helper(() => base, classes)`, and the props
/// it leaves out when they are not the ones it leaves out by default
fn call_of<'a>(ast: &AstBuilder<'a>, helper: &str, parts: Parts<'_, 'a>) -> Expression<'a> {
    let text = |value: &str| {
        Expression::new_string_literal(SPAN, Str::from_in(value, ast.allocator()), None, ast)
    };
    let tag = match parts.tag {
        Default::Tag(tag) => text(&tag),
        Default::Base(base) => thunk(ast, base.clone_in_with_semantic_ids(ast.allocator())),
    };
    let mut arguments = Vec::from_array_in(
        [Argument::from(tag), Argument::from(text(&parts.classes))],
        ast,
    );
    if parts.omitted != OMITTED {
        arguments.push(Argument::from(Expression::new_array_expression(
            SPAN,
            Vec::from_iter_in(
                parts
                    .omitted
                    .iter()
                    .map(|name| ArrayExpressionElement::from(text(name))),
                ast,
            ),
            ast,
        )));
    }
    Expression::new_call_expression(
        SPAN,
        Expression::new_identifier(SPAN, Str::from_in(helper, ast.allocator()), ast),
        None::<oxc_allocator::Box<oxc_ast::ast::TSTypeParameterInstantiation<'a>>>,
        arguments,
        false,
        ast,
    )
}

/// `() => value`
fn thunk<'a>(ast: &AstBuilder<'a>, value: Expression<'a>) -> Expression<'a> {
    Expression::new_arrow_function_expression(
        SPAN,
        false,
        None::<oxc_allocator::Box<TSTypeParameterDeclaration<'a>>>,
        FormalParameters::boxed(
            SPAN,
            FormalParameterKind::ArrowFormalParameters,
            Vec::new_in(ast),
            None::<oxc_allocator::Box<FormalParameterRest<'a>>>,
            ast,
        ),
        None::<oxc_allocator::Box<TSTypeAnnotation<'a>>>,
        value.into(),
        ast,
    )
}

/// Whether `expression` reads the name `name`
fn named(expression: &Expression<'_>, name: &str) -> bool {
    matches!(unwrapped(expression), Expression::Identifier(id) if id.name == name)
}

/// The only argument of `call` when it is a plain call of `name`
fn sole_argument<'s, 'a>(call: &'s CallExpression<'a>, name: &str) -> Option<&'s Expression<'a>> {
    match call.arguments.as_slice() {
        [argument] if !call.optional && named(&call.callee, name) => argument.as_expression(),
        _ => None,
    }
}

/// What the exported component takes to render as `call` does, when `call`
/// is the wrapper it renders alike
fn wrapper<'s, 'a>(call: &'s CallExpression<'a>) -> Option<Parts<'s, 'a>> {
    let Expression::CallExpression(forward) = unwrapped(sole_argument(call, STYLED_MARK)?) else {
        return None;
    };
    let Expression::ArrowFunctionExpression(arrow) =
        unwrapped(sole_argument(forward, FORWARD_REF)?)
    else {
        return None;
    };
    let [props, reference] = arrow.params.items.as_slice() else {
        return None;
    };
    if arrow.r#async || arrow.params.rest.is_some() || !plain(reference, "__devupRef") {
        return None;
    }
    let tag = tag(props)?;
    let Expression::JSXElement(element) = unwrapped(arrow.get_expression()?) else {
        return None;
    };
    let (omitted, classes) = rendered(element)?;
    Some(Parts {
        tag,
        classes,
        omitted,
    })
}

/// Whether `parameter` binds `name` and nothing else
fn plain(parameter: &FormalParameter<'_>, name: &str) -> bool {
    parameter.initializer.is_none()
        && matches!(&parameter.pattern, BindingPattern::BindingIdentifier(id) if id.name == name)
}

/// What `{ style, className, as: DevupAs = default, forwardedAs, ...rest }`
/// renders by default: a tag, or a component read at render time
fn tag<'s, 'a>(parameter: &'s FormalParameter<'a>) -> Option<Default<'s, 'a>> {
    let BindingPattern::ObjectPattern(pattern) = &parameter.pattern else {
        return None;
    };
    let [style, class_name, rendered, forwarded_as] = pattern.properties.as_slice() else {
        return None;
    };
    if parameter.initializer.is_some()
        || !rest(pattern)
        || !shorthand(style, "style")
        || !shorthand(class_name, "className")
        || !shorthand(forwarded_as, "forwardedAs")
    {
        return None;
    }
    let BindingPattern::AssignmentPattern(default) = &rendered.value else {
        return None;
    };
    (key(rendered, "as")
        && matches!(&default.left, BindingPattern::BindingIdentifier(id) if id.name == "DevupAs"))
    .then(|| default_of(&default.right))
    .flatten()
}

/// What the default `value` of `as` renders: a tag's name, or the component
/// `base.__devupBase || base` or `((c) => c.__devupBase || c)(base)` reads,
/// when `base` reads no name the render function binds
fn default_of<'s, 'a>(value: &'s Expression<'a>) -> Option<Default<'s, 'a>> {
    let base = match value {
        Expression::StringLiteral(tag) => {
            return tag.value.as_str().map(|tag| Default::Tag(tag.to_string()));
        }
        Expression::CallExpression(call) => read_once(call)?,
        value => base_or_self(value, |base| matches!(base, Expression::Identifier(_)))?,
    };
    (!reads_bound(base)).then_some(Default::Base(base))
}

/// `base` when `value` is `base.__devupBase || base` and `accepts(base)`
fn base_or_self<'s, 'a>(
    value: &'s Expression<'a>,
    accepts: impl Fn(&Expression<'a>) -> bool,
) -> Option<&'s Expression<'a>> {
    let Expression::LogicalExpression(either) = unwrapped(value) else {
        return None;
    };
    let Expression::StaticMemberExpression(member) = &either.left else {
        return None;
    };
    (either.operator == LogicalOperator::Or
        && !member.optional
        && member.property.name == BASE
        && matches!(&either.right, Expression::Identifier(base) if named(&member.object, &base.name))
        && accepts(&either.right))
    .then_some(&either.right)
}

/// `base` when `call` is `((c) => c.__devupBase || c)(base)`
fn read_once<'s, 'a>(call: &'s CallExpression<'a>) -> Option<&'s Expression<'a>> {
    let Expression::ArrowFunctionExpression(read) = unwrapped(&call.callee) else {
        return None;
    };
    let ([parameter], [argument]) = (read.params.items.as_slice(), call.arguments.as_slice())
    else {
        return None;
    };
    (!call.optional
        && !read.r#async
        && read.params.rest.is_none()
        && plain(parameter, "c")
        && read
            .get_expression()
            .and_then(|body| base_or_self(body, |base| named(base, "c")))
            .is_some())
    .then(|| argument.as_expression())
    .flatten()
}

/// Whether `base` reads a name the wrapper's render function binds
fn reads_bound(base: &Expression<'_>) -> bool {
    struct Reads(bool);
    impl<'a> Visit<'a> for Reads {
        fn visit_identifier_reference(&mut self, identifier: &IdentifierReference<'a>) {
            self.0 |= BOUND.contains(&identifier.name.as_str());
        }
    }
    let mut reads = Reads(false);
    reads.visit_expression(base);
    reads.0
}

/// Whether `pattern` binds the props it leaves to `rest`
fn rest(pattern: &ObjectPattern<'_>) -> bool {
    pattern.rest.as_ref().is_some_and(
        |rest| matches!(&rest.argument, BindingPattern::BindingIdentifier(id) if id.name == "rest"),
    )
}

/// Whether `property` reads the key `name`
fn key(property: &BindingProperty<'_>, name: &str) -> bool {
    matches!(&property.key, PropertyKey::StaticIdentifier(id) if id.name == name)
}

/// Whether `property` binds the prop `name` to its own name
fn shorthand(property: &BindingProperty<'_>, name: &str) -> bool {
    key(property, name)
        && matches!(&property.value, BindingPattern::BindingIdentifier(id) if id.name == name)
}

/// The props `<DevupAs {...filtered(rest)} ref={__devupRef} as={forwardedAs}
/// className={...} style={style} />` leaves out, and the classes it writes
/// before `className`
fn rendered(element: &JSXElement<'_>) -> Option<(std::vec::Vec<String>, String)> {
    let opening = &element.opening_element;
    let renders = match &opening.name {
        JSXElementName::Identifier(id) => id.name == "DevupAs",
        JSXElementName::IdentifierReference(id) => id.name == "DevupAs",
        _ => false,
    };
    let [
        JSXAttributeItem::SpreadAttribute(spread),
        reference,
        rendered_as,
        class_name,
        style,
    ] = opening.attributes.as_slice()
    else {
        return None;
    };
    if !renders
        || opening.type_arguments.is_some()
        || !element.children.is_empty()
        || !passes(reference, "ref", "__devupRef")
        || !passes(rendered_as, "as", "forwardedAs")
        || !passes(style, "style", "style")
    {
        return None;
    }
    let Expression::CallExpression(call) = unwrapped(&spread.argument) else {
        return None;
    };
    let filter = filter(call)?;
    if !named(filter.value, "rest") {
        return None;
    }
    Some((
        omitted(&filter)?,
        classes(attribute(class_name, "className")?)?,
    ))
}

/// The expression `item` sets the attribute `name` to
fn attribute<'s, 'a>(item: &'s JSXAttributeItem<'a>, name: &str) -> Option<&'s Expression<'a>> {
    let JSXAttributeItem::Attribute(attribute) = item else {
        return None;
    };
    let JSXAttributeName::Identifier(id) = &attribute.name else {
        return None;
    };
    let Some(JSXAttributeValue::ExpressionContainer(container)) = &attribute.value else {
        return None;
    };
    (id.name == name)
        .then(|| container.expression.as_expression())
        .flatten()
}

/// Whether `item` sets the attribute `name` to the name `value`
fn passes(item: &JSXAttributeItem<'_>, name: &str, value: &str) -> bool {
    attribute(item, name).is_some_and(|expression| named(expression, value))
}

/// The classes `className ? `classes ${className}` : "classes"` writes
/// before `className`, or none when it is `className` alone
fn classes(value: &Expression<'_>) -> Option<String> {
    let value = unwrapped(value);
    if named(value, "className") {
        return Some(String::new());
    }
    let Expression::ConditionalExpression(choice) = value else {
        return None;
    };
    let (Expression::TemplateLiteral(joined), Expression::StringLiteral(alone)) =
        (unwrapped(&choice.consequent), unwrapped(&choice.alternate))
    else {
        return None;
    };
    let ([before, after], [read]) = (joined.quasis.as_slice(), joined.expressions.as_slice())
    else {
        return None;
    };
    let classes = alone.value.as_str()?;
    (!classes.is_empty()
        && named(&choice.test, "className")
        && named(read, "className")
        && before
            .value
            .cooked
            .is_some_and(|text| text == format!("{classes} ").as_str())
        && after.value.cooked.is_some_and(|text| text.len_utf16() == 0))
    .then(|| classes.to_string())
}

/// The props `([k]) => k[0] !== "$" && k !== "name" && ...` leaves out
/// besides those starting with `$`
fn omitted(filter: &Filter<'_, '_>) -> Option<std::vec::Vec<String>> {
    let key = filter.key;
    let mut names = std::vec::Vec::new();
    let mut test = filter.arrow.get_expression()?;
    loop {
        match unwrapped(test) {
            Expression::LogicalExpression(both) if both.operator == LogicalOperator::And => {
                names.push(differs(&both.right, |left| named(left, &key.name))?);
                test = &both.left;
            }
            first => {
                let first = differs(first, |left| {
                    matches!(unwrapped(left), Expression::ComputedMemberExpression(member)
                        if !member.optional
                            && named(&member.object, &key.name)
                            && matches!(&member.expression, Expression::NumericLiteral(index) if index.value == 0.0))
                })?;
                names.reverse();
                return (first == "$").then_some(names);
            }
        }
    }
}

/// The text `value` compares with `!==`, when its left side is `left`
fn differs(value: &Expression<'_>, left: impl Fn(&Expression<'_>) -> bool) -> Option<String> {
    let Expression::BinaryExpression(compare) = unwrapped(value) else {
        return None;
    };
    let Expression::StringLiteral(text) = &compare.right else {
        return None;
    };
    (compare.operator == BinaryOperator::StrictInequality && left(&compare.left))
        .then(|| text.value.as_str().map(str::to_string))
        .flatten()
}

/// Leave out the generated bindings no code reads any more
fn prune(program: &mut Program<'_>) {
    for name in [STYLED_MARK, FORWARD_REF] {
        if !crate::runtime_units::reads(program, name) {
            program
                .body
                .retain(|statement| !declares_only(statement, name));
        }
    }
}

/// Whether `statement` declares `name` and nothing else
fn declares_only(statement: &Statement<'_>, name: &str) -> bool {
    match statement {
        Statement::VariableDeclaration(declaration) => matches!(
            declaration.declarations.as_slice(),
            [declarator] if matches!(&declarator.id, BindingPattern::BindingIdentifier(id) if id.name == name)
        ),
        Statement::ImportDeclaration(import) => matches!(
            import.specifiers.as_ref().map(|specifiers| specifiers.as_slice()),
            Some([specifier]) if specifier.local().name == name
        ),
        _ => false,
    }
}

/// The component's module, as the package publishes it, as a plain script
/// binding `__devupStyledComponentModule`. It forwards refs through the
/// `__devupForwardRef` or the `forwardRef` the test defines, or keeps the
/// render function as `render` when it defines neither, and builds elements
/// with the test's `jsx`.
#[cfg(test)]
pub(crate) fn module_script() -> String {
    format!(
        "var __devupStyledComponentModule = (function () {{ var forwardRef = (render) => (typeof __devupForwardRef === \"function\" ? __devupForwardRef : typeof globalThis.forwardRef === \"function\" ? globalThis.forwardRef : (render) => ({{ render }}))(render); {} return {{ {STYLED_COMPONENT} }}; }})();\n",
        crate::jsx_semantics_tests::whole::plain_script(include_str!(
            "../../../packages/react/src/styled-component.ts"
        ))
    )
}

#[cfg(test)]
#[path = "peephole_styled_tests.rs"]
mod tests;
