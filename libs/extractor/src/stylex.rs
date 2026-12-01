use std::borrow::Cow;

use css::at_rule::{normalize_query, split_at_rule_key};
use css::keyframes_to_keyframes_name;
use css::style_selector::{AtRuleKind, StyleSelector, write_at_rule};
use oxc_ast::ast::{Argument, Expression, ObjectPropertyKind, PropertyKey};
use oxc_span::GetSpan;

use crate::utils::{
    build_time_error, get_string_by_literal_expression, get_string_by_property_key,
    js_number_literal, key_error, readable_argument, readable_code, runtime_value_error,
    spread_error,
};

/// Which `StyleX` function a named import refers to
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum StylexFunction {
    Create,
    Props,
    Attrs,
    Keyframes,
    DefineVars,
    CreateTheme,
    CreateThemeContract,
    DefineConsts,
    PositionTry,
    ViewTransitionClass,
    /// Reads inside the value of a `stylex.create()` style
    FirstThatWorks,
    /// Reads inside a `stylex.create()` namespace, spread
    Include,
    /// The `types` object, whose members wrap a `stylex.defineVars()` value
    Types,
    /// The `when` object, whose members give a condition key of `stylex.create()`
    When,
    DefineMarker,
    DefaultMarker,
}

/// Tells which `StyleX` API a callee or member object reads, by the binding it
/// reads and not by its spelling
pub type StylexResolver<'r> = &'r dyn Fn(&Expression<'_>) -> Option<StylexFunction>;

const STYLEX_EXPORTS: [(&str, StylexFunction); 16] = [
    ("create", StylexFunction::Create),
    ("props", StylexFunction::Props),
    ("attrs", StylexFunction::Attrs),
    ("keyframes", StylexFunction::Keyframes),
    ("defineVars", StylexFunction::DefineVars),
    ("createTheme", StylexFunction::CreateTheme),
    ("createThemeContract", StylexFunction::CreateThemeContract),
    ("defineConsts", StylexFunction::DefineConsts),
    ("positionTry", StylexFunction::PositionTry),
    ("viewTransitionClass", StylexFunction::ViewTransitionClass),
    ("firstThatWorks", StylexFunction::FirstThatWorks),
    ("include", StylexFunction::Include),
    ("types", StylexFunction::Types),
    ("when", StylexFunction::When),
    ("defineMarker", StylexFunction::DefineMarker),
    ("defaultMarker", StylexFunction::DefaultMarker),
];

impl StylexFunction {
    #[must_use]
    pub fn from_export_name(value: &str) -> Option<Self> {
        STYLEX_EXPORTS
            .iter()
            .find(|(name, _)| *name == value)
            .map(|(_, function)| function.clone())
    }

    #[must_use]
    pub fn export_name(&self) -> &'static str {
        STYLEX_EXPORTS
            .iter()
            .find(|(_, function)| function == self)
            .map_or("", |(name, _)| name)
    }

    /// What a call must be to compile away, for the functions that do. The
    /// helpers read inside an enclosing `StyleX` call, which reports what it
    /// cannot read of them
    #[must_use]
    pub const fn requirement(&self) -> Option<&'static str> {
        match self {
            Self::Props
            | Self::Attrs
            | Self::FirstThatWorks
            | Self::Include
            | Self::Types
            | Self::When => None,
            Self::CreateTheme => Some(
                "it takes a `defineVars()` group, of this file or imported, and an object literal",
            ),
            Self::DefineMarker => Some(
                "it takes no arguments and its value is bound to a named export of the module's top level, as `export const marker = stylex.defineMarker()`",
            ),
            Self::DefaultMarker => Some("it takes no arguments"),
            _ => Some("it takes one object literal"),
        }
    }
}

/// `name`, an export of `@stylexjs/stylex` Devup UI does not compile, as
/// `env`: it would stay a `StyleX` call at runtime, which throws
/// with no `StyleX` compiler run
#[must_use]
pub fn unsupported_stylex_error(name: &str) -> String {
    let supported: Vec<String> = STYLEX_EXPORTS
        .iter()
        .map(|(name, _)| format!("`{name}`"))
        .collect();
    format!(
        "`@stylexjs/stylex` `{name}` is not compiled by Devup UI, so it would stay a StyleX call at runtime, which throws with no StyleX compiler run. Fix: use only {} from `@stylexjs/stylex`",
        supported.join(", ")
    )
}

/// The custom property `stylex.defineVars()` in `filename` declares for `key`;
/// a module importing it computes the same name. A key that is already a
/// custom property name, as `'--global'`, keeps that name, as `StyleX` does.
#[must_use]
pub fn define_vars_variable(filename: &str, key: &str, split_filename: Option<&str>) -> String {
    if key.starts_with("--") {
        return key.to_string();
    }
    format!(
        "--{}",
        keyframes_to_keyframes_name(&format!("sxv-{filename}-{key}"), split_filename)
    )
}

/// The class `stylex.createTheme()` in `filename` applies to `contract`, the
/// name that module binds the contract to
#[must_use]
pub fn create_theme_class(filename: &str, contract: &str, split_filename: Option<&str>) -> String {
    keyframes_to_keyframes_name(&format!("sxt-{filename}-{contract}"), split_filename)
}

/// The class `stylex.defaultMarker()` gives, as `StyleX` names it with its
/// default `classNamePrefix` of `x`
pub const DEFAULT_MARKER: &str = "x-default-marker";

/// The class `stylex.defineMarker()` in `filename` gives the marker it binds
/// to `name`; a module importing it computes the same class
#[must_use]
pub fn define_marker_class(filename: &str, name: &str, split_filename: Option<&str>) -> String {
    keyframes_to_keyframes_name(&format!("sxm-{filename}-{name}"), split_filename)
}

/// The relations `stylex.when` gives conditions on
const WHEN_RELATIONS: &str =
    "`when` gives `ancestor`, `descendant`, `anySibling`, `siblingBefore` and `siblingAfter`";

/// The condition key `stylex.when[relation](pseudo, marker)` gives, the
/// `:where(...)` selector `StyleX` writes for it, or why it gives none
pub fn when_condition(relation: &str, pseudo: &str, marker: &str) -> Result<String, &'static str> {
    validate_when_pseudo(pseudo)?;
    let target = format!(".{marker}{pseudo}");
    Ok(match relation {
        "ancestor" => format!(":where({target} *)"),
        "descendant" => format!(":where(:has({target}))"),
        "anySibling" => format!(":where({target} ~ *, :has(~ {target}))"),
        "siblingBefore" => format!(":where({target} ~ *)"),
        "siblingAfter" => format!(":where(:has(~ {target}))"),
        _ => return Err(WHEN_RELATIONS),
    })
}

/// The checks `StyleX` makes of the pseudo-class a `when` condition takes
fn validate_when_pseudo(pseudo: &str) -> Result<(), &'static str> {
    if !(pseudo.starts_with(':') || pseudo.starts_with('[')) {
        return Err("Pseudo selector must start with \":\" or \"[\"");
    }
    if pseudo.starts_with("::") {
        return Err("Pseudo selector cannot start with \"::\" (pseudo-elements are not supported)");
    }
    if pseudo.starts_with('[') && !pseudo.ends_with(']') {
        return Err("Attribute selector must end with \"]\"");
    }
    Ok(())
}

/// At-rules a `StyleX` condition sets a value under, outermost first
pub type Conditions = Vec<(AtRuleKind, String)>;

/// The values a `StyleX` variable takes: a literal, or a condition object of a
/// `default` and at-rule keys (`@media`, `@supports`, `@container`), either
/// possibly wrapped in `types.*()`. `None` when a value is not static.
pub fn variable_values(
    value: &Expression<'_>,
    resolver: StylexResolver<'_>,
) -> Option<Vec<(Conditions, String)>> {
    let mut values = Vec::new();
    collect_variable_values(value, &mut Vec::new(), &mut values, resolver)?;
    Some(values)
}

fn collect_variable_values(
    value: &Expression<'_>,
    conditions: &mut Conditions,
    values: &mut Vec<(Conditions, String)>,
    resolver: StylexResolver<'_>,
) -> Option<()> {
    let value = unwrap_types_call(value, resolver);
    if let Some(text) = get_string_by_literal_expression(value) {
        values.push((conditions.clone(), text.into_owned()));
        return Some(());
    }
    if matches!(value, Expression::NullLiteral(_)) {
        return Some(());
    }
    let Expression::ObjectExpression(object) = value else {
        return None;
    };
    for property in &object.properties {
        let ObjectPropertyKind::ObjectProperty(property) = property else {
            return None;
        };
        let key = get_string_by_property_key(&property.key)?;
        if key == "default" {
            collect_variable_values(&property.value, conditions, values, resolver)?;
            continue;
        }
        let (kind, query) = split_at_rule_key(&key)?;
        conditions.push((kind, normalize_query(query)));
        collect_variable_values(&property.value, conditions, values, resolver)?;
        conditions.pop();
    }
    Some(())
}

/// The `@property` syntax each `stylex.types` helper registers a variable with
static TYPE_SYNTAX: phf::Map<&'static str, &'static str> = phf::phf_map! {
    "angle" => "<angle>",
    "color" => "<color>",
    "image" => "<image>",
    "integer" => "<integer>",
    "length" => "<length>",
    "lengthPercentage" => "<length-percentage>",
    "number" => "<number>",
    "percentage" => "<percentage>",
    "resolution" => "<resolution>",
    "time" => "<time>",
    "transformFunction" => "<transform-function>",
    "transformList" => "<transform-list>",
    "url" => "<url>",
};

/// The `@property` rule a `stylex.defineVars()` value wrapped in a
/// `stylex.types` helper registers `variable` with, its initial value the
/// `default` of `values`. `None` when `value` is not wrapped in a helper; an
/// error when the helper is unknown, the value has no default, or an
/// `integer` is given another number.
pub fn typed_variable_rule(
    variable: &str,
    value: &Expression<'_>,
    values: &[(Conditions, String)],
    resolver: StylexResolver<'_>,
) -> Option<Result<String, String>> {
    let Expression::CallExpression(call) = value else {
        return None;
    };
    is_types_call(&call.callee, resolver).then_some(())?;
    let name = call
        .callee
        .as_member_expression()?
        .static_property_name()?
        .as_str()?;
    let code = readable_code(value);
    let Some(syntax) = TYPE_SYNTAX.get(name) else {
        return Some(Err(build_time_error(
            "stylex.defineVars",
            &code,
            &format!("`types.{name}` is not a `stylex.types` helper"),
        )));
    };
    let Some((_, initial)) = values.iter().find(|(conditions, _)| conditions.is_empty()) else {
        return Some(Err(build_time_error(
            "stylex.defineVars",
            &code,
            "a typed variable registers its `default` value as the initial value of its `@property`; give it a `default`",
        )));
    };
    if name == "integer"
        && values
            .iter()
            .any(|(_, value)| value.parse::<i64>().is_err())
    {
        return Some(Err(build_time_error(
            "stylex.defineVars",
            &code,
            "`types.integer` takes whole numbers",
        )));
    }
    Some(Ok(css_variable_block(
        &format!("@property {variable}"),
        &[
            ("syntax".to_string(), format!("\"{syntax}\"")),
            ("inherits".to_string(), "true".to_string()),
            ("initial-value".to_string(), initial.clone()),
        ],
    )))
}

#[must_use]
pub fn unwrap_types_call<'b, 'a>(
    value: &'b Expression<'a>,
    resolver: StylexResolver<'_>,
) -> &'b Expression<'a> {
    match value {
        Expression::CallExpression(call) if is_types_call(&call.callee, resolver) => call
            .arguments
            .first()
            .and_then(oxc_ast::ast::Argument::as_expression)
            .unwrap_or(value),
        _ => value,
    }
}

/// CSS setting `variables` on `selector`: one block for each set of
/// conditions, fewer conditions first so a more specific one wins, and in the
/// order first written among sets as deep
#[must_use]
pub fn css_variable_rules(
    selector: &str,
    variables: &[(String, Vec<(Conditions, String)>)],
) -> String {
    let mut groups: Vec<(&Conditions, Vec<(String, String)>)> = Vec::new();
    for (variable, values) in variables {
        for (conditions, value) in values {
            let assignment = (variable.clone(), value.clone());
            match groups.iter_mut().find(|(group, _)| *group == conditions) {
                Some((_, assignments)) => assignments.push(assignment),
                None => groups.push((conditions, vec![assignment])),
            }
        }
    }
    groups.sort_by_key(|(conditions, _)| conditions.len());
    let mut css = String::new();
    for (conditions, assignments) in groups {
        for (kind, query) in conditions {
            let _ = write_at_rule(&mut css, *kind, query);
            css.push('{');
        }
        css.push_str(&css_variable_block(selector, &assignments));
        css.push_str(&"}".repeat(conditions.len()));
    }
    css
}

#[must_use]
pub fn css_variable_block(selector: &str, assignments: &[(String, String)]) -> String {
    let mut css = String::new();
    css.push_str(selector);
    css.push('{');
    for (index, (name, value)) in assignments.iter().enumerate() {
        if index > 0 {
            css.push(';');
        }
        css.push_str(name);
        css.push(':');
        css.push_str(value);
    }
    css.push('}');
    css
}

/// Whether `callee` reads the `firstThatWorks` the package gives
pub fn is_first_that_works_call(callee: &Expression, resolver: StylexResolver<'_>) -> bool {
    resolver(callee) == Some(StylexFunction::FirstThatWorks)
}

/// Whether `callee` reads the `include` the package gives
pub fn is_include_call_static(callee: &Expression, resolver: StylexResolver<'_>) -> bool {
    resolver(callee) == Some(StylexFunction::Include)
}

/// A reference to a stylex.include(base.member) call found inside `stylex.create()`.
#[derive(Debug, Clone)]
pub struct StylexIncludeRef {
    pub var_name: String,
    pub member_name: String,
    pub offset: u32,
    /// How many keys of the namespace are written before the `include()`
    pub position: usize,
}

/// The keys of a namespace with its `include()`s merged in where they are
/// written: a key written later replaces the same key from before, as `StyleX`
/// merges them.
pub fn merge_included_keys(
    own: Vec<(String, String)>,
    included: Vec<(usize, Vec<(String, String)>)>,
) -> Vec<(String, String)> {
    let mut merged: Vec<(String, String)> = Vec::new();
    let mut included = included.into_iter().peekable();
    for (index, own) in own.into_iter().map(Some).chain([None]).enumerate() {
        while let Some((_, keys)) = included.next_if(|(position, _)| *position <= index) {
            keys.into_iter().for_each(|key| put_key(&mut merged, key));
        }
        if let Some(own) = own {
            put_key(&mut merged, own);
        }
    }
    merged
}

fn put_key(merged: &mut Vec<(String, String)>, key: (String, String)) {
    merged.retain(|(existing, _)| *existing != key.0);
    merged.push(key);
}

/// The class names `keys` give, in order
pub fn joined_key_classes(keys: &[(String, String)]) -> String {
    keys.iter()
        .map(|(_, class)| class.as_str())
        .filter(|class| !class.is_empty())
        .collect::<Vec<_>>()
        .join(" ")
}

/// Whether `callee` is a member of the `types` the package gives, as
/// `stylex.types.color` or `types.color`
pub fn is_types_call(callee: &Expression, resolver: StylexResolver<'_>) -> bool {
    matches!(callee, Expression::StaticMemberExpression(member)
        if resolver(&member.object) == Some(StylexFunction::Types))
}

/// Convert camelCase CSS property name to kebab-case.
/// `StyleX` uses standard CSS properties only — NO devup-ui shorthand expansion.
pub fn normalize_stylex_property(name: &str) -> String {
    css::utils::to_kebab_case(name).into_owned()
}

/// Properties `StyleX` leaves unitless when given a number.
static UNITLESS_NUMBER_PROPERTIES: phf::Set<&'static str> = phf::phf_set! {
    "webkit-line-clamp",
    "animation-iteration-count",
    "aspect-ratio",
    "border-image-outset",
    "border-image-slice",
    "border-image-width",
    "counter-set",
    "counter-reset",
    "column-count",
    "flex",
    "flex-grow",
    "flex-shrink",
    "flex-order",
    "grid-row",
    "grid-row-start",
    "grid-row-end",
    "grid-column",
    "grid-column-start",
    "grid-column-end",
    "grid-area",
    "font-size-adjust",
    "font-weight",
    "hyphenate-limit-chars",
    "line-clamp",
    "line-height",
    "mask-border-outset",
    "mask-border-slice",
    "mask-border-width",
    "opacity",
    "order",
    "orphans",
    "tab-size",
    "widows",
    "z-index",
    "fill-opacity",
    "flood-opacity",
    "rotate",
    "scale",
    "shape-image-threshold",
    "stop-opacity",
    "stroke-dasharray",
    "stroke-dashoffset",
    "stroke-miterlimit",
    "stroke-opacity",
    "stroke-width",
    "math-depth",
    "zoom",
};

/// Properties whose numbers `StyleX` reads as milliseconds.
static TIME_PROPERTIES: phf::Set<&'static str> = phf::phf_set! {
    "animation-delay",
    "animation-duration",
    "transition-delay",
    "transition-duration",
    "voice-duration",
};

/// Properties whose dynamic values `StyleX` gives a unit when they are numbers.
static LENGTH_PROPERTIES: phf::Set<&'static str> = phf::phf_set! {
    "background-position-x",
    "background-position-y",
    "block-size",
    "border-block-end-width",
    "border-block-start-width",
    "border-block-width",
    "border-vertical-width",
    "border-bottom-left-radius",
    "border-bottom-right-radius",
    "border-bottom-width",
    "border-end-end-radius",
    "border-end-start-radius",
    "border-inline-end-width",
    "border-end-width",
    "border-inline-start-width",
    "border-start-width",
    "border-inline-width",
    "border-horizontal-width",
    "border-left-width",
    "border-right-width",
    "border-spacing",
    "border-start-end-radius",
    "border-start-start-radius",
    "border-top-left-radius",
    "border-top-right-radius",
    "border-top-width",
    "bottom",
    "column-gap",
    "column-rule-width",
    "column-width",
    "contain-intrinsic-block-size",
    "contain-intrinsic-height",
    "contain-intrinsic-inline-size",
    "contain-intrinsic-width",
    "flex-basis",
    "font-size",
    "font-smooth",
    "height",
    "inline-size",
    "inset-block-end",
    "inset-block-start",
    "inset-inline-end",
    "inset-inline-start",
    "left",
    "letter-spacing",
    "margin-block-end",
    "margin-block-start",
    "margin-bottom",
    "margin-inline-end",
    "margin-end",
    "margin-inline-start",
    "margin-start",
    "margin-left",
    "margin-right",
    "margin-top",
    "max-block-size",
    "max-height",
    "max-inline-size",
    "max-width",
    "min-block-size",
    "min-height",
    "min-inline-size",
    "min-width",
    "offset-distance",
    "outline-offset",
    "outline-width",
    "overflow-clip-margin",
    "padding-block-end",
    "padding-block-start",
    "padding-bottom",
    "padding-inline-end",
    "padding-end",
    "padding-inline-start",
    "padding-start",
    "padding-left",
    "padding-right",
    "padding-top",
    "perspective",
    "right",
    "row-gap",
    "scroll-margin-block-end",
    "scroll-margin-block-start",
    "scroll-margin-bottom",
    "scroll-margin-inline-end",
    "scroll-margin-inline-start",
    "scroll-margin-left",
    "scroll-margin-right",
    "scroll-margin-top",
    "scroll-padding-block-end",
    "scroll-padding-block-start",
    "scroll-padding-bottom",
    "scroll-padding-inline-end",
    "scroll-padding-inline-start",
    "scroll-padding-left",
    "scroll-padding-right",
    "scroll-padding-top",
    "scroll-snap-margin-bottom",
    "scroll-snap-margin-left",
    "scroll-snap-margin-right",
    "scroll-snap-margin-top",
    "shape-margin",
    "tab-size",
    "text-decoration-thickness",
    "text-indent",
    "text-underline-offset",
    "top",
    "transform-origin",
    "translate",
    "vertical-align",
    "width",
    "word-spacing",
    "border",
    "border-block",
    "border-block-end",
    "border-block-start",
    "border-bottom",
    "border-left",
    "border-radius",
    "border-right",
    "border-top",
    "border-width",
    "column-rule",
    "contain-intrinsic-size",
    "gap",
    "inset",
    "inset-block",
    "inset-inline",
    "margin",
    "margin-block",
    "margin-vertical",
    "margin-inline",
    "margin-horizontal",
    "offset",
    "outline",
    "padding",
    "padding-block",
    "padding-vertical",
    "padding-inline",
    "padding-horizontal",
    "scroll-margin",
    "scroll-margin-block",
    "scroll-margin-inline",
    "scroll-padding",
    "scroll-padding-block",
    "scroll-padding-inline",
    "scroll-snap-margin",
};

/// The unit `StyleX` appends to a number on `property`.
fn number_suffix(property: &str) -> &'static str {
    if UNITLESS_NUMBER_PROPERTIES.contains(property) || property.starts_with("--") {
        ""
    } else if TIME_PROPERTIES.contains(property) {
        "ms"
    } else {
        "px"
    }
}

/// The unit a dynamic value on `property` gets when it is a number at runtime.
pub fn dynamic_number_suffix(property: &str) -> &'static str {
    if TIME_PROPERTIES.contains(property) || LENGTH_PROPERTIES.contains(property) {
        number_suffix(property)
    } else {
        ""
    }
}

/// A literal `StyleX` value as CSS text: a number gets the unit `StyleX` gives it.
pub fn stylex_value<'a>(property: &str, value: &Expression<'a>) -> Option<Cow<'a, str>> {
    js_number_literal(value).map_or_else(
        || get_string_by_literal_expression(value),
        |number| {
            // `+ 0.0` turns `-0` into `0`, as JS prints it.
            let rounded = (number * 10_000.0).round() / 10_000.0 + 0.0;
            Some(Cow::Owned(format!("{rounded}{}", number_suffix(property))))
        },
    )
}

/// Intermediate selector parts collected during recursion.
#[derive(Debug, Clone)]
pub enum SelectorPart {
    /// Pseudo-class or pseudo-element, e.g. ":hover", "`::placeholder`"
    Pseudo(String),
    /// At-rule condition, e.g. @media (max-width: 600px)
    AtRule { kind: AtRuleKind, query: String },
}

/// A single decomposed style entry from a value-level condition object.
#[derive(Debug)]
pub struct DecomposedStyle {
    pub property: String,
    /// `None` means null (no CSS emitted, tracked for atomic override).
    pub value: Option<String>,
    pub selector: Option<StyleSelector>,
}

/// Information about a dynamic `StyleX` namespace (arrow function in `stylex.create()`)
#[derive(Debug, Clone)]
pub struct StylexDynamicInfo {
    /// Combined class name string for all properties (static + dynamic)
    pub class_name: String,
    /// (`param_index`, `css_variable_name`, unit for a number) for each dynamic property
    pub css_vars: Vec<(usize, String, &'static str)>,
}

/// A `StyleX` namespace entry — either static or dynamic (arrow function)
#[derive(Debug, Clone)]
pub enum StylexNamespaceValue {
    /// Static namespace: just a className string
    Static(String),
    /// Dynamic namespace (from arrow function): className + CSS variable mappings
    Dynamic(StylexDynamicInfo),
}

/// Decompose a `StyleX` value-level condition object into flat (`css_value`, selector) tuples.
///
/// `StyleX` allows values to be objects with condition keys:
/// ```js
/// { color: { default: 'red', ':hover': 'blue', '@media (max-width:600px)': 'green' } }
/// ```
///
/// This recursively walks the value tree and returns flat tuples of (`value_or_none`, selector).
/// `None` value means null/no CSS emitted (but tracked for atomic override).
///
/// `leaf` reads a value known at build time (a literal, a keyframes name, a
/// variable); anything else is reported in `errors`.
pub fn decompose_value_conditions(
    css_property: &str,
    value: &Expression,
    parent_selectors: &[SelectorPart],
    leaf: &dyn Fn(&str, &Expression) -> Option<String>,
    errors: &mut Vec<(u32, String)>,
    resolver: StylexResolver<'_>,
) -> Vec<DecomposedStyle> {
    if let Some(s) = leaf(css_property, value) {
        return decomposed_leaf(css_property, Some(s), parent_selectors)
            .into_iter()
            .collect();
    }

    // NullLiteral → tracked but no CSS
    if matches!(value, Expression::NullLiteral(_)) {
        return decomposed_leaf(css_property, None, parent_selectors)
            .into_iter()
            .collect();
    }

    // CallExpression: firstThatWorks() → multiple fallback values with current selectors
    if let Expression::CallExpression(call) = value
        && is_first_that_works_call(&call.callee, resolver)
    {
        let mut results = vec![];
        for arg in call.arguments.iter().rev() {
            match arg
                .as_expression()
                .and_then(|arg_expr| leaf(css_property, arg_expr))
            {
                Some(s) => results.extend(decomposed_leaf(css_property, Some(s), parent_selectors)),
                None => errors.push((
                    arg.span().start,
                    runtime_value_error("stylex.firstThatWorks", &readable_argument(arg)),
                )),
            }
        }
        return results;
    }

    // CallExpression: types.*() → extract inner value, pass through selectors
    if let Expression::CallExpression(call) = value
        && is_types_call(&call.callee, resolver)
        && let Some(s) = call
            .arguments
            .first()
            .and_then(Argument::as_expression)
            .and_then(|inner| leaf(css_property, inner))
    {
        return decomposed_leaf(css_property, Some(s), parent_selectors)
            .into_iter()
            .collect();
    }

    // ObjectExpression → recurse into condition keys
    let Expression::ObjectExpression(obj) = value else {
        errors.push((
            value.span().start,
            runtime_value_error("stylex.create", &readable_code(value)),
        ));
        return vec![];
    };

    let mut results = vec![];

    for prop in &obj.properties {
        let allocator = oxc_allocator::Allocator::new();
        let mut function = None;
        let (prop_key, prop_value) =
            match crate::utils::property_entry(&allocator, prop, &mut function) {
                Ok(entry) => entry,
                Err(spread) => {
                    errors.push(spread_error("stylex.create", spread));
                    continue;
                }
            };
        // A computed key reads a constant, as `[constants.wide]` naming a query
        let Some(key) = get_string_by_property_key(prop_key).or_else(|| {
            prop_key
                .as_expression()
                .and_then(|key| leaf(css_property, key))
        }) else {
            errors.extend(condition_key_error(prop_key, resolver));
            continue;
        };

        let condition = if key == "default" {
            None
        } else if key.starts_with(':') {
            Some(SelectorPart::Pseudo(key))
        } else if let Some((kind, query)) = parse_at_rule_key(&key) {
            Some(SelectorPart::AtRule { kind, query })
        } else {
            errors.push((
                prop_key.span().start,
                build_time_error(
                    "stylex.create",
                    &key,
                    "a condition is `default`, a pseudo-class, a pseudo-element or an `@media`, `@supports` or `@container` rule",
                ),
            ));
            continue;
        };
        let mut selectors = parent_selectors.to_vec();
        selectors.extend(condition);
        results.extend(decompose_value_conditions(
            css_property,
            prop_value,
            &selectors,
            leaf,
            errors,
            resolver,
        ));
    }

    results
}

/// The error a `stylex.create()` key known only at runtime gives; none for
/// a `when.*()` call, which reports why it gives no key itself
pub fn condition_key_error(
    key: &PropertyKey<'_>,
    resolver: StylexResolver<'_>,
) -> Option<(u32, String)> {
    let is_when = matches!(key.as_expression(), Some(Expression::CallExpression(call))
        if matches!(&call.callee, Expression::StaticMemberExpression(member)
            if resolver(&member.object) == Some(StylexFunction::When)));
    (!is_when).then(|| key_error("stylex.create", key))
}

/// The pseudo-classes and pseudo-elements of `parent_selectors` as one
/// selector, each run of pseudo-classes between pseudo-elements sorted as
/// `StyleX` sorts them, so `:hover` inside `:focus` reads `:focus:hover`
fn sorted_pseudos(parent_selectors: &[SelectorPart]) -> Option<String> {
    let mut runs: Vec<Vec<&str>> = vec![];
    for part in parent_selectors {
        let SelectorPart::Pseudo(pseudo) = part else {
            continue;
        };
        match runs.last_mut() {
            Some(run) if !pseudo.starts_with("::") && !run[0].starts_with("::") => run.push(pseudo),
            _ => runs.push(vec![pseudo]),
        }
    }
    if runs.is_empty() {
        return None;
    }
    for run in &mut runs {
        run.sort_unstable();
    }
    Some(runs.concat().concat())
}

/// A leaf style under `parent_selectors`, or `None` when those conditions can
/// never match together (e.g. `@media print` inside `@media screen`).
fn decomposed_leaf(
    css_property: &str,
    value: Option<String>,
    parent_selectors: &[SelectorPart],
) -> Option<DecomposedStyle> {
    let mut pseudo_str = sorted_pseudos(parent_selectors).map(|pseudos| format!("&{pseudos}"));
    // A `:where()` condition, as `when.*()` gives, adds no specificity, so
    // `StyleX` writes the class twice to keep that of a pseudo-class
    if let Some(pseudo) = pseudo_str.as_mut()
        && pseudo.contains(":where(")
    {
        pseudo.insert(0, '&');
    }

    // Every enclosing at-rule applies, outermost first.
    let mut selector = pseudo_str.map(StyleSelector::Selector);
    for p in parent_selectors {
        if let SelectorPart::AtRule { kind, query } = p {
            selector = Some(StyleSelector::nest_at_rule(
                selector.as_ref(),
                *kind,
                query,
            )?);
        }
    }

    Some(DecomposedStyle {
        property: css_property.to_string(),
        value,
        selector,
    })
}

/// Parse an at-rule key like `"@media (max-width: 600px)"` into kind + query.
fn parse_at_rule_key(key: &str) -> Option<(AtRuleKind, String)> {
    key.strip_prefix("@media")
        .map(|q| (AtRuleKind::Media, q.trim().to_string()))
        .or_else(|| {
            key.strip_prefix("@supports")
                .map(|q| (AtRuleKind::Supports, q.trim().to_string()))
        })
        .or_else(|| {
            key.strip_prefix("@container")
                .map(|q| (AtRuleKind::Container, q.trim().to_string()))
        })
}

#[cfg(test)]
#[allow(clippy::expect_used)]
mod tests {
    use super::*;

    #[test]
    fn test_normalize_stylex_property() {
        assert_eq!(
            normalize_stylex_property("backgroundColor"),
            "background-color"
        );
        assert_eq!(normalize_stylex_property("fontSize"), "font-size");
        assert_eq!(normalize_stylex_property("color"), "color");
        assert_eq!(normalize_stylex_property("zIndex"), "z-index");
    }

    #[rstest::rstest]
    #[case(&[], None)]
    #[case(&[":hover", ":focus"], Some(":focus:hover"))]
    #[case(&[":where(.m:hover *)", ":focus"], Some(":focus:where(.m:hover *)"))]
    #[case(&[":hover", "::before", ":focus", ":active"], Some(":hover::before:active:focus"))]
    #[case(&["::before", "::after"], Some("::before::after"))]
    fn test_sorted_pseudos_sorts_runs_of_pseudo_classes(
        #[case] pseudos: &[&str],
        #[case] expected: Option<&str>,
    ) {
        let parts: Vec<SelectorPart> = pseudos
            .iter()
            .map(|pseudo| SelectorPart::Pseudo((*pseudo).to_string()))
            .chain([SelectorPart::AtRule {
                kind: AtRuleKind::Media,
                query: "print".to_string(),
            }])
            .collect();
        assert_eq!(sorted_pseudos(&parts).as_deref(), expected);
    }

    #[test]
    fn test_parse_at_rule_key_reads_every_condition_kind() {
        assert!(matches!(
            parse_at_rule_key("@media print"),
            Some((AtRuleKind::Media, query)) if query == "print"
        ));
        assert!(matches!(
            parse_at_rule_key("@supports (display: grid)"),
            Some((AtRuleKind::Supports, query)) if query == "(display: grid)"
        ));
        assert!(matches!(
            parse_at_rule_key("@container (min-width: 400px)"),
            Some((AtRuleKind::Container, query)) if query == "(min-width: 400px)"
        ));
        assert!(parse_at_rule_key("@layer base").is_none());
    }

    #[test]
    fn test_decompose_folds_every_at_rule() {
        let allocator = oxc_allocator::Allocator::default();
        let source = "({ default: 'red', '@media print': { ':hover': { '@media (prefers-reduced-motion: reduce)': 'blue', '@media screen': 'green' } } })";
        let program = oxc_parser::Parser::new(&allocator, source, oxc_span::SourceType::ts())
            .parse()
            .program;
        let oxc_ast::ast::Statement::ExpressionStatement(statement) = &program.body[0] else {
            panic!("expected expression statement");
        };

        let value = statement.expression.without_parentheses();
        let leaf = |property: &str, value: &Expression| {
            stylex_value(property, value).map(std::borrow::Cow::into_owned)
        };
        let styles: Vec<_> =
            decompose_value_conditions("color", value, &[], &leaf, &mut vec![], &|_| None)
                .into_iter()
                .map(|style| (style.value, style.selector.map(|s| s.to_string())))
                .collect();
        assert_eq!(
            styles,
            vec![
                (Some("red".to_string()), None),
                (
                    Some("blue".to_string()),
                    Some("@media print and (prefers-reduced-motion:reduce) &:hover".to_string())
                ),
            ]
        );
    }
}
