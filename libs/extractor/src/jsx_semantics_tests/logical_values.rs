//! `a || b` gives `a` where it is truthy, as `a ? a : b` does.

use super::*;
use rstest::rstest;
use serial_test::serial;

const APIS: &str = "import { Box, css } from '@devup-ui/react';\n";

fn render(body: &str) -> String {
    format!("{APIS}{JSX_RUNTIME}export const render = (a, b, on, read) => {{ {body} }};")
}

#[rstest]
#[case::text("a", "'red'", "<Box bg={@} />")]
#[case::other_variable("a", "b", "<Box bg={@} />")]
#[case::token("a", "'$primary'", "<Box bg={@} />")]
#[case::selector("a", "'red'", "<Box _hover={{ bg: @ }} />")]
#[case::selectors("a", "'red'", "<Box selectors={{ '&:hover': { bg: @ } }} />")]
#[case::responsive("a", "'red'", "<Box bg={[@, null, 'blue']} />")]
#[case::later_breakpoint("a", "'red'", "<Box bg={['blue', null, @]} />")]
#[case::css_prop("a", "'red'", "<Box css={{ bg: @ }} />")]
#[case::jsx_call("a", "'red'", "jsx(Box, { bg: @ })")]
#[case::typography("a", "'title'", "<Box typography={@} />")]
#[case::keyword("a", "'top'", "<Box positioning={@} />")]
#[case::numbers("a", "4", "<Box w={@} />")]
#[case::branch("a", "'red'", "<Box bg={on ? @ : 'blue'} />")]
#[case::chain("(a || b)", "'red'", "<Box bg={@} />")]
#[case::and("(on && a)", "'red'", "<Box bg={@} />")]
#[case::known_and("(on && 'blue')", "'red'", "<Box bg={@} />")]
#[case::known_condition("(on ? 'blue' : null)", "'red'", "<Box bg={@} />")]
#[case::style_function("(on && 'blue')", "'red'", "<div className={css({ bg: @ })} />")]
#[case::rules("(on && { bg: 'blue' })", "{ bg: 'red' }", "<Box _hover={@} />")]
#[case::boolean_in_one_side("(a || !b)", "'red'", "<Box bg={@} />")]
#[serial]
fn an_or_gives_what_its_condition_written_out_gives(
    #[case] left: &str,
    #[case] right: &str,
    #[case] style: &str,
) {
    let compiled =
        |value: String| output(&render(&format!("return {};", style.replace('@', &value))));
    let or = compiled(format!("({left} || {right})"));
    let written_out = compiled(format!("({left} ? {left} : {right})"));
    assert_eq!(static_styles(&or), static_styles(&written_out));
    assert_eq!(or.styles.len(), written_out.styles.len(), "{}", or.code);
    assert_eq!(or.code, written_out.code);
}

#[test]
#[serial]
fn an_or_in_a_spread_object_gives_what_the_prop_gives() {
    let spread = output(&render("return <Box {...{ bg: a || 'red' }} />;"));
    let prop = output(&render("return <Box bg={a || 'red'} />;"));
    assert_eq!(spread.code, prop.code);
    assert_eq!(static_styles(&spread), static_styles(&prop));
}

#[rstest]
#[case::text("'blue'", false)]
#[case::number("4", false)]
#[case::empty("''", true)]
#[case::zero("0", true)]
#[case::null("null", true)]
#[case::undefined("undefined", true)]
#[case::not("false", true)]
#[serial]
fn an_or_falls_back_where_its_left_side_is_falsy(#[case] left: &str, #[case] falls_back: bool) {
    let source = render("return <Box opacity={a || 0.5} />;");
    let rendered = whole::evaluate(&source, &format!("render({left})"));
    let props = &rendered.element["props"];
    let class = props["className"].as_str().unwrap_or("");
    assert_eq!(class.contains("_d_5"), falls_back, "{class}");
    if !falls_back {
        assert!(class.contains("opacity-0-"), "{class}");
        let expected = whole::evaluate(&source, left).element;
        let style = props["style"].as_object();
        assert!(
            style.is_some_and(|style| style.values().any(|value| *value == expected)),
            "{props}"
        );
    }
}

// JavaScript evaluates the left side of an or once, so its two reads in the
// output share one value
#[rstest]
#[case::constant("read('a') || 'red'", "'blue'", &["a"])]
#[case::constant_taken("read('a') || 'red'", "''", &["a"])]
#[case::call("read('a') || read('b')", "'blue'", &["a"])]
#[case::call_taken("read('a') || read('b')", "''", &["a", "b"])]
#[case::chain("read('a') || read('b') || 'red'", "''", &["a", "b"])]
#[serial]
fn an_or_calls_its_left_side_once(
    #[case] value: &str,
    #[case] gives: &str,
    #[case] expected: &[&str],
) {
    for style in ["bg={@}", "_hover={{ bg: @ }}", "bg={[@, null, 'blue']}"] {
        let source = render(&format!(
            "return <Box {} />;",
            style.replace('@', &format!("({value})"))
        ));
        let rendered = whole::evaluate(
            &source,
            &format!("render(0, 0, 0, (name) => (trace.push(name), {gives}))"),
        );
        assert_eq!(rendered.trace, serde_json::json!(expected), "{source}");
    }
}

// `true` is no style, so nothing is given for a side that can be nothing else
#[rstest]
#[case::equal("a === b")]
#[case::less("a < b")]
#[case::in_object("'x' in a")]
#[case::not("!a")]
#[case::delete("delete a.x")]
#[case::either("a === b || !a")]
#[case::both("a && !b")]
#[case::literal("a && true")]
#[case::typed("(a === b) as boolean")]
#[serial]
fn an_or_after_a_boolean_gives_only_its_right_side(#[case] left: &str) {
    let compiled = output(&render(&format!(
        "return <Box bg={{({left}) || 'red'}} />;"
    )));
    assert_eq!(
        static_styles(&compiled),
        vec![("background".to_string(), "red".to_string())]
    );
    assert_eq!(compiled.styles.len(), 1, "{}", compiled.code);
    for left in ["\"--", "__devup", "!!"] {
        assert!(!compiled.code.contains(left), "{}", compiled.code);
    }
}

#[test]
#[serial]
fn an_or_after_a_boolean_calls_both_sides_as_written() {
    let source = render("return <Box bg={read('a') < 1 || read('b')} />;");
    let compiled = output(&source);
    assert_eq!(compiled.styles.len(), 1, "{}", compiled.code);
    for (gives, expected) in [("0", vec!["a"]), ("2", vec!["a", "b"])] {
        let rendered = whole::evaluate(
            &source,
            &format!("render(0, 0, 0, (name) => (trace.push(name), {gives}))"),
        );
        let class = rendered.element["props"]["className"].as_str();
        assert_eq!(
            class.unwrap_or("").is_empty(),
            gives == "0",
            "{}",
            compiled.code
        );
        assert_eq!(rendered.trace, serde_json::json!(expected));
    }
}

#[rstest]
#[case::selector("<Box _hover={a || { bg: 'red' }} />", "cannot use `a`")]
#[case::selector_call("<Box _hover={read() || { bg: 'red' }} />", "cannot use `read()`")]
#[case::style_function("<div className={css({ bg: a || 'red' })} />", "cannot use `a`")]
#[serial]
fn an_or_reports_a_left_side_the_build_cannot_read(#[case] style: &str, #[case] expected: &str) {
    let message = error(&render(&format!("return {style};")));
    assert!(message.contains(expected), "{message}");
}
