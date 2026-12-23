//! Codegen prints a comment with the node whose ID owns it, so a node the
//! extractor copies, moves or generates must keep its comments and take no
//! other node's.
use crate::{ExtractOption, extract};
use css::{class_map::reset_class_map, file_map::reset_file_map};
use rstest::rstest;
use serial_test::serial;

fn output(source: &str) -> String {
    reset_class_map();
    reset_file_map();
    extract("comment.tsx", source, ExtractOption::default())
        .unwrap_or_else(|error| panic!("{error}"))
        .code
}

/// Bundlers read these comments, so losing one changes what they build.
#[rstest]
#[case::chunk_name_in_as(
    "import { Box } from '@devup-ui/react';\nexport const A = () => <Box as={lazy(() => import(/* webpackChunkName: \"x\" */ './x'))} bg=\"red\" />;",
    "/* webpackChunkName: \"x\" */",
    "\"./x\""
)]
#[case::vite_ignore_in_handler(
    "import { Box } from '@devup-ui/react';\nexport const A = ({ path }) => <Box onClick={() => import(/* @vite-ignore */ path)} bg=\"red\" />;",
    "/* @vite-ignore */",
    "path"
)]
#[case::chunk_name_in_styled(
    "import { styled } from '@devup-ui/react';\nexport const A = styled(load(() => import(/* webpackChunkName: \"y\" */ './y')))({ color: 'red' });",
    "/* webpackChunkName: \"y\" */",
    "\"./y\""
)]
#[case::pure_in_dynamic_value(
    "import { Box } from '@devup-ui/react';\nexport const A = () => <Box h={pick(/* @__PURE__ */ make())} />;",
    "/* @__PURE__ */",
    "make()"
)]
#[serial]
fn functional_comments_stay_before_their_node(
    #[case] source: &str,
    #[case] comment: &str,
    #[case] node: &str,
) {
    let code = output(source);
    assert_eq!(code.matches(comment).count(), 1, "{code}");
    let (_, after) = code.split_once(comment).unwrap_or_else(|| panic!("{code}"));
    assert!(after.trim_start().starts_with(node), "{code}");
}

/// The statements extraction adds are parsed on their own, from ID one again.
#[rstest]
#[case::style_import("export const A = styled('div')({ color: 'red' });")]
#[case::forward_ref("export const A = styled(Base)`color: ${(p) => p.c};`;")]
#[case::shared_filter(
    "export const A = styled('div', { shouldForwardProp: (p) => p !== 'x' })({ color: (p) => p.x });\nexport const B = styled('a', { shouldForwardProp: (p) => p !== 'x' })({ color: (p) => p.x });"
)]
#[serial]
fn generated_statements_take_no_authored_comment(#[case] styled: &str) {
    let code = output(&format!(
        "import {{ styled }} from '@devup-ui/react';\n// one\nexport const one = 1;\n/* two */ export const two = 2;\n{styled}\n/** three */\nexport function three() {{ return one; }}\nexport const four = 4;\n// end"
    ));
    let compact = code.split_whitespace().collect::<Vec<_>>().join(" ");
    for (comment, statement) in [
        ("// one", "export const one = 1;"),
        ("/* two */", "export const two = 2;"),
        ("/** three */", "export function three()"),
    ] {
        assert_eq!(code.matches(comment).count(), 1, "{code}");
        assert!(
            compact.contains(&format!("{comment} {statement}")),
            "{code}"
        );
    }
    assert!(compact.ends_with("export const four = 4; // end"), "{code}");
}
