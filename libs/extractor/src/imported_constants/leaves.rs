//! The constant exports of modules that read no other module, kept across
//! extractions: a token module every file imports is parsed once while it
//! holds the same code

use std::cell::RefCell;
use std::rc::Rc;

use rustc_hash::FxHashMap;

use super::Constant;

/// What a module exports, by name
type Exports = Rc<FxHashMap<String, Constant>>;

thread_local! {
    /// What each such module last exported and whether evaluating it runs
    /// nothing, with the code it was read from
    static LEAVES: RefCell<FxHashMap<String, (String, Exports, bool)>> = RefCell::default();
}

/// Whether what the module at `path` exports follows from its code alone: it
/// cannot import, require or re-export another module, and is not a
/// stylesheet, whose extraction gives the code read
pub(super) fn is_leaf(path: &str, code: &str) -> bool {
    !crate::utils::is_vanilla_extract_file(path)
        && !["import", "require", "from"]
            .iter()
            .any(|word| code.contains(word))
}

/// What the module at `path` exported when it last held `code`, and whether
/// evaluating it runs nothing
pub(super) fn cached(path: &str, code: &str) -> Option<(Exports, bool)> {
    LEAVES.with_borrow(|leaves| {
        leaves
            .get(path)
            .filter(|(read, _, _)| read == code)
            .map(|(_, exports, pure)| (Rc::clone(exports), *pure))
    })
}

/// Keep what the module at `path` exports while it holds `code`, and whether
/// evaluating it runs nothing (`pure`)
pub(super) fn keep(path: &str, code: &str, exports: &Exports, pure: bool) {
    LEAVES.with_borrow_mut(|leaves| {
        leaves.insert(
            path.to_string(),
            (code.to_string(), Rc::clone(exports), pure),
        );
    });
}

/// Forget the modules read on the calling thread
pub(crate) fn reset() {
    LEAVES.with_borrow_mut(FxHashMap::clear);
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use rstest::rstest;
    use serial_test::serial;

    use super::{cached, is_leaf, reset};
    use crate::{ExtractOption, ExtractStyleValue, ResolvedModule};

    #[rstest]
    #[case("/src/tokens.ts", "export const space = { m: 8 };", true)]
    #[case(
        "/src/tokens.ts",
        "import { m } from './m'; export const space = { m };",
        false
    )]
    #[case("/src/tokens.ts", "export { m } from './m';", false)]
    #[case("/src/tokens.ts", "export * from './m';", false)]
    #[case(
        "/src/tokens.ts",
        "const m = require('./m'); export const space = { m };",
        false
    )]
    #[case("/src/tokens.ts", "export const space = import('./m');", false)]
    #[case("/src/tokens.css.ts", "export const space = { m: 8 };", false)]
    fn leaf_reads_no_other_module(#[case] path: &str, #[case] code: &str, #[case] leaf: bool) {
        // Given a module's path and code.
        // When whether its exports follow from its code alone is read.
        // Then only one that cannot read another module, and is no stylesheet, is a leaf.
        assert_eq!(is_leaf(path, code), leaf);
    }

    /// The `m` space the file reads from the tokens module holding `tokens`
    fn space(tokens: &str) -> Vec<String> {
        css::class_map::reset_class_map();
        css::file_map::reset_file_map();
        let tokens = tokens.to_string();
        let resolver = move |_: &str, _: &str| {
            Some(ResolvedModule {
                path: "/src/tokens.ts".to_string(),
                code: tokens.clone(),
            })
        };
        let output = crate::extract_with_modules(
            "/src/App.tsx",
            "import { Box } from '@devup-ui/react'; import { space } from './tokens'; export const a = <Box p={space.m} />;",
            ExtractOption::default(),
            false,
            &resolver,
        )
        .unwrap();
        let mut values: Vec<String> = output
            .styles
            .iter()
            .filter_map(|style| match style {
                ExtractStyleValue::Static(style) => Some(style.value.clone()),
                _ => None,
            })
            .collect();
        values.sort();
        values
    }

    #[test]
    #[serial]
    fn edited_leaf_is_read_again() {
        // Given a token module read by one extraction.
        reset();
        let first = space("export const space = { m: 8 };");
        let kept = cached("/src/tokens.ts", "export const space = { m: 8 };");
        // When another reads it unchanged, and one more after it is edited, as in watch mode.
        let again = space("export const space = { m: 8 };");
        let edited = space("export const space = { m: 12 };");
        // Then the kept exports serve the same code only, and the edit is read.
        assert!(kept.is_some());
        assert_eq!(first, again);
        assert_ne!(first, edited);
        assert!(cached("/src/tokens.ts", "export const space = { m: 8 };").is_none());
        assert!(cached("/src/tokens.ts", "export const space = { m: 12 };").is_some());
        reset();
        assert!(cached("/src/tokens.ts", "export const space = { m: 12 };").is_none());
    }

    /// The code extracted from a file that inlines `space.m` from a tokens
    /// module holding `tokens`
    fn app(tokens: &str) -> String {
        css::class_map::reset_class_map();
        css::file_map::reset_file_map();
        let tokens = tokens.to_string();
        let resolver = move |_: &str, _: &str| {
            Some(ResolvedModule {
                path: "/src/tokens.ts".to_string(),
                code: tokens.clone(),
            })
        };
        crate::extract_with_modules(
            "/src/App.tsx",
            "import { Box } from '@devup-ui/react'; import { space } from './tokens'; export const a = <Box p={space.m} />;",
            ExtractOption::default(),
            false,
            &resolver,
        )
        .unwrap()
        .code
    }

    #[rstest]
    #[case("export const space = { m: 8 };", None, true)]
    #[case(
        "export const space = { m: 8 }; globalThis.x = 1;",
        Some("import \"./tokens\";"),
        false
    )]
    #[serial]
    fn kept_leaf_remembers_whether_it_runs_nothing(
        #[case] tokens: &str,
        #[case] kept_import: Option<&str>,
        #[case] pure: bool,
    ) {
        // Given a token module read once, whose only read is inlined.
        reset();
        let first = app(tokens);
        // When another extraction serves it from the kept exports.
        let again = app(tokens);
        // Then its import is dropped or kept bare the same way both times.
        assert_eq!(cached("/src/tokens.ts", tokens).unwrap().1, pure);
        assert_eq!(first, again);
        assert!(!first.contains("from \"./tokens\""));
        match kept_import {
            Some(import) => assert!(first.contains(import)),
            None => assert!(!first.contains("./tokens")),
        }
        reset();
    }
}
