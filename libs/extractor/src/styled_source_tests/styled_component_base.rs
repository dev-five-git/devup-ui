//! A styled component extending a component compiles to a call of the
//! package's component given a function returning that component: it reads
//! the component when it renders, as the wrapper it replaces did, never when
//! it is defined, so the component may be declared after it or come from a
//! module that imports its own

use super::namespace_module_execution as modules;
use serial_test::serial;

/// What `App` renders, as `[element, classes]`
const OBSERVE: &str = "import {App} from '/t/app.tsx';globalThis.observed=App().map(e=>{const r=render(e);return [r.target,r.props.className];});";

/// The code `name` compiles to among `outputs`
fn code<'o>(outputs: &'o [(String, crate::ExtractOutput)], name: &str) -> &'o str {
    let Some((_, output)) = outputs.iter().find(|(path, _)| path == name) else {
        panic!("{name}")
    };
    &output.code
}

#[test]
#[serial]
fn a_base_is_read_when_it_renders() {
    // Given: a styled component whose base binding changes after it is defined
    let outputs = modules::compile(
        &[(
            "/t/app.tsx",
            "import { styled } from '@devup-ui/react';\nlet Later = (props) => <b {...props} />;\nconst Card = styled(Later)({ color: 'red' });\nLater = (props) => <a {...props} />;\nexport const App = () => [<Card className=\"own\" />, <Card as=\"p\" />];",
        )],
        false,
    );
    let compiled = code(&outputs, "/t/app.tsx");
    assert!(
        compiled.contains("__devupStyledComponent(() => Later, "),
        "{compiled}"
    );
    assert!(!compiled.contains("__devupForwardRef"), "{compiled}");
    // When: the module runs and renders
    let observed = modules::execute(&outputs, OBSERVE);
    // Then: it renders the base the binding holds then, or `as`
    let classes = observed[0][1].as_str().unwrap_or_default();
    assert_eq!(observed[0][0], "a", "{observed}");
    assert!(classes.ends_with(" own"), "{observed}");
    assert_eq!(observed[1][0], "p", "{observed}");
    assert_eq!(
        observed[1][1].as_str().map(|text| format!("{text} own")),
        Some(classes.to_string()),
        "{observed}"
    );
}

#[test]
#[serial]
fn a_base_from_a_module_importing_its_own_is_read_when_it_renders() {
    // Given: `b.tsx` extends `Link` from `a.tsx`, which imports `b.tsx` and
    // extends its component: `b.tsx` runs first, before `Link` is defined
    let outputs = modules::compile(
        &[
            (
                "/t/a.tsx",
                "import { styled } from '@devup-ui/react';\nimport { Button } from './b.tsx';\nexport const Link = (props) => <a {...props} />;\nexport const Big = styled(Button)({ fontSize: '20px' });",
            ),
            (
                "/t/b.tsx",
                "import { styled } from '@devup-ui/react';\nimport { Link } from './a.tsx';\nexport const Button = styled(Link)({ color: 'blue' });",
            ),
            (
                "/t/app.tsx",
                "import { Big } from './a.tsx';\nimport { Button } from './b.tsx';\nexport const App = () => [<Button />, <Big />];",
            ),
        ],
        false,
    );
    let compiled = code(&outputs, "/t/b.tsx");
    assert!(
        compiled.contains("__devupStyledComponent(() => Link, "),
        "{compiled}"
    );
    // When: the modules run, `a.tsx` first, and render
    let observed = modules::execute(&outputs, OBSERVE);
    // Then: both render `Link`'s element, `Big` with the classes of both
    assert_eq!(observed[0][0], "a", "{observed}");
    assert_eq!(observed[1][0], "a", "{observed}");
    let button = observed[0][1].as_str().unwrap_or_default().to_string();
    let big = observed[1][1].as_str().unwrap_or_default();
    assert!(!button.is_empty(), "{observed}");
    assert!(
        button
            .split(' ')
            .all(|class| big.split(' ').any(|own| own == class)),
        "{observed}"
    );
    assert!(big.len() > button.len(), "{observed}");
}
