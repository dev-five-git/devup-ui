use std::borrow::Cow;

pub(super) mod capture_elision;
mod selection_projection;

use crate::extract_style::constant::is_maintain_value_property;
use css::utils::to_kebab_case;
use oxc_allocator::{Allocator, CloneIn, GetAllocator, TakeIn};
use oxc_ast::{
    ast::{
        Argument, ArrayExpressionElement, CallExpression, Expression, ExpressionStatement,
        IdentifierName, JSXAttributeValue, ObjectExpression, ObjectProperty, ObjectPropertyKind,
        Program, PropertyKey, Statement, StaticMemberExpression,
    },
    builder::AstBuilder,
};

use oxc_codegen::{Codegen, CodegenOptions};
#[cfg(test)]
mod w22_tests;

#[cfg(test)]
use oxc_parser::Parser;
use oxc_span::{SPAN, SourceType};
use oxc_syntax::{
    node::NodeIdCounter,
    operator::{BinaryOperator, LogicalOperator, UnaryOperator},
};

/// One preorder walker for expression and program rewrite entries.
/// The rewrite, whether spans are cleared, and whether method bodies are walked
struct Rewrite<'s, 'a>(&'s mut dyn FnMut(&mut Expression<'a>) -> bool, bool, bool);
impl<'a> oxc_ast_visit::VisitMut<'a> for Rewrite<'_, 'a> {
    fn visit_span(&mut self, span: &mut oxc_span::Span) {
        if self.1 {
            *span = SPAN;
        }
    }

    fn visit_expression(&mut self, expression: &mut Expression<'a>) {
        if !(self.0)(expression) {
            oxc_ast_visit::walk_mut::walk_expression(self, expression);
        }
    }

    fn visit_object_method_property(&mut self, it: &mut oxc_ast::ast::ObjectMethodProperty<'a>) {
        if self.2 {
            oxc_ast_visit::walk_mut::walk_object_method_property(self, it);
        } else {
            self.visit_property_key(&mut it.key);
        }
    }
}

/// Rewrite an expression before its children, leaving handled replacements untouched.
pub(super) fn rewrite_expression<'a>(
    expression: &mut Expression<'a>,
    rewrite: &mut dyn FnMut(&mut Expression<'a>) -> bool,
) {
    oxc_ast_visit::VisitMut::visit_expression(&mut Rewrite(rewrite, false, true), expression);
}

/// [`rewrite_expression`] outside object methods, which run only when called,
/// as a function the rewrite does not descend into
pub(super) fn rewrite_expression_outside_methods<'a>(
    expression: &mut Expression<'a>,
    rewrite: &mut dyn FnMut(&mut Expression<'a>) -> bool,
) {
    oxc_ast_visit::VisitMut::visit_expression(&mut Rewrite(rewrite, false, false), expression);
}

/// [`rewrite_expression`] over a function's parameters and body
pub(super) fn rewrite_function<'a>(
    function: &mut oxc_ast::ast::Function<'a>,
    rewrite: &mut dyn FnMut(&mut Expression<'a>) -> bool,
) {
    oxc_ast_visit::VisitMut::visit_function(
        &mut Rewrite(rewrite, false, true),
        function,
        oxc_syntax::scope::ScopeFlags::Function,
    );
}

/// Parsed snippets are generated nodes, so their offsets must not map to authored source.
pub(super) fn clear_generated_spans(expression: &mut Expression<'_>) {
    oxc_ast_visit::VisitMut::visit_expression(&mut Rewrite(&mut |_| false, true, true), expression);
}

/// The expression a generated identifier's text holds, its nodes numbered for
/// the program `ast` builds
pub(super) fn parse_generated<'a>(ast: &AstBuilder<'a>, code: &str) -> Option<Expression<'a>> {
    oxc_parser::Source::from_str(code, SourceType::tsx(), ast.allocator())
        .parse_expression_with_node_ids(ast.counter())
        .ok()
}

/// A parsed generated program, its offsets cleared like [`clear_generated_spans`]
/// and its nodes numbered from `counter`, the one of the program its statements
/// go into: codegen prints a comment with the node of its ID, and the parser
/// numbers every program from one.
pub(super) fn clear_generated_program_spans(program: &mut Program<'_>, counter: NodeIdCounter<'_>) {
    oxc_ast_visit::VisitMut::visit_program(&mut Rewrite(&mut |_| false, true, true), program);
    oxc_ast_visit::Visit::visit_program(&mut Renumber(counter), program);
}

/// Gives every node an unused ID
struct Renumber<'c>(NodeIdCounter<'c>);
impl<'a> oxc_ast_visit::Visit<'a> for Renumber<'_> {
    fn enter_node(&mut self, kind: oxc_ast::AstKind<'a>) {
        kind.set_node_id(self.0.next_id());
    }
}

/// Rewrite program expressions with the same preorder and replacement boundary.
pub(super) fn rewrite_program<'a>(
    program: &mut Program<'a>,
    rewrite: &mut dyn FnMut(&mut Expression<'a>) -> bool,
) {
    oxc_ast_visit::VisitMut::visit_program(&mut Rewrite(rewrite, false, true), program);
}

/// The existing reservation policies share traversal while retaining set ownership.
pub(super) enum ReservedNames<'s, 'a> {
    Owned(&'s mut rustc_hash::FxHashSet<String>),
    Borrowed(&'s mut rustc_hash::FxHashSet<&'a str>),
    /// Only names a private styled slot could collide with: every slot is named `__devup*`
    CssSlot(&'s mut rustc_hash::FxHashSet<String>),
}

/// The prefix shared by every private styled slot name
const CSS_SLOT_PREFIX: &str = "__devup";

/// Keep a name only when a private styled slot could collide with it.
fn insert_css_slot_name(names: &mut rustc_hash::FxHashSet<String>, name: &str) {
    if name.starts_with(CSS_SLOT_PREFIX) {
        names.insert(name.to_string());
    }
}

impl<'a> ReservedNames<'_, 'a> {
    fn binding_or_reference(&mut self, name: &'a str) {
        match self {
            Self::Owned(names) => {
                names.insert(name.to_string());
            }
            Self::CssSlot(names) => insert_css_slot_name(names, name),
            Self::Borrowed(names) => {
                names.insert(name);
            }
        }
    }

    pub(super) fn reserve(mut self, program: &Program<'a>) {
        oxc_ast_visit::Visit::visit_program(&mut self, program);
    }
}

fn static_key_name<'a>(expression: &Expression<'a>) -> Option<&'a str> {
    match unwrap_syntax_only(expression) {
        Expression::StringLiteral(literal) => literal.value.as_str(),
        Expression::TemplateLiteral(template) => template.single_quasi()?.as_str(),
        Expression::TSTypeAssertion(assertion) => static_key_name(&assertion.expression),
        _ => None,
    }
}

impl<'a> oxc_ast_visit::Visit<'a> for ReservedNames<'_, 'a> {
    fn visit_binding_identifier(&mut self, it: &oxc_ast::ast::BindingIdentifier<'a>) {
        self.binding_or_reference(it.name.as_str());
    }

    fn visit_identifier_reference(&mut self, it: &oxc_ast::ast::IdentifierReference<'a>) {
        self.binding_or_reference(it.name.as_str());
    }

    fn visit_identifier_name(&mut self, it: &IdentifierName<'a>) {
        if let Self::CssSlot(names) = self {
            insert_css_slot_name(names, it.name.as_str());
        }
    }

    fn visit_jsx_identifier(&mut self, it: &oxc_ast::ast::JSXIdentifier<'a>) {
        if let Self::CssSlot(names) = self {
            insert_css_slot_name(names, it.name.as_str());
        }
    }

    fn visit_property_key(&mut self, it: &PropertyKey<'a>) {
        if let Self::CssSlot(names) = self
            && let Some(name) = it.as_expression().and_then(static_key_name).map_or_else(
                || {
                    it.static_name()
                        .and_then(oxc_ast::StaticPropertyName::into_cow_str)
                },
                |name| Some(std::borrow::Cow::Borrowed(name)),
            )
        {
            insert_css_slot_name(names, &name);
        }
        oxc_ast_visit::walk::walk_property_key(self, it);
    }

    fn visit_computed_member_expression(
        &mut self,
        it: &oxc_ast::ast::ComputedMemberExpression<'a>,
    ) {
        if let Self::CssSlot(names) = self
            && let Some(name) =
                static_key_name(&it.expression).or_else(|| it.static_property_name()?.as_str())
        {
            insert_css_slot_name(names, name);
        }
        oxc_ast_visit::walk::walk_computed_member_expression(self, it);
    }
}

/// Reserve binding and reference names without changing the caller's set ownership.
pub(super) fn reserve_binding_names(
    program: &Program<'_>,
    names: &mut rustc_hash::FxHashSet<String>,
) {
    ReservedNames::Owned(names).reserve(program);
}

/// Check if a filename is a vanilla-extract style file.
pub(super) fn is_vanilla_extract_file(filename: &str) -> bool {
    filename.ends_with(".css.ts") || filename.ends_with(".css.js")
}

/// Whether vanilla-extract leaves a number on `key` without a unit: unitless
/// properties, custom properties, and array indices.
pub(super) fn is_unitless_key(key: &str) -> bool {
    key.starts_with("--")
        || key.starts_with("var(")
        || key.bytes().all(|byte| byte.is_ascii_digit())
        || is_maintain_value_property(to_kebab_case(key).as_ref())
}

/// Whether a number on `key` stays bare in a library whose numbers mean pixels:
/// order metadata, unitless keys, and Devup UI shorthands (`p`, `bg`, `mx`, ...), which keep
/// Devup UI's spacing scale because no such library defines them.
pub(super) fn keeps_bare_number(key: &str) -> bool {
    if key == "styleOrder" || is_unitless_key(key) {
        return true;
    }
    let mut properties = css::disassemble_property(key);
    let kebab = to_kebab_case(key);
    !(properties.len() == 1
        && properties.next().is_some_and(|property| {
            property.trim_start_matches('-') == kebab.trim_start_matches('-')
        }))
}

/// A JS number literal (`8`, `-8`, `(8)`), unlike a numeric string.
pub(super) fn js_number_literal(value: &Expression) -> Option<f64> {
    match value {
        Expression::NumericLiteral(number) => Some(number.value),
        Expression::ParenthesizedExpression(inner) => js_number_literal(&inner.expression),
        Expression::UnaryExpression(unary) => {
            js_number_literal(&unary.argument).and_then(|number| match unary.operator {
                UnaryOperator::UnaryNegation => Some(-number),
                UnaryOperator::UnaryPlus => Some(number),
                _ => None,
            })
        }
        _ => None,
    }
}

/// Strip the wrappers that exist only in the source text: TypeScript's `as` /
/// `satisfies` / `!` / explicit type arguments, plus redundant parentheses. Every
/// one is erased before the code runs, so extraction must see through them —
/// otherwise a plain `as const` silently turns styling off.
pub(super) fn unwrap_syntax_only<'a, 'b>(expression: &'b Expression<'a>) -> &'b Expression<'a> {
    match expression {
        Expression::TSAsExpression(e) => unwrap_syntax_only(&e.expression),
        Expression::TSSatisfiesExpression(e) => unwrap_syntax_only(&e.expression),
        Expression::TSNonNullExpression(e) => unwrap_syntax_only(&e.expression),
        Expression::TSInstantiationExpression(e) => unwrap_syntax_only(&e.expression),
        Expression::ParenthesizedExpression(e) => unwrap_syntax_only(&e.expression),
        _ => expression,
    }
}

/// Mutable counterpart of [`unwrap_syntax_only`].
pub(super) fn unwrap_syntax_only_mut<'a, 'b>(
    expression: &'b mut Expression<'a>,
) -> &'b mut Expression<'a> {
    match expression {
        Expression::TSAsExpression(e) => unwrap_syntax_only_mut(&mut e.expression),
        Expression::TSSatisfiesExpression(e) => unwrap_syntax_only_mut(&mut e.expression),
        Expression::TSNonNullExpression(e) => unwrap_syntax_only_mut(&mut e.expression),
        Expression::TSInstantiationExpression(e) => unwrap_syntax_only_mut(&mut e.expression),
        Expression::ParenthesizedExpression(e) => unwrap_syntax_only_mut(&mut e.expression),
        _ => expression,
    }
}

/// Drop a reference and suppress assignment's anonymous-definition name inference.
/// Share this allocation across emitted captures and indirect styled calls.
#[inline(never)]
/// The function a method or accessor holds, as the value expression a
/// property that held it would have
pub(crate) fn method_expression<'a>(
    builder: &AstBuilder<'a>,
    method: &oxc_ast::ast::ObjectMethodProperty<'a>,
) -> Expression<'a> {
    Expression::FunctionExpression(method.value.clone_in_with_semantic_ids(builder.allocator()))
}

/// The key and value of a property or method of an object literal, or the
/// spread it is. A method's value is a copy of its function, made in
/// `allocator` and kept in `function`.
pub(crate) fn property_entry<'s>(
    allocator: &'s Allocator,
    property: &'s ObjectPropertyKind<'_>,
    function: &'s mut Option<Expression<'s>>,
) -> Result<(&'s PropertyKey<'s>, &'s Expression<'s>), &'s oxc_ast::ast::SpreadElement<'s>> {
    match property {
        ObjectPropertyKind::ObjectProperty(property) => Ok((&property.key, &property.value)),
        ObjectPropertyKind::MethodProperty(method) => Ok((
            &method.key,
            function.insert(Expression::FunctionExpression(
                method.value.clone_in_with_semantic_ids(allocator),
            )),
        )),
        ObjectPropertyKind::SpreadProperty(spread) => Err(spread),
    }
}

/// Every method of the object literals `expression` gives styles in becomes the
/// property its function is the value of, as styles read a method
pub(crate) fn methods_as_properties<'a>(builder: &AstBuilder<'a>, expression: &mut Expression<'a>) {
    match unwrap_syntax_only_mut(expression) {
        Expression::ObjectExpression(object) => {
            for property in &mut object.properties {
                match property_entry_mut(builder, property) {
                    Ok((_, value, _)) => methods_as_properties(builder, value),
                    Err(spread) => methods_as_properties(builder, &mut spread.argument),
                }
            }
        }
        Expression::ArrayExpression(array) => {
            for element in &mut array.elements {
                if let Some(element) = element.as_expression_mut() {
                    methods_as_properties(builder, element);
                }
            }
        }
        Expression::ConditionalExpression(conditional) => {
            methods_as_properties(builder, &mut conditional.consequent);
            methods_as_properties(builder, &mut conditional.alternate);
        }
        Expression::LogicalExpression(logical) => {
            methods_as_properties(builder, &mut logical.left);
            methods_as_properties(builder, &mut logical.right);
        }
        _ => {}
    }
}

/// The key, value and span of a property or method of an object literal, or
/// the spread it is. A method becomes the property its function is the value
/// of, so what extraction writes into its value stays in the object.
pub(crate) fn property_entry_mut<'s, 'a>(
    builder: &AstBuilder<'a>,
    property: &'s mut ObjectPropertyKind<'a>,
) -> Result<
    (&'s PropertyKey<'a>, &'s mut Expression<'a>, oxc_span::Span),
    &'s mut oxc_ast::ast::SpreadElement<'a>,
> {
    if let ObjectPropertyKind::MethodProperty(method) = property {
        let value = Expression::FunctionExpression(method.value.take_in_box(builder));
        let key = method.key.take_in(builder);
        *property =
            ObjectPropertyKind::new_object_property(method.span, key, value, false, builder);
    }
    match property {
        ObjectPropertyKind::SpreadProperty(spread) => Err(spread),
        property => {
            let ObjectPropertyKind::ObjectProperty(property) = property else {
                unreachable!("a method became a property above")
            };
            let property = &mut **property;
            Ok((&property.key, &mut property.value, property.span))
        }
    }
}

pub(crate) fn unbound_value<'a>(builder: &AstBuilder<'a>, value: Expression<'a>) -> Expression<'a> {
    Expression::new_sequence_expression(
        SPAN,
        oxc_allocator::Vec::from_array_in(
            [
                Expression::new_numeric_literal(SPAN, 0.0, None, builder),
                value,
            ],
            builder,
        ),
        builder,
    )
}

/// Convert a value to a pixel value.
///
/// Returns `Cow::Borrowed(value)` for the overwhelmingly common non-numeric
/// case (e.g. `red`, `100%`, `8px`) so the caller can feed the borrowed input
/// straight into `optimize_value` without an intermediate heap copy. Only the
/// numeric branch (`4` → `16px`) allocates, exactly as before.
pub(super) fn convert_value(value: &str) -> Cow<'_, str> {
    value.parse::<f64>().map_or_else(
        |_| Cow::Borrowed(value),
        |num| Cow::Owned(format!("{}px", num * 4.0)),
    )
}

/// Loop-invariant source type for the throwaway codegen `Program`. `d_ts()` is a
/// `const fn`, so this is a compile-time constant reused across every call
/// instead of being re-derived per invocation.
const CODEGEN_SOURCE_TYPE: SourceType = SourceType::d_ts();

/// Build the loop-invariant minify codegen options in one place so the intent
/// (minified output) is documented and the config lives outside the per-call
/// body. Options are cheap to build (no heap allocation for the empty defaults).
#[inline]
fn minify_codegen_options() -> CodegenOptions {
    CodegenOptions {
        minify: true,
        ..Default::default()
    }
}

pub(super) fn expression_to_code(expression: &Expression) -> String {
    generate_code(expression, minify_codegen_options())
}

/// `expression` as it would be written, on one line, for messages
pub(super) fn readable_code(expression: &Expression) -> String {
    let code = generate_code(expression, CodegenOptions::default());
    let code = code.trim_end().trim_end_matches(';');
    // The parentheses keep a statement from reading as a block or a directive
    let code = match expression {
        Expression::ObjectExpression(_) | Expression::StringLiteral(_) => code
            .strip_prefix('(')
            .and_then(|code| code.strip_suffix(')'))
            .unwrap_or(code),
        _ => code,
    };
    code.lines().map(str::trim).collect::<Vec<_>>().join(" ")
}

fn generate_code(expression: &Expression, options: CodegenOptions) -> String {
    let allocator = Allocator::default();
    let builder = oxc_ast::builder::AstBuilder::new_fresh(&allocator);
    // Build the one-statement `Program` directly instead of parsing an empty
    // source and inserting into it — skips a full parse round-trip per call.
    let mut body = oxc_allocator::Vec::with_capacity_in(1, &builder);
    body.push(Statement::ExpressionStatement(ExpressionStatement::boxed(
        SPAN,
        expression.clone_in(&allocator),
        &builder,
    )));
    let program = Program::new(
        SPAN,
        CODEGEN_SOURCE_TYPE,
        "",
        oxc_allocator::Vec::new_in(&builder),
        None,
        oxc_allocator::Vec::new_in(&builder),
        body,
        &builder,
    );

    Codegen::new().with_options(options).build(&program).code
}

pub(super) fn is_same_expression<'a>(a: &Expression<'a>, b: &Expression<'a>) -> bool {
    match (a, b) {
        (Expression::StringLiteral(a), Expression::StringLiteral(b)) => a.value == b.value,
        (Expression::TemplateLiteral(a), Expression::TemplateLiteral(b)) => {
            a.quasis.len() == b.quasis.len()
                && a.expressions.len() == b.expressions.len()
                && a.quasis
                    .iter()
                    .zip(b.quasis.iter())
                    .all(|(a, b)| a.value.raw == b.value.raw && a.tail == b.tail)
                && a.expressions
                    .iter()
                    .zip(b.expressions.iter())
                    .all(|(a, b)| is_same_expression(a, b))
        }
        (Expression::Identifier(a), Expression::Identifier(b)) => a.name == b.name,
        _ => false,
    }
}

/// Represents a parsed styleOrder value that may be conditional
#[derive(Debug)]
pub(super) enum ParsedStyleOrder<'a> {
    /// No styleOrder specified
    None,
    /// Static numeric value: styleOrder={5}
    Static(u8),
    /// Conditional: styleOrder={condition ? consequent : alternate}
    Conditional {
        condition: Expression<'a>,
        consequent: Option<u8>,
        alternate: Option<u8>,
    },
    /// A value that is neither of these, which the stylesheet cannot order by
    Unsupported,
}

impl ParsedStyleOrder<'_> {
    /// Convert to Option<u8> for backward compatibility (returns None for Conditional)
    pub const fn as_static(&self) -> Option<u8> {
        match self {
            ParsedStyleOrder::Static(v) => Some(*v),
            _ => None,
        }
    }
}

/// Parse styleOrder from a JSX attribute value, supporting conditionals
pub(super) fn jsx_expression_to_style_order<'a>(
    expr: &JSXAttributeValue<'a>,
    allocator: &'a Allocator,
) -> ParsedStyleOrder<'a> {
    crate::style_order::attribute_order(expr, allocator)
}

/// Parse styleOrder from an Expression (for call expression / object path), supporting conditionals
pub(super) fn expression_to_style_order<'a>(
    expr: &Expression<'a>,
    allocator: &'a Allocator,
) -> ParsedStyleOrder<'a> {
    match crate::style_order::expression_order(expr, allocator) {
        ParsedStyleOrder::None => ParsedStyleOrder::Unsupported,
        order => order,
    }
}

pub(super) fn get_number_by_literal_expression(expr: &Expression) -> Option<f64> {
    match expr {
        Expression::ParenthesizedExpression(parenthesized) => {
            get_number_by_literal_expression(&parenthesized.expression)
        }
        Expression::StringLiteral(sl) => {
            let text = sl.value.as_str()?;
            let unsigned = text.strip_prefix(['+', '-']).unwrap_or(text);
            if unsigned == "Infinity"
                || text
                    .bytes()
                    .all(|byte| matches!(byte, b'0'..=b'9' | b'+' | b'-' | b'.' | b'e' | b'E'))
            {
                text.parse::<f64>().ok()
            } else {
                None
            }
        }
        Expression::TemplateLiteral(_) => {
            let text = get_key_by_literal_expression(expr)?;
            let unsigned = text.strip_prefix(['+', '-']).unwrap_or(&text);
            // Rust accepts infinity aliases that JavaScript Number rejects.
            if unsigned.eq_ignore_ascii_case("inf")
                || (unsigned.eq_ignore_ascii_case("infinity") && unsigned != "Infinity")
            {
                return None;
            }
            text.parse().ok()
        }
        Expression::NumericLiteral(num) => Some(num.value),
        Expression::UnaryExpression(unary) => get_number_by_literal_expression(&unary.argument)
            .or_else(|| {
                let Expression::StringLiteral(value) = unwrap_syntax_only(&unary.argument) else {
                    return None;
                };
                let text = value
                    .value
                    .as_str()?
                    .trim_matches(|c: char| c.is_whitespace() || c == '\u{feff}');
                let unsigned = text.strip_prefix(['+', '-']).unwrap_or(text);
                (unsigned.eq_ignore_ascii_case("inf")
                    || (unsigned.eq_ignore_ascii_case("infinity") && unsigned != "Infinity"))
                    .then_some(f64::NAN)
            })
            .and_then(|num| match unary.operator {
                UnaryOperator::UnaryNegation => Some(-num),
                UnaryOperator::UnaryPlus => Some(num),
                _ => None,
            }),
        _ => None,
    }
}

/// Read a literal expression as a string, borrowing wherever possible.
///
/// String-literal and boolean-literal arms return `Cow::Borrowed` (the
/// `StringLiteral`'s arena-backed `&'a str`, or a static `"true"`/`"false"`),
/// so the overwhelmingly common static-value case (`bg="red"`, `_hover={{bg:
/// "blue"}}`) reads its value with ZERO heap allocation. Only the number and
/// evaluated-template arms — which must synthesize their text — return
/// `Cow::Owned`. The borrow is tied to the arena lifetime `'a`, not the `&expr`
/// reference, so a caller can drop the borrow and mutate `*expr` immediately
/// after (see `as_visit`): the arena bytes outlive the node reassignment.
/// `number` as JavaScript's `String(number)` writes it
pub(crate) fn js_number_string(number: f64) -> String {
    if number.is_infinite() {
        return if number > 0.0 {
            "Infinity"
        } else {
            "-Infinity"
        }
        .to_string();
    }
    if number == 0.0 {
        return "0".to_string();
    }
    if (1e-6..1e21).contains(&number.abs()) {
        return number.to_string();
    }
    // Exponent notation, with an explicit sign on a positive exponent
    let exponent = format!("{number:e}");
    match exponent.split_once('e') {
        Some((mantissa, power)) if !power.starts_with('-') => format!("{mantissa}e+{power}"),
        _ => exponent,
    }
}

/// Property keys and template substitutions preserve text rather than CSS numeric normalization.
pub(super) fn get_key_by_literal_expression<'a>(expr: &Expression<'a>) -> Option<Cow<'a, str>> {
    match expr {
        Expression::StringLiteral(value) => value.value.as_str().map(Cow::Borrowed),
        Expression::ParenthesizedExpression(value) => {
            get_key_by_literal_expression(&value.expression)
        }
        Expression::TemplateLiteral(template) => {
            let utf8 = template.quasis.iter().enumerate().try_fold(
                String::new(),
                |mut text, (index, quasi)| {
                    text.push_str(quasi.value.cooked?.as_str()?);
                    if let Some(expression) = template.expressions.get(index) {
                        text.push_str(&get_key_by_literal_expression(expression)?);
                    }
                    Some(text)
                },
            );
            utf8.or_else(|| {
                let mut text = Vec::new();
                append_literal_utf16(expr, &mut text)?;
                String::from_utf16(&text).ok()
            })
            .map(Cow::Owned)
        }
        _ => get_string_by_literal_expression(expr),
    }
}

/// The name a literal computed member such as `styled['div']` reads, when it
/// is one a static member could spell, so it reads as `styled.div` does
pub(super) fn literal_member_name<'a>(
    member: &oxc_ast::ast::ComputedMemberExpression<'a>,
) -> Option<Cow<'a, str>> {
    get_key_by_literal_expression(&member.expression)
        .filter(|name| !member.optional && oxc_syntax::identifier::is_identifier_name(name))
}

pub(super) fn get_string_by_literal_expression<'a>(expr: &Expression<'a>) -> Option<Cow<'a, str>> {
    match expr {
        Expression::ParenthesizedExpression(value) => {
            return get_string_by_literal_expression(&value.expression);
        }
        Expression::TemplateLiteral(_) => return get_key_by_literal_expression(expr),
        _ => {}
    }
    get_number_by_literal_expression(expr)
        .map(|num| Cow::Owned(js_number_string(num)))
        .or_else(|| match expr {
            Expression::StringLiteral(str) => str.value.as_str().map(Cow::Borrowed),
            Expression::BooleanLiteral(bool) => {
                Some(Cow::Borrowed(if bool.value { "true" } else { "false" }))
            }
            _ => None,
        })
}

/// Assemble JavaScript text before checking whether its complete UTF-16 is UTF-8.
fn append_literal_utf16(expr: &Expression<'_>, text: &mut Vec<u16>) -> Option<()> {
    match expr {
        Expression::StringLiteral(literal) => text.extend(literal.value.encode_utf16()),
        Expression::ParenthesizedExpression(parenthesized) => {
            append_literal_utf16(&parenthesized.expression, text)?;
        }
        Expression::TemplateLiteral(template) => {
            for (index, quasi) in template.quasis.iter().enumerate() {
                text.extend(quasi.value.cooked?.encode_utf16());
                if let Some(expression) = template.expressions.get(index) {
                    append_literal_utf16(expression, text)?;
                }
            }
        }
        _ => text.extend(get_key_by_literal_expression(expr)?.encode_utf16()),
    }
    Some(())
}

pub(super) fn unrepresentable_literal(expr: &Expression<'_>) -> bool {
    match unwrap_syntax_only(expr) {
        Expression::StringLiteral(literal) => literal.value.as_str().is_none(),
        Expression::TemplateLiteral(template) => {
            if !template.quasis.iter().any(|quasi| {
                quasi
                    .value
                    .cooked
                    .is_some_and(|text| text.as_str().is_none())
            }) && !template.expressions.iter().any(unrepresentable_literal)
            {
                return false;
            }
            let mut text = Vec::new();
            append_literal_utf16(expr, &mut text).is_some() && String::from_utf16(&text).is_err()
        }
        _ => false,
    }
}

pub(super) fn template_element_value<'a>(
    raw: &str,
    builder: &AstBuilder<'a>,
) -> oxc_ast::ast::TemplateElementValue<'a> {
    let raw = oxc_ast::ast::Str::from_str_in(raw, builder);
    let cooked = if raw.contains(['\\', '`']) || raw.contains("${") {
        let source = builder.allocator().alloc_str(&format!("`{raw}`"));
        oxc_parser::Parser::new(builder.allocator(), source, oxc_span::SourceType::mjs())
            .parse_expression()
            .ok()
            .and_then(|expression| match expression {
                Expression::TemplateLiteral(template) => template.single_quasi(),
                _ => None,
            })
    } else {
        Some(raw.into())
    };
    oxc_ast::ast::TemplateElementValue { raw, cooked }
}

pub(super) fn wrap_array_filter<'a>(
    builder: &AstBuilder<'a>,
    expr: &[Expression<'a>],
) -> Option<Expression<'a>> {
    if expr.is_empty() {
        return None;
    }
    if expr.len() == 1 {
        return Some(expr[0].clone_in(builder.allocator()));
    }

    // 1. Create ArrayExpression: [a, b, ...]
    let array_elements = oxc_allocator::Vec::from_iter_in(
        expr.iter().map(|e| e.clone_in(builder.allocator()).into()),
        builder,
    );
    let array_expr = Expression::new_array_expression(SPAN, array_elements, builder);

    // 2. Create StaticMemberExpression: array.filter
    let filter_member = Expression::StaticMemberExpression(StaticMemberExpression::boxed(
        SPAN,
        array_expr,
        IdentifierName::new(SPAN, "filter", builder),
        false,
        builder,
    ));

    // 3. Create CallExpression: array.filter(Boolean)
    let filter_call = Expression::CallExpression(CallExpression::boxed(
        SPAN,
        filter_member,
        None::<oxc_allocator::Box<'_, oxc_ast::ast::TSTypeParameterInstantiation<'_>>>,
        {
            let mut args = oxc_allocator::Vec::with_capacity_in(1, builder);
            args.push(Argument::from(Expression::new_identifier(
                SPAN, "Boolean", builder,
            )));
            args
        },
        false,
        builder,
    ));

    // 4. Create StaticMemberExpression: array.filter(Boolean).join
    let join_member = Expression::StaticMemberExpression(StaticMemberExpression::boxed(
        SPAN,
        filter_call,
        IdentifierName::new(SPAN, "join", builder),
        false,
        builder,
    ));

    // 5. Create CallExpression: array.filter(Boolean).join()
    let join_call = Expression::CallExpression(CallExpression::boxed(
        SPAN,
        join_member,
        None::<oxc_allocator::Box<'_, oxc_ast::ast::TSTypeParameterInstantiation<'_>>>,
        {
            let mut args = oxc_allocator::Vec::with_capacity_in(1, builder);
            args.push(Argument::from(Expression::new_string_literal(
                SPAN, " ", None, builder,
            )));
            args
        },
        false,
        builder,
    ));

    Some(join_call)
}

/// Whether reading `expression` again gives the same value and changes
/// nothing: literals, reads and functions, not calls, `new` or assignments
pub(super) fn is_pure(expression: &Expression<'_>) -> bool {
    use oxc_ast::ast::ArrayExpressionElement;
    match expression {
        Expression::BooleanLiteral(_)
        | Expression::NullLiteral(_)
        | Expression::NumericLiteral(_)
        | Expression::BigIntLiteral(_)
        | Expression::StringLiteral(_)
        | Expression::RegExpLiteral(_)
        | Expression::Identifier(_)
        | Expression::ThisExpression(_)
        | Expression::ArrowFunctionExpression(_)
        | Expression::FunctionExpression(_) => true,
        Expression::TemplateLiteral(template) => template.expressions.iter().all(is_pure),
        Expression::StaticMemberExpression(member) => is_pure(&member.object),
        Expression::PrivateFieldExpression(member) => is_pure(&member.object),
        Expression::ComputedMemberExpression(member) => {
            is_pure(&member.object) && is_pure(&member.expression)
        }
        Expression::UnaryExpression(unary) => {
            unary.operator != UnaryOperator::Delete && is_pure(&unary.argument)
        }
        Expression::BinaryExpression(binary) => is_pure(&binary.left) && is_pure(&binary.right),
        Expression::LogicalExpression(logical) => is_pure(&logical.left) && is_pure(&logical.right),
        Expression::ConditionalExpression(conditional) => {
            is_pure(&conditional.test)
                && is_pure(&conditional.consequent)
                && is_pure(&conditional.alternate)
        }
        Expression::ArrayExpression(array) => array.elements.iter().all(|element| match element {
            ArrayExpressionElement::SpreadElement(spread) => is_pure(&spread.argument),
            ArrayExpressionElement::Elision(_) => true,
            element => element.as_expression().is_some_and(is_pure),
        }),
        Expression::ObjectExpression(object) => {
            object.properties.iter().all(|property| match property {
                ObjectPropertyKind::ObjectProperty(property) => {
                    property.key.as_expression().is_none_or(is_pure) && is_pure(&property.value)
                }
                ObjectPropertyKind::MethodProperty(method) => {
                    method.key.as_expression().is_none_or(is_pure)
                }
                ObjectPropertyKind::SpreadProperty(spread) => is_pure(&spread.argument),
            })
        }
        Expression::ParenthesizedExpression(inner) => is_pure(&inner.expression),
        Expression::TSAsExpression(inner) => is_pure(&inner.expression),
        Expression::TSSatisfiesExpression(inner) => is_pure(&inner.expression),
        Expression::TSNonNullExpression(inner) => is_pure(&inner.expression),
        Expression::TSTypeAssertion(inner) => is_pure(&inner.expression),
        _ => false,
    }
}

/// Finds whether code waits (`await`) or yields outside the functions it
/// holds, which no function wrapped around it could do in its place
#[derive(Default)]
pub(super) struct Suspends {
    pub found: bool,
}

impl<'a> oxc_ast_visit::Visit<'a> for Suspends {
    fn visit_await_expression(&mut self, _: &oxc_ast::ast::AwaitExpression<'a>) {
        self.found = true;
    }
    fn visit_yield_expression(&mut self, _: &oxc_ast::ast::YieldExpression<'a>) {
        self.found = true;
    }
    fn visit_function(&mut self, _: &oxc_ast::ast::Function<'a>, _: oxc_syntax::scope::ScopeFlags) {
    }
    fn visit_arrow_function_expression(&mut self, _: &oxc_ast::ast::ArrowFunctionExpression<'a>) {}
    fn visit_class(&mut self, _: &oxc_ast::ast::Class<'a>) {}
}

/// Whether the prop `name` stays an attribute of the element built, rather
/// than becoming its classes or style
/// `((name, ...) => body)(value, ...)`: each value is evaluated once, where
/// `body` reads it as often as it needs
pub(super) fn call_with_values<'a>(
    builder: &AstBuilder<'a>,
    mut values: Vec<(String, Expression<'a>)>,
    mut body: Expression<'a>,
) -> Expression<'a> {
    use oxc_ast::ast::{BindingPattern, FormalParameter, FormalParameterKind, FormalParameters};
    capture_elision::inline(builder, &mut values, &mut body);
    if values.is_empty() {
        return body;
    }
    let mut parameters = oxc_allocator::Vec::with_capacity_in(values.len(), builder);
    let mut arguments = oxc_allocator::Vec::with_capacity_in(values.len(), builder);
    for (name, value) in values {
        parameters.push(FormalParameter::new(
            SPAN,
            oxc_allocator::Vec::new_in(builder),
            BindingPattern::new_binding_identifier(
                SPAN,
                <oxc_ast::ast::Ident<'a> as oxc_allocator::FromIn<'a, &str>>::from_in(
                    name.as_str(),
                    builder.allocator(),
                ),
                builder,
            ),
            None::<oxc_allocator::Box<oxc_ast::ast::TSTypeAnnotation<'a>>>,
            None::<oxc_allocator::Box<Expression<'a>>>,
            false,
            None,
            false,
            false,
            builder,
        ));
        arguments.push(Argument::from(value));
    }
    let arrow = Expression::new_arrow_function_expression(
        SPAN,
        false,
        None::<oxc_allocator::Box<oxc_ast::ast::TSTypeParameterDeclaration<'a>>>,
        FormalParameters::boxed(
            SPAN,
            FormalParameterKind::ArrowFormalParameters,
            parameters,
            None::<oxc_allocator::Box<oxc_ast::ast::FormalParameterRest<'a>>>,
            builder,
        ),
        None::<oxc_allocator::Box<oxc_ast::ast::TSTypeAnnotation<'a>>>,
        body.into(),
        builder,
    );
    Expression::new_call_expression(
        SPAN,
        Expression::new_parenthesized_expression(SPAN, arrow, builder),
        None::<oxc_allocator::Box<'_, oxc_ast::ast::TSTypeParameterInstantiation<'_>>>,
        arguments,
        false,
        builder,
    )
}

pub(super) fn wrap_direct_call<'a>(
    builder: &AstBuilder<'a>,
    expr: &Expression<'a>,
    args: &[Expression<'a>],
) -> Expression<'a> {
    // Built before the call rather than as an inline block argument: a block
    // argument stops rustfmt collapsing the call, and coverage cannot attribute
    // hits to the plain `SPAN,` continuation line that leaves behind.
    let mut call_args = oxc_allocator::Vec::with_capacity_in(args.len(), builder);
    for e in args {
        call_args.push(e.clone_in(builder.allocator()).into());
    }
    Expression::new_call_expression(
        SPAN,
        expr.clone_in(builder.allocator()),
        None::<oxc_allocator::Box<'_, oxc_ast::ast::TSTypeParameterInstantiation<'_>>>,
        call_args,
        false,
        builder,
    )
}
/// merge expressions to object expression
pub(super) fn merge_object_expressions<'a>(
    ast_builder: &AstBuilder<'a>,
    expressions: &[Expression<'a>],
) -> Option<Expression<'a>> {
    if expressions.is_empty() {
        return None;
    }
    if expressions.len() == 1 {
        return Some(expressions[0].clone_in_with_semantic_ids(ast_builder.allocator()));
    }
    // Built before the call for the same reason as `wrap_direct_call`: an inline
    // block argument blocks rustfmt from collapsing the call, and coverage cannot
    // attribute hits to the bare `SPAN,` continuation line that leaves behind.
    let mut props = oxc_allocator::Vec::with_capacity_in(expressions.len(), ast_builder);
    for ex in expressions {
        props.push(ObjectPropertyKind::new_spread_property(
            SPAN,
            ex.clone_in_with_semantic_ids(ast_builder.allocator()),
            ast_builder,
        ));
    }
    Some(Expression::new_object_expression(SPAN, props, ast_builder))
}

/// Several style arguments, or arrays of them, as vanilla-extract, Emotion and
/// styled-components compose them
pub(super) struct StyleArguments<'a> {
    /// Classes composed as they are: other styles held in variables, strings
    pub classes: Vec<Expression<'a>>,
    /// The rule objects merged: later declarations replace earlier ones and
    /// nested rules merge
    pub rules: Expression<'a>,
}

/// `None` for a single argument read as it is written, or when a part is
/// neither a rule object nor a class (`null`/`undefined`/`false` parts are
/// skipped).
pub(super) fn style_arguments<'a>(
    ast_builder: &AstBuilder<'a>,
    arguments: &[Argument<'a>],
) -> Option<StyleArguments<'a>> {
    if reads_directly(arguments) {
        return None;
    }
    let mut parts = Vec::new();
    let mut classes = Vec::new();
    for argument in arguments {
        let expression = match argument {
            Argument::SpreadElement(spread) => match unwrap_syntax_only(&spread.argument) {
                array @ Expression::ArrayExpression(_) => array,
                _ => return None,
            },
            argument => argument.to_expression(),
        };
        collect_style_parts(ast_builder, expression, &mut parts, &mut classes)?;
    }
    let mut merged = oxc_allocator::Vec::new_in(ast_builder);
    for part in parts {
        match part {
            StylePart::Rules(object) => {
                merge_style_properties(ast_builder, &mut merged, &object.properties, false);
            }
            StylePart::Conditional {
                test,
                consequent,
                alternate,
            } => merge_conditional_properties(
                ast_builder,
                &mut merged,
                &test,
                consequent.map_or(&[], |object| &object.properties),
                alternate.map_or(&[], |object| &object.properties),
            )?,
        }
    }
    Some(StyleArguments {
        classes,
        rules: Expression::new_object_expression(SPAN, merged, ast_builder),
    })
}

/// Whether a part `css()` or `styled()` joins, or an object a JSX spread
/// gives, reads what `unknown` holds
pub(super) fn reads_unknown(
    expression: &Expression<'_>,
    unknown: &crate::imported_constants::Unknown,
    reads: &dyn Fn(&oxc_ast::ast::IdentifierReference<'_>) -> bool,
) -> bool {
    match unwrap_syntax_only(expression) {
        Expression::ArrayExpression(array) => array.elements.iter().any(|element| {
            element
                .as_expression()
                .is_some_and(|element| reads_unknown(element, unknown, reads))
        }),
        Expression::LogicalExpression(logical) => {
            (logical.operator != LogicalOperator::And
                && reads_unknown(&logical.left, unknown, reads))
                || reads_unknown(&logical.right, unknown, reads)
        }
        Expression::ConditionalExpression(conditional) => {
            reads_unknown(&conditional.consequent, unknown, reads)
                || reads_unknown(&conditional.alternate, unknown, reads)
        }
        expression => unknown.read_by_in(expression, reads),
    }
}

pub(super) fn binding_root<'e>(expression: &'e Expression<'_>) -> Option<&'e str> {
    match expression {
        Expression::Identifier(identifier) => Some(identifier.name.as_str()),
        Expression::StaticMemberExpression(member) => binding_root(&member.object),
        Expression::ComputedMemberExpression(member) => binding_root(&member.object),
        _ => None,
    }
}

/// A single style argument that needs no composing: a rule object, CSS text,
/// or a condition choosing between rule objects
pub(super) fn reads_directly(arguments: &[Argument<'_>]) -> bool {
    let [argument] = arguments else {
        return false;
    };
    let expression = match argument {
        Argument::SpreadElement(spread) => Some(&spread.argument),
        argument => argument.as_expression(),
    };
    match expression.map(unwrap_syntax_only) {
        Some(
            Expression::ObjectExpression(_)
            | Expression::TemplateLiteral(_)
            | Expression::StringLiteral(_),
        ) => true,
        Some(Expression::ConditionalExpression(conditional)) => {
            [&conditional.consequent, &conditional.alternate]
                .into_iter()
                .all(|side| matches!(branch(side), Some(Branch::Rules(_) | Branch::Empty)))
        }
        _ => false,
    }
}

enum StylePart<'b, 'a> {
    Rules(&'b ObjectExpression<'a>),
    Conditional {
        test: Expression<'a>,
        consequent: Option<&'b ObjectExpression<'a>>,
        alternate: Option<&'b ObjectExpression<'a>>,
    },
}

enum Branch<'b, 'a> {
    Empty,
    Rules(&'b ObjectExpression<'a>),
    Class(&'b Expression<'a>),
}

fn branch<'b, 'a>(expression: &'b Expression<'a>) -> Option<Branch<'b, 'a>> {
    let expression = unwrap_syntax_only(expression);
    match expression {
        Expression::ObjectExpression(object) => Some(Branch::Rules(object)),
        Expression::NullLiteral(_) | Expression::BooleanLiteral(_) => Some(Branch::Empty),
        Expression::Identifier(identifier) if identifier.name == "undefined" => Some(Branch::Empty),
        Expression::Identifier(_)
        | Expression::StaticMemberExpression(_)
        | Expression::ComputedMemberExpression(_)
        | Expression::StringLiteral(_)
        | Expression::TemplateLiteral(_) => Some(Branch::Class(expression)),
        _ => None,
    }
}

/// `value` as a class: itself when it is a string, nothing otherwise, as the
/// libraries skip `true` and other non-class values
pub(super) fn string_class<'a>(
    ast_builder: &AstBuilder<'a>,
    value: &Expression<'a>,
) -> Expression<'a> {
    if matches!(
        value,
        Expression::StringLiteral(_) | Expression::TemplateLiteral(_)
    ) {
        return value.clone_in(ast_builder.allocator());
    }
    let is_string = Expression::new_binary_expression(
        SPAN,
        Expression::new_unary_expression(
            SPAN,
            UnaryOperator::Typeof,
            value.clone_in(ast_builder.allocator()),
            ast_builder,
        ),
        BinaryOperator::StrictEquality,
        Expression::new_string_literal(SPAN, "string", None, ast_builder),
        ast_builder,
    );
    Expression::new_conditional_expression(
        SPAN,
        is_string,
        value.clone_in(ast_builder.allocator()),
        Expression::new_string_literal(SPAN, "", None, ast_builder),
        ast_builder,
    )
}

/// Code the build cannot use where it is written, with what the place takes
/// when that is not the usual requirement
pub(super) type Unused = (String, Option<&'static str>);

/// The first value in `props` that is only known at runtime
pub(super) fn runtime_value(props: &[crate::ExtractStyleProp<'_>]) -> Option<Unused> {
    let mut unreadable = Vec::new();
    unreadable_styles(props, true, &mut unreadable);
    unreadable
        .into_iter()
        .next()
        .map(|(_, code, requirement)| (code, requirement))
        .or_else(|| {
            props
                .iter()
                .flat_map(crate::ExtractStyleProp::extract)
                .find_map(|value| match value {
                    crate::ExtractStyleValue::Dynamic(style) => {
                        Some((style.identifier().to_string(), None))
                    }
                    _ => None,
                })
        })
}

/// The first value in `props` only known at runtime, a runtime condition
/// choosing between values included: what styles with no class to switch
/// between, global styles and keyframes, cannot hold
pub(super) fn fixed_value(props: &[crate::ExtractStyleProp<'_>]) -> Option<Unused> {
    fn condition(prop: &crate::ExtractStyleProp<'_>) -> Option<Unused> {
        use crate::ExtractStyleProp;
        match prop {
            ExtractStyleProp::Conditional { condition, .. }
            | ExtractStyleProp::Enum { condition, .. } => Some((readable_code(condition), None)),
            ExtractStyleProp::MemberExpression { expression, .. } => {
                Some((readable_code(expression), None))
            }
            ExtractStyleProp::StaticArray(props) => props.iter().find_map(condition),
            _ => None,
        }
    }
    runtime_value(props).or_else(|| props.iter().find_map(condition))
}

/// Where `props` holds styles the build cannot read, with their code and what
/// their place takes; with `keys`, computed keys among an element's props too
pub(super) fn unreadable_styles(
    props: &[crate::ExtractStyleProp<'_>],
    keys: bool,
    found: &mut Vec<(u32, String, Option<&'static str>)>,
) {
    use crate::ExtractStyleProp;
    for prop in props {
        match prop {
            ExtractStyleProp::Unreadable {
                offset,
                code,
                prop,
                requirement,
            } => {
                if keys || !prop {
                    found.push((*offset, code.clone(), *requirement));
                }
            }
            ExtractStyleProp::StaticArray(props) => unreadable_styles(props, keys, found),
            ExtractStyleProp::Conditional {
                consequent,
                alternate,
                ..
            } => {
                for branch in [consequent, alternate].into_iter().flatten() {
                    unreadable_styles(std::slice::from_ref(branch.as_ref()), keys, found);
                }
            }
            ExtractStyleProp::Enum { map, .. } => {
                for props in map.values() {
                    unreadable_styles(props, keys, found);
                }
            }
            ExtractStyleProp::MemberExpression { map, .. } => {
                for prop in map.values() {
                    unreadable_styles(std::slice::from_ref(prop.as_ref()), keys, found);
                }
            }
            ExtractStyleProp::Static(_) | ExtractStyleProp::Expression { .. } => {}
        }
    }
}

pub(super) const STYLE_OBJECT: &str =
    "its styles must be an object literal or a constant object, or be computed from constants";

pub(super) const SPREAD_KEYS: &str = "an object spread that gives styles must name each of its keys, so the build knows which styles it writes";

pub(super) fn build_time_error(api: &str, code: &str, requirement: &str) -> String {
    format!("`{api}()` cannot use `{code}` at build time: {requirement}")
}

pub(super) const RUNTIME_VALUE: &str = "its values must be literals, theme tokens or constants";

const COMPUTED_VALUE: &str =
    "its values must be literals, theme tokens or constants, or be computed from them";

/// `api` has no element to set a runtime value on, so its values must be
/// known at build time
pub(super) fn runtime_value_error(api: &str, value: &str) -> String {
    build_time_error(api, value, COMPUTED_VALUE)
}

/// [`runtime_value_error`] for what [`runtime_value`] finds
pub(super) fn unused_error(api: &str, (code, requirement): &Unused) -> String {
    build_time_error(api, code, requirement.unwrap_or(COMPUTED_VALUE))
}

pub(super) const SELECTOR_NAME: &str = "a selector key names a pseudo-class or pseudo-element, as `_hover` or `hover`, or is a selector, as `&:hover`, `& > p` or `.parent &`";

pub(super) const RESPONSIVE_ARRAY: &str = "responsive arrays must be flat; each entry supplies one breakpoint value or selector style object, not another array";

pub(super) const CSS_TEXT: &str = "a selector takes styles, an object such as `{ color: 'red' }` or CSS text such as `color: red`";

pub(super) fn element_error(component: &str, code: &str, requirement: &str) -> String {
    format!("`<{component}>` cannot use `{code}` at build time: {requirement}")
}

/// The `css` prop of `element` holds `code`, which the build cannot compile
pub(super) fn css_prop_error(element: &str, code: &str, requirement: &str) -> String {
    format!("`css` on `<{element}>` cannot use `{code}` at build time: {requirement}")
}

pub(super) const CSS_PROP_SPREAD: &str = "a spread after the `css` prop may carry a `css` of its own, which replaces it whole where only the runtime could tell: write the spread before `css`";

pub(super) const CSS_PROP_VALUE: &str = "it must be a style object, CSS text, a class `css()` gives, or a function of the theme giving one, or an array or condition of them";

/// A style object declared below the top level that styles read, and code
/// elsewhere reads too
pub(super) fn local_style_error(name: &str) -> String {
    format!(
        "Cannot read `{name}` as styles at build time: it is also read elsewhere, where code may change it, so use it only as styles, or declare it with `const` at the top level of the module"
    )
}

pub(super) const LOCAL_STYLES: &str = "a style object it composes must be written in it, or declared with `const` at the top level of the module, where the build reads it";

pub(super) const CLASS_NAMES_CHILD: &str =
    "it takes only a child function of `{ css, cx, theme }` giving what it renders at once";

pub(super) const CLASS_NAMES_CALL: &str = "the `css` and `cx` its child function takes can only be called, as the build compiles each call";

pub(super) const CLASS_NAMES_PART: &str = "`css` and `cx` compose only style objects, CSS text, classes, calls of them, or arrays or conditions of these";

pub(super) const CLASS_NAMES_CLASS_MAP: &str =
    "an object `cx` takes must give each class a condition, as `{ name: condition }`";

/// The `css` prop of the styled component `element` sets what its own styles
/// set, which the build cannot order there
pub(super) fn css_prop_override_error(element: &str) -> String {
    format!(
        "`css` on `<{element}>` overrides styles `{element}` sets, which the build orders only for a styled component rendering a tag with no attrs or props read, given no spread, `as` or `forwardedAs`: move these styles into `styled({element})(...)`"
    )
}

pub(super) fn spread_error(api: &str, spread: &oxc_ast::ast::SpreadElement<'_>) -> (u32, String) {
    (
        spread.span.start,
        build_time_error(
            api,
            &format!("...{}", readable_code(&spread.argument)),
            "write every entry out, as its keys must be known",
        ),
    )
}

pub(super) fn key_error(api: &str, key: &PropertyKey<'_>) -> (u32, String) {
    let code = key.as_expression().map_or_else(String::new, readable_code);
    (
        oxc_span::GetSpan::span(key).start,
        build_time_error(api, &format!("[{code}]"), "its keys must be known"),
    )
}

pub(super) fn readable_argument(argument: &Argument<'_>) -> String {
    if let Argument::SpreadElement(spread) = argument {
        return format!("...{}", readable_code(&spread.argument));
    }
    argument
        .as_expression()
        .map_or_else(String::new, readable_code)
}

/// `value` as class names at runtime: a class string, a falsy value, or an
/// array of them nested to any depth
pub(super) fn runtime_classes<'a>(
    builder: &AstBuilder<'a>,
    value: &Expression<'a>,
) -> Expression<'a> {
    let method = |object: Expression<'a>, name: &'static str, argument: Expression<'a>| {
        let mut arguments = oxc_allocator::Vec::with_capacity_in(1, builder);
        arguments.push(Argument::from(argument));
        Expression::new_call_expression(
            SPAN,
            Expression::StaticMemberExpression(StaticMemberExpression::boxed(
                SPAN,
                object,
                IdentifierName::new(SPAN, name, builder),
                false,
                builder,
            )),
            None::<oxc_allocator::Box<'_, oxc_ast::ast::TSTypeParameterInstantiation<'_>>>,
            arguments,
            false,
            builder,
        )
    };
    let mut elements = oxc_allocator::Vec::with_capacity_in(1, builder);
    elements.push(value.clone_in(builder.allocator()).into());
    let array = Expression::new_array_expression(SPAN, elements, builder);
    let flat = method(
        array,
        "flat",
        Expression::new_identifier(SPAN, "Infinity", builder),
    );
    let filtered = method(
        flat,
        "filter",
        Expression::new_identifier(SPAN, "Boolean", builder),
    );
    method(
        filtered,
        "join",
        Expression::new_string_literal(SPAN, " ", None, builder),
    )
}

pub(super) fn unplaced_error(expression: &Expression<'_>) -> String {
    format!(
        "Cannot place `{}` at build time: an interpolation in a selector or a property name must be a literal or a constant",
        readable_code(expression)
    )
}

pub(super) fn uncomposable_error(arguments: &[Argument<'_>]) -> String {
    let arguments: Vec<String> = arguments.iter().map(readable_argument).collect();
    format!(
        "Cannot compose `{}` at build time: each style must be a rule object, a class, or a condition choosing between them",
        arguments.join(", ")
    )
}

fn collect_style_parts<'b, 'a>(
    ast_builder: &AstBuilder<'a>,
    expression: &'b Expression<'a>,
    parts: &mut Vec<StylePart<'b, 'a>>,
    classes: &mut Vec<Expression<'a>>,
) -> Option<()> {
    let clone = |expression: &Expression<'a>| expression.clone_in(ast_builder.allocator());
    let class = |branch: &Branch<'b, 'a>| match branch {
        Branch::Class(class) => Some(clone(class)),
        _ => None,
    };
    let rules = |branch: &Branch<'b, 'a>| match branch {
        Branch::Rules(object) => Some(*object),
        _ => None,
    };
    let (test, class_true, rules_true, class_false, rules_false) =
        match unwrap_syntax_only(expression) {
            Expression::ArrayExpression(array) => {
                for element in &array.elements {
                    let expression = match element {
                        ArrayExpressionElement::SpreadElement(spread) => {
                            match unwrap_syntax_only(&spread.argument) {
                                array @ Expression::ArrayExpression(_) => array,
                                _ => return None,
                            }
                        }
                        element => element.as_expression()?,
                    };
                    collect_style_parts(ast_builder, expression, parts, classes)?;
                }
                return Some(());
            }
            Expression::LogicalExpression(logical) if logical.operator == LogicalOperator::And => {
                let right = branch(&logical.right)?;
                (
                    clone(&logical.left),
                    class(&right),
                    rules(&right),
                    None,
                    None,
                )
            }
            // `left || right` and `left ?? right`: `left` while it applies, `right`
            // otherwise
            Expression::LogicalExpression(logical) => match branch(&logical.left)? {
                Branch::Rules(object) => {
                    parts.push(StylePart::Rules(object));
                    return Some(());
                }
                Branch::Empty => {
                    if logical.operator == LogicalOperator::Coalesce
                        && matches!(
                            unwrap_syntax_only(&logical.left),
                            Expression::BooleanLiteral(_)
                        )
                    {
                        return Some(());
                    }
                    return collect_style_parts(ast_builder, &logical.right, parts, classes);
                }
                Branch::Class(left) => {
                    let right = branch(&logical.right)?;
                    let test = if logical.operator == LogicalOperator::Or {
                        clone(left)
                    } else {
                        Expression::new_binary_expression(
                            SPAN,
                            clone(left),
                            BinaryOperator::Inequality,
                            Expression::new_null_literal(SPAN, ast_builder),
                            ast_builder,
                        )
                    };
                    (
                        test,
                        Some(string_class(ast_builder, left)),
                        None,
                        class(&right),
                        rules(&right),
                    )
                }
            },
            Expression::ConditionalExpression(conditional) => {
                let (consequent, alternate) = (
                    branch(&conditional.consequent)?,
                    branch(&conditional.alternate)?,
                );
                (
                    clone(&conditional.test),
                    class(&consequent),
                    rules(&consequent),
                    class(&alternate),
                    rules(&alternate),
                )
            }
            _ => {
                match branch(expression)? {
                    Branch::Rules(object) => parts.push(StylePart::Rules(object)),
                    Branch::Class(class) => classes.push(clone(class)),
                    Branch::Empty => {}
                }
                return Some(());
            }
        };
    if class_true.is_some() || class_false.is_some() {
        let empty = || Expression::new_string_literal(SPAN, "", None, ast_builder);
        classes.push(Expression::new_conditional_expression(
            SPAN,
            clone(&test),
            class_true.unwrap_or_else(empty),
            class_false.unwrap_or_else(empty),
            ast_builder,
        ));
    }
    if rules_true.is_some() || rules_false.is_some() {
        parts.push(StylePart::Conditional {
            test,
            consequent: rules_true,
            alternate: rules_false,
        });
    }
    Some(())
}
/// Merge `test ? consequent : alternate` into `merged` one property at a time,
/// so each property becomes `test ? value : fallback` over what came before.
/// A class per branch would not do: which of two atomic classes wins depends on
/// the stylesheet order, not on the order they were composed in.
fn merge_conditional_properties<'a>(
    ast_builder: &AstBuilder<'a>,
    merged: &mut oxc_allocator::Vec<'a, ObjectPropertyKind<'a>>,
    test: &Expression<'a>,
    consequent: &[ObjectPropertyKind<'a>],
    alternate: &[ObjectPropertyKind<'a>],
) -> Option<()> {
    let mut keys: Vec<Cow<'_, str>> = Vec::new();
    for property in consequent.iter().chain(alternate) {
        let key = static_property(property)?.0;
        if !keys.contains(&key) {
            keys.push(key);
        }
    }
    for key in keys {
        let previous = merged
            .iter()
            .position(|property| static_property(property).is_some_and(|(k, _)| k == key))
            .map(|index| merged.remove(index));
        let fallback = previous
            .as_ref()
            .and_then(static_property)
            .map(|(_, property)| &property.value);
        let (when_true, when_false) = (
            find_property(consequent, &key),
            find_property(alternate, &key),
        );
        let source = when_true.or(when_false)?;
        let when_true = when_true.map(|property| &property.value);
        let when_false = when_false.map(|property| &property.value);
        let value = if [when_true, when_false, fallback]
            .iter()
            .any(|value| matches!(value, Some(Expression::ObjectExpression(_))))
        {
            let mut nested = oxc_allocator::Vec::new_in(ast_builder);
            merge_style_properties(
                ast_builder,
                &mut nested,
                object_properties(fallback)?,
                false,
            );
            merge_conditional_properties(
                ast_builder,
                &mut nested,
                test,
                object_properties(when_true)?,
                object_properties(when_false)?,
            )?;
            Expression::new_object_expression(SPAN, nested, ast_builder)
        } else {
            let (when_true, when_false) = (when_true.or(fallback), when_false.or(fallback));
            Expression::new_conditional_expression(
                SPAN,
                test.clone_in(ast_builder.allocator()),
                value_or_undefined(ast_builder, when_true),
                value_or_undefined(ast_builder, when_false),
                ast_builder,
            )
        };
        let mut property = source.clone_in(ast_builder.allocator());
        property.value = value;
        merged.push(ObjectPropertyKind::ObjectProperty(property));
    }
    Some(())
}

fn find_property<'b, 'a>(
    properties: &'b [ObjectPropertyKind<'a>],
    key: &str,
) -> Option<&'b oxc_allocator::Box<'a, ObjectProperty<'a>>> {
    properties
        .iter()
        .filter_map(static_property)
        .find_map(|(k, property)| (k == key).then_some(property))
}

fn object_properties<'b, 'a>(
    value: Option<&'b Expression<'a>>,
) -> Option<&'b [ObjectPropertyKind<'a>]> {
    match value {
        None => Some(&[]),
        Some(Expression::ObjectExpression(object)) => Some(&object.properties),
        Some(_) => None,
    }
}

fn value_or_undefined<'a>(
    ast_builder: &AstBuilder<'a>,
    value: Option<&Expression<'a>>,
) -> Expression<'a> {
    value.map_or_else(
        || Expression::new_identifier(SPAN, "undefined", ast_builder),
        |value| value.clone_in(ast_builder.allocator()),
    )
}
fn static_property<'b, 'a>(
    property: &'b ObjectPropertyKind<'a>,
) -> Option<(Cow<'b, str>, &'b oxc_allocator::Box<'a, ObjectProperty<'a>>)> {
    match property {
        ObjectPropertyKind::ObjectProperty(property) if !property.key.is_computed() => {
            Some((get_str_by_property_key(&property.key)?, property))
        }
        _ => None,
    }
}

fn merge_style_properties<'a>(
    ast_builder: &AstBuilder<'a>,
    merged: &mut oxc_allocator::Vec<'a, ObjectPropertyKind<'a>>,
    properties: &[ObjectPropertyKind<'a>],
    keep_position: bool,
) {
    for property in properties {
        let existing = match property {
            ObjectPropertyKind::ObjectProperty(property) if !property.key.is_computed() => {
                get_str_by_property_key(&property.key).and_then(|key| {
                    merged.iter().position(|existing| {
                        matches!(existing, ObjectPropertyKind::ObjectProperty(existing)
                            if !existing.key.is_computed()
                                && get_str_by_property_key(&existing.key).as_deref() == Some(key.as_ref()))
                    })
                })
            }
            _ => None,
        };
        let Some(index) = existing else {
            merged.push(property.clone_in(ast_builder.allocator()));
            continue;
        };
        let previous = merged.remove(index);
        let replacement = if let (
            ObjectPropertyKind::ObjectProperty(previous),
            ObjectPropertyKind::ObjectProperty(next),
        ) = (&previous, property)
            && let (Expression::ObjectExpression(before), Expression::ObjectExpression(after)) =
                (&previous.value, &next.value)
        {
            let mut nested = oxc_allocator::Vec::new_in(ast_builder);
            let layers = get_str_by_property_key(&next.key).as_deref() == Some("@layer");
            merge_style_properties(ast_builder, &mut nested, &before.properties, layers);
            merge_style_properties(ast_builder, &mut nested, &after.properties, layers);
            let mut combined = next.clone_in(ast_builder.allocator());
            combined.value = Expression::new_object_expression(SPAN, nested, ast_builder);
            ObjectPropertyKind::ObjectProperty(combined)
        } else {
            property.clone_in(ast_builder.allocator())
        };
        if keep_position {
            merged.insert(index, replacement);
        } else {
            merged.push(replacement);
        }
    }
}

/// Borrowing variant of [`get_string_by_property_key`].
///
/// For a `StaticIdentifier` key this returns `Cow::Borrowed`, avoiding the heap
/// allocation the owned variant pays on every prop just to read its key name.
/// The literal fallback also borrows where possible: `get_key_by_literal_expression`
/// returns `Cow::Borrowed` for string/boolean-literal keys and only allocates
/// (`Cow::Owned`) for numeric/template keys it must synthesize.
pub(super) fn get_str_by_property_key<'k>(key: &PropertyKey<'k>) -> Option<Cow<'k, str>> {
    if let PropertyKey::StaticIdentifier(ident) = key {
        Some(Cow::Borrowed(ident.name.as_str()))
    } else if let Some(name) = static_literal_key(key) {
        Some(name)
    } else if let Some(s) = key.as_expression() {
        get_key_by_literal_expression(s)
    } else {
        None
    }
}

/// The text a non-computed literal key spells, `"a"` and `1` in `{ "a": 0, 1: 0 }`,
/// read as [`get_key_by_literal_expression`] reads the same literal written computed.
pub(super) fn static_literal_key<'k>(key: &PropertyKey<'k>) -> Option<Cow<'k, str>> {
    match key {
        PropertyKey::StaticStringLiteral(text) => text.value.as_str().map(Cow::Borrowed),
        PropertyKey::StaticNumericLiteral(number) => {
            Some(Cow::Owned(js_number_string(number.value)))
        }
        _ => None,
    }
}

pub(super) fn get_string_by_property_key(key: &PropertyKey) -> Option<String> {
    get_str_by_property_key(key).map(Cow::into_owned)
}

pub const fn gcd(mut a: u32, mut b: u32) -> u32 {
    while b != 0 {
        (a, b) = (b, a % b);
    }
    a
}

#[cfg(test)]
#[allow(clippy::expect_used, clippy::unwrap_used)]
mod tests {
    use oxc_allocator::{FromIn, Vec};
    use oxc_ast::ast::{
        JSXAttribute, JSXAttributeName, JSXClosingElement, JSXElementName, JSXOpeningElement, Str,
        TSTypeParameterInstantiation, TemplateElement,
    };

    use super::*;

    #[test]
    fn test_is_vanilla_extract_file() {
        assert!(is_vanilla_extract_file("styles.css.ts"));
        assert!(is_vanilla_extract_file("theme.css.js"));
        assert!(is_vanilla_extract_file("path/to/styles.css.ts"));
        assert!(!is_vanilla_extract_file("styles.ts"));
        assert!(!is_vanilla_extract_file("styles.css"));
        assert!(!is_vanilla_extract_file("component.tsx"));
    }

    #[test]
    fn test_convert_value() {
        assert_eq!(convert_value("1px").as_ref(), "1px");
        assert_eq!(convert_value("1%").as_ref(), "1%");
        assert_eq!(convert_value("foo").as_ref(), "foo");
        assert_eq!(convert_value("4").as_ref(), "16px");
        // Non-numeric values borrow the input; only the numeric branch allocates.
        assert!(matches!(convert_value("foo"), Cow::Borrowed(_)));
        assert!(matches!(convert_value("4"), Cow::Owned(_)));
    }

    #[test]
    fn test_js_number_literal() {
        let allocator = Allocator::default();
        for (source, expected) in [
            ("8", Some(8.0)),
            ("(8)", Some(8.0)),
            ("+8", Some(8.0)),
            ("-8", Some(-8.0)),
            ("-(1.5)", Some(-1.5)),
            ("!8", None),
            ("'8'", None),
            ("-x", None),
        ] {
            let expression = Parser::new(&allocator, source, SourceType::ts())
                .parse_expression()
                .unwrap();
            assert_eq!(js_number_literal(&expression), expected, "{source}");
        }
        assert!(is_unitless_key("lineHeight"));
        assert!(is_unitless_key("--gap"));
        assert!(is_unitless_key("0"));
        assert!(!is_unitless_key("padding"));
        assert!(keeps_bare_number("lineHeight"));
        assert!(keeps_bare_number("p"));
        assert!(keeps_bare_number("mx"));
        assert!(!keeps_bare_number("padding"));
        assert!(!keeps_bare_number("backgroundColor"));
        assert!(!keeps_bare_number("WebkitTextStrokeWidth"));
    }

    #[rstest::rstest]
    #[case("msFlex")]
    #[case("msFlexOrder")]
    #[case("msFlexPositive")]
    #[case("msFlexNegative")]
    #[case("WebkitBoxFlex")]
    #[case("WebkitBoxOrdinalGroup")]
    #[case("msGridColumnSpan")]
    #[case("msGridRowSpan")]
    #[case("MozTabSize")]
    #[case("WebkitLineClamp")]
    fn numeric_css_08_shared_callers_keep_vendor_numbers(#[case] key: &str) {
        let kebab = to_kebab_case(key);
        for spelling in [key, kebab.as_ref(), &format!("-{kebab}")] {
            assert!(is_unitless_key(spelling), "{spelling}");
            assert!(keeps_bare_number(spelling), "{spelling}");
        }
    }

    #[rstest::rstest]
    #[case("flex", true, true)]
    #[case("flexGrow", true, true)]
    #[case("flexShrink", true, true)]
    #[case("flexBasis", false, false)]
    #[case("WebkitFlexBasis", false, false)]
    #[case("WebkitTextStrokeWidth", false, false)]
    #[case("unknown-flex", false, false)]
    #[case("--ms-flex", true, true)]
    #[case("p", false, true)]
    #[case("mx", false, true)]
    #[case("padding", false, false)]
    fn numeric_css_08_shared_callers_preserve_existing_units(
        #[case] key: &str,
        #[case] unitless: bool,
        #[case] bare: bool,
    ) {
        assert_eq!(is_unitless_key(key), unitless);
        assert_eq!(keeps_bare_number(key), bare);
    }

    #[test]
    fn test_is_pure_and_suspends() {
        use oxc_ast_visit::Visit;
        let allocator = Allocator::default();
        for (source, pure) in [
            ("true", true),
            ("null", true),
            ("1", true),
            ("1n", true),
            ("'a'", true),
            ("/a/", true),
            ("a", true),
            ("this", true),
            ("() => f()", true),
            ("function () { f(); }", true),
            ("`a${b}`", true),
            ("`a${f()}`", false),
            ("a.b", true),
            ("a[b]", true),
            ("a[f()]", false),
            ("-a", true),
            ("delete a.b", false),
            ("a + b", true),
            ("a || f()", false),
            ("a ? b : c", true),
            ("[a, , ...b]", true),
            ("[f()]", false),
            ("({ a, [b]: c, get d() { return f(); }, ...e })", true),
            ("({ [f()]: 1 })", false),
            ("({ ...f() })", false),
            ("(a)", true),
            ("a as T", true),
            ("a satisfies T", true),
            ("a!", true),
            ("<T>a", true),
            ("f()", false),
            ("new A()", false),
            ("a = 1", false),
            ("a++", false),
            ("tag`a`", false),
        ] {
            let expression = Parser::new(&allocator, source, SourceType::ts())
                .parse_expression()
                .unwrap();
            assert_eq!(is_pure(&expression), pure, "{source}");
        }
        for (source, found) in [
            (
                "[await a, async function () { await b; }, class { m() {} }]",
                true,
            ),
            (
                "[async function () { await b; }, class { m() { f(); } }]",
                false,
            ),
            ("yield 1", true),
            ("async () => await a", false),
        ] {
            let code = format!("async function* wrapper() {{ return ({source}); }}");
            let program = Parser::new(&allocator, &code, SourceType::ts())
                .parse()
                .program;
            let Statement::FunctionDeclaration(function) = &program.body[0] else {
                panic!("{source}");
            };
            let mut suspends = Suspends::default();
            suspends.visit_statements(&function.body.as_ref().unwrap().statements);
            assert_eq!(suspends.found, found, "{source}");
        }
    }

    #[test]
    #[allow(clippy::literal_string_with_formatting_args)]
    fn test_style_arguments() {
        let allocator = Allocator::default();
        let ast_builder = AstBuilder::new_fresh(&allocator);
        let compose = |source: &str| {
            let parsed = Parser::new(&allocator, source, SourceType::tsx()).parse();
            let Statement::ExpressionStatement(statement) = &parsed.program.body[0] else {
                unreachable!()
            };
            let Expression::CallExpression(call) = &statement.expression else {
                unreachable!()
            };
            style_arguments(&ast_builder, &call.arguments).map(
                |StyleArguments { classes, rules }| {
                    (
                        classes
                            .iter()
                            .map(expression_to_code)
                            .collect::<std::vec::Vec<_>>(),
                        expression_to_code(&rules),
                    )
                },
            )
        };
        assert_eq!(compose("f({ a: 1 })"), None);
        assert_eq!(compose("f(`a: 1;`)"), None);
        assert_eq!(compose("f(...{ a: 1 })"), None);
        assert_eq!(compose("f(cond ? { a: 1 } : null)"), None);
        assert_eq!(
            compose("f(x)"),
            Some((vec!["x;".to_string()], "({});".to_string()))
        );
        assert_eq!(
            compose("f(cond ? x : { a: 1 })"),
            Some((
                vec!["cond?x:``;".to_string()],
                "({a:cond?undefined:1});".to_string()
            ))
        );
        assert_eq!(compose("f(...x)"), None);
        assert_eq!(
            compose("f([{ a: 1 }, [cond && x]])"),
            Some((vec!["cond?x:``;".to_string()], "({a:1});".to_string()))
        );
        assert_eq!(
            compose(
                "f({ a: 1, b: { c: 1 } }, cond && { a: 2, b: { d: 2 } }, flag ? { e: 1 } : null, (on ? x : { a: 3 }), off ? null : undefined)"
            ),
            Some((
                vec!["on?x:``;".to_string()],
                "({b:{c:1,d:cond?2:undefined},e:flag?1:undefined,a:on?cond?2:1:3});".to_string()
            ))
        );
        assert_eq!(compose("f({ a: 1 }, cond && y())"), None);
        assert_eq!(compose("f({ a: 1 }, flag ? y() : null)"), None);
        assert_eq!(compose("f({ a: 1 }, flag ? null : y())"), None);
        assert_eq!(compose("f({ a: 1 }, cond && { [k]: 1 })"), None);
        assert_eq!(compose("f({ b: 1 }, cond && { b: { c: 1 } })"), None);
        let classes = |classes: &[&str]| classes.iter().map(ToString::to_string).collect();
        assert_eq!(
            compose("f({ a: 1 }, cond || { a: 2 })"),
            Some((
                classes(&["cond?typeof cond===`string`?cond:``:``;"]),
                "({a:cond?1:2});".to_string()
            ))
        );
        assert_eq!(
            compose("f({ a: 1 }, cond ?? { a: 2 })"),
            Some((
                classes(&["cond!=null?typeof cond===`string`?cond:``:``;"]),
                "({a:cond!=null?1:2});".to_string()
            ))
        );
        assert_eq!(
            compose("f({ a: 1 }, 's' || 'b')"),
            Some((classes(&["`s`?`s`:`b`;"]), "({a:1});".to_string()))
        );
        assert_eq!(
            compose("f({ a: 1 }, null || { a: 2 }, false ?? { a: 3 }, { b: 1 } || x)"),
            Some((classes(&[]), "({a:2,b:1});".to_string()))
        );
        assert_eq!(compose("f({ a: 1 }, cond || y())"), None);
        assert_eq!(compose("f({ a: 1 }, y() || { a: 2 })"), None);
        assert_eq!(
            compose(
                "f([{ a: 1, b: { c: 1 }, d: { e: 1 } }, null, undefined, false, [{ a: 2, b: { f: 2 }, d: 3, [g]: 1, ...h, 'i': 1 }]], { [g]: 2, i: 2 })"
            ),
            Some((
                std::vec::Vec::new(),
                "({a:2,b:{c:1,f:2},d:3,[g]:1,...h,[g]:2,i:2});".to_string()
            ))
        );
        assert_eq!(
            compose("f([x, a.b, a[b], 'c', `d`, { e: 1 }])"),
            Some((
                ["x;", "a.b;", "a[b];", "`c`;", "`d`;"]
                    .map(ToString::to_string)
                    .to_vec(),
                "({e:1});".to_string()
            ))
        );
    }

    #[test]
    fn test_get_number_by_literal_expression() {
        let allocator = Allocator::default();
        {
            let parsed = Parser::new(&allocator, "1", SourceType::d_ts()).parse();
            assert_eq!(parsed.program.body.len(), 1);
            assert!(matches!(
                parsed.program.body[0],
                Statement::ExpressionStatement(_)
            ));
            if let Statement::ExpressionStatement(expr) = &parsed.program.body[0] {
                assert_eq!(
                    get_number_by_literal_expression(&expr.expression),
                    Some(1.0)
                );
            }
        }
        {
            let parsed = Parser::new(&allocator, "-1", SourceType::d_ts()).parse();
            assert_eq!(parsed.program.body.len(), 1);
            assert!(matches!(
                parsed.program.body[0],
                Statement::ExpressionStatement(_)
            ));
            if let Statement::ExpressionStatement(expr) = &parsed.program.body[0] {
                assert_eq!(
                    get_number_by_literal_expression(&expr.expression),
                    Some(-1.0)
                );
            }
        }
        {
            let parsed = Parser::new(&allocator, "1.5", SourceType::d_ts()).parse();
            assert_eq!(parsed.program.body.len(), 1);
            assert!(matches!(
                parsed.program.body[0],
                Statement::ExpressionStatement(_)
            ));
            if let Statement::ExpressionStatement(expr) = &parsed.program.body[0] {
                assert_eq!(
                    get_number_by_literal_expression(&expr.expression),
                    Some(1.5)
                );
            }
        }
        {
            let parsed = Parser::new(&allocator, "delete 1", SourceType::d_ts()).parse();
            assert_eq!(parsed.program.body.len(), 1);
            assert!(matches!(
                parsed.program.body[0],
                Statement::ExpressionStatement(_)
            ));
            if let Statement::ExpressionStatement(expr) = &parsed.program.body[0] {
                assert_eq!(get_number_by_literal_expression(&expr.expression), None);
            }
        }
    }

    #[test]
    fn test_jsx_expression_to_style_order() {
        let allocator = Allocator::default();
        let builder = oxc_ast::builder::AstBuilder::new_fresh(&allocator);
        assert_eq!(
            jsx_expression_to_style_order(
                JSXAttribute::new(
                    SPAN,
                    JSXAttributeName::new_identifier(SPAN, "styleOrder", &builder),
                    Some(JSXAttributeValue::new_string_literal(
                        SPAN, "1", None, &builder
                    )),
                    &builder,
                )
                .value
                .as_ref()
                .unwrap(),
                &allocator,
            )
            .as_static()
            .map(f64::from),
            Some(1.0)
        );

        assert_eq!(
            jsx_expression_to_style_order(
                JSXAttribute::new(
                    SPAN,
                    JSXAttributeName::new_identifier(SPAN, "styleOrder", &builder),
                    Some(JSXAttributeValue::new_element(
                        SPAN,
                        JSXOpeningElement::boxed(
                            SPAN,
                            JSXElementName::new_identifier(SPAN, "div", &builder),
                            Some(TSTypeParameterInstantiation::boxed(
                                SPAN,
                                Vec::new_in(&builder),
                                &builder,
                            )),
                            Vec::new_in(&builder),
                            &builder,
                        ),
                        Vec::new_in(&builder),
                        Some(JSXClosingElement::boxed(
                            SPAN,
                            JSXElementName::new_identifier(SPAN, "div", &builder),
                            &builder,
                        )),
                        &builder,
                    )),
                    &builder,
                )
                .value
                .as_ref()
                .unwrap(),
                &allocator,
            )
            .as_static()
            .map(f64::from),
            None
        );

        assert_eq!(
            jsx_expression_to_style_order(
                &JSXAttributeValue::new_expression_container(
                    SPAN,
                    Expression::new_numeric_literal(SPAN, 2.0, None, &builder).into(),
                    &builder,
                ),
                &allocator,
            )
            .as_static()
            .map(f64::from),
            Some(2.0)
        );
    }
    #[test]
    fn test_get_string_by_literal_expression() {
        let allocator = Allocator::default();
        let builder = oxc_ast::builder::AstBuilder::new_fresh(&allocator);

        let expr = Expression::new_string_literal(SPAN, "hello", None, &builder);
        assert_eq!(
            super::get_string_by_literal_expression(&expr).as_deref(),
            Some("hello")
        );

        let expr = Expression::new_numeric_literal(SPAN, 42.0, None, &builder);
        assert_eq!(
            super::get_string_by_literal_expression(&expr).as_deref(),
            Some("42")
        );

        let expr = Expression::new_boolean_literal(SPAN, true, &builder);
        assert_eq!(
            super::get_string_by_literal_expression(&expr).as_deref(),
            Some("true")
        );

        let expr = Expression::new_template_literal(
            SPAN,
            oxc_allocator::Vec::from_iter_in(
                vec![TemplateElement::new(
                    SPAN,
                    oxc_ast::ast::TemplateElementValue {
                        cooked: Some(Str::from("template").into()),
                        raw: Str::from("template"),
                    },
                    true,
                    &builder,
                )],
                &builder,
            ),
            oxc_allocator::Vec::new_in(&builder),
            &builder,
        );
        assert_eq!(
            super::get_string_by_literal_expression(&expr).as_deref(),
            Some("template")
        );

        let expr = Expression::new_template_literal(
            SPAN,
            oxc_allocator::Vec::from_iter_in(
                vec![
                    TemplateElement::new(
                        SPAN,
                        oxc_ast::ast::TemplateElementValue {
                            cooked: Some(Str::from("a").into()),
                            raw: Str::from("a"),
                        },
                        false,
                        &builder,
                    ),
                    TemplateElement::new(
                        SPAN,
                        oxc_ast::ast::TemplateElementValue {
                            cooked: Some(Str::from("b").into()),
                            raw: Str::from("b"),
                        },
                        true,
                        &builder,
                    ),
                ],
                &builder,
            ),
            oxc_allocator::Vec::from_iter_in(
                vec![Expression::new_identifier(SPAN, "x", &builder)],
                &builder,
            ),
            &builder,
        );
        assert_eq!(super::get_string_by_literal_expression(&expr), None);

        // Identifier 등 기타 타입 - None 반환
        let expr = Expression::new_identifier(SPAN, "foo", &builder);
        assert_eq!(super::get_string_by_literal_expression(&expr), None);
    }

    #[rstest::rstest]
    #[case("''", Some(""))]
    #[case("'ascii'", Some("ascii"))]
    #[case("'한글'", Some("한글"))]
    #[case(r"'\uD83D\uDE00'", Some("😀"))]
    #[case(r"`\uD83D${'\uDE00'}`", Some("😀"))]
    #[case(r"`${'\uD83D'}\uDE00`", Some("😀"))]
    #[case(r"'\uD800'", None)]
    #[case(r"'\uDC00'", None)]
    #[case("'05'", Some("05"))]
    fn literal_key_preserves_utf16_when_fragments_are_complete(
        #[case] source: &str,
        #[case] expected: Option<&str>,
    ) {
        let allocator = Allocator::default();
        let expression = oxc_parser::Parser::new(&allocator, source, oxc_span::SourceType::mjs())
            .parse_expression()
            .unwrap();
        assert_eq!(
            get_key_by_literal_expression(&expression).as_deref(),
            expected
        );
    }

    #[test]
    fn surrogate_is_not_a_number_when_numeric_probe_is_optional() {
        let allocator = Allocator::default();
        let expression =
            oxc_parser::Parser::new(&allocator, r"'\uD800'", oxc_span::SourceType::mjs())
                .parse_expression()
                .unwrap();
        assert_eq!(get_number_by_literal_expression(&expression), None);
    }

    #[rstest::rstest]
    #[case("plain", Some("plain"))]
    #[case(r"a\nb", Some("a\nb"))]
    #[case(r"\uD83D\uDE00", Some("😀"))]
    #[case(r"\uD800", None)]
    #[case("` + value + `", None)]
    fn synthesized_quasi_decodes_raw_text_without_loss(
        #[case] raw: &str,
        #[case] expected: Option<&str>,
    ) {
        let allocator = Allocator::default();
        let value = template_element_value(raw, &AstBuilder::new_fresh(&allocator));
        assert_eq!(
            value.cooked.as_ref().and_then(|cooked| cooked.as_str()),
            expected
        );
        assert_eq!(value.raw.as_str(), raw);
    }

    #[test]
    fn test_merge_object_expressions() {
        let allocator = Allocator::default();
        let builder = AstBuilder::new_fresh(&allocator);
        let expressions = [
            Expression::new_identifier(SPAN, "first", &builder),
            Expression::new_identifier(SPAN, "second", &builder),
        ];

        let merged = merge_object_expressions(&builder, &expressions).unwrap();

        assert_eq!(expression_to_code(&merged), "({...first,...second});");
    }

    #[test]
    fn test_wrap_direct_call() {
        let allocator = Allocator::default();
        let builder = AstBuilder::new_fresh(&allocator);
        let expression = Expression::new_identifier(SPAN, "callback", &builder);
        let arguments = [Expression::new_identifier(SPAN, "value", &builder)];

        let wrapped = wrap_direct_call(&builder, &expression, &arguments);

        assert_eq!(expression_to_code(&wrapped), "callback(value);");
    }

    #[test]
    fn test_parsed_style_order_non_static() {
        assert_eq!(ParsedStyleOrder::None.as_static(), None);
    }

    use insta::assert_snapshot;
    use rstest::rstest;

    #[rstest]
    #[case::empty_array(&[] as &[&str], None)]
    #[case::single_identifier(&["a"], Some("[a].filter(Boolean).join()"))]
    #[case::multiple_identifiers(&["a", "b"], Some("[a, b].filter(Boolean).join()"))]
    #[case::identifier_and_string(&["className", "\"class-name\""], Some("[className, \"class-name\"].filter(Boolean).join()"))]
    fn test_wrap_array_filter(#[case] input: &[&str], #[case] _expected: Option<&str>) {
        let allocator = Allocator::default();
        let builder = oxc_ast::builder::AstBuilder::new_fresh(&allocator);

        // Create expressions from input strings
        let expressions: std::vec::Vec<oxc_ast::ast::Expression> = input
            .iter()
            .map(|s| {
                if s.starts_with('"') && s.ends_with('"') {
                    // String literal
                    let value = s.trim_matches('"');
                    Expression::new_string_literal(
                        SPAN,
                        Str::from_in(value, builder.allocator()),
                        None,
                        &builder,
                    )
                } else {
                    // Identifier
                    Expression::new_identifier(
                        SPAN,
                        Str::from_in(*s, builder.allocator()),
                        &builder,
                    )
                }
            })
            .collect();

        let result = super::wrap_array_filter(&builder, &expressions);

        if input.is_empty() {
            assert!(
                result.is_none(),
                "Expected None for empty array, but got Some"
            );
        } else {
            assert!(
                result.is_some(),
                "Expected Some, but got None for input: {input:?}"
            );
            if let Some(expr) = result {
                let code = super::expression_to_code(&expr);
                let snapshot_name = format!(
                    "wrap_array_filter_{}",
                    input.join("_").replace('"', "quote")
                );
                assert_snapshot!(snapshot_name, code);
            }
        }
    }

    #[test]
    fn test_get_str_by_property_key_variants() {
        let allocator = Allocator::default();
        let builder = AstBuilder::new_fresh(&allocator);

        // Static identifier: borrowed straight out of the AST.
        let ident = PropertyKey::new_static_identifier(SPAN, "color", &builder);
        assert_eq!(get_str_by_property_key(&ident).as_deref(), Some("color"));

        // Expression key: resolved through the literal reader.
        let literal = PropertyKey::new_string_literal(SPAN, "padding", None, &builder);
        assert_eq!(
            get_str_by_property_key(&literal).as_deref(),
            Some("padding")
        );

        // `#private` keys are neither a static identifier nor an expression, so
        // there is no name to read.
        let private = PropertyKey::new_private_identifier(SPAN, "secret", &builder);
        assert_eq!(get_str_by_property_key(&private), None);
    }
}

#[cfg(test)]
#[path = "style_arguments_spread_tests.rs"]
mod style_arguments_spread_tests;
