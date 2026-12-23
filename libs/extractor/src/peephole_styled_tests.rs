use oxc_allocator::Allocator;
use oxc_ast::builder::AstBuilder;
use oxc_codegen::{Codegen, CodegenOptions};
use oxc_parser::Parser;
use oxc_span::SourceType;
use rstest::rstest;

use super::super::simplify_with;

/// A module declaring one wrapper the package's component renders alike
const WRAPPER: &str = r#"import { forwardRef as __devupForwardRef } from "react";
const __devupStyled = (c) => (c.styledComponentId = "devup", c);
const A = __devupStyled(__devupForwardRef(({ style, className, as: DevupAs = "div", forwardedAs, ...rest }, __devupRef) => <DevupAs {...Object.fromEntries(Object.entries(rest).filter(([k]) => k[0] !== "$" && k !== "theme"))} ref={__devupRef} as={forwardedAs} className={className ? `a b ${className}` : "a b"} style={style} />));
"#;

/// `source` simplified with the component imported as `S`
fn shared(source: &str) -> String {
    let allocator = Allocator::default();
    let mut program = Parser::new(&allocator, source, SourceType::tsx())
        .parse()
        .program;
    simplify_with(&AstBuilder::new_fresh(&allocator), &mut program, Some("S"));
    Codegen::new()
        .with_options(CodegenOptions {
            single_quote: false,
            ..CodegenOptions::default()
        })
        .build(&program)
        .code
}

/// [`WRAPPER`] with `from` written as `to`
fn changed(from: &str, to: &str) -> String {
    assert!(WRAPPER.contains(from), "{from}");
    WRAPPER.replacen(from, to, 1)
}

#[test]
fn a_wrapper_is_written_as_a_call_of_the_component() {
    assert_eq!(shared(WRAPPER), "const A = S(\"div\", \"a b\");\n");
}

#[rstest]
#[case::no_classes(
    r#"className={className ? `a b ${className}` : "a b"}"#,
    "className={className}",
    r#"S("div", "")"#
)]
#[case::no_omitted(r#" && k !== "theme""#, "", r#"S("div", "a b", [])"#)]
#[case::other_omitted(
    r#"k !== "theme""#,
    r#"k !== "x" && k !== "theme""#,
    r#"S("div", "a b", ["x", "theme"])"#
)]
#[case::tag(
    r#"DevupAs = "div""#,
    r#"DevupAs = "section""#,
    r#"S("section", "a b")"#
)]
fn a_wrapper_passes_what_it_renders(#[case] from: &str, #[case] to: &str, #[case] call: &str) {
    let code = shared(&changed(from, to));
    assert!(code.contains(call), "{code}");
    assert!(!code.contains("__devupForwardRef"), "{code}");
}

#[rstest]
#[case::other_mark("__devupStyled(__devupForwardRef", "mark(__devupForwardRef")]
#[case::two_arguments("/>));", "/>), 1);")]
#[case::optional_mark("__devupStyled(__devupForwardRef", "__devupStyled?.(__devupForwardRef")]
#[case::other_forward("__devupStyled(__devupForwardRef(", "__devupStyled(forward(")]
#[case::not_a_call("const A = __devupStyled(", "const A = __devupStyled(x, ")]
#[case::one_parameter("...rest }, __devupRef)", "...rest })")]
#[case::asynchronous("__devupForwardRef((", "__devupForwardRef(async (")]
#[case::rest_parameter(", __devupRef)", ", __devupRef, ...more)")]
#[case::other_ref(", __devupRef)", ", ref)")]
#[case::ref_default(", __devupRef)", ", __devupRef = null)")]
#[case::props(
    r#"({ style, className, as: DevupAs = "div", forwardedAs, ...rest }, "#,
    "(props, "
)]
#[case::props_default("...rest }, __devupRef)", "...rest } = {}, __devupRef)")]
#[case::three_props("forwardedAs, ...rest", "...rest")]
#[case::no_rest("forwardedAs, ...rest }", "forwardedAs, other }")]
#[case::other_rest("...rest }", "...others }")]
#[case::renamed_style("{ style,", "{ style: s,")]
#[case::other_class_name("className, as", "klass, as")]
#[case::other_forwarded_as("forwardedAs, ...rest", "forwarded, ...rest")]
#[case::no_default(r#"as: DevupAs = "div""#, "as: DevupAs")]
#[case::component_default(r#"DevupAs = "div""#, "DevupAs = Tag")]
#[case::other_key("as: DevupAs", "tag: DevupAs")]
#[case::other_binding("as: DevupAs =", "as: Other =")]
#[case::not_an_element("/>));", "/> && x));")]
#[case::other_element("<DevupAs {", "<Other {")]
#[case::member_element("<DevupAs {", "<a.b {")]
#[case::type_arguments("<DevupAs {", "<DevupAs<T> {")]
#[case::children(" style={style} />", " style={style}>x</DevupAs>")]
#[case::four_attributes(" style={style} />", " />")]
#[case::no_spread(
    r#"{...Object.fromEntries(Object.entries(rest).filter(([k]) => k[0] !== "$" && k !== "theme"))}"#,
    "id={1}"
)]
#[case::other_ref_value("ref={__devupRef}", "ref={other}")]
#[case::other_as("as={forwardedAs}", "as={other}")]
#[case::other_style("style={style}", "style={other}")]
#[case::spread_ref("ref={__devupRef}", "{...other}")]
#[case::namespaced_ref("ref={__devupRef}", "a:ref={__devupRef}")]
#[case::text_ref("ref={__devupRef}", r#"ref="x""#)]
#[case::bare_ref("ref={__devupRef}", "ref")]
#[case::plain_spread(
    r#"{...Object.fromEntries(Object.entries(rest).filter(([k]) => k[0] !== "$" && k !== "theme"))}"#,
    "{...rest}"
)]
#[case::other_spread(
    r#"{...Object.fromEntries(Object.entries(rest).filter(([k]) => k[0] !== "$" && k !== "theme"))}"#,
    "{...f(rest)}"
)]
#[case::other_filtered("Object.entries(rest)", "Object.entries(props)")]
#[case::block_predicate(
    r#"([k]) => k[0] !== "$" && k !== "theme""#,
    r#"([k]) => { return k[0] !== "$"; }"#
)]
#[case::not_compared(r#"&& k !== "theme""#, "&& !k")]
#[case::not_text(r#"k !== "theme""#, "k !== 1")]
#[case::equal(r#"k !== "theme""#, r#"k === "theme""#)]
#[case::not_the_key(r#"k !== "theme""#, r#"k.x !== "theme""#)]
#[case::either(r#"&& k !== "theme""#, r#"|| k !== "theme""#)]
#[case::whole_key(r#"k[0] !== "$""#, r#"k !== "$""#)]
#[case::other_prefix(r#"k[0] !== "$""#, r#"k[0] !== "_""#)]
#[case::optional_index("k[0] !==", "k?.[0] !==")]
#[case::other_index("k[0]", "k[1]")]
#[case::text_index("k[0]", r#"k["0"]"#)]
#[case::other_indexed("k[0] !==", "(k + 1)[0] !==")]
#[case::dynamic_classes(
    r#"className={className ? `a b ${className}` : "a b"}"#,
    "className={classes}"
)]
#[case::text_joined("`a b ${className}`", r#""a b""#)]
#[case::dynamic_alone(r#": "a b"}"#, ": classes}")]
#[case::twice_joined("`a b ${className}`", "`a b ${className}${className}`")]
#[case::empty_alone(r#": "a b"}"#, r#": ""}"#)]
#[case::other_test("{className ?", "{other ?")]
#[case::other_joined("${className}`", "${other}`")]
#[case::other_before("`a b ${", "`a c ${")]
#[case::other_after("${className}`", "${className} `")]
fn a_wrapper_rendering_otherwise_is_kept(#[case] from: &str, #[case] to: &str) {
    let code = shared(&changed(from, to));
    assert!(code.contains("__devupForwardRef"), "{code}");
    assert!(!code.contains("S("), "{code}");
}

#[test]
fn a_wrapper_with_a_block_body_is_kept() {
    let source = changed(
        "__devupRef) => <DevupAs",
        "__devupRef) => { return <DevupAs",
    )
    .replacen("/>));", "/>; }));", 1);
    let code = shared(&source);
    assert!(code.contains("__devupForwardRef"), "{code}");
}

#[rstest]
#[case::named_component("Component")]
#[case::named_render("__devupForwardRef(render)")]
fn a_mark_of_no_wrapper_is_kept(#[case] marked: &str) {
    let source = format!(
        "{}const A = __devupStyled({marked});\n",
        WRAPPER.split("const A = ").next().unwrap_or_default()
    );
    let code = shared(&source);
    assert!(code.contains(&format!("__devupStyled({marked})")), "{code}");
}

#[test]
fn a_module_declaring_object_keeps_its_wrappers() {
    let code = shared(&format!("const Object = globalThis.Object;\n{WRAPPER}"));
    assert!(code.contains("__devupForwardRef("), "{code}");
}

#[test]
fn the_bindings_other_code_reads_are_kept() {
    let code = shared(&format!(
        "{WRAPPER}export const B = __devupStyled(__devupForwardRef(render));\n"
    ));
    assert!(code.contains("const A = S(\"div\", \"a b\");"), "{code}");
    assert!(
        code.contains("import { forwardRef as __devupForwardRef }"),
        "{code}"
    );
    assert!(code.contains("const __devupStyled = "), "{code}");
}

#[test]
fn only_the_declarations_of_unread_bindings_are_left_out() {
    let code = shared(&format!(
        "import {{ a, b }} from \"react\";\nimport \"side\";\nconst p = 1, q = 2;\nlet [d] = e;\nf();\n{WRAPPER}"
    ));
    assert_eq!(
        code,
        "import { a, b } from \"react\";\nimport \"side\";\nconst p = 1, q = 2;\nlet [d] = e;\nf();\nconst A = S(\"div\", \"a b\");\n"
    );
}

#[rstest]
#[case::binding("Base.__devupBase || Base", r#"S(() => Base, "a b")"#)]
#[case::parenthesized("(Base.__devupBase || Base)", r#"S(() => Base, "a b")"#)]
#[case::read_once(
    "((c) => c.__devupBase || c)(motion.div)",
    r#"S(() => motion.div, "a b")"#
)]
#[case::read_once_parenthesized(
    "((c) => (c.__devupBase || c))(UI.Card)",
    r#"S(() => UI.Card, "a b")"#
)]
fn a_wrapper_extending_a_component_passes_a_function_giving_it(
    #[case] base: &str,
    #[case] call: &str,
) {
    let code = shared(&changed(r#"DevupAs = "div""#, &format!("DevupAs = {base}")));
    assert!(code.contains(call), "{code}");
    assert!(!code.contains("__devupForwardRef"), "{code}");
}

#[rstest]
#[case::other_binding("Base.__devupBase || Other")]
#[case::both("Base.__devupBase && Base")]
#[case::optional_base("Base?.__devupBase || Base")]
#[case::other_member("Base.other || Base")]
#[case::computed_base(r#"Base["__devupBase"] || Base"#)]
#[case::member_alone("a.b.__devupBase || a.b")]
#[case::bound_binding("rest.__devupBase || rest")]
#[case::bound_read("((c) => c.__devupBase || c)(style.x)")]
#[case::bound_ref("((c) => c.__devupBase || c)(__devupRef)")]
#[case::optional_read("((c) => c.__devupBase || c)?.(m)")]
#[case::asynchronous_read("(async (c) => c.__devupBase || c)(m)")]
#[case::rest_read("((c, ...r) => c.__devupBase || c)(m)")]
#[case::other_parameter("((x) => x.__devupBase || x)(m)")]
#[case::parameter_default("((c = 1) => c.__devupBase || c)(m)")]
#[case::other_fallback("((c) => c.__devupBase || d)(m)")]
#[case::block_read("((c) => { return c.__devupBase || c; })(m)")]
#[case::two_read("((c) => c.__devupBase || c)(m, n)")]
#[case::spread_read("((c) => c.__devupBase || c)(...m)")]
#[case::no_read("((c) => c.__devupBase || c)()")]
#[case::named_read("f(m)")]
#[case::number("1")]
fn a_wrapper_extending_a_component_otherwise_is_kept(#[case] base: &str) {
    let code = shared(&changed(r#"DevupAs = "div""#, &format!("DevupAs = {base}")));
    assert!(code.contains("__devupForwardRef"), "{code}");
    assert!(!code.contains("S("), "{code}");
}
