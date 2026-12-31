use crate::ExtractStyleProp;
use crate::extract_style::extract_dynamic_style::ExtractDynamicStyle;
use crate::extract_style::extract_static_style::ExtractStaticStyle;
use crate::extract_style::extract_style_value::ExtractStyleValue;
use crate::stylex::{
    DecomposedStyle, SelectorPart, StylexIncludeRef, StylexResolver, condition_key_error,
    decompose_value_conditions, dynamic_number_suffix, is_first_that_works_call,
    is_include_call_static, is_types_call, normalize_stylex_property, stylex_value,
};
use crate::stylex_resolution::{self, Expansion};
use css::optimize_value::optimize_property_value;
use css::sheet_to_variable_name;
use css::style_resolution::{StyleResolution, style_resolution};
use css::style_selector::StyleSelector;
use oxc_ast::ast::{
    Argument, ArrowFunctionExpression, BindingPattern, Expression, ObjectExpression, SpreadElement,
};
use oxc_span::GetSpan;
use rustc_hash::FxHashMap;

use crate::utils::{
    build_time_error, get_str_by_property_key, get_string_by_literal_expression,
    get_string_by_property_key, key_error, readable_code, runtime_value_error, spread_error,
};
use std::borrow::Cow;

/// Properties whose value names something by a dashed ident (`--name`), which
/// `StyleX` keeps as written instead of reading it as a custom property
static DASHED_IDENT_PROPERTIES: phf::Set<&'static str> = phf::phf_set! {
    "anchor-name",
    "anchor-scope",
    "animation-timeline",
    "font-palette",
    "position-anchor",
    "position-try",
    "position-try-fallbacks",
    "position-try-options",
    "scroll-timeline",
    "scroll-timeline-name",
    "timeline-scope",
    "view-timeline",
    "view-timeline-name",
};

/// `value` on `property` as CSS: `optimize_property_value()`, except that a dashed
/// ident naming an anchor, a timeline or a `@position-try` rule stays a name
/// instead of becoming `var(--name)`
fn stylex_css_value(property: &str, value: &str) -> String {
    let trimmed = value.trim();
    if trimmed.starts_with("--") && DASHED_IDENT_PROPERTIES.contains(property) {
        trimmed.to_string()
    } else {
        optimize_property_value(property, value).into_owned()
    }
}

/// Construct a static style directly — bypass `convert_value()` to avoid devup-ui
/// spacing transformations. `StyleX` values are raw CSS, only `optimize_property_value()`.
fn raw_static_style<'a>(
    property: String,
    value: &str,
    selector: Option<StyleSelector>,
) -> ExtractStyleProp<'a> {
    ExtractStyleProp::Static(ExtractStyleValue::Static(ExtractStaticStyle {
        value: stylex_css_value(&property, value),
        property,
        level: 0,
        selector,
        style_order: None,
        layer: None,
        theme_token_resolution: Default::default(),
        order: 0,
    }))
}

/// Flatten an object literal of literal-valued properties into kebab-cased CSS
/// declarations, the shape `positionTry` and `viewTransitionClass` bodies take.
pub fn extract_stylex_declarations(
    api: &str,
    object: &ObjectExpression<'_>,
    errors: &mut Vec<(u32, String)>,
    resolver: StylexResolver<'_>,
) -> Vec<(String, String)> {
    let mut declarations = vec![];
    for property in &object.properties {
        let allocator = oxc_allocator::Allocator::new();
        let mut function = None;
        let (property_key, property_value) =
            match crate::utils::property_entry(&allocator, property, &mut function) {
                Ok(entry) => entry,
                Err(spread) => {
                    errors.push(spread_error(api, spread));
                    continue;
                }
            };
        let Some(name) = get_str_by_property_key(property_key) else {
            errors.push(key_error(api, property_key));
            continue;
        };
        let name = normalize_stylex_property(name.as_ref());
        if let Some(requirement) = crate::dead_properties::requirement(&name) {
            errors.push((
                property_key.span().start,
                build_time_error(api, &name, requirement),
            ));
            continue;
        }
        match stylex_value(&name, property_value) {
            Some(value) => {
                let value = stylex_css_value(&name, &value);
                declarations.push((name, value));
            }
            None => errors.push((
                property_value.span().start,
                declaration_error(api, property_value, resolver),
            )),
        }
    }
    declarations
}

/// The pseudo-element each group `stylex.viewTransitionClass()` takes styles
const VIEW_TRANSITION_GROUPS: [(&str, &str); 4] = [
    ("group", "::view-transition-group"),
    ("imagePair", "::view-transition-image-pair"),
    ("old", "::view-transition-old"),
    ("new", "::view-transition-new"),
];

/// The API whose groups `extract_view_transition_groups` reads
const VIEW_TRANSITION_API: &str = "stylex.viewTransitionClass";

/// The declarations of each group a `stylex.viewTransitionClass()` object
/// gives, as the pseudo-element they style
pub fn extract_view_transition_groups(
    object: &ObjectExpression<'_>,
    errors: &mut Vec<(u32, String)>,
    resolver: StylexResolver<'_>,
) -> Vec<(&'static str, Vec<(String, String)>)> {
    let mut groups = vec![];
    for property in &object.properties {
        let allocator = oxc_allocator::Allocator::new();
        let mut function = None;
        let (property_key, property_value) =
            match crate::utils::property_entry(&allocator, property, &mut function) {
                Ok(entry) => entry,
                Err(spread) => {
                    errors.push(spread_error(VIEW_TRANSITION_API, spread));
                    continue;
                }
            };
        let Some(key) = get_str_by_property_key(property_key) else {
            errors.push(key_error(VIEW_TRANSITION_API, property_key));
            continue;
        };
        let Some((_, pseudo)) = VIEW_TRANSITION_GROUPS
            .iter()
            .find(|(group, _)| *group == key.as_ref())
        else {
            errors.push((
                property_key.span().start,
                build_time_error(
                    VIEW_TRANSITION_API,
                    &key,
                    "it takes the groups `group`, `imagePair`, `old` and `new`, each an object of declarations",
                ),
            ));
            continue;
        };
        let Expression::ObjectExpression(declarations) = property_value else {
            errors.push((
                property_value.span().start,
                build_time_error(
                    VIEW_TRANSITION_API,
                    &readable_code(property_value),
                    "each group takes an object of declarations",
                ),
            ));
            continue;
        };
        groups.push((
            *pseudo,
            extract_stylex_declarations(VIEW_TRANSITION_API, declarations, errors, resolver),
        ));
    }
    groups
}

/// Why `value` is no declaration value: a genuine `StyleX` helper is read only
/// inside the API that takes it
fn declaration_error(api: &str, value: &Expression<'_>, resolver: StylexResolver<'_>) -> String {
    let code = readable_code(value);
    match value {
        Expression::CallExpression(call)
            if is_first_that_works_call(&call.callee, resolver)
                || is_include_call_static(&call.callee, resolver)
                || is_types_call(&call.callee, resolver) =>
        {
            build_time_error(
                api,
                &code,
                "its values must be literals; `firstThatWorks()`, `include()` and `types` are read only inside `stylex.create()` and `stylex.defineVars()`",
            )
        }
        _ => runtime_value_error(api, &code),
    }
}

/// Resolve a `vars.key` or `vars['--key']` member access against the contracts
/// `stylex.defineVars()` produced, yielding the `var(--x)` reference the value
/// compiles to.
fn var_reference<'v>(
    value: &Expression<'_>,
    var_refs: &'v FxHashMap<String, String>,
) -> Option<&'v str> {
    let (object, key) = match value {
        Expression::StaticMemberExpression(member) => {
            (&member.object, Cow::Borrowed(member.property.name.as_str()))
        }
        Expression::ComputedMemberExpression(member) => (
            &member.object,
            get_string_by_literal_expression(&member.expression)?,
        ),
        _ => return None,
    };
    let Expression::Identifier(object) = object else {
        return None;
    };
    var_refs
        .get(&format!("{}.{key}", object.name))
        .map(String::as_str)
}

/// Shorthand CSS properties that trigger a `StyleX` specificity warning.
/// Promoted from an 18-element `&[&str]` linear `.contains` scan to a
/// module-level `phf::Set` for an O(1) membership probe per `create()` property.
static SHORTHAND_PROPERTIES: phf::Set<&'static str> = phf::phf_set! {
    "margin",
    "padding",
    "background",
    "border",
    "font",
    "outline",
    "overflow",
    "flex",
    "grid",
    "gap",
    "border-radius",
    "border-color",
    "border-style",
    "border-width",
    "margin-inline",
    "margin-block",
    "padding-inline",
    "padding-block",
};

type Leaf<'l> = dyn Fn(&str, &Expression<'_>) -> Option<String> + 'l;

/// Extract styles from a `stylex.create()` call's argument (`ObjectExpression`).
///
/// Handles static string/number values (Phase 1) and value-level conditions (Phase 2);
/// what cannot be read at build time is reported in `errors`.
///
/// Returns a Vec of `(namespace_name, style_props, css_vars, include_refs, key_groups)` tuples,
/// `key_groups` giving each top-level key of a static namespace and how many of its
/// styles it gives. Each namespace
/// corresponds to a top-level key in the `stylex.create({...})` argument.
#[allow(clippy::type_complexity)]
pub fn extract_stylex_namespace_styles<'a>(
    obj: &ObjectExpression<'_>,
    keyframe_names: &FxHashMap<String, String>,
    var_refs: &FxHashMap<String, String>,
    errors: &mut Vec<(u32, String)>,
    resolver: StylexResolver<'_>,
) -> Vec<(
    String,
    Vec<ExtractStyleProp<'a>>,
    Option<Vec<(usize, String, &'static str)>>,
    Vec<StylexIncludeRef>,
    Vec<(String, usize)>,
)> {
    // A keyframes name or a `defineVars` member reads as the value it stands for
    let leaf = |property: &str, value: &Expression<'_>| {
        if let Expression::Identifier(ident) = value
            && let Some(name) = keyframe_names.get(ident.name.as_str())
        {
            return Some(name.clone());
        }
        var_reference(value, var_refs)
            .map(str::to_string)
            .or_else(|| stylex_value(property, value).map(std::borrow::Cow::into_owned))
    };

    let mut result = vec![];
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
        let Some(ns_name) = get_string_by_property_key(prop_key) else {
            errors.push(key_error("stylex.create", prop_key));
            continue;
        };
        match prop_value {
            Expression::ArrowFunctionExpression(arrow) => {
                let Some((styles, css_vars)) =
                    extract_stylex_dynamic_namespace(arrow, &leaf, errors, resolver)
                else {
                    errors.push((
                        prop_value.span().start,
                        build_time_error(
                            "stylex.create",
                            &readable_code(prop_value),
                            "a dynamic style is an arrow function with plain parameters returning an object literal",
                        ),
                    ));
                    continue;
                };
                result.push((ns_name, styles, Some(css_vars), vec![], vec![]));
            }
            Expression::ObjectExpression(ns_obj) => {
                let (styles, include_refs, groups) =
                    extract_stylex_namespace(ns_obj, &leaf, errors, resolver);
                result.push((ns_name, styles, None, include_refs, groups));
            }
            Expression::NullLiteral(_) => result.push((ns_name, vec![], None, vec![], vec![])),
            value => errors.push((
                value.span().start,
                build_time_error(
                    "stylex.create",
                    &readable_code(value),
                    "a namespace is an object of styles or an arrow function returning one",
                ),
            )),
        }
    }
    result
}

/// The styles and `include()` references of one static namespace, with each
/// top-level key and how many of the styles it gives
#[allow(clippy::type_complexity)]
fn extract_stylex_namespace<'a>(
    namespace: &ObjectExpression<'_>,
    leaf: &Leaf<'_>,
    errors: &mut Vec<(u32, String)>,
    resolver: StylexResolver<'_>,
) -> (
    Vec<ExtractStyleProp<'a>>,
    Vec<StylexIncludeRef>,
    Vec<(String, usize)>,
) {
    let mut keys = Keys::default();
    let mut include_refs = vec![];
    for style_prop in &namespace.properties {
        let allocator = oxc_allocator::Allocator::new();
        let mut function = None;
        let (style_prop_key, style_prop_value) =
            match crate::utils::property_entry(&allocator, style_prop, &mut function) {
                Ok(entry) => entry,
                Err(spread) => {
                    match include(spread, keys.0.len(), resolver) {
                        Some(Ok(include_ref)) => include_refs.push(include_ref),
                        Some(Err(error)) => errors.push(error),
                        None => errors.push(spread_error("stylex.create", spread)),
                    }
                    continue;
                }
            };
        let Some(prop_name) = get_str_by_property_key(style_prop_key) else {
            errors.extend(condition_key_error(style_prop_key, resolver));
            continue;
        };

        // Phase 2: pseudo-element / pseudo-class top-level keys
        if prop_name.starts_with(':') {
            let Expression::ObjectExpression(inner_obj) = style_prop_value else {
                errors.push((
                    style_prop_value.span().start,
                    build_time_error(
                        "stylex.create",
                        &readable_code(style_prop_value),
                        "a pseudo-class or pseudo-element key takes an object of styles",
                    ),
                ));
                continue;
            };
            let parent_selectors = [SelectorPart::Pseudo(prop_name.to_string())];
            let mut inner = Keys::default();
            for inner_prop in &inner_obj.properties {
                let allocator = oxc_allocator::Allocator::new();
                let mut function = None;
                let (inner_prop_key, inner_prop_value) =
                    match crate::utils::property_entry(&allocator, inner_prop, &mut function) {
                        Ok(entry) => entry,
                        Err(spread) => {
                            errors.push(spread_error("stylex.create", spread));
                            continue;
                        }
                    };
                let Some(inner_name) = get_str_by_property_key(inner_prop_key) else {
                    errors.push(key_error("stylex.create", inner_prop_key));
                    continue;
                };
                let property = normalize_stylex_property(inner_name.as_ref());
                if let Some(requirement) = crate::dead_properties::requirement(&property) {
                    errors.push((
                        inner_prop_key.span().start,
                        build_time_error("stylex.create", &property, requirement),
                    ));
                    continue;
                }
                let written = Written {
                    key: inner_name.as_ref(),
                    property: &property,
                    value: inner_prop_value,
                };
                inner.extend(resolved_keys(
                    &written,
                    &parent_selectors,
                    leaf,
                    errors,
                    resolver,
                ));
            }
            keys.set(prop_name.to_string(), inner.into_styles());
            continue;
        }

        let css_property = normalize_stylex_property(prop_name.as_ref());
        if let Some(requirement) = crate::dead_properties::requirement(&css_property) {
            errors.push((
                style_prop_key.span().start,
                build_time_error("stylex.create", &css_property, requirement),
            ));
            continue;
        }
        if style_resolution() == StyleResolution::PropertySpecificity
            && SHORTHAND_PROPERTIES.contains(css_property.as_str())
        {
            eprintln!(
                "[stylex] WARNING: Shorthand property '{css_property}' may cause unexpected specificity issues. Consider using longhand properties (e.g., 'marginTop', 'paddingLeft')."
            );
        }
        let written = Written {
            key: prop_name.as_ref(),
            property: &css_property,
            value: style_prop_value,
        };
        keys.extend(resolved_keys(&written, &[], leaf, errors, resolver));
    }
    let (styles, groups) = keys.into_groups();
    (styles, include_refs, groups)
}

/// The styles of a namespace by key: a later key replaces an earlier one
/// where that one stands, as an object literal keeps it
#[derive(Default)]
struct Keys<'a>(Vec<(String, Vec<ExtractStyleProp<'a>>)>);

impl<'a> Keys<'a> {
    fn set(&mut self, key: String, styles: Vec<ExtractStyleProp<'a>>) {
        match self.0.iter_mut().find(|(written, _)| *written == key) {
            Some(entry) => entry.1 = styles,
            None => self.0.push((key, styles)),
        }
    }

    fn extend(&mut self, keys: Vec<(String, Vec<DecomposedStyle>)>) {
        for (key, decomposed) in keys {
            self.set(key, decomposed_styles(decomposed));
        }
    }

    fn into_styles(self) -> Vec<ExtractStyleProp<'a>> {
        self.0.into_iter().flat_map(|(_, styles)| styles).collect()
    }

    /// The styles, with each key and how many of them it gives
    fn into_groups(self) -> (Vec<ExtractStyleProp<'a>>, Vec<(String, usize)>) {
        let groups = self
            .0
            .iter()
            .map(|(key, styles)| (key.clone(), styles.len()))
            .collect();
        (self.into_styles(), groups)
    }
}

fn decomposed_styles<'a>(decomposed: Vec<DecomposedStyle>) -> Vec<ExtractStyleProp<'a>> {
    decomposed
        .into_iter()
        .filter_map(|style| {
            let value = style.value?;
            Some(raw_static_style(style.property, &value, style.selector))
        })
        .collect()
}

/// A `stylex.create()` key as written, with the CSS property it names
struct Written<'w, 'a> {
    key: &'w str,
    property: &'w str,
    value: &'w Expression<'a>,
}

/// The keys `written` gives under the build's `styleResolution`, each with
/// its decomposed styles; a key the policy rejects gives none
fn resolved_keys(
    written: &Written<'_, '_>,
    parent_selectors: &[SelectorPart],
    leaf: &Leaf<'_>,
    errors: &mut Vec<(u32, String)>,
    resolver: StylexResolver<'_>,
) -> Vec<(String, Vec<DecomposedStyle>)> {
    let decomposed = decompose_value_conditions(
        written.property,
        written.value,
        parent_selectors,
        leaf,
        errors,
        resolver,
    );
    let policy = style_resolution();
    let Some(expansion) = stylex_resolution::expansion(policy, written.key) else {
        return vec![(written.key.to_string(), decomposed)];
    };
    expand(expansion, decomposed).unwrap_or_else(|message| {
        errors.push((
            written.value.span().start,
            build_time_error(
                "stylex.create",
                written.key,
                &format!("{message} (styleResolution: '{}')", policy.name()),
            ),
        ));
        vec![]
    })
}

/// The keys `expansion` spreads the leaves of one key over, in the order
/// `StyleX` gives them
fn expand(
    expansion: &Expansion,
    leaves: Vec<DecomposedStyle>,
) -> Result<Vec<(String, Vec<DecomposedStyle>)>, String> {
    if has_fallbacks(&leaves) {
        return Err("Cannot use fallbacks for shorthands. Use the expansion instead.".to_string());
    }
    let mut keys: Vec<(String, Vec<DecomposedStyle>)> = vec![];
    for leaf in leaves {
        for (key, value) in expansion.apply(leaf.value.as_deref())? {
            let style = DecomposedStyle {
                property: normalize_stylex_property(key),
                value,
                selector: leaf.selector.clone(),
            };
            match keys.iter_mut().find(|(written, _)| written == key) {
                Some((_, styles)) => styles.push(style),
                None => keys.push((key.to_string(), vec![style])),
            }
        }
    }
    Ok(keys)
}

/// Whether two leaves apply under the same conditions: the fallbacks of
/// `firstThatWorks()`
fn has_fallbacks(leaves: &[DecomposedStyle]) -> bool {
    leaves.iter().enumerate().any(|(index, style)| {
        leaves[..index]
            .iter()
            .any(|earlier| earlier.selector == style.selector)
    })
}

/// `...stylex.include(base.member)`: `None` when the spread is not an
/// `include()` call
fn include(
    spread: &SpreadElement<'_>,
    position: usize,
    resolver: StylexResolver<'_>,
) -> Option<Result<StylexIncludeRef, (u32, String)>> {
    let Expression::CallExpression(call) = &spread.argument else {
        return None;
    };
    if !is_include_call_static(&call.callee, resolver) {
        return None;
    }
    if let Some(Expression::StaticMemberExpression(member)) =
        call.arguments.first().and_then(Argument::as_expression)
        && let Expression::Identifier(ident) = &member.object
    {
        return Some(Ok(StylexIncludeRef {
            var_name: ident.name.to_string(),
            member_name: member.property.name.to_string(),
            offset: spread.span.start,
            position,
        }));
    }
    Some(Err((
        spread.span.start,
        build_time_error(
            "stylex.include",
            &readable_code(&spread.argument),
            "it takes a namespace such as `styles.base`",
        ),
    )))
}

/// Marks a decomposed value that is a parameter of a dynamic namespace; no CSS
/// value starts with a NUL
const PARAM_MARK: char = '\0';

/// Which of `params` `value` reads, when it is one of them
fn param_index(params: &[String], value: &Expression<'_>) -> Option<usize> {
    let Expression::Identifier(ident) = value else {
        return None;
    };
    params.iter().position(|param| param == ident.name.as_str())
}

/// A style setting `property` under `selector` to the CSS variable the
/// parameter `param` (its index and name) is assigned to where it is called
fn push_dynamic(
    styles: &mut Vec<ExtractStyleProp<'_>>,
    css_vars: &mut Vec<(usize, String, &'static str)>,
    property: &str,
    (index, name): (usize, &str),
    selector: Option<StyleSelector>,
) {
    let style = ExtractDynamicStyle::new(property, 0, name, selector);
    let selector = crate::extract_style::class_selector(style.selector(), None);
    let variable = sheet_to_variable_name(property, 0, selector.as_deref());
    css_vars.push((index, variable, dynamic_number_suffix(property)));
    styles.push(ExtractStyleProp::Static(ExtractStyleValue::Dynamic(style)));
}

/// Extract styles from a dynamic `StyleX` namespace (arrow function).
/// Returns (`styles_for_css`, `css_vars`) where `css_vars` maps `param_index` to a CSS variable
/// name and the unit a number passed for it gets; `None` when the function is
/// not an arrow with plain parameters returning an object literal.
#[allow(clippy::type_complexity)]
fn extract_stylex_dynamic_namespace<'a>(
    arrow: &ArrowFunctionExpression<'_>,
    leaf: &Leaf<'_>,
    errors: &mut Vec<(u32, String)>,
    resolver: StylexResolver<'_>,
) -> Option<(
    Vec<ExtractStyleProp<'a>>,
    Vec<(usize, String, &'static str)>,
)> {
    // 1. Extract parameter names
    let mut param_names = vec![];
    for param in &arrow.params.items {
        let BindingPattern::BindingIdentifier(ident) = &param.pattern else {
            return None;
        };
        param_names.push(ident.name.to_string());
    }

    // 2. Get body ObjectExpression from expression body: (x) => ({ ... })
    let Expression::ObjectExpression(body_obj) = arrow.body.as_expression()?.without_parentheses()
    else {
        return None;
    };

    // 3. Process each property
    let mut styles = vec![];
    let mut css_vars = vec![];

    for prop in &body_obj.properties {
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
        let Some(prop_name) = get_string_by_property_key(prop_key) else {
            errors.push(key_error("stylex.create", prop_key));
            continue;
        };
        let css_property = normalize_stylex_property(&prop_name);
        if let Some(requirement) = crate::dead_properties::requirement(&css_property) {
            errors.push((
                prop_key.span().start,
                build_time_error("stylex.create", &css_property, requirement),
            ));
            continue;
        }

        // Check if value references a parameter (dynamic); shorthand
        // `{ height }` is `{ height: height }`
        let is_dynamic = param_index(&param_names, prop_value);

        if let Some(param_idx) = is_dynamic {
            // Dynamic property: generate CSS variable
            push_dynamic(
                &mut styles,
                &mut css_vars,
                &css_property,
                (param_idx, &param_names[param_idx]),
                None,
            );
            continue;
        }
        if let Expression::ObjectExpression(_) = prop_value {
            // Contextual values: each parameter under a condition gets its own variable
            let param_leaf = |property: &str, value: &Expression<'_>| {
                param_index(&param_names, value)
                    .map(|index| format!("{PARAM_MARK}{index}"))
                    .or_else(|| leaf(property, value))
            };
            let decomposed = decompose_value_conditions(
                &css_property,
                prop_value,
                &[],
                &param_leaf,
                errors,
                resolver,
            );
            for style in decomposed {
                let Some(value) = style.value else { continue };
                match value
                    .strip_prefix(PARAM_MARK)
                    .and_then(|index| index.parse::<usize>().ok())
                {
                    Some(index) => push_dynamic(
                        &mut styles,
                        &mut css_vars,
                        &css_property,
                        (index, &param_names[index]),
                        style.selector,
                    ),
                    None => styles.push(raw_static_style(style.property, &value, style.selector)),
                }
            }
            continue;
        }
        match leaf(&css_property, prop_value) {
            Some(value) => styles.push(raw_static_style(css_property, &value, None)),
            None => errors.push((
                prop_value.span().start,
                build_time_error(
                    "stylex.create",
                    &readable_code(prop_value),
                    "a dynamic style's value is one of its parameters or a static value; compute it before passing it",
                ),
            )),
        }
    }

    Some((styles, css_vars))
}
