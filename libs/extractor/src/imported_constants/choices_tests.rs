use rstest::rstest;
use serial_test::serial;

use super::exact_tests::extracted;
use super::tdz_tests::inline;
use crate::ExtractOutput;

const TOKENS: &str = "on ? '$primary' : '$control'";

fn output(code: &str) -> ExtractOutput {
    let code = format!(
        "import {{ Box, css }} from '@devup-ui/react';\nimport {{ jsx }} from 'react/jsx-runtime';\n{code}"
    );
    extracted(&code, "").unwrap_or_else(|error| panic!("{code}: {error}"))
}

/// `body` with the constants of `code` inlined, as one line
fn inlined(code: &str) -> String {
    let (code, result) = inline(&format!("import {{ Box }} from '@devup-ui/react';\n{code}"));
    assert_eq!(result.errors, vec![], "{code}");
    code.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// `style` reads `c`, declared as `init`, where the other output has `init` itself.
/// Both declare `c`, so they differ only in what the conditions test, which
/// `tests` pairs.
#[rstest]
#[case::text(
    "on ? 'inset 0 0 0 2px $primary' : 'inset 0 0 0 1px $control'",
    "<Box boxShadow={@} />",
    &[("c === \"inset 0 0 0 2px $primary\"", "on")]
)]
#[case::token(TOKENS, "<Box bg={@} />", &[("c === \"$primary\"", "on")])]
#[case::selector(TOKENS, "<Box _hover={{ bg: @ }} />", &[("c === \"$primary\"", "on")])]
#[case::selectors(
    TOKENS,
    "<Box selectors={{ '&:hover': { bg: @ } }} />",
    &[("c === \"$primary\"", "on")]
)]
#[case::css_prop(TOKENS, "<Box css={{ bg: @ }} />", &[("c === \"$primary\"", "on")])]
#[case::nested(
    "on ? '$primary' : off ? 'red' : '$control'",
    "<Box bg={@} />",
    &[("c === \"$primary\"", "on"), ("c === \"red\"", "off")]
)]
#[case::responsive(TOKENS, "<Box bg={[@, null, 'red']} />", &[("c === \"$primary\"", "on")])]
#[case::responsive_selector(
    TOKENS,
    "<Box _hover={[{ bg: @ }, null, { bg: 'red' }]} />",
    &[("c === \"$primary\"", "on")]
)]
#[case::branch(TOKENS, "<Box bg={off ? @ : 'red'} />", &[("c === \"$primary\"", "on")])]
#[case::other_branch(TOKENS, "<Box bg={off ? 'red' : @} />", &[("c === \"$primary\"", "on")])]
#[case::and(TOKENS, "<Box bg={off && @} />", &[("c === \"$primary\"", "on")])]
#[case::and_in_const("on && '$primary'", "<Box bg={@} />", &[("c === \"$primary\"", "on")])]
#[case::and_with_a_condition(
    "on && (off ? '$primary' : '$control')",
    "<Box bg={@} />",
    &[(
        "c === \"$primary\" ? \"a-a\" : c === \"$control\" ? \"a-b\" : \"\"",
        "on ? off ? \"a-a\" : \"a-b\" : \"\""
    )]
)]
#[case::nullish(
    "on ? '$primary' : undefined",
    "<Box bg={@ ?? 'red'} />",
    &[("c === \"$primary\"", "on")]
)]
#[case::or(
    "on ? '$primary' : undefined",
    "<Box bg={@ || 'red'} />",
    &[("c === \"$primary\"", "on")]
)]
#[case::or_in_selector(
    "on && '$primary'",
    "<Box _hover={{ bg: @ || '$control' }} />",
    &[
        ("(c === \"$primary\" ? \"$primary\" : undefined) ?", "on && \"$primary\" ?"),
        ("c === \"$primary\"", "on")
    ]
)]
#[case::nothing("on ? '$primary' : undefined", "<Box bg={@} />", &[("c === \"$primary\"", "on")])]
#[case::null("on ? null : '$primary'", "<Box bg={@} />", &[("c === null", "on")])]
#[case::numbers("on ? 4 : 8", "<Box w={@} />", &[("c === 4", "on")])]
#[case::order("on ? 1 : 2", "<Box bg=\"red\" styleOrder={@} />", &[("c === 1", "on")])]
#[case::typography("on ? 'title' : 'body'", "<Box typography={@} />", &[("c === \"title\"", "on")])]
#[case::spread(TOKENS, "<Box {...{ bg: @ }} />", &[("c === \"$primary\"", "on")])]
#[case::spread_branch(
    TOKENS,
    "<Box {...(off ? { ...{ bg: @ } } : {})} />",
    &[("c === \"$primary\"", "on")]
)]
#[case::typed(
    "(on ? '$primary' : '$control') as string",
    "<Box bg={(@)!} />",
    &[("c === \"$primary\"", "on")]
)]
#[case::jsx_call(TOKENS, "jsx(Box, { bg: @, id: 'a' })", &[("c === \"$primary\"", "on")])]
#[case::jsx_call_spread(TOKENS, "jsx(Box, { ...{ bg: @ } })", &[("c === \"$primary\"", "on")])]
#[serial]
fn a_condition_in_a_const_gives_the_classes_of_the_condition_in_place(
    #[case] init: &str,
    #[case] style: &str,
    #[case] tests: &[(&str, &str)],
) {
    let render = |value: &str| {
        output(&format!(
            "export const A = ({{ on, off }}) => {{ const c = {init}; return {}; }}",
            style.replace('@', value)
        ))
    };
    let in_place = render(&format!("({init})"));
    let read = render("c");
    assert_eq!(read.styles, in_place.styles, "{}", read.code);
    assert!(!read.code.contains("--"), "{}", read.code);
    let mut code = read.code;
    for (test, condition) in tests {
        assert!(code.contains(test), "{code}");
        code = code.replace(test, condition);
    }
    assert_eq!(code, in_place.code);
}

#[test]
#[serial]
fn a_const_keeps_its_value_where_the_condition_reads_something_else() {
    let output = output(
        "export const A = ({ on, items }) => { const c = on ? '$primary' : '$control'; return items.map((on) => <Box key={on} bg={c} />); }",
    );
    assert!(
        output
            .code
            .contains("className={c === \"$primary\" ? \"a-a\" : \"a-b\"}"),
        "{}",
        output.code
    );
}

/// The rest of the values a const may hold
#[rstest]
#[case::imported_branch(
    "const RED = 'red'; const colors = { blue: 'blue' };",
    "on ? RED : colors.blue",
    "bg={c === \"red\" ? \"red\" : \"blue\"}"
)]
#[case::another_choice(
    "",
    "off ? base : 'red'",
    "bg={c === \"$primary\" ? \"$primary\" : c === \"$control\" ? \"$control\" : \"red\"}"
)]
#[case::renamed("", "base", "bg={c === \"$primary\" ? \"$primary\" : \"$control\"}")]
#[case::repeated(
    "",
    "on ? 'red' : off ? 'blue' : 'red'",
    "bg={c === \"red\" ? \"red\" : \"blue\"}"
)]
#[case::one_value("", "on ? 'red' : 'red'", "bg={\"red\"}")]
#[case::known_condition(
    "const DARK = true;",
    "DARK ? '$primary' : '$control'",
    "bg={\"$primary\"}"
)]
#[case::known_condition_not_met("", "null ? '$primary' : '$control'", "bg={\"$control\"}")]
#[case::booleans("", "on ? true : false", "bg={c === true ? true : false}")]
#[case::template(
    "",
    "on ? `$primary` : 'red'",
    "bg={c === \"$primary\" ? \"$primary\" : \"red\"}"
)]
#[case::unknown_branch(
    "",
    "on ? '$primary' : color",
    "bg={c === \"$primary\" ? \"$primary\" : c}"
)]
#[case::unknown_and("", "on && color", "bg={c}")]
#[case::unknown_after_and(
    "",
    "on && (off ? '1px $primary' : color)",
    "bg={c === \"1px $primary\" ? \"1px $primary\" : c}"
)]
#[case::and_met("const DARK = true;", "DARK && '$primary'", "bg={\"$primary\"}")]
#[case::and_not_met("", "null && '$primary'", "bg={null}")]
#[case::and_or(
    "",
    "(on && 'red') || 'blue'",
    "bg={c === \"red\" ? \"red\" : \"blue\"}"
)]
#[case::and_nullish(
    "",
    "(on && 'red') ?? 'blue'",
    "bg={c === \"red\" ? \"red\" : c === \"blue\" ? \"blue\" : undefined}"
)]
#[case::unknown_or(
    "",
    "color || '$primary'",
    "bg={c === \"$primary\" ? \"$primary\" : c}"
)]
#[case::unknown_plain_values("", "on ? 'red' : off ? 4 : color", "bg={c}")]
#[case::minus_zero("", "on ? -0 : 4", "bg={c}")]
#[case::not_a_number("", "on ? NaN : 4", "bg={c}")]
#[case::infinite("", "on ? Infinity : 4", "bg={c}")]
#[case::object("", "on ? { a: 'red' } : 'blue'", "bg={c}")]
#[case::no_condition("", "color", "bg={c}")]
#[case::changed_object(
    "const colors = { a: 'red' }; colors.a = '$primary';",
    "on ? colors.a : 'blue'",
    "bg={c}"
)]
#[case::changed_local_object("", "on ? local.a : 'blue'", "bg={c}")]
fn a_const_is_compared_with_what_it_may_hold(
    #[case] module: &str,
    #[case] init: &str,
    #[case] expected: &str,
) {
    let code = inlined(&format!(
        "{module} export const A = ({{ on, off, color }}) => {{ const base = {TOKENS}; const local = {{ a: 'red' }}; local.a = '$primary'; const c = {init}; return <Box bg={{c}} />; }}"
    ));
    assert!(code.contains(&format!("<Box {expected} />")), "{code}");
}

/// Where a const is not the whole value of a style of an element, or is not
/// the binding read
#[rstest]
#[case::bound_with_let("let c = on ? 'red' : 'blue';", "<Box bg={c} />")]
#[case::assigned("var c = on ? 'red' : 'blue'; c = color;", "<Box bg={c} />")]
#[case::hidden("const c = on ? 'red' : 'blue';", "items.map((c) => <Box bg={c} />)")]
#[case::argument("const c = on ? 'red' : 'blue';", "<Box bg={pick(c)} />")]
#[case::interpolated("const c = on ? 'red' : 'blue';", "<Box border={`1px solid ${c}`} />")]
#[case::compared(
    "const c = on ? 'a' : 'b';",
    "<Box bg={c === \"a\" ? \"red\" : \"blue\"} />"
)]
#[case::tested("const c = on ? 'a' : null;", "<Box bg={c && \"red\"} />")]
#[case::key(
    "const c = on ? 'a' : 'b';",
    "<Box bg={{ a: \"red\", b: \"blue\" }[c]} />"
)]
#[case::member("const c = on ? 'a' : 'b';", "<Box w={c.length} />")]
#[case::attribute("const c = on ? 'a' : 'b';", "<Box title={c} as={c} {...{ id: c }} />")]
#[case::spread("const c = on ? 'a' : 'b';", "<Box {...c} />")]
#[case::other_element("const c = on ? 'red' : 'blue';", "<div color={c} />")]
fn reads_that_are_not_a_style_of_a_const_stay_as_written(
    #[case] declaration: &str,
    #[case] style: &str,
) {
    let code = inlined(&format!(
        "export const A = ({{ on, off, color, items }}) => {{ const known = on ? 'red' : 'blue'; {declaration} return <><Box color={{known}} />{{{style}}}</>; }}"
    ));
    assert!(
        code.contains("<Box color={known === \"red\" ? \"red\" : \"blue\"} />"),
        "{code}"
    );
    assert!(code.contains(style), "{code}");
}

#[test]
fn a_const_read_before_it_is_declared_keeps_its_error() {
    for body in [
        "const view = <Box bg={c} />; const c = on ? 'red' : 'blue';",
        "function render() { const view = <Box bg={c} />; const c = on ? 'red' : 'blue'; return view; }",
        "const c = on ? c : 'blue'; const view = <Box bg={c} />;",
    ] {
        let (code, result) = inline(&format!("import {{ Box }} from '@devup-ui/react';\n{body}"));
        assert_eq!(result.errors.len(), 1, "{body}");
        assert!(result.errors[0].1.contains("ReferenceError"), "{body}");
        assert!(code.contains("bg={c}"), "{code}");
    }
}

#[test]
fn a_const_read_by_a_function_declared_before_it_is_compared() {
    let code = inlined("const A = () => <Box bg={c} />; const c = on ? 'red' : 'blue';");
    assert!(
        code.contains("bg={c === \"red\" ? \"red\" : \"blue\"}"),
        "{code}"
    );
}

#[test]
#[serial]
fn a_style_function_still_reports_a_const_only_running_the_code_tells() {
    let Err(error) = extracted(
        "import { css } from '@devup-ui/react'; export const f = (on) => { const c = on ? '$primary' : '$control'; return css({ bg: c }); };",
        "",
    ) else {
        panic!("a style function reading a condition in a const must be reported");
    };
    assert!(
        error.contains("`css()` cannot use `c` at build time"),
        "{error}"
    );
}
