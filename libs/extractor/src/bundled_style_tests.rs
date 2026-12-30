use crate::{ExtractOption, ExtractStyleValue, extract};

#[rstest::rstest]
#[case(
    "var",
    "keyframes({from: {opacity: 0}, to: {opacity: 1}})",
    "animationName"
)]
#[case(
    "let",
    "keyframes({from: {opacity: 0}, to: {opacity: 1}})",
    "animationName"
)]
#[case("var", "'red'", "color")]
#[case("let", "'red'", "color")]
#[case("var", "0.5", "opacity")]
#[case("let", "('blue' as const)", "color")]
#[serial_test::serial]
fn bundled_stable_binding(
    #[case] declaration: &str,
    #[case] value: &str,
    #[case] property: &str,
) -> Result<(), Box<dyn std::error::Error>> {
    // Given a bundler has lowered the declaration but writes the binding only once.
    let code = format!(
        "import {{ css, keyframes }} from '@devup-ui/react'; {declaration} token = {value}; export const a = css({{ {property}: token }});"
    );
    // When
    let output = extract("bundled.ts", &code, ExtractOption::default())?;
    // Then
    assert!(!output.code.contains("css("), "{}", output.code);
    assert!(!output.styles.is_empty());
    Ok(())
}

#[rstest::rstest]
#[case("let token = 'red'; token = 'blue';")]
#[case("var token = 'red'; function change() { token = 'blue' }")]
#[case("var token = 'red'; var token = 'blue';")]
#[case("let token; token = 'red';")]
#[case("let token = 'red'; [token] = other;")]
#[case("var token = 'red'; token++;")]
#[serial_test::serial]
fn bundled_stable_binding_rejects_writes(#[case] declarations: &str) {
    // Given
    let code = format!(
        "import {{ css }} from '@devup-ui/react'; {declarations} export const a = css({{ color: token }});"
    );
    // When
    let output = extract("bundled.js", &code, ExtractOption::default());
    // Then
    assert!(output.is_err(), "{code}");
}

#[rstest::rstest]
#[case("var token = 'red'; eval(\"token = 'blue'\"); export const a = css({color: token});")]
#[case("if (enabled) { var token = 'red' } export const a = css({color: token});")]
#[case("var token = 'red'; export function style(token) { return css({color: token}) }")]
#[case("export const a = css({color: token}); var token = 'red';")]
#[case("let token = makeColor(); export const a = css({color: token});")]
#[case(
    "var token = { color: 'red' }; token.color = 'blue'; export const a = css({color: token.color});"
)]
#[case(
    "var token = keyframes({from: {opacity: 0}}); token = 'new'; export const a = css({animationName: token});"
)]
#[serial_test::serial]
fn bundled_stable_binding_keeps_dynamic_inputs(#[case] source: &str) {
    // Given
    let code = format!("import {{ css, keyframes }} from '@devup-ui/react'; {source}");
    // When
    let output = extract("bundled.js", &code, ExtractOption::default());
    // Then
    assert!(output.is_err(), "{source}");
}

#[test]
#[serial_test::serial]
fn bundled_stable_binding_preserves_declared_values() -> Result<(), Box<dyn std::error::Error>> {
    // Given a CSS import with a local alias and two declarators sharing a statement.
    let code = "import { css as rule } from '@devup-ui/react'; var tone = 'red', opacity = 0.5; export const a = rule({ color: tone, opacity });";
    // When
    let output = extract("bundled.js", code, ExtractOption::default())?;
    // Then
    assert_eq!(output.styles.len(), 2);
    for (property, value) in [("color", "red"), ("opacity", ".5")] {
        assert!(output.styles.iter().any(|style| matches!(
            style,
            ExtractStyleValue::Static(s) if s.property == property && s.value == value
        )));
    }
    Ok(())
}
