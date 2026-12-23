use crate::ExtractStyleProp;
use crate::extract_style::extract_style_value::ExtractStyleValue;
use crate::extract_style::style_property::StyleProperty;
use crate::runtime_units::Unit;
use oxc_allocator::{CloneIn, FromIn, GetAllocator};
use oxc_ast::ast::{
    ComputedMemberExpression, Expression, ObjectPropertyKind, PropertyKey, Str, StringLiteral,
};
use oxc_ast::builder::AstBuilder;
use oxc_span::SPAN;
use rustc_hash::{FxBuildHasher, FxHashMap, FxHashSet};
use std::collections::BTreeMap;

/// Generate the object properties for every style in `styles` and push them, in
/// reverse generation order, into `properties`. Both the top-level style list
/// and a nested `StaticArray` arm need this identical
/// `iter → flat_map(gen_style) → rev → extend` pipeline, so it lives here once.
fn extend_reversed_styles<'a>(
    ast_builder: &AstBuilder<'a>,
    properties: &mut Vec<ObjectPropertyKind<'a>>,
    styles: &[ExtractStyleProp<'a>],
    scope: Scope<'_>,
) {
    properties.extend(
        styles
            .iter()
            .flat_map(|style| gen_style(ast_builder, style, scope))
            .rev(),
    );
}

/// The code `identifier` a CSS variable is set to, converting a number it
/// holds to `unit`
fn runtime_value<'a>(
    ast_builder: &AstBuilder<'a>,
    identifier: &str,
    unit: Option<Unit>,
) -> Expression<'a> {
    crate::runtime_units::wrap(
        ast_builder,
        unit,
        Expression::new_identifier(
            SPAN,
            Str::from_in(identifier, ast_builder.allocator()),
            ast_builder,
        ),
    )
}

/// Where the variables of styles are named, and whether their static styles
/// were already given their classes there
#[derive(Clone, Copy)]
struct Scope<'f> {
    filename: Option<&'f str>,
    classes_named: bool,
}

impl Scope<'_> {
    /// The variable `style` sets, if any. Only a dynamic style sets one, so a
    /// static style already named in this scope is not named again: naming
    /// again finds the class it was given and changes nothing.
    fn variable(self, style: &ExtractStyleValue) -> Option<StyleProperty> {
        if self.classes_named && matches!(style, ExtractStyleValue::Static(_)) {
            return None;
        }
        style.extract(self.filename)
    }
}

pub fn gen_styles<'a>(
    ast_builder: &AstBuilder<'a>,
    style_props: &[ExtractStyleProp<'a>],
    filename: Option<&str>,
) -> Option<Expression<'a>> {
    styles_in(
        ast_builder,
        style_props,
        Scope {
            filename,
            classes_named: false,
        },
    )
}

/// [`gen_styles`] for styles whose classes were generated with `filename`
/// just before, by [`crate::gen_class_name::gen_class_names`]
pub fn gen_styles_of_named<'a>(
    ast_builder: &AstBuilder<'a>,
    style_props: &[ExtractStyleProp<'a>],
    filename: Option<&str>,
) -> Option<Expression<'a>> {
    styles_in(
        ast_builder,
        style_props,
        Scope {
            filename,
            classes_named: true,
        },
    )
}

fn styles_in<'a>(
    ast_builder: &AstBuilder<'a>,
    style_props: &[ExtractStyleProp<'a>],
    scope: Scope<'_>,
) -> Option<Expression<'a>> {
    if style_props.is_empty() {
        return None;
    }
    let mut properties: Vec<_> = Vec::with_capacity(style_props.len());
    extend_reversed_styles(ast_builder, &mut properties, style_props, scope);
    if properties.is_empty() {
        return None;
    }
    Some(Expression::new_object_expression(
        SPAN,
        oxc_allocator::Vec::from_iter_in(properties, ast_builder),
        ast_builder,
    ))
}
/// Push `cond ? value : undefined` (`value_when_true`) or `cond ? undefined : value`
/// object properties for every property generated from `styles`.
fn push_one_sided_conditional<'a>(
    ast_builder: &AstBuilder<'a>,
    properties: &mut Vec<ObjectPropertyKind<'a>>,
    condition: &Expression<'a>,
    styles: &ExtractStyleProp<'a>,
    scope: Scope<'_>,
    value_when_true: bool,
) {
    for p in gen_style(ast_builder, styles, scope) {
        if let ObjectPropertyKind::ObjectProperty(p) = p {
            properties.push(ObjectPropertyKind::new_object_property(
                SPAN,
                p.key.clone_in(ast_builder.allocator()),
                guarded(ast_builder, condition, &p.value, value_when_true),
                false,
                ast_builder,
            ));
        }
    }
}

/// `value` read only on its side of `condition`: `condition ? value : undefined`
/// (`value_when_true`) or `condition ? undefined : value`
fn guarded<'a>(
    ast_builder: &AstBuilder<'a>,
    condition: &Expression<'a>,
    value: &Expression<'a>,
    value_when_true: bool,
) -> Expression<'a> {
    let value = value.clone_in(ast_builder.allocator());
    let undefined = Expression::new_unary_expression(
        SPAN,
        oxc_ast::ast::UnaryOperator::Void,
        Expression::new_numeric_literal(SPAN, 0.0, None, ast_builder),
        ast_builder,
    );
    let (consequent, alternate) = if value_when_true {
        (value, undefined)
    } else {
        (undefined, value)
    };
    Expression::new_conditional_expression(
        SPAN,
        condition.clone_in(ast_builder.allocator()),
        consequent,
        alternate,
        ast_builder,
    )
}

/// Whether `code` is one name, which reading cannot throw
fn is_name(code: &str) -> bool {
    code.chars()
        .all(|character| character.is_alphanumeric() || matches!(character, '_' | '$'))
}

/// Whether reading `value` cannot throw where its branch did not run: a
/// name, a name converted to a unit, or a choice between such by one.
/// Anything else reads the values a nested branch captured, which are there
/// only when that branch ran.
fn reads_a_name(value: &Expression<'_>) -> bool {
    match value {
        Expression::Identifier(identifier) => is_name(identifier.name.as_str()),
        Expression::CallExpression(call) => call
            .arguments
            .iter()
            .all(|argument| argument.as_expression().is_some_and(reads_a_name)),
        Expression::ConditionalExpression(conditional) => {
            reads_a_name(&conditional.test)
                && reads_a_name(&conditional.consequent)
                && reads_a_name(&conditional.alternate)
        }
        Expression::UnaryExpression(unary) => unary.argument.is_literal(),
        _ => false,
    }
}

/// The value of a variable only one side of `condition` sets: the value
/// itself where reading it is always safe, else the value read on its side
fn one_side<'a>(
    ast_builder: &AstBuilder<'a>,
    condition: &Expression<'a>,
    value: &Expression<'a>,
    value_when_true: bool,
) -> Expression<'a> {
    if reads_a_name(value) {
        return value.clone_in(ast_builder.allocator());
    }
    guarded(ast_builder, condition, value, value_when_true)
}

fn gen_style<'a>(
    ast_builder: &AstBuilder<'a>,
    style: &ExtractStyleProp<'a>,
    scope: Scope<'_>,
) -> Vec<ObjectPropertyKind<'a>> {
    let mut properties = vec![];
    if let ExtractStyleProp::Static(st) = style {
        if let Some(StyleProperty::Variable {
            variable_name,
            identifier,
            unit,
            ..
        }) = scope.variable(st)
        {
            properties.push(ObjectPropertyKind::new_object_property(
                SPAN,
                PropertyKey::StaticStringLiteral(StringLiteral::boxed(
                    SPAN,
                    Str::from_in(&variable_name, ast_builder.allocator()),
                    None,
                    ast_builder,
                )),
                runtime_value(ast_builder, &identifier, unit),
                false,
                ast_builder,
            ));
        }
    } else if let ExtractStyleProp::StaticArray(res) = style {
        extend_reversed_styles(ast_builder, &mut properties, res, scope);
    } else if let ExtractStyleProp::Conditional {
        condition,
        consequent,
        alternate,
    } = style
    {
        let r = (consequent, alternate);
        if let (None, Some(c)) = r {
            push_one_sided_conditional(ast_builder, &mut properties, condition, c, scope, false);
        } else if let (Some(c), None) = r {
            push_one_sided_conditional(ast_builder, &mut properties, condition, c, scope, true);
        } else if let (Some(c), Some(a)) = r {
            let collect_c = gen_style(ast_builder, c, scope);
            let collect_a = gen_style(ast_builder, a, scope);
            if collect_c.is_empty() && collect_a.is_empty() {
                return vec![];
            }
            // Index the alternate branch by key ONCE so the two-sided merge is O(C+A)
            // instead of the old O(C*A) nested `iter().any(..)` key comparisons. The map
            // stores each key's FIRST index in `collect_a` (only inserting on the first
            // sight of a key), exactly reproducing the previous "first matching q wins"
            // ternary. `key.name()` is a borrowed `StaticPropertyName` for static-ident
            // props, so keys are cheap to hash and don't allocate.
            let mut a_by_key: FxHashMap<oxc_ast::StaticPropertyName<'_>, usize> =
                FxHashMap::with_capacity_and_hasher(collect_a.len(), FxBuildHasher);
            for (j, q) in collect_a.iter().enumerate() {
                if let ObjectPropertyKind::ObjectProperty(q) = q
                    && let Some(name) = q.key.name()
                {
                    a_by_key.entry(name).or_insert(j);
                }
            }
            // Set of consequent keys: an alternate entry is emitted alone (a-side pass
            // below) iff NO consequent shares its key — identical to the old
            // `collect_c.iter().any(..)` probe, now a single O(1) set lookup.
            let mut c_keys: FxHashSet<oxc_ast::StaticPropertyName<'_>> =
                FxHashSet::with_capacity_and_hasher(collect_c.len(), FxBuildHasher);

            for p in &collect_c {
                // Written as "default false, set on success" rather than an
                // if/else chain: the `else { false }` arms only ever existed to
                // supply that default, and as bare `false` lines coverage could
                // not attribute hits to them.
                let mut matched = false;
                if let ObjectPropertyKind::ObjectProperty(p) = p
                    && let Some(name) = p.key.name()
                {
                    c_keys.insert(name.clone());
                    if let Some(&j) = a_by_key.get(&name)
                        && let ObjectPropertyKind::ObjectProperty(q) = &collect_a[j]
                    {
                        properties.push(ObjectPropertyKind::new_object_property(
                            SPAN,
                            p.key.clone_in(ast_builder.allocator()),
                            Expression::new_conditional_expression(
                                SPAN,
                                condition.clone_in(ast_builder.allocator()),
                                p.value.clone_in(ast_builder.allocator()),
                                q.value.clone_in(ast_builder.allocator()),
                                ast_builder,
                            ),
                            false,
                            ast_builder,
                        ));
                        matched = true;
                    }
                }
                if !matched && let ObjectPropertyKind::ObjectProperty(p) = p {
                    properties.push(ObjectPropertyKind::new_object_property(
                        SPAN,
                        p.key.clone_in(ast_builder.allocator()),
                        one_side(ast_builder, condition, &p.value, true),
                        false,
                        ast_builder,
                    ));
                }
            }

            for q in &collect_a {
                // Emit an alternate-only property when it has no consequent counterpart:
                // either its key is absent from `c_keys`, or it has no resolvable key at
                // all (the old probe's `matches!` never matched such an entry either).
                if let ObjectPropertyKind::ObjectProperty(q) = q
                    && q.key.name().is_none_or(|name| !c_keys.contains(&name))
                {
                    properties.push(ObjectPropertyKind::new_object_property(
                        SPAN,
                        q.key.clone_in(ast_builder.allocator()),
                        one_side(ast_builder, condition, &q.value, false),
                        false,
                        ast_builder,
                    ));
                }
            }
        }
    } else if let ExtractStyleProp::MemberExpression { map, expression } = style {
        let mut tmp_map = BTreeMap::<String, Vec<(String, String, Option<Unit>)>>::new();
        for (key, value) in map {
            for style in value.extract() {
                if let Some(StyleProperty::Variable {
                    variable_name,
                    identifier,
                    unit,
                    ..
                }) = scope.variable(&style)
                {
                    tmp_map
                        .entry(variable_name)
                        .or_default()
                        .push((key.clone(), identifier, unit));
                }
            }
        }

        for (key, value) in tmp_map {
            let v = if value.len() == 1 {
                // do not create object expression when property is single
                runtime_value(ast_builder, &value[0].1, value[0].2)
            } else {
                Expression::ComputedMemberExpression(ComputedMemberExpression::boxed(
                    SPAN,
                    Expression::new_object_expression(
                        SPAN,
                        oxc_allocator::Vec::from_iter_in(
                            value.into_iter().map(|(k, v, unit)| {
                                ObjectPropertyKind::new_object_property(
                                    SPAN,
                                    PropertyKey::new_static_identifier(
                                        SPAN,
                                        Str::from_in(&k, ast_builder.allocator()),
                                        ast_builder,
                                    ),
                                    runtime_value(ast_builder, &v, unit),
                                    false,
                                    ast_builder,
                                )
                            }),
                            ast_builder,
                        ),
                        ast_builder,
                    ),
                    expression.clone_in(ast_builder.allocator()),
                    false,
                    ast_builder,
                ))
            };
            properties.push(ObjectPropertyKind::new_object_property(
                SPAN,
                PropertyKey::StaticStringLiteral(StringLiteral::boxed(
                    SPAN,
                    Str::from_in(&key, ast_builder.allocator()),
                    None,
                    ast_builder,
                )),
                v,
                false,
                ast_builder,
            ));
        }
    }
    // Cache each property's key once (`PropertyKey::name()` may allocate for computed
    // keys) instead of recomputing it twice per comparison. The cached key stays a
    // borrowed `Cow<str>` for the common `StaticIdentifier` props (`color`, `padding`,
    // ...), so sorting no longer heap-allocates an owned `String` per property.
    // `Cow<str>: Ord` compares by contents, and `Reverse` keeps the existing descending
    // order, so the generated property order is byte-identical.
    properties.sort_by_cached_key(|p| std::cmp::Reverse(object_property_key(p)));
    properties
}

fn object_property_key<'k>(p: &ObjectPropertyKind<'k>) -> Option<std::borrow::Cow<'k, [u8]>> {
    if let ObjectPropertyKind::ObjectProperty(p) = p {
        p.key.name().map(|name| match name {
            oxc_ast::StaticPropertyName::Borrowed(name) => {
                std::borrow::Cow::Borrowed(name.as_bytes())
            }
            oxc_ast::StaticPropertyName::Owned(name) => {
                std::borrow::Cow::Owned(name.into_string().into_bytes())
            }
        })
    } else {
        None
    }
}

#[cfg(test)]
#[allow(clippy::expect_used, clippy::unwrap_used)]
mod tests {
    use super::*;
    use crate::extract_style::{
        extract_dynamic_style::ExtractDynamicStyle, extract_style_value::ExtractStyleValue,
    };
    use crate::utils::expression_to_code;
    use oxc_allocator::Allocator;
    use serial_test::serial;

    fn dynamic_style<'a>(property: &str, identifier: &str) -> ExtractStyleProp<'a> {
        ExtractStyleProp::Static(ExtractStyleValue::Dynamic(ExtractDynamicStyle::new(
            property, 0, identifier, None,
        )))
    }

    #[test]
    #[serial]
    fn test_gen_styles_for_alternate_only_conditional() {
        let allocator = Allocator::default();
        let builder = AstBuilder::new_fresh(&allocator);
        let styles = [ExtractStyleProp::Conditional {
            condition: Expression::new_identifier(SPAN, "enabled", &builder),
            consequent: None,
            alternate: Some(Box::new(dynamic_style("color", "fallbackColor"))),
        }];

        let generated = gen_styles(&builder, &styles, None).unwrap();
        let code = expression_to_code(&generated);

        assert!(code.contains("enabled?void 0:fallbackColor"));
    }

    // A variable one side only sets is read on that side when it reads what
    // a nested branch captured; names, and choices between names, are read
    // as they are
    #[test]
    #[serial]
    fn test_gen_styles_guards_one_sided_reads_of_captured_values() {
        let allocator = Allocator::default();
        let builder = AstBuilder::new_fresh(&allocator);
        let styles = [ExtractStyleProp::Conditional {
            condition: Expression::new_identifier(SPAN, "enabled", &builder),
            consequent: Some(Box::new(ExtractStyleProp::StaticArray(vec![
                dynamic_style("color", "packet[`1`][`1`]"),
                dynamic_style("width", "plain"),
            ]))),
            alternate: Some(Box::new(ExtractStyleProp::StaticArray(vec![
                dynamic_style("margin", "packet[`2`][`1`]"),
                ExtractStyleProp::Conditional {
                    condition: Expression::new_identifier(SPAN, "inner", &builder),
                    consequent: None,
                    alternate: Some(Box::new(dynamic_style("height", "tall"))),
                },
            ]))),
        }];

        let generated = gen_styles(&builder, &styles, None).unwrap();
        let code = expression_to_code(&generated);

        assert!(code.contains("enabled?packet[`1`][`1`]:void 0"));
        assert!(code.contains("enabled?void 0:packet[`2`][`1`]"));
        assert!(code.contains(":plain"));
        assert!(code.contains(":inner?void 0:tall"));
        assert!(!code.contains("enabled?void 0:inner"));
    }

    #[test]
    #[serial]
    fn test_gen_styles_for_dynamic_member_expression() {
        let allocator = Allocator::default();
        let builder = AstBuilder::new_fresh(&allocator);
        let mut map = BTreeMap::new();
        map.insert(
            "primary".to_string(),
            Box::new(dynamic_style("color", "primaryColor")),
        );
        map.insert(
            "secondary".to_string(),
            Box::new(dynamic_style("color", "secondaryColor")),
        );
        let styles = [ExtractStyleProp::MemberExpression {
            map,
            expression: Expression::new_identifier(SPAN, "variant", &builder),
        }];

        let generated = gen_styles(&builder, &styles, None).unwrap();
        let code = expression_to_code(&generated);

        assert!(code.contains("primaryColor"));
        assert!(code.contains("secondaryColor"));
        assert!(code.contains("[variant]"));
    }

    #[test]
    #[serial]
    fn test_gen_styles_for_conditional_with_distinct_properties() {
        let allocator = Allocator::default();
        let builder = AstBuilder::new_fresh(&allocator);
        let styles = [ExtractStyleProp::Conditional {
            condition: Expression::new_identifier(SPAN, "enabled", &builder),
            consequent: Some(Box::new(dynamic_style("color", "enabledColor"))),
            alternate: Some(Box::new(dynamic_style("background", "disabledBackground"))),
        }];

        let generated = gen_styles(&builder, &styles, None).unwrap();
        let code = expression_to_code(&generated);

        assert!(code.contains("enabledColor"));
        assert!(code.contains("disabledBackground"));
    }

    #[test]
    fn property_sort_keys_preserve_numeric_and_utf16_identity_when_spreads_are_present() {
        // Given numeric, surrogate and replacement keys mixed with opaque properties.
        let allocator = Allocator::default();
        let expression = oxc_parser::Parser::new(
            &allocator,
            r"({2: second, '\uDC00': low, ...rest, [key]: dynamic, 1: first, '\uD800': high, '\uFFFD': replacement})",
            oxc_span::SourceType::mjs(),
        ).parse_expression().unwrap();
        let Expression::ObjectExpression(object) = crate::utils::unwrap_syntax_only(&expression)
        else {
            panic!("object fixture")
        };
        // When generated property ordering caches the actual property identity.
        let mut properties: Vec<_> = object.properties.iter().collect();
        properties.sort_by_cached_key(|property| std::cmp::Reverse(object_property_key(property)));
        let values: Vec<_> = properties
            .into_iter()
            .map(|property| match property {
                ObjectPropertyKind::SpreadProperty(spread) => expression_to_code(&spread.argument),
                property => property.as_property().map_or_else(
                    || panic!("no method in the fixture"),
                    |property| expression_to_code(&property.value),
                ),
            })
            .collect();
        // Then distinct UTF-16 keys sort independently; opaque keys retain their order.
        assert_eq!(
            values,
            vec![
                "replacement;",
                "low;",
                "high;",
                "second;",
                "first;",
                "rest;",
                "dynamic;"
            ]
        );
    }
}
