use super::*;
use serial_test::serial;

const CARD: &str =
    "import { Box, styled } from '@devup-ui/react';\nconst Card = styled(Box, { bg: 'violet' });\n";

fn card(element: &str) -> ExtractOutput {
    output(&format!("{CARD}export const a = (props) => {element};"))
}

#[test]
#[serial]
fn a_styled_component_renders_the_props_it_is_given_before_its_own_styles() {
    let rendered = code(
        "import { styled } from '@devup-ui/react';\nconst Card = styled('div', { color: 'red' });\nexport const a = (rest) => <Card {...rest} />;",
    );

    let element = super::whole::execute(
        &rendered,
        "Object.keys(Card.render({ id: 'given', className: 'own' }, null).props)",
    )
    .element;
    assert_eq!(
        element,
        serde_json::json!(["id", "ref", "as", "className", "style"]),
        "{rendered}"
    );
}

#[test]
#[serial]
fn an_explicit_style_after_a_spread_compiles_into_the_component() {
    let output = card("<Card {...props} color=\"red\" />");

    assert!(
        static_styles(&output).contains(&("color".to_string(), "red".to_string())),
        "{}",
        output.code
    );
    assert!(
        output.code.contains("<Card {...__devupSpread"),
        "{}",
        output.code
    );
    assert!(!output.code.contains("color=\"red\""), "{}", output.code);
    assert!(!output.code.contains("<div"), "{}", output.code);
}

#[test]
#[serial]
fn an_explicit_style_before_a_spread_gives_way_to_it_in_the_component() {
    let output = card("<Card color=\"red\" {...props} />");
    assert!(static_styles(&output).contains(&("color".into(), "red".into())));
    assert!(output.code.contains("<Card "), "{}", output.code);
    assert!(output.code.contains("...props"), "{}", output.code);
    assert!(!output.code.contains("color=\"red\""), "{}", output.code);
    assert!(!output.code.contains("<div"), "{}", output.code);
}

#[test]
#[serial]
fn the_component_keeps_rendering_its_theme_attrs_and_ref() {
    let output = card("<Card color=\"red\" {...props} />");

    assert!(
        output
            .code
            .contains("const Card = __devupStyledComponent(\"div\", \""),
        "{}",
        output.code
    );
    let element = super::whole::execute(
        &output.code,
        "Card.render({ theme: {}, $tone: 'x', title: 't', className: 'own' }, 'ref')",
    )
    .element;
    assert_eq!(element["type"], "div", "{}", output.code);
    assert_eq!(element["props"]["ref"], "ref", "{}", output.code);
    assert_eq!(element["props"]["title"], "t", "{}", output.code);
    assert!(element["props"].get("theme").is_none(), "{}", output.code);
    assert!(element["props"].get("$tone").is_none(), "{}", output.code);
    assert!(
        element["props"]["className"]
            .as_str()
            .is_some_and(
                |classes| classes.contains("background-0-violet--255") && classes.ends_with(" own")
            ),
        "{}",
        output.code
    );
}

#[test]
#[serial]
fn repeated_spreads_give_the_last_own_key_to_a_styled_component() {
    let output = card("<Card color=\"red\" {...props} color=\"blue\" {...props.more} />");
    assert!(static_styles(&output).contains(&("color".into(), "blue".into())));
}

#[test]
#[serial]
fn what_the_component_configures_or_reads_stays_an_attribute() {
    let rendered = code(
        "import { Box, styled } from '@devup-ui/react';\nconst Card = styled(Box)`color: ${(p) => p.tone};`;\nexport const a = (props) => <Card as=\"a\" tone=\"x\" theme={props.theme} p={1} {...props} />;",
    );

    assert!(rendered.contains("as=\"a\""), "{rendered}");
    assert!(rendered.contains("tone=\"x\""), "{rendered}");
    assert!(
        rendered.contains("theme={__devupValue") && rendered.contains("props.theme"),
        "{rendered}"
    );
    assert!(!rendered.contains("p={1}"), "{rendered}");
}

#[test]
#[serial]
fn a_component_extending_a_styled_one_takes_the_style_props_too() {
    let output = output(&format!(
        "{CARD}const Wide = styled(Card, {{ w: '100%' }});\nexport const a = (props) => <Wide color=\"red\" {{...props}} />;"
    ));

    assert!(static_styles(&output).contains(&("color".into(), "red".into())));
    assert!(!output.code.contains("color=\"red\""), "{}", output.code);
}

#[test]
#[serial]
fn a_styled_component_of_a_tag_keeps_passing_what_it_always_did() {
    let rendered = code(
        "import { styled } from '@devup-ui/react';\nconst Card = styled('div', { bg: 'violet' });\nexport const a = (props) => <Card id=\"x\" color=\"red\" {...props} />;",
    );

    assert!(rendered.contains("id=\"x\""), "{rendered}");
    assert!(rendered.contains("color=\"red\""), "{rendered}");
}
