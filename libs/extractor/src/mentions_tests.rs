use oxc_allocator::Allocator;
use oxc_parser::Parser;
use oxc_span::SourceType;
use rstest::rstest;

use super::mentions;
use crate::utils::readable_code;

const TEXT: &str = "__devupRecord";

#[rstest]
#[case::reference("a + __devupRecord0")]
#[case::inside_a_name("x__devupRecord0y()")]
#[case::member("a.__devupRecord0")]
#[case::binding("(__devupRecord0) => 1")]
#[case::label("() => { __devupRecord0: for (;;) break __devupRecord0; }")]
#[case::private_name("class { #__devupRecord0 = 1 }")]
#[case::string("eval('__devupRecord0')")]
#[case::template("`a__devupRecord0b${c}`")]
#[case::tagged_template("tag`__devupRecord0`")]
#[case::regular_expression("/__devupRecord0/g")]
#[case::directive("function () { '__devupRecord0'; }")]
#[case::jsx_name("<__devupRecord0.a />")]
#[case::jsx_attribute("<a __devupRecord0='' />")]
#[case::jsx_text("<a>__devupRecord0</a>")]
#[case::index_signature("x as { [__devupRecord0: string]: number }")]
#[case::object_key("({ __devupRecord0: 1, 'b': '__devupRecord1' })")]
#[case::nothing("foo(bar, 'baz', `q${r}`, /s/, <a b='c'>d</a>, 0x1f, 10n)")]
#[case::nothing_in_a_function("function () { 'use strict'; const a = { [b]: c }; return a; }")]
fn mentions_what_the_printed_code_holds(#[case] source: &str) {
    // Given
    let allocator = Allocator::default();
    let expression = Parser::new(&allocator, source, SourceType::tsx())
        .parse_expression()
        .unwrap_or_else(|errors| panic!("{source}: {errors:?}"));
    // When
    let found = mentions(&expression, TEXT);
    // Then
    assert_eq!(found, readable_code(&expression).contains(TEXT), "{source}");
}

#[test]
fn a_string_with_a_lone_surrogate_is_read_as_mentioning() {
    // Given: a string whose value cannot be read as UTF-8
    let allocator = Allocator::default();
    let expression = Parser::new(&allocator, "'\\uD800'", SourceType::tsx())
        .parse_expression()
        .unwrap_or_else(|errors| panic!("{errors:?}"));
    // When / Then
    assert!(mentions(&expression, TEXT));
}

#[test]
fn a_template_with_an_invalid_escape_reads_its_raw_text() {
    // Given: a tagged template whose part has no cooked value
    let allocator = Allocator::default();
    let expression = Parser::new(&allocator, "tag`\\unicode`", SourceType::tsx())
        .parse_expression()
        .unwrap_or_else(|errors| panic!("{errors:?}"));
    // When / Then
    assert!(!mentions(&expression, TEXT));
}
