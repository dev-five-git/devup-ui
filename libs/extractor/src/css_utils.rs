use std::borrow::Cow;
use std::collections::BTreeMap;
use std::fmt::Write as _;

use crate::utils::{
    get_key_by_literal_expression, get_str_by_property_key, get_string_by_literal_expression,
    readable_code, runtime_value_error, wrap_direct_call,
};
use css::{
    at_rule::split_at_rule_key,
    optimize_multi_css_value::{check_multi_css_optimize, optimize_multi_css_value},
    quoted::{
        QuoteState, find_unquoted, rfind_unquoted, split_unquoted, string_end, trim_css,
        unquoted_bytes,
    },
    rm_css_comment::rm_css_comment,
    style_selector::{StyleSelector, split_selector_list},
};
use oxc_allocator::Allocator;
use oxc_span::{GetSpan, SPAN};

use crate::utils::expression_to_code;
use oxc_ast::ast::BindingPattern;
use oxc_ast::ast::Expression;
use oxc_ast::ast::{TemplateElement, TemplateLiteral};
use oxc_ast::builder::AstBuilder;

mod component_layer_objects;
#[cfg(test)]
mod component_layer_policy_tests;
#[cfg(test)]
mod component_layer_tests;
mod component_layers;
mod layer_blocks;
mod layer_names;
pub(crate) use component_layer_objects::object_layer_errors;
pub(crate) use component_layers::{expression_layer_errors, nest_layer, template_layer_errors};
pub(crate) use layer_names::parse as parse_layer_name;
#[path = "implicit_props_theme.rs"]
mod implicit_props_theme;

#[path = "theme_callback.rs"]
mod theme_callback;

pub(crate) use implicit_props_theme::reads as reads_implicit_props_theme;

use crate::extract_style::{
    extract_dynamic_style::ExtractDynamicStyle, extract_static_style::ExtractStaticStyle,
    extract_style_value::ExtractStyleValue,
};

#[derive(Debug, PartialEq, Clone, Eq, Hash, Ord, PartialOrd)]
pub enum CssToStyleResult {
    Static(ExtractStaticStyle),
    Dynamic(ExtractDynamicStyle),
}

impl From<CssToStyleResult> for ExtractStyleValue {
    fn from(value: CssToStyleResult) -> Self {
        match value {
            CssToStyleResult::Static(style) => ExtractStyleValue::Static(style),
            CssToStyleResult::Dynamic(style) => ExtractStyleValue::Dynamic(style),
        }
    }
}

pub fn rm_last_semi_colon(code: &str) -> &str {
    code.trim_end_matches(';')
}

/// Resolve a styled-components theme accessor to the CSS variable it reads.
///
/// `p => p.theme.colors.brand` and `({ theme }) => theme.colors.brand` both mean
/// "whatever `ThemeProvider` declared for `colors.brand`", which `ThemeProvider`
/// publishes as `--colors-brand`. Reading it as a build-time `var()` keeps the
/// style static; left alone the arrow would be called with the element's props,
/// which carry no `theme`, and silently evaluate to `undefined`.
pub(crate) fn theme_var_reference(expr: &Expression<'_>) -> Option<String> {
    use oxc_ast_visit::Visit;
    struct Defaults(bool);
    impl<'a> Visit<'a> for Defaults {
        fn visit_assignment_pattern(&mut self, _: &oxc_ast::ast::AssignmentPattern<'a>) {
            self.0 = true;
        }
    }
    let (params, body) = match expr {
        Expression::ArrowFunctionExpression(arrow) if !arrow.r#async => {
            (&arrow.params, arrow.body.as_expression()?)
        }
        Expression::FunctionExpression(function) if !function.r#async && !function.generator => (
            &function.params,
            crate::css_prop::returned(function.body.as_deref()?)?,
        ),
        _ => return None,
    };
    let [param] = params.items.as_slice() else {
        return None;
    };
    let mut defaults = Defaults(false);
    defaults.visit_binding_pattern(&param.pattern);
    if params.rest.is_some() || param.initializer.is_some() || defaults.0 {
        return None;
    }
    theme_leaf_reference(params, body)
}

/// Map a leaf without erasing its enclosing callback's parameter evaluation.
pub(crate) fn theme_leaf_reference(
    params: &oxc_ast::ast::FormalParameters<'_>,
    body: &Expression<'_>,
) -> Option<String> {
    let root = theme_root(&params.items.first()?.pattern)?;

    let mut path: Vec<Cow<'_, str>> = Vec::new();
    let mut cursor = body;
    loop {
        match cursor {
            Expression::StaticMemberExpression(member) => {
                path.push(Cow::Borrowed(member.property.name.as_str()));
                cursor = &member.object;
            }
            // `theme.space[2]` and `theme.colors['brand']` read a key the build knows
            Expression::ComputedMemberExpression(member) => {
                path.push(get_key_by_literal_expression(&member.expression)?);
                cursor = &member.object;
            }
            Expression::Identifier(ident) => {
                let matches_root = match root {
                    ThemeRoot::Props(name) | ThemeRoot::Theme(name) => ident.name.as_str() == name,
                };
                if !matches_root {
                    return None;
                }
                break;
            }
            _ => return None,
        }
    }
    if matches!(root, ThemeRoot::Props(_)) && path.pop()? != "theme" {
        return None;
    }
    if path.is_empty() {
        return None;
    }
    path.reverse();
    Some(format!("var(--{})", path.join("-")))
}

/// Whether the style function `expr` reads the theme in a way
/// [`theme_var_reference`] cannot turn into a CSS variable, such as
/// `p => p.theme.brand()` or `({ theme }) => theme.space[i]`: no theme object
/// exists at runtime, so it would read `undefined` or throw
pub(crate) fn reads_unmapped_theme(expr: &Expression<'_>) -> bool {
    use oxc_ast_visit::{Visit, walk};
    struct ThemeReads<'n> {
        root: ThemeRoot<'n>,
        found: bool,
    }
    impl<'a> Visit<'a> for ThemeReads<'_> {
        fn visit_static_member_expression(
            &mut self,
            it: &oxc_ast::ast::StaticMemberExpression<'a>,
        ) {
            if it.property.name == "theme"
                && matches!(self.root, ThemeRoot::Props(name)
                    if matches!(&it.object, Expression::Identifier(object) if object.name == name))
            {
                self.found = true;
            }
            walk::walk_static_member_expression(self, it);
        }
        fn visit_computed_member_expression(
            &mut self,
            it: &oxc_ast::ast::ComputedMemberExpression<'a>,
        ) {
            if get_string_by_literal_expression(&it.expression).is_some_and(|key| key == "theme")
                && matches!(self.root, ThemeRoot::Props(name)
                    if matches!(&it.object, Expression::Identifier(object) if object.name == name))
            {
                self.found = true;
            }
            walk::walk_computed_member_expression(self, it);
        }
        fn visit_identifier_reference(&mut self, it: &oxc_ast::ast::IdentifierReference<'a>) {
            if matches!(self.root, ThemeRoot::Theme(name) if it.name == name) {
                self.found = true;
            }
        }
    }
    if reads_implicit_props_theme(expr) {
        return true;
    }
    let Some(theme_callback::Callback { params, body }) = theme_callback::Callback::read(expr)
    else {
        return false;
    };
    let Some(param) = params.items.first() else {
        return false;
    };
    let Some(root) = theme_root(&param.pattern) else {
        return false;
    };
    if theme_var_reference(expr).is_some() {
        return false;
    }
    let mut reads = ThemeReads { root, found: false };
    reads.visit_formal_parameters(params);
    match body {
        theme_callback::Body::Arrow(body) => match body {
            oxc_ast::ast::ArrowFunctionBody::FunctionBody(body) => reads.visit_function_body(body),
            body => {
                if let Some(expression) = body.as_expression() {
                    reads.visit_expression(expression);
                }
            }
        },
        theme_callback::Body::Function(body) => {
            if let Some(body) = body {
                reads.visit_function_body(body);
            }
        }
    }
    reads.found
}

/// The build error for a theme read [`reads_unmapped_theme`] finds
pub(crate) fn unmapped_theme_error(api: &str, expr: &Expression<'_>) -> (u32, String) {
    (
        expr.span().start,
        crate::utils::build_time_error(
            api,
            &readable_code(expr),
            "a theme read must be a path of names or literal keys, such as `p => p.theme.colors.brand` or `({ theme }) => theme.space[2]`, which reads the CSS variable `ThemeProvider` declares; compute other values outside the style",
        ),
    )
}

#[derive(Clone, Copy)]
enum ThemeRoot<'a> {
    Props(&'a str),
    Theme(&'a str),
}

/// The props parameter or the local binding destructured from its theme.
fn theme_root<'p>(pattern: &'p BindingPattern<'_>) -> Option<ThemeRoot<'p>> {
    match pattern {
        BindingPattern::BindingIdentifier(identifier) => {
            Some(ThemeRoot::Props(identifier.name.as_str()))
        }
        BindingPattern::ObjectPattern(object) => object.properties.iter().find_map(|property| {
            let mut value = &property.value;
            while let BindingPattern::AssignmentPattern(default) = value {
                value = &default.left;
            }
            let BindingPattern::BindingIdentifier(identifier) = value else {
                return None;
            };
            get_str_by_property_key(&property.key)
                .is_some_and(|key| key == "theme")
                .then_some(ThemeRoot::Theme(identifier.name.as_str()))
        }),
        _ => None,
    }
}

/// Convert a dynamic template-literal expression into identifier code,
/// wrapping arrow/function expressions in a direct call with `rest` and
/// trimming the trailing semicolon.
fn dynamic_expr_code<'a>(expr: &Expression<'a>, allocator: &'a Allocator) -> String {
    let is_function = matches!(
        expr,
        Expression::ArrowFunctionExpression(_) | Expression::FunctionExpression(_)
    );
    let code = if is_function {
        let ast_builder = AstBuilder::new_fresh(allocator);
        expression_to_code(&wrap_direct_call(
            &ast_builder,
            expr,
            &[Expression::new_identifier(SPAN, "rest", &ast_builder)],
        ))
    } else {
        expression_to_code(expr)
    };
    rm_last_semi_colon(&code).to_string()
}

pub fn css_to_style_literal(
    css: &TemplateLiteral<'_>,
    level: u8,
    selector: &Option<StyleSelector>,
) -> Vec<CssToStyleResult> {
    css_to_style_template(css, level, selector).styles
}

/// The declarations of a CSS template, and the interpolations that are not the
/// value of one
#[derive(Debug, Default)]
pub struct TemplateStyles {
    pub styles: Vec<CssToStyleResult>,
    /// Indexes of the interpolations standing where a declaration would, such
    /// as a mixin
    pub statements: Vec<usize>,
    /// Indexes of the interpolations in a selector or a property name
    pub unplaced: Vec<usize>,
}

#[derive(Clone, Copy)]
pub(crate) enum Place {
    Value,
    Statement,
    Other,
}

/// Where an interpolation stands, from the CSS written before and after it
pub(crate) fn interpolation_place(before: &str, after: &[TemplateElement<'_>]) -> Place {
    let mut scan = Placement::default();
    scan.feed(before);
    let head = (scan.colon, !scan.text_in_head);
    let end = after
        .iter()
        .find_map(|quasi| scan.feed(quasi.value.raw.as_str()));
    placement(
        head,
        end,
        after
            .iter()
            .find_map(|quasi| quasi.value.raw.chars().next()),
    )
}

#[derive(Default)]
struct Placement {
    quotes: QuoteState,
    colon: bool,
    text_in_head: bool,
    depth: usize,
}
impl Placement {
    fn feed(&mut self, text: &str) -> Option<u8> {
        let mut first = None;
        let mut head = None;
        for (index, byte) in text.bytes().enumerate() {
            if !self.quotes.is_syntax(byte) {
                continue;
            }
            match byte {
                b';' | b'{' | b'}' => {
                    if first.is_none() {
                        first = Some(byte);
                    }
                    head = Some(index + 1);
                    self.colon = false;
                    if byte == b'{' {
                        self.depth += 1;
                    }
                    if byte == b'}' {
                        self.depth = self.depth.saturating_sub(1);
                    }
                }
                b':' => self.colon = true,
                _ => {}
            }
        }
        self.text_in_head = head.map_or_else(
            || self.text_in_head || !text.trim().is_empty(),
            |head| !text[head..].trim().is_empty(),
        );
        first
    }
}

fn placement((colon, blank): (bool, bool), end: Option<u8>, next: Option<char>) -> Place {
    if end == Some(b'{') {
        Place::Other
    } else if colon {
        Place::Value
    } else if blank && next.is_none_or(|character| character.is_whitespace() || character == ';') {
        Place::Statement
    } else {
        Place::Other
    }
}

/// One linear scan shared by template admission and source-order capture.
pub(crate) fn template_interpolation_places(template: &TemplateLiteral<'_>) -> Vec<(Place, usize)> {
    let mut scan = Placement::default();
    let states: Vec<_> = template
        .quasis
        .iter()
        .map(|quasi| {
            let first = scan.feed(quasi.value.raw.as_str());
            ((scan.colon, !scan.text_in_head), scan.depth, first)
        })
        .collect();
    let mut result = vec![(Place::Other, 0); template.expressions.len()];
    let (mut end, mut next) = (None, None);
    for index in (0..states.len()).rev() {
        let (head, depth, first) = states[index];
        if let Some(result) = result.get_mut(index) {
            *result = (placement(head, end, next), depth);
        }
        end = first.or(end);
        next = template.quasis[index].value.raw.chars().next().or(next);
    }
    result
}

/// The CSS text of a template whose interpolations must all be known at build
/// time, as `api` has no element to set a runtime value on; the error is at
/// the offset of the first that is not
pub(crate) fn template_css_text(
    css: &TemplateLiteral<'_>,
    api: &str,
) -> Result<String, (u32, String)> {
    let mut text = String::new();
    for (index, quasi) in css.quasis.iter().enumerate() {
        text.push_str(&quasi.value.raw);
        if let Some(expression) = css.expressions.get(index) {
            let value = get_string_by_literal_expression(expression)
                .map(Cow::into_owned)
                .or_else(|| theme_var_reference(expression))
                .ok_or_else(|| {
                    (
                        expression.span().start,
                        runtime_value_error(api, &readable_code(expression)),
                    )
                })?;
            text.push_str(&value);
        }
    }
    Ok(text)
}

pub fn css_to_style_template(
    css: &TemplateLiteral<'_>,
    level: u8,
    selector: &Option<StyleSelector>,
) -> TemplateStyles {
    let mut styles = vec![];

    // If there are no expressions, just process quasis as static CSS
    if css.expressions.is_empty() {
        for quasi in &css.quasis {
            styles.extend(
                css_to_style(&quasi.value.raw, level, selector)
                    .into_iter()
                    .map(CssToStyleResult::Static),
            );
        }
        return TemplateStyles {
            styles,
            ..TemplateStyles::default()
        };
    }
    let mut statements = vec![];
    let mut unplaced = vec![];

    // Process template literal with expressions
    // Template literal format: `text ${expr1} text ${expr2} text`
    // We need to parse CSS and identify where expressions are used

    // Build a combined CSS string with unique placeholders for expressions
    // Use a format that won't conflict with actual CSS values.
    // Build directly into one pre-sized buffer instead of collecting owned
    // `String`s into a `Vec` and `join`ing them: that avoids one heap
    // allocation per quasi, the `Vec` itself, and the `join` output copy.
    let quasi_len: usize = css.quasis.iter().map(|q| q.value.raw.len()).sum();
    // Each placeholder is `__EXPR_{i}__` = `9 + digits` bytes (11 for a
    // single-digit index). Budget the realistic single-digit shape (`* 11`),
    // which is exact for indices 0-9 (the common/bench case) and only
    // grow-reallocs once for a template with >9 interpolations. Capacity-only;
    // output byte-identical.
    let mut combined_css = String::with_capacity(quasi_len + css.expressions.len() * 11);
    let mut expression_map =
        rustc_hash::FxHashMap::with_capacity_and_hasher(css.expressions.len(), Default::default());

    // One reused scratch buffer for the `__EXPR_{i}__` placeholder text. Building
    // the key here (`.clear()` + `write!`) and `.clone()`ing it into the map avoids
    // a fresh `format!` temporary per expression; the map still owns one `String`
    // per distinct key (unavoidable). Same reused-scratch-buffer pattern as
    // `class_num_for_key` / `token_levels`.
    let mut key_buf = String::new();
    for (i, quasi) in css.quasis.iter().enumerate() {
        combined_css.push_str(&quasi.value.raw);

        // Add expression placeholder if not the last quasi. Only a value keeps a
        // placeholder: anything else is written in when known, or reported
        if i < css.expressions.len() {
            let place = interpolation_place(&combined_css, &css.quasis[i + 1..]);
            if !matches!(place, Place::Value) {
                if let Some(text) = get_string_by_literal_expression(&css.expressions[i]) {
                    combined_css.push_str(&text);
                } else if matches!(place, Place::Statement) {
                    statements.push(i);
                } else {
                    unplaced.push(i);
                }
                continue;
            }
            // Use a unique placeholder format that CSS parser won't modify.
            // Build the placeholder once into the reused scratch buffer, push it
            // into `combined_css`, then clone it as the owned map key.
            key_buf.clear();
            let _ = write!(&mut key_buf, "__EXPR_{i}__");
            combined_css.push_str(&key_buf);
            expression_map.insert(key_buf.clone(), i);
        }
    }

    // Parse CSS to extract static styles
    let static_styles = css_to_style(&combined_css, level, selector);

    // Shared allocator for AST builder used in dynamic expression processing
    let shared_allocator = Allocator::default();

    // Process each static style and check if it contains expression placeholders
    for style in static_styles {
        let value = style.value();

        // Fast path: every placeholder is `__EXPR_{i}__`, so a single shared-prefix probe
        // proves this declaration is purely static. Skip the per-style Vec allocation and the
        // full `expression_map` scan for the common no-placeholder case. This reproduces the
        // existing "found_placeholders empty && property has no placeholder" branch below.
        if !value.contains("__EXPR_") && !style.property().contains("__EXPR_") {
            styles.push(CssToStyleResult::Static(style));
            continue;
        }

        // Find all placeholders in this value. Instead of testing EVERY registered
        // `expression_map` key against `value` (O(K_total_exprs) `contains` scans, most
        // of which are absent), scan `value` for the `__EXPR_{i}__` markers actually
        // present and parse their indices directly. Each marker slice is borrowed from
        // `value` itself (alive for this whole iteration) and is byte-identical to the
        // corresponding `expression_map` key, so downstream `.replace()`/`.rfind()` see
        // the exact same strings. `expression_map` stays the source of truth for
        // validity: a parsed index is only accepted if it is a registered expression.
        // Duplicates are deduped by index, preserving first-seen order, exactly matching
        // the previous "one entry per registered placeholder present in value" set.
        let mut found_placeholders: Vec<(&str, usize)> = Vec::new();
        let bytes = value.as_bytes();
        let mut search_from = 0usize;
        while let Some(rel) = value[search_from..].find("__EXPR_") {
            let marker_start = search_from + rel;
            let digits_start = marker_start + "__EXPR_".len();
            // Read the run of ASCII digits following the `__EXPR_` prefix.
            let mut cursor = digits_start;
            while cursor < bytes.len() && bytes[cursor].is_ascii_digit() {
                cursor += 1;
            }
            // A valid marker is `__EXPR_<digits>__`: at least one digit, then a closing `__`.
            if cursor > digits_start && value[cursor..].starts_with("__") {
                let marker_end = cursor + "__".len();
                let placeholder = &value[marker_start..marker_end];
                // `expression_map` is the source of truth: only accept a registered marker,
                // and dedupe by index (a marker may appear multiple times in `value`).
                if let Some(&idx) = expression_map.get(placeholder)
                    && !found_placeholders.iter().any(|(_, i)| *i == idx)
                {
                    found_placeholders.push((placeholder, idx));
                }
                search_from = marker_end;
            } else {
                // Not a well-formed marker; advance past this `__EXPR_` to avoid re-matching.
                search_from = digits_start;
            }
        }

        if found_placeholders.is_empty() {
            // Check if property name contains a dynamic expression placeholder
            let property = style.property();

            if !expression_map.keys().any(|p| property.contains(p)) {
                // Static style
                styles.push(CssToStyleResult::Static(style));
            }

            // Property name is dynamic - skip for now as it's more complex
        } else {
            // Check if all expressions are literals that can be statically evaluated

            let mut all_literals = true;
            let mut literal_values = Vec::new();

            let mut iter = found_placeholders.iter();
            while all_literals && let Some((_, idx)) = iter.next() {
                if *idx < css.expressions.len()
                    && let Some(literal_value) =
                        get_string_by_literal_expression(&css.expressions[*idx])
                {
                    literal_values.push((*idx, literal_value));
                } else if *idx < css.expressions.len()
                    && let Some(theme_reference) = theme_var_reference(&css.expressions[*idx])
                {
                    literal_values.push((*idx, Cow::Owned(theme_reference)));
                } else {
                    all_literals = false;
                }
            }

            if all_literals {
                // All expressions are literals - replace placeholders with literal values to
                // create a static style. Rebuild the value in ONE left-to-right pass over
                // `value` instead of calling `String::replace` once per placeholder (each of
                // which re-scans and re-allocates the whole value String → O(P) full-string
                // allocations for P placeholders). We reuse the already-known placeholder
                // positions/lengths: every entry in `found_placeholders` is a registered
                // marker with a literal (guaranteed by `all_literals`), so scanning for
                // `__EXPR_` and substituting the matching literal reproduces the sequential
                // `replace`-all-occurrences result byte-for-byte in a single allocation.
                let mut static_value = String::with_capacity(value.len());
                let vbytes = value.as_bytes();
                let mut cursor = 0usize;
                while let Some(rel) = value[cursor..].find("__EXPR_") {
                    let marker_start = cursor + rel;
                    let digits_start = marker_start + "__EXPR_".len();
                    let mut end = digits_start;
                    while end < vbytes.len() && vbytes[end].is_ascii_digit() {
                        end += 1;
                    }
                    if end > digits_start && value[end..].starts_with("__") {
                        let marker_end = end + "__".len();
                        let placeholder = &value[marker_start..marker_end];
                        if let Some((_, literal_value)) = expression_map
                            .get(placeholder)
                            .and_then(|idx| literal_values.iter().find(|(i, _)| i == idx))
                        {
                            // Emit static text before the marker, then the literal.
                            static_value.push_str(&value[cursor..marker_start]);
                            static_value.push_str(literal_value);
                            cursor = marker_end;
                        } else {
                            // Registered-but-unmatched or malformed marker: keep the
                            // `__EXPR_` text verbatim and continue past it, matching the
                            // old code which only `replace`d markers present in the set.
                            static_value.push_str(&value[cursor..digits_start]);
                            cursor = digits_start;
                        }
                    } else {
                        static_value.push_str(&value[cursor..digits_start]);
                        cursor = digits_start;
                    }
                }
                static_value.push_str(&value[cursor..]);
                // Create a new static style with the evaluated value
                styles.push(CssToStyleResult::Static(
                    ExtractStaticStyle::new_with_layer(
                        style.property(),
                        &static_value,
                        style.level(),
                        style.selector().cloned(),
                        style.layer.clone(),
                    ),
                ));
            } else {
                // Not all expressions are literals - need to create dynamic style
                // Check if value is just a placeholder (no surrounding text)
                if found_placeholders.len() == 1
                    && let (placeholder, idx) = &found_placeholders[0]
                    && value.trim() == *placeholder
                    && *idx < css.expressions.len()
                {
                    // Value is just the expression - use expression code directly
                    let identifier = dynamic_expr_code(&css.expressions[*idx], &shared_allocator);

                    styles.push(component_layers::dynamic_from(&style, &identifier));
                } else {
                    // Value has surrounding text - need to create template literal
                    // Reconstruct the template literal by replacing placeholders with ${expr} syntax
                    // The value contains placeholders like "__EXPR_0__px", we need to convert to `${expr}px`.
                    //
                    // Rebuild in ONE left-to-right pass over `value` instead of P sequential
                    // `String::replace` calls (each re-scanning and re-allocating the whole
                    // value String → O(P) full-value allocations) plus a throwaway `format!`
                    // per placeholder. Precompute each placeholder's `${expr_code}` expansion
                    // ONCE, then scan `value` for the `__EXPR_{i}__` markers and substitute the
                    // matching expansion. A single forward pass needs no reverse-position sort:
                    // there is no index shifting because we never mutate an already-built prefix.
                    // Byte-identical to the former "replace every occurrence of each registered
                    // placeholder with `${expr}`" result — every marker present in `value` is a
                    // registered placeholder (guaranteed by the `found_placeholders` scan), so
                    // each is expanded exactly as `String::replace` would have.

                    // Precompute the `${expr_code}` expansion for each registered placeholder once.
                    let mut expansions: Vec<(&str, String)> =
                        Vec::with_capacity(found_placeholders.len());
                    for (placeholder, idx) in &found_placeholders {
                        if *idx < css.expressions.len() {
                            let expr_code =
                                dynamic_expr_code(&css.expressions[*idx], &shared_allocator);
                            expansions.push((*placeholder, format!("${{{expr_code}}}")));
                        }
                    }

                    // Single left-to-right rebuild. Presize generously: the value plus two
                    // backticks; expansions may grow it, in which case it reallocs once.
                    let mut template_literal = String::with_capacity(value.len() + 2);
                    let vbytes = value.as_bytes();
                    let mut cursor = 0usize;
                    while let Some(rel) = value[cursor..].find("__EXPR_") {
                        let marker_start = cursor + rel;
                        let digits_start = marker_start + "__EXPR_".len();
                        let mut end = digits_start;
                        while end < vbytes.len() && vbytes[end].is_ascii_digit() {
                            end += 1;
                        }
                        if end > digits_start && value[end..].starts_with("__") {
                            let marker_end = end + "__".len();
                            let placeholder = &value[marker_start..marker_end];
                            if let Some((_, expansion)) =
                                expansions.iter().find(|(p, _)| *p == placeholder)
                            {
                                // Emit static text before the marker, then the `${expr}`.
                                template_literal.push_str(&value[cursor..marker_start]);
                                template_literal.push_str(expansion);
                                cursor = marker_end;
                            } else {
                                // Registered-but-unmatched (idx >= expressions.len()) or an
                                // unregistered marker: keep the `__EXPR_` text verbatim and
                                // continue past it, matching the old code which only `replace`d
                                // placeholders in `found_placeholders` with a valid expansion.
                                template_literal.push_str(&value[cursor..digits_start]);
                                cursor = digits_start;
                            }
                        } else {
                            template_literal.push_str(&value[cursor..digits_start]);
                            cursor = digits_start;
                        }
                    }
                    template_literal.push_str(&value[cursor..]);

                    // Wrap in template literal backticks
                    let final_identifier = format!("`{template_literal}`");

                    styles.push(component_layers::dynamic_from(&style, &final_identifier));
                }
            }
        }
    }

    TemplateStyles {
        styles,
        statements,
        unplaced,
    }
}

pub fn css_to_style(
    css: &str,
    level: u8,
    selector: &Option<StyleSelector>,
) -> Vec<ExtractStaticStyle> {
    let mut styles = vec![];
    collect_css_block(css, level, selector, &mut styles);

    // A single declaration (or none) is trivially ordered, so skip the comparison
    // sort's setup entirely for the very common single-property case. The multi-source
    // merge (multiple `@rule`/`{}` segments) and the multi-declaration block still need
    // the property sort to keep the emitted CSS order byte-identical.
    if styles.len() > 1 {
        styles.sort_unstable_by(|a, b| a.property().cmp(b.property()));
    }
    styles
}

/// Walk one level of CSS text: declarations apply to `selector`, and every
/// nested `prelude { … }` block recurses with its prelude composed onto it, so
/// `&:hover { @media print { … } }` keeps both the hover and the media query.
fn collect_css_block(
    css: &str,
    level: u8,
    selector: &Option<StyleSelector>,
    styles: &mut Vec<ExtractStaticStyle>,
) {
    let mut rest = css;
    while let Some((open, _)) =
        layer_blocks::boundaries(rest).find(|(_, character)| *character == '{')
    {
        let head = &rest[..open];
        let (declarations, prelude) = layer_blocks::boundaries(head)
            .filter(|(_, character)| *character == ';')
            .last()
            .map_or(("", head), |(at, _)| (&head[..at], &head[at + 1..]));
        styles.extend(css_to_style_block(declarations, level, selector));

        let body_start = open + 1;
        let mut depth = 1usize;
        let body_end = layer_blocks::boundaries(&rest[body_start..])
            .find_map(|(index, c)| {
                match c {
                    '{' => depth += 1,
                    '}' => depth -= 1,
                    _ => {}
                }
                (depth == 0).then_some(body_start + index)
            })
            .unwrap_or(rest.len());
        let body = &rest[body_start..body_end];
        let prelude = trim_css(component_layers::trim_trivia(prelude));
        if prelude.is_empty() || prelude == "&" {
            collect_css_block(body, level, selector, styles);
        } else if let Some(layer) = component_layers::named_layer(prelude) {
            let from = styles.len();
            collect_css_block(body, level, selector, styles);
            for style in &mut styles[from..] {
                nest_layer(&layer, &mut style.layer);
            }
        } else if let Some(nested) = nest_prelude(selector.as_ref(), &rm_css_comment(prelude)) {
            collect_css_block(body, level, &Some(nested), styles);
        }
        rest = rest.get(body_end + 1..).unwrap_or_default();
    }
    styles.extend(css_to_style_block(rest, level, selector));
}

/// The selector a nested block applies to: at-rule preludes wrap `parent`,
/// `&`-selectors substitute it, and a bare selector is made relative to it
/// (the component's own class at the top). `None` drops the block (an unknown
/// at-rule, or conditions that can never match together).
fn nest_prelude(parent: Option<&StyleSelector>, prelude: &str) -> Option<StyleSelector> {
    if prelude.starts_with('@') {
        let (kind, query) = split_at_rule_key(prelude)?;
        return StyleSelector::nest_at_rule(parent, kind, query);
    }
    Some(StyleSelector::nest_selector(parent, &descendants(prelude)))
}

/// Each selector of the list `selectors` written without `&` as a descendant
/// of it, as stylis nests one
pub(crate) fn descendants(selectors: &str) -> String {
    split_selector_list(selectors)
        .into_iter()
        .map(relative_selector)
        .collect::<Vec<_>>()
        .join(",")
}

/// A selector of a nested rule made relative to the rule it is in, as
/// styled-components and Emotion read it: one with `&` says where that rule
/// goes, a pseudo-class or pseudo-element applies to that rule's element, and
/// any other selector to its descendants (`> p` to its children)
fn relative_selector(part: &str) -> Cow<'_, str> {
    if find_unquoted(part, b'&').is_some() {
        Cow::Borrowed(part)
    } else if part.starts_with(':') {
        Cow::Owned(format!("&{part}"))
    } else {
        Cow::Owned(format!("& {part}"))
    }
}

/// Optimize a declaration's value only when its property warrants multi-value
/// optimization, borrowing otherwise. Shared by `css_to_style_block` and
/// `optimize_css_block`, which both made this identical decision inline.
#[inline]
fn optimize_decl_value<'a>(property: &str, value: &'a str) -> Cow<'a, str> {
    if check_multi_css_optimize(property) {
        optimize_multi_css_value(value)
    } else {
        Cow::Borrowed(value)
    }
}

fn css_to_style_block(
    css: &str,
    level: u8,
    selector: &Option<StyleSelector>,
) -> Vec<ExtractStaticStyle> {
    let cleaned = rm_css_comment(css);
    // Presize to an upper bound (`;`-count + 1 = max declarations). A single byte
    // fold computes the count in one pass: for the dominant single-declaration
    // block (template/styled, no `;`) it returns 0 so `+1` still presizes to 1,
    // and multi-declaration blocks presize exactly — without the prior
    // `contains(';')` pre-scan that traversed `cleaned` a second time when `;` was
    // present.
    let cap = cleaned.bytes().filter(|&b| b == b';').count() + 1;
    let mut styles = Vec::with_capacity(cap);
    for s in split_unquoted(&cleaned, b';') {
        let s = trim_css(s);
        if s.is_empty() {
            continue;
        }
        let Some(colon) = find_unquoted(s, b':') else {
            continue;
        };
        let (property, value) = (&s[..colon], &s[colon + 1..]);
        let property = property.trim();
        let value = trim_css(value);
        // A declaration without a value is invalid CSS, which browsers drop;
        // only a custom property may hold nothing. Emotion's `label` names
        // its debug class and is no CSS property, so it is dropped as the
        // object form drops it.
        if (value.is_empty() && !property.starts_with("--")) || property == "label" {
            continue;
        }
        let value: Cow<str> = optimize_decl_value(property, value);
        styles.push(ExtractStaticStyle::new(
            property,
            value.as_ref(),
            level,
            selector.clone(),
        ));
    }
    styles
}

pub fn keyframes_to_keyframes_style(keyframes: &str) -> BTreeMap<String, Vec<ExtractStaticStyle>> {
    let mut map = BTreeMap::new();
    let mut input = keyframes;

    while let Some(start) = find_unquoted(input, b'{') {
        let key = trim_css(&input[..start]).to_string();
        let rest = &input[start + 1..];
        if let Some(end) = find_unquoted(rest, b'}') {
            let block = &rest[..end];
            // css_to_style already returns styles sorted by property.
            map.insert(key, css_to_style(block, 0, &None));
            input = &rest[end + 1..];
        } else {
            break;
        }
    }
    map
}

pub fn optimize_css_block(css: &str) -> String {
    // First pass: remove comments and normalize whitespace around structural
    // chars. `rm_css_comment` now returns `Cow`, so an already-clean block is
    // borrowed straight from `css` with no whole-block copy; reborrow as `&str`
    // for the slicing below.
    let cleaned = rm_css_comment(css);
    let cleaned: &str = &cleaned;

    // Second pass: trim around {, }, ; and optimize declarations in one go
    let mut result = String::with_capacity(cleaned.len());
    // Trim whitespace around every `{` and `}` boundary in ONE pass, writing into a
    // single buffer. This is equivalent to the previous split('{')-then-split('}')
    // rebuild but avoids the intermediate whole-string allocation: each segment between
    // two structural chars is trimmed once and the consumed `{`/`}` is re-emitted.
    //
    // Fast path: a segment with NO `{`/`}` boundary has nothing to re-emit — the
    // per-declaration `.split(';')` loop below already `.trim()`s every part, so the
    // brace-boundary rewrite would produce a string byte-identical to `cleaned`. In
    // that case borrow `cleaned` directly (`Cow::Borrowed`) instead of allocating and
    // filling a second whole-string buffer.
    let trimmed: Cow<str> = if unquoted_bytes(cleaned).any(|(_, b)| b == b'{' || b == b'}') {
        let mut buf = String::with_capacity(cleaned.len());
        let mut segment_start = 0;
        for (idx, b) in unquoted_bytes(cleaned) {
            if b == b'{' || b == b'}' {
                buf.push_str(trim_css(&cleaned[segment_start..idx]));
                buf.push(b as char);
                segment_start = idx + 1;
            }
        }
        buf.push_str(trim_css(&cleaned[segment_start..]));
        Cow::Owned(buf)
    } else {
        Cow::Borrowed(cleaned)
    };

    let mut first_segment = true;
    for s in split_unquoted(&trimmed, b';') {
        if !first_segment {
            result.push(';');
        }
        first_segment = false;

        let last_part = if let Some(brace) = rfind_unquoted(s, b'{') {
            append_brace_prefix(&mut result, &s[..brace]);
            trim_css(&s[brace + 1..])
        } else {
            trim_css(s)
        };

        if let Some(colon) = find_unquoted(last_part, b':') {
            let (property, value) = (&last_part[..colon], &last_part[colon + 1..]);
            let property = property.trim();
            let value = trim_css(value);

            let property_name = property
                .rsplit_once('{')
                .map_or(property, |(_, property_name)| property_name);
            let optimized_value = optimize_decl_value(property_name, value);
            result.push_str(property);
            result.push(':');
            result.push_str(&optimized_value);
        } else {
            result.push_str(last_part);
        }
    }

    trim_string_in_place(&mut result);
    if result.is_empty() {
        return String::new();
    }
    remove_semicolon_before_closing_brace(&mut result);
    result
}

fn append_brace_prefix(result: &mut String, prefix: &str) {
    for (idx, part) in split_unquoted(prefix, b'{').enumerate() {
        if idx > 0 {
            result.push('{');
        }
        result.push_str(trim_css(part));
    }
    result.push('{');
}

fn trim_string_in_place(value: &mut String) {
    let trimmed_len = trim_css(value).len();
    let trimmed_start = value.len() - value.trim_start().len();
    if trimmed_start > 0 {
        value.drain(..trimmed_start);
    }

    value.truncate(trimmed_len);
}

fn remove_semicolon_before_closing_brace(value: &mut String) {
    if !value.contains(";}") {
        return;
    }
    // In-place: drop every ';' that is followed — after any run of ';' — by '}'.
    // The result only ever shrinks, so a single retain-style pass over the bytes
    // (deciding each ';' by the next non-';' byte) rewrites in place with no extra
    // allocation. Byte-identical to the previous forward-pass rebuild.
    //
    // SAFETY: We only ever drop or copy leftward whole ASCII bytes (`;`, which is
    // a single-byte UTF-8 code unit) and shift already-valid bytes toward the
    // front without splitting any multi-byte sequence. Every retained byte was a
    // valid UTF-8 boundary in the original string and keeps its identity, so the
    // buffer stays valid UTF-8 for the final `truncate`.
    let bytes = unsafe { value.as_mut_vec() };
    let mut write = 0usize;
    let mut read = 0usize;
    let len = bytes.len();
    while read < len {
        if matches!(bytes[read], b'\'' | b'"') {
            // A quoted string is data: carry it over whole.
            let end = string_end(bytes, read, bytes[read]);
            bytes.copy_within(read..end, write);
            write += end - read;
            read = end;
            continue;
        }
        if bytes[read] == b';' {
            // Peek past the run of ';' to see what follows it.
            let mut peek = read;
            while peek < len && bytes[peek] == b';' {
                peek += 1;
            }
            if peek < len && bytes[peek] == b'}' {
                // Drop this whole ';' run (it sits directly before '}').
                read = peek;
                continue;
            }
        }
        bytes[write] = bytes[read];
        write += 1;
        read += 1;
    }
    bytes.truncate(write);
}

#[cfg(test)]
#[allow(clippy::expect_used, clippy::unwrap_used)]
mod tests {
    use super::*;

    use css::style_selector::AtRuleKind;
    use oxc_allocator::Allocator;
    use oxc_ast::ast::{Expression, Statement};
    use oxc_parser::Parser;
    use oxc_span::SourceType;
    use rstest::rstest;

    #[rstest]
    #[case("a{color:red;}", "a{color:red}")]
    #[case("a{color:red;;}", "a{color:red}")]
    #[case(";}", "}")]
    #[case(";;;a;}", ";;;a}")]
    #[case("a{color:red;top:0}", "a{color:red;top:0}")]
    #[case("", "")]
    fn test_remove_semicolon_before_closing_brace(#[case] input: &str, #[case] expected: &str) {
        let mut value = input.to_string();
        remove_semicolon_before_closing_brace(&mut value);
        assert_eq!(value, expected);
    }

    #[rstest]
    #[case("`background-color: red;`", vec![("background-color", "red", None)])]
    #[case("`background-color: ${color};`", vec![("background-color", "color", None)])]
    #[case("`background-color: ${color}`", vec![("background-color", "color", None)])]
    #[case("`background-color: ${color};color: blue;`", vec![("background-color", "color", None), ("color", "blue", None)])]
    #[case("`background-color: ${()=>\"arrow dynamic\"}`", vec![("background-color", "(()=>`arrow dynamic`)(rest)", None)])]
    #[case("`background-color: ${()=>\"arrow dynamic\"};color: blue;`", vec![("background-color", "(()=>`arrow dynamic`)(rest)", None), ("color", "blue", None)])]
    #[case("`color: blue;background-color: ${()=>\"arrow dynamic\"};`", vec![("color", "blue", None),("background-color", "(()=>`arrow dynamic`)(rest)", None)])]
    #[case("`background-color: ${function(){ return \"arrow dynamic\"}}`", vec![("background-color", "(function(){return`arrow dynamic`})(rest)", None)])]
    #[case("`background-color: ${function     ()      {          return \"arrow dynamic\"}              }`", vec![("background-color",  "(function(){return`arrow dynamic`})(rest)", None)])]
    #[case("`background-color: ${object.color}`", vec![("background-color", "object.color", None)])]
    #[case("`background-color: ${object['color']}`", vec![("background-color", "object[`color`]", None)])]
    #[case("`background-color: ${func()}`", vec![("background-color", "func()", None)])]
    #[case("`background-color: ${(props)=>props.b ? 'a' : 'b'}`", vec![("background-color", "(props=>props.b?`a`:`b`)(rest)", None)])]
    #[case("`background-color: ${(props)=>props.b ? null : undefined}`", vec![("background-color", "(props=>props.b?null:undefined)(rest)", None)])]
    #[case(
        "`color: red; background: blue;`",
        vec![
            ("color", "red", None),
            ("background", "blue", None),
        ]
    )]
    #[case(
        "`margin:0;padding:0;`",
        vec![
            ("margin", "0", None),
            ("padding", "0", None),
        ]
    )]
    #[case(
        "`font-size: 16px;`",
        vec![
            ("font-size", "16px", None),
        ]
    )]
    #[case(
        "`border: 1px solid #000; color: #fff;`",
        vec![
            ("border", "1px solid #000", None),
            ("color", "#FFF", None),
        ]
    )]
    #[case(
        "``",
        vec![]
    )]
    #[case(
        "`@media (min-width: 768px) {
            border: 1px solid #000;
            color: #fff;
        }`",
        vec![
            ("border", "1px solid #000", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("color", "#FFF", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
        ]
    )]
    #[case(
        "`@media (min-width: 768px) and (max-width: 1024px) {
            border: 1px solid #000;
            color: #fff;
        }

        @media (min-width: 768px) {
            border: 1px solid #000;
            color: #fff;
        }`",
        vec![
            ("border", "1px solid #000", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)and (max-width:1024px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("color", "#FFF", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)and (max-width:1024px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("border", "1px solid #000", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("color", "#FFF", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
        ]
    )]
    #[case(
        "`@media (min-width: 768px) {
            & {
                border: 1px solid #fff;
                color: #fff;
            }
            &:hover,   &:active, &:nth-child(2) {
                border: 1px solid #000;
                color: #000;
            }
        }`",
        vec![
            ("border", "1px solid #FFF", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("color", "#FFF", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("border", "1px solid #000", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: Some("&:hover,&:active,&:nth-child(2)".to_string()), outer: vec![], file: None,
            })),
            ("color", "#000", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: Some("&:hover,&:active,&:nth-child(2)".to_string()), outer: vec![], file: None,
            })),
        ]
    )]
    #[case(
        "`@media (min-width: 768px) {
            & {
                border: 1px solid #fff;
                color: #fff;
            }
            &:hover {
                border: 1px solid #000;
                color: #000;
            }
        }`",
        vec![
            ("border", "1px solid #FFF", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("color", "#FFF", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("border", "1px solid #000", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: Some("&:hover".to_string()), outer: vec![], file: None,
            })),
            ("color", "#000", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: Some("&:hover".to_string()), outer: vec![], file: None,
            })),
        ]
    )]
    #[case(
        "`@media (min-width: 768px) {
            & {
                border: 1px solid #fff;
                color: #fff;
            }
            &:hover {
                border: 1px solid #000;
                color: #000;
            }
        }
        @media (max-width: 768px) and (min-width: 480px) {
            & {
                border: 1px solid #fff;
                color: #fff;
            }
            &:hover {
                border: 1px solid #000;
                color: #000;
            }
        }`",
        vec![
            ("border", "1px solid #FFF", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(max-width:768px)and (min-width:480px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("color", "#FFF", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(max-width:768px)and (min-width:480px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("border", "1px solid #000", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(max-width:768px)and (min-width:480px)".to_string(),
                selector: Some("&:hover".to_string()), outer: vec![], file: None,
            })),
            ("color", "#000", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(max-width:768px)and (min-width:480px)".to_string(),
                selector: Some("&:hover".to_string()), outer: vec![], file: None,
            })),
            ("border", "1px solid #FFF", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("color", "#FFF", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("border", "1px solid #000", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: Some("&:hover".to_string()), outer: vec![], file: None,
            })),
            ("color", "#000", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: Some("&:hover".to_string()), outer: vec![], file: None,
            })),
        ]
    )]
    #[case(
        "`@media (min-width: 768px) {
            & {
                border: 1px solid #fff;
                color: #fff;
            }
        }
        @media (max-width: 768px) and (min-width: 480px) {
            border: 1px solid #000;
            color: #000;
        }`",
        vec![
            ("border", "1px solid #FFF", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("color", "#FFF", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("border", "1px solid #000", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(max-width:768px)and (min-width:480px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("color", "#000", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(max-width:768px)and (min-width:480px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
        ]
    )]
    #[case(
        "`@media (min-width: 768px) {
            & {
            }
        }
        @media (max-width: 768px) and (min-width: 480px) {
        }`",
        vec![]
    )]
    // @supports test cases
    #[case(
        "`@supports (display: grid) {
            display: grid;
            grid-template-columns: 1fr 1fr;
        }`",
        vec![
            ("display", "grid", Some(StyleSelector::At {
                kind: AtRuleKind::Supports,
                query: "(display:grid)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("grid-template-columns", "1fr 1fr", Some(StyleSelector::At {
                kind: AtRuleKind::Supports,
                query: "(display:grid)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
        ]
    )]
    #[case(
        "`@supports (display: flex) {
            &:hover {
                display: flex;
            }
        }`",
        vec![
            ("display", "flex", Some(StyleSelector::At {
                kind: AtRuleKind::Supports,
                query: "(display:flex)".to_string(),
                selector: Some("&:hover".to_string()), outer: vec![], file: None,
            })),
        ]
    )]
    #[case(
        "`@supports not (display: grid) {
            display: block;
        }`",
        vec![
            ("display", "block", Some(StyleSelector::At {
                kind: AtRuleKind::Supports,
                query: "not (display:grid)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
        ]
    )]
    // @container test cases
    #[case(
        "`@container (min-width: 768px) {
            padding: 10px;
        }`",
        vec![
            ("padding", "10px", Some(StyleSelector::At {
                kind: AtRuleKind::Container,
                query: "(min-width:768px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
        ]
    )]
    #[case(
        "`@container sidebar (min-width: 400px) {
            display: flex;
        }`",
        vec![
            ("display", "flex", Some(StyleSelector::At {
                kind: AtRuleKind::Container,
                query: "sidebar (min-width:400px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
        ]
    )]
    #[case(
        "`ul { font-family: 'Roboto Hello',       sans-serif; }`",
        vec![
            ("font-family", "\"Roboto Hello\",sans-serif", Some(StyleSelector::Selector("& ul".to_string()))),
        ]
    )]
    #[case(
        "`&:hover { background-color: red; }`",
        vec![
            ("background-color", "red", Some(StyleSelector::Selector("&:hover".to_string()))),
        ]
    )]
    #[case(
        "`background-color: red; &:hover { background-color: red; }`",
        vec![
            ("background-color", "red", None),
            ("background-color", "red", Some(StyleSelector::Selector("&:hover".to_string()))),
        ]
    )]
    #[case(
        "`background-color: red; &:hover { background-color: red; } color: blue;`",
        vec![
            ("background-color", "red", None),
            ("background-color", "red", Some(StyleSelector::Selector("&:hover".to_string()))),
            ("color", "blue", None),
        ]
    )]
    #[case(
        "`background-color: red; &:hover { background-color: red; } color: blue; &:active { background-color: blue; }`",
        vec![
            ("background-color", "red", None),
            ("background-color", "red", Some(StyleSelector::Selector("&:hover".to_string()))),
            ("color", "blue", None),
            ("background-color", "blue", Some(StyleSelector::Selector("&:active".to_string()))),
        ]
    )]
    #[case(
        "`background-color: red; &:hover { background-color: red; } color: blue; &:active { background-color: blue; } transform: rotate(90deg);`",
        vec![
            ("background-color", "red", None),
            ("background-color", "red", Some(StyleSelector::Selector("&:hover".to_string()))),
            ("color", "blue", None),
            ("background-color", "blue", Some(StyleSelector::Selector("&:active".to_string()))),
            ("transform", "rotate(90deg)", None),
        ]
    )]
    #[case("`width: ${1}px;`", vec![("width", "1px", None)])]
    #[case("`width: ${\"1\"}px;`", vec![("width", "1px", None)])]
    #[case("`width: ${'1'}px;`", vec![("width", "1px", None)])]
    #[case("`width: ${`1`}px;`", vec![("width", "1px", None)])]
    #[case("`width: ${\"1px\"};`", vec![("width", "1px", None)])]
    #[case("`width: ${'1px'};`", vec![("width", "1px", None)])]
    #[case("`width: ${`1px`};`", vec![("width", "1px", None)])]
    #[case("`width: ${1 + 1}px;`", vec![("width", "`${1+1}px`", None)])]
    #[case("`width: ${func(1)}px;`", vec![("width", "`${func(1)}px`", None)])]
    #[case("`width: ${func(1)}${2}px;`", vec![("width", "`${func(1)}${2}px`", None)])]
    #[case("`width: ${1}${2}px;`", vec![("width", "12px", None)])]
    #[case("`width: ${func(\n\t  1  ,   \n\t2\n)}px;`", vec![("width", "`${func(1,2)}px`", None)])]
    #[case("`width: ${func(\"  wow  \")}px;`", vec![("width", "`${func(`  wow  `)}px`", None)])]
    #[case("`width: ${func(\"hello\\nworld\")}px;`", vec![("width", "`${func(`hello\nworld`)}px`", None)])]
    #[case("`width: ${func('test\\'quote')}px;`", vec![("width", "`${func(`test'quote`)}px`", None)])]
    #[case("`width: ${(props)=>props.b ? \"hello\\\"world\" : \"test\"}px;`", vec![("width", "`${(props=>props.b?`hello\"world`:`test`)(rest)}px`", None)])]
    #[case("`width: ${(props)=>props.b ? \"hello\\\"world\\\"more\" : \"test\"}px;`", vec![("width", "`${(props=>props.b?`hello\"world\"more`:`test`)(rest)}px`", None)])]
    #[case("`width: ${(props)=>props.b ? \"hello\" + \"world\" : \"test\"}px;`", vec![("width", "`${(props=>props.b?`hello`+`world`:`test`)(rest)}px`", None)])]
    #[case("`width: ${function(props){return props.b}}px;`", vec![("width", "`${(function(props){return props.b})(rest)}px`", None)])]
    #[case(
        "`__EXPR_bad: red; width: ${value};`",
        vec![("__EXPR_bad", "red", None), ("width", "value", None)]
    )]
    #[case(
        "`width: __EXPR_9__ __EXPR_bad ${1};`",
        vec![("width", "__EXPR_9__ __EXPR_bad 1", None)]
    )]
    #[case(
        "`width: __EXPR_9__ __EXPR_bad ${value};`",
        vec![("width", "`__EXPR_9__ __EXPR_bad ${value}`", None)]
    )]
    // wrong cases
    #[case(
        "`@media (min-width: 768px) {
            & {
        `",
        vec![]
    )]
    fn test_css_to_style_literal(
        #[case] input: &str,
        #[case] expected: Vec<(&str, &str, Option<StyleSelector>)>,
    ) {
        // parse template literal code
        let allocator = Allocator::default();
        let css = Parser::new(&allocator, input, SourceType::ts()).parse();
        if let Statement::ExpressionStatement(expr) = &css.program.body[0]
            && let Expression::TemplateLiteral(tmp) = &expr.expression
        {
            let styles = css_to_style_literal(tmp, 0, &None);
            let mut result: Vec<(&str, &str, Option<StyleSelector>)> = styles
                .iter()
                .map(|prop| match prop {
                    CssToStyleResult::Static(style) => {
                        (style.property(), style.value(), style.selector().cloned())
                    }
                    CssToStyleResult::Dynamic(dynamic) => (
                        dynamic.property(),
                        dynamic.identifier(),
                        dynamic.selector().cloned(),
                    ),
                })
                .collect();
            result.sort();
            let mut expected_sorted = expected.clone();
            expected_sorted.sort();
            assert_eq!(result, expected_sorted);
        } else {
            panic!("not a template literal");
        }
    }

    #[rstest]
    #[case(
        "div{
        /* comment */
        background-color: red;
        /* color: blue; */
    }",
        "div{background-color:red}"
    )]
    #[case(
        "/*div{
        background-color: red;
    }*/",
        ""
    )]
    #[case(
        "       img      {       background-color    :       red;      }     ",
        "img{background-color:red}"
    )]
    #[case(
        "       img      {       background-color    :       red;          color     :          blue;      }     ",
        "img{background-color:red;color:blue}"
    )]
    #[case("div{margin : 0 ; padding : 0 ; }", "div{margin:0;padding:0}")]
    #[case(
        "a { text-decoration : none ; color : black ; }",
        "a{text-decoration:none;color:black}"
    )]
    #[case("body{background: #fff;}", "body{background:#fff}")]
    #[case(
        "h1{ font-size : 2rem ; font-weight : bold ; }",
        "h1{font-size:2rem;font-weight:bold}"
    )]
    #[case("span { }", "span{}")]
    #[case("p{color:blue;}", "p{color:blue}")]
    #[case(
        "ul { list-style : none ; margin : 0 ; padding : 0 ; }",
        "ul{list-style:none;margin:0;padding:0}"
    )]
    #[case(
        "ul { font-family: 'Roboto',       sans-serif; }",
        "ul{font-family:Roboto,sans-serif}"
    )]
    #[case(
        "ul { font-family: \"Roboto Hello\",       sans-serif; }",
        "ul{font-family:\"Roboto Hello\",sans-serif}"
    )]
    #[case("section{  }", "section{}")]
    #[case(":root{   }", ":root{}")]
    #[case(":root{ background: red; }", ":root{background:red}")]
    #[case(
        ":root, :section{ background: red; }",
        concat!(":root,:section", "{background:red}")
    )]
    #[case(
        "@supports (display: grid) { .grid { gap : 1rem ; } }",
        concat!("@supports (display: grid)", "{.grid", "{gap:1rem}}")
    )]
    #[case("*:hover{ background: red; }", "*:hover{background:red}")]
    #[case(":root {color-scheme: light dark }", ":root{color-scheme:light dark}")]
    fn test_optimize_css_block(#[case] input: &str, #[case] expected: &str) {
        assert_eq!(optimize_css_block(input), expected);
    }

    #[rstest]
    #[case(
        "color: red; background: blue;",
        vec![
            ("color", "red", None),
            ("background", "blue", None),
        ]
    )]
    #[case(
        "margin:0;padding:0;",
        vec![
            ("margin", "0", None),
            ("padding", "0", None),
        ]
    )]
    #[case(
        "font-size: 16px;",
        vec![
            ("font-size", "16px", None),
        ]
    )]
    #[case(
        "border: 1px solid #000; color: #fff;",
        vec![
            ("border", "1px solid #000", None),
            ("color", "#FFF", None),
        ]
    )]
    #[case(
        "",
        vec![]
    )]
    #[case(
        "@media (min-width: 768px) {
            border: 1px solid #000;
            color: #fff;
        }",
        vec![
            ("border", "1px solid #000", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("color", "#FFF", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
        ]
    )]
    #[case(
        "@media (min-width: 768px) and (max-width: 1024px) {
            border: 1px solid #000;
            color: #fff;
        }
        
        @media (min-width: 768px) {
            border: 1px solid #000;
            color: #fff;
        }",
        vec![
            ("border", "1px solid #000", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)and (max-width:1024px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("color", "#FFF", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)and (max-width:1024px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("border", "1px solid #000", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("color", "#FFF", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
        ]
    )]
    #[case(
        "@media (min-width: 768px) {
            & {
                border: 1px solid #fff;
                color: #fff;
            }
            &:hover,   &:active, &:nth-child(2) {
                border: 1px solid #000;
                color: #000;
            }
        }",
        vec![
            ("border", "1px solid #FFF", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("color", "#FFF", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("border", "1px solid #000", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: Some("&:hover,&:active,&:nth-child(2)".to_string()), outer: vec![], file: None,
            })),
            ("color", "#000", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: Some("&:hover,&:active,&:nth-child(2)".to_string()), outer: vec![], file: None,
            })),
        ]
    )]
    #[case(
        "@media (min-width: 768px) {
            & {
                border: 1px solid #fff;
                color: #fff;
            }
            &:hover {
                border: 1px solid #000;
                color: #000;
            }
        }",
        vec![
            ("border", "1px solid #FFF", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("color", "#FFF", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("border", "1px solid #000", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: Some("&:hover".to_string()), outer: vec![], file: None,
            })),
            ("color", "#000", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: Some("&:hover".to_string()), outer: vec![], file: None,
            })),
        ]
    )]
    #[case(
        "@media (min-width: 768px) {
            & {
                border: 1px solid #fff;
                color: #fff;
            }
            &:hover {
                border: 1px solid #000;
                color: #000;
            }
        }
        @media (max-width: 768px) and (min-width: 480px) {
            & {
                border: 1px solid #fff;
                color: #fff;
            }
            &:hover {
                border: 1px solid #000;
                color: #000;
            }
        }",
        vec![
            ("border", "1px solid #FFF", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(max-width:768px)and (min-width:480px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("color", "#FFF", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(max-width:768px)and (min-width:480px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("border", "1px solid #000", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(max-width:768px)and (min-width:480px)".to_string(),
                selector: Some("&:hover".to_string()), outer: vec![], file: None,
            })),
            ("color", "#000", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(max-width:768px)and (min-width:480px)".to_string(),
                selector: Some("&:hover".to_string()), outer: vec![], file: None,
            })),
            ("border", "1px solid #FFF", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("color", "#FFF", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("border", "1px solid #000", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: Some("&:hover".to_string()), outer: vec![], file: None,
            })),
            ("color", "#000", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: Some("&:hover".to_string()), outer: vec![], file: None,
            })),
        ]
    )]
    #[case(
        "@media (min-width: 768px) {
            & {
                border: 1px solid #fff;
                color: #fff;
            }
        }
        @media (max-width: 768px) and (min-width: 480px) {
            border: 1px solid #000;
            color: #000;
        }",
        vec![
            ("border", "1px solid #FFF", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("color", "#FFF", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width:768px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("border", "1px solid #000", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(max-width:768px)and (min-width:480px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
            ("color", "#000", Some(StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(max-width:768px)and (min-width:480px)".to_string(),
                selector: None, outer: vec![], file: None,
            })),
        ]
    )]
    #[case(
        "@media (min-width: 768px) {
            & {
            }
        }
        @media (max-width: 768px) and (min-width: 480px) {
        }",
        vec![]
    )]
    #[case(
        "ul { font-family: 'Roboto Hello',       sans-serif; }",
        vec![
            ("font-family", "\"Roboto Hello\",sans-serif", Some(StyleSelector::Selector("& ul".to_string()))),
        ]
    )]
    #[case(
        "div { color: red; ; { background: blue; } }",
        vec![
            ("color", "red", Some(StyleSelector::Selector("& div".to_string()))),
            ("background", "blue", Some(StyleSelector::Selector("& div".to_string()))),
        ]
    )]
    // A selector written without `&` selects within the element, each one of
    // a list on its own, and a pseudo-class applies to the element itself
    #[case(
        "a, :is(b, c) d { color: red; } :hover { color: blue; }",
        vec![
            ("color", "red", Some(StyleSelector::Selector("& a,&:is(b,c) d".to_string()))),
            ("color", "blue", Some(StyleSelector::Selector("&:hover".to_string()))),
        ]
    )]
    // As in CSS nesting, only the text after the last `;` is the nested rule's
    // selector; everything before it is declarations.
    #[case(
        "color:red;background:blue { width: 1px; }",
        vec![
            ("color", "red", None),
            ("width", "1px", Some(StyleSelector::Selector("& background:blue".to_string()))),
        ]
    )]
    #[case(
        "foo;color:red { width: 1px; }",
        vec![(
            "width",
            "1px",
            Some(StyleSelector::Selector("& color:red".to_string()))
        )]
    )]
    #[case(
        "color: red;;invalid;display: block;",
        vec![("color", "red", None), ("display", "block", None)]
    )]
    #[case("@layer base { color: red; } @media print { @media screen { color: red; } }", vec![("color", "red", None)])]
    fn test_css_to_style(
        #[case] input: &str,
        #[case] expected: Vec<(&str, &str, Option<StyleSelector>)>,
    ) {
        let styles = css_to_style(input, 0, &None);
        let mut result: Vec<(&str, &str, Option<StyleSelector>)> = styles
            .iter()
            .map(|prop| (prop.property(), prop.value(), prop.selector().cloned()))
            .collect();
        result.sort();
        let mut expected_sorted = expected.clone();
        expected_sorted.sort();
        assert_eq!(result, expected_sorted);
    }

    #[rstest]
    #[case(
        "to {\nbackground-color:red;\n}\nfrom {\nbackground-color:blue;\n}",
        vec![
            ("to", vec![("background-color", "red")]),
            ("from", vec![("background-color", "blue")]),
        ],
    )]
    #[case(
        "0% { opacity: 0; }\n100% { opacity: 1; }",
        vec![
            ("0%", vec![("opacity", "0")]),
            ("100%", vec![("opacity", "1")]),
        ],
    )]
    #[case(
        "from { left: 0; }\nto { left: 100px; }",
        vec![
            ("from", vec![("left", "0")]),
            ("to", vec![("left", "100px")]),
        ],
    )]
    #[case(
        "50% { color: red; background: blue; }",
        vec![
            ("50%", vec![("color", "red"), ("background", "blue")]),
        ],
    )]
    #[case(
        "",
        vec![],
    )]
    #[case(
        "50% { color: red        ; background: blue; }",
        vec![
            ("50%", vec![("color", "red"), ("background", "blue")]),
        ],
    )]
    // comment case
    #[case(
        "50% { color: red; /*background: blue;*/ }",
        vec![
            ("50%", vec![("color", "red")]),
        ],
    )]
    // error case
    #[case(
        "50% { color: red        ; background: blue ",
        vec![
        ],
    )]
    fn test_keyframes_to_keyframes_style(
        #[case] input: &str,
        #[case] expected: Vec<(&str, Vec<(&str, &str)>)>,
    ) {
        let styles = keyframes_to_keyframes_style(input);
        assert!(
            styles.len() == expected.len(),
            "styles.len() != expected.len()"
        );
        for (expected_key, expected_styles) in &styles {
            let styles = expected_styles;
            let mut result: Vec<(&str, &str)> = styles
                .iter()
                .map(|prop| (prop.property(), prop.value()))
                .collect();
            result.sort_unstable();
            let mut expected_sorted = expected
                .iter()
                .find(|(k, _)| k == expected_key)
                .map(|(_, v)| v.clone())
                .unwrap();
            expected_sorted.sort_unstable();
            assert_eq!(result, expected_sorted);
        }
    }

    #[rstest]
    #[case("  hello", "hello")]
    #[case("\t\nhello", "hello")]
    #[case("  hello  ", "hello")]
    #[case("hello  ", "hello")]
    #[case("hello", "hello")]
    #[case("", "")]
    #[case("   ", "")]
    fn test_trim_string_in_place(#[case] input: &str, #[case] expected: &str) {
        let mut value = input.to_string();
        trim_string_in_place(&mut value);
        assert_eq!(value, expected);
    }
}
