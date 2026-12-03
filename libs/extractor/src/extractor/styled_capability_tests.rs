use super::*;
use oxc_allocator::Allocator;
use oxc_parser::Parser;
use oxc_span::SourceType;
use rstest::rstest;

fn reserve(source: &str) -> (String, String) {
    let arena = Allocator::default();
    let program = Parser::new(&arena, source, SourceType::tsx())
        .parse()
        .program;
    let capability = StyledCapability::reserve(&program);
    (
        capability.classes.name().to_string(),
        capability.forwarded.name().to_string(),
    )
}

#[rstest]
#[case("const authored = 1;", "__devupCss0", "__devupForwarded0")]
#[case(
    "const __devupCss0 = 1; const o = {'__devupForwarded0': 1};",
    "__devupCss1",
    "__devupForwarded1"
)]
#[case(
    "o.__devupCss0; o['__devupCss1']; o[`__devupForwarded0`]; <a __devupForwarded1 />;",
    "__devupCss2",
    "__devupForwarded2"
)]
#[case(
    "const o = {[`__devupCss0`]: 1, __devupForwarded0() {}}; __devupCss1;",
    "__devupCss2",
    "__devupForwarded1"
)]
fn capability_skips_authored_devup_names_in_one_walk(
    #[case] source: &str,
    #[case] classes: &str,
    #[case] forwarded: &str,
) {
    assert_eq!(
        reserve(source),
        (classes.to_string(), forwarded.to_string())
    );
}

#[test]
fn reserved_keeps_only_names_a_slot_could_take() {
    let arena = Allocator::default();
    let source = "import x from 'y'; const authored = {key: 1, 2: 3, '__devupCss0': 4}; authored.member; <Tag attr />;";
    let program = Parser::new(&arena, source, SourceType::tsx())
        .parse()
        .program;
    let names = StyledCssSlot::reserved(&program);
    assert_eq!(names.into_iter().collect::<Vec<_>>(), vec!["__devupCss0"]);
}
