use std::rc::Rc;

use oxc_allocator::Allocator;
use rstest::rstest;

use super::{Barreled, analyzed, reset_cache, rewrite, rewrite_parsed};
use crate::ResolvedModule;

const PACKAGE: &str = "@devup-ui/react";

fn summary(barreled: Barreled) -> String {
    match barreled {
        Barreled::Unchanged => "unchanged".to_string(),
        Barreled::Rewritten(rewritten) => rewritten.code,
        Barreled::Failed(errors) => format!("{errors:?}"),
    }
}

/// A resolver reading every import as a barrel re-exporting `Box`
fn barrel() -> impl Fn(&str, &str) -> Option<ResolvedModule> {
    |_, _| {
        Some(ResolvedModule {
            path: "ui.ts".to_string(),
            code: "export { Box } from '@devup-ui/react';".to_string(),
        })
    }
}

/// A resolver reading every import as a barrel re-exporting `name`
fn barrel_of(name: &str) -> impl Fn(&str, &str) -> Option<ResolvedModule> {
    let code = format!("export {{ {name} }} from '@devup-ui/react';");
    move |_, _| {
        Some(ResolvedModule {
            path: "ui.ts".to_string(),
            code: code.clone(),
        })
    }
}

#[rstest]
#[case("app.tsx")]
#[case("app.js")]
#[case("app.css.ts")]
fn parsed_program_rewrites_as_its_source_does(#[case] filename: &str) {
    // Given a file importing the package and a barrel, parsed as extraction parses it.
    let code = "import { css } from '@devup-ui/react'; import { Box } from './ui'; export const view = [Box, css({})];";
    let allocator = Allocator::default();
    let source_type = crate::parsing::source_type(filename).unwrap();
    let program = crate::parsing::checked(&allocator, code, source_type).unwrap();
    // When its imports are rewritten from that program.
    let parsed = rewrite_parsed(code, filename, PACKAGE, Some(&barrel()), &program);
    // Then they are rewritten as from the source itself.
    assert_eq!(
        summary(parsed),
        summary(rewrite(code, filename, PACKAGE, Some(&barrel())))
    );
}

#[test]
fn parsed_program_with_nothing_to_follow_is_left_alone() {
    // Given a file that reads neither the package nor any module.
    let code = "export const view = 1;";
    let allocator = Allocator::default();
    let source_type = crate::parsing::path_source_type("app.tsx").unwrap();
    let program = crate::parsing::checked(&allocator, code, source_type).unwrap();
    // When its imports are rewritten from that program.
    let parsed = rewrite_parsed(code, "app.tsx", PACKAGE, None, &program);
    // Then nothing changes.
    assert!(matches!(parsed, Barreled::Unchanged));
}

#[test]
fn module_is_read_again_when_its_code_or_package_changes() {
    // Given a module read once.
    reset_cache();
    let module = ResolvedModule {
        path: "ui.ts".to_string(),
        code: "export { Box } from '@devup-ui/react';".to_string(),
    };
    let first = analyzed(&module, PACKAGE);
    // When it is read again with the same code, new code, or for another package.
    let same = analyzed(&module, PACKAGE);
    let edited = ResolvedModule {
        path: "ui.ts".to_string(),
        code: "export { Flex } from '@devup-ui/react';".to_string(),
    };
    let changed = analyzed(&edited, PACKAGE);
    let other = analyzed(&edited, "@other/ui");
    // Then only the same code for the same package reuses what was read.
    assert!(Rc::ptr_eq(&first, &same));
    assert!(changed.named.contains_key("Flex") && !changed.named.contains_key("Box"));
    assert!(!Rc::ptr_eq(&changed, &other));
    assert!(!other.mentions_package && Rc::ptr_eq(&other, &analyzed(&edited, "@other/ui")));
    reset_cache();
    assert!(!Rc::ptr_eq(&other, &analyzed(&edited, "@other/ui")));
}

#[test]
fn edited_barrel_is_followed_as_it_now_reads() {
    // Given a file importing Box from a barrel that re-exports the package.
    reset_cache();
    let code = "import { Box } from './ui'; const view = <Box />;";
    let reexporting = rewrite(code, "app.tsx", PACKAGE, Some(&barrel()));
    // When the barrel is edited, as in watch mode, to declare its own Box.
    let own = |_: &str, _: &str| {
        Some(ResolvedModule {
            path: "ui.ts".to_string(),
            code: "export const Box = () => null;".to_string(),
        })
    };
    let declaring = rewrite(code, "app.tsx", PACKAGE, Some(&own));
    // Then the import reaches the package only while the barrel re-exports it.
    assert!(summary(reexporting).contains("from \"@devup-ui/react\""));
    assert_eq!(summary(declaring), "unchanged");
}

#[rstest]
#[case("const S = styled;", "styled", true)]
#[case("const S = styled\n;", "styled", true)]
#[case("const S =styled, T = 1;", "styled", true)]
#[case("const F = styled('section', {});", "styled", false)]
#[case("const F = styled ('section', {});", "styled", false)]
#[case("const F = styled.div`color: red;`;", "styled", false)]
#[case("const F = styled`color: red;`;", "styled", false)]
#[case("const F = styled<Props>('div');", "styled", false)]
#[case("const F = styled['div'];", "styled", false)]
#[case("const F = styledThing;", "styled", false)]
#[case("const c = css({});", "css", true)]
#[case("const k = keyframes({});", "keyframes", true)]
#[case("const c = css;", "css", true)]
fn rebinding_is_read_from_what_follows_the_name(
    #[case] code: &str,
    #[case] api: &str,
    #[case] rebinds: bool,
) {
    // Given a declaration reading a package export, as its local name.
    // When whether it may bind it to another name is read from the text.
    // Then only a call of a style function a read may precede counts besides an alias.
    assert_eq!(super::aliases::may_rebind(code, api, api), rebinds);
}

#[test]
fn styled_call_beside_an_alias_still_follows_the_alias() {
    // Given a module declaring a styled component and aliasing `styled` in a function.
    let code = "import { styled } from './ui'; const Frame = styled('section', {}); export function make() { const s = styled; return s('div', {}); }";
    // When its imports are rewritten.
    let rewritten = summary(rewrite(
        code,
        "app.tsx",
        PACKAGE,
        Some(&barrel_of("styled")),
    ));
    // Then the alias still reads the package where it is used.
    assert!(
        rewritten.contains("from \"@devup-ui/react\""),
        "{rewritten}"
    );
    assert!(!rewritten.contains("const s = styled"), "{rewritten}");
}
