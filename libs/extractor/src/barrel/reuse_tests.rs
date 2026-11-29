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
