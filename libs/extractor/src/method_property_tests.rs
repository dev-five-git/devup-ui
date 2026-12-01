//! Object methods and accessors, which Oxc keeps apart from the plain
//! properties of an object literal, read where styles are written as the
//! functions they hold.

use crate::{ExtractOption, extract};
use rstest::rstest;
use serial_test::serial;

/// The places a method is written, `{m}` standing for it and `{c}` for it
/// named `color`; each is `O` when it compiles, `E` when it is refused
const PLACES: [(&str, char); 26] = [
    (
        "import {Box} from '@devup-ui/react'; export default ()=><Box color=\"red\" {...{{c}}} />",
        'O',
    ),
    (
        "import {Box} from '@devup-ui/react'; export default ()=><Box _hover={{{c}}} />",
        'E',
    ),
    (
        "import {Box} from '@devup-ui/react'; export default ()=><Box selectors={{'&:x': {{c}}}} />",
        'E',
    ),
    (
        "import {Box} from '@devup-ui/react'; export default ()=><Box {...{bg:'red', {hover}}} />",
        'E',
    ),
    (
        "import {css} from '@devup-ui/react'; export const a = css({bg:'red', {c}});",
        'E',
    ),
    (
        "import {css} from '@devup-ui/react'; export const a = css({bg:'red', {hover}});",
        'E',
    ),
    (
        "import {globalCss} from '@devup-ui/react'; globalCss({body:{bg:'red'}, {div}});",
        'E',
    ),
    (
        "import {globalCss} from '@devup-ui/react'; globalCss({body:{bg:'red', {c}}});",
        'E',
    ),
    (
        "import {keyframes} from '@devup-ui/react'; export const a = keyframes({from:{bg:'red'}, {to}});",
        'E',
    ),
    (
        "import {styled} from '@devup-ui/react'; export const A = styled.div({bg:'red', {c}});",
        'O',
    ),
    (
        "import {styled} from '@devup-ui/react'; export const A = styled.div(p => ({bg:'red', {c}}));",
        'E',
    ),
    (
        "import {styled} from '@devup-ui/react'; export const A = styled.div({bg:'red', _hover: {{c}}});",
        'O',
    ),
    (
        "import {Box} from '@devup-ui/react'; export default ({p})=><Box styleVars={{{c}}} bg=\"red\" />",
        'O',
    ),
    (
        "import {Box} from '@devup-ui/react'; const o = {{c}}; export default ()=><Box bg={o.color} />",
        'O',
    ),
    (
        "import {Box} from '@devup-ui/react'; const o = {a:'red', {m}}; export default ()=><Box bg={o.a} />",
        'O',
    ),
    (
        "import {Box} from '@devup-ui/react'; export default ({v})=><Box bg={{a:'red', {m}}[v]} />",
        'O',
    ),
    (
        "import {Box} from '@devup-ui/react'; export default ({v})=><Box className={{a: v, {m}}} />",
        'O',
    ),
    (
        "import {Box, css} from '@devup-ui/react'; export default ({v})=><Box className={css({bg:'red'})} style={{color: v, {m}}} />",
        'O',
    ),
    (
        "import * as stylex from '@stylexjs/stylex'; const s = stylex.create({a:{color:'red', {bg}}, {b}}); export default ()=><div {...stylex.props(s.a)} />",
        'E',
    ),
    (
        "/** @jsxImportSource @emotion/react */ import {css} from '@emotion/react'; export default ()=><div css={css({color:'red', {background}})} />",
        'O',
    ),
    (
        "import {css, cx} from '@emotion/css'; export const a = cx('a', {b: true, {m}});",
        'O',
    ),
    (
        "import {Box} from '@devup-ui/react'; export default ({v})=><Box as=\"section\" {...{bg: v, {m}}} />",
        'E',
    ),
    (
        "import {Box} from '@devup-ui/react'; export default ({v})=><Box bg={v} {...{{c}}} color=\"red\" />",
        'O',
    ),
    (
        "import {Box} from '@devup-ui/react'; export default ({v})=><Box props={{{m}}} bg=\"red\" />",
        'O',
    ),
    (
        "import {Box} from '@devup-ui/react'; export default ({v})=><Box _nthChild={{params: ['2n'], {c}}} />",
        'E',
    ),
    (
        "import {Box} from '@devup-ui/react'; export default ({v})=><Box _nthChild={{{params}, color:'red'}} />",
        'E',
    ),
];

fn compiles(source: &str) -> bool {
    extract(
        "src/method.tsx",
        source,
        ExtractOption {
            css_dir: "df".to_string(),
            ..ExtractOption::default()
        },
    )
    .is_ok()
}

#[rstest]
#[serial]
fn methods_compile_where_function_properties_do(
    #[values(
        "m() { return 1 }",
        "get m() { return \"red\" }",
        "set m(v) {}",
        "async m() {}",
        "*m() {}",
        "[\"m\"]() {}",
        "[k]() {}"
    )]
    method: &str,
) {
    // Given: a method of each kind in each place styles are written
    let _state = crate::test_state::TestStateGuard::new();
    let named = |name: &str| method.replacen('m', name, 1);
    for (place, expected) in PLACES {
        let source = place
            .replace("{c}", &named("color"))
            .replace("{hover}", &named("_hover"))
            .replace("{div}", &named("div"))
            .replace("{to}", &named("to"))
            .replace("{bg}", &named("backgroundColor"))
            .replace("{b}", &named("b"))
            .replace("{background}", &named("background"))
            .replace("{params}", &named("params"))
            .replace("{m}", method);
        // When / Then: it compiles as a property holding its function does
        assert_eq!(
            compiles(&format!("const k='x';{source}")),
            expected == 'O',
            "{source}"
        );
    }
}

/// More places a method is written, each `O` when it compiles, `E` when refused
const MORE: [(&str, char); 26] = [
    (
        "import {Box} from '@devup-ui/react'; import {jsx} from 'react/jsx-runtime'; export default (v)=>jsx(Box,{bg:v, onClick(){ return 1 }});",
        'O',
    ),
    (
        "import {Box} from '@devup-ui/react'; import {jsx} from 'react/jsx-runtime'; export default (v)=>jsx(Box,{bg:'red', get title(){ return v }});",
        'O',
    ),
    (
        "/** @jsxImportSource @emotion/react */ export default (v)=><div css={{color:'red', m(){ return v }}} />",
        'O',
    ),
    (
        "/** @jsxImportSource @emotion/react */ export default (v)=><div css={{color:'red', [v](){ return 1 }}} />",
        'O',
    ),
    (
        "import {css} from '@devup-ui/react'; export const a = css({bg:'red', zoom() { return 1 }});",
        'E',
    ),
    (
        "import {css} from '@devup-ui/react'; export const a = css({_nthChild:{params(){ return ['2n'] }, color:'red'}});",
        'E',
    ),
    (
        "import {globalCss} from '@devup-ui/react'; globalCss({'@media (min-width: 1px)': {'@supports (display: grid)': {body:{color:'red'}}}});",
        'O',
    ),
    (
        "import {globalCss} from '@devup-ui/react'; globalCss({body(){ return 1 }});",
        'E',
    ),
    (
        "import {keyframes} from '@devup-ui/react'; export const a = keyframes({from(){ return 1 }, to:{opacity:1}});",
        'E',
    ),
    (
        "import {styled} from '@devup-ui/react'; export const A = styled.div(p => ({bg:'red', [p.k](){ return 1 }}));",
        'E',
    ),
    (
        "import {styled} from '@devup-ui/react'; export const A = styled.div(({theme}) => ({bg:'red', color(){ return theme.colors.a }}));",
        'E',
    ),
    (
        "import {styled} from '@devup-ui/react'; export const A = styled.div(p => ({bg:'red', _hover: {color(){ return 1 }}}));",
        'E',
    ),
    (
        "import {styled} from '@devup-ui/react'; export const A = styled.div(p => ({color: {a:'red', m(){ return 1 }}[p.v]}));",
        'O',
    ),
    (
        "import {Box} from '@devup-ui/react'; const o = {color(){ return 1 }, bg:'red'}; export default ()=><Box {...o} />",
        'O',
    ),
    (
        "import {Box} from '@devup-ui/react'; export default ({v})=><Box {...{[v](){ return 1 }}} />",
        'O',
    ),
    (
        "import {Box} from '@devup-ui/react'; export default ({v})=><Box bg={v} {...{get [v](){ return 1 }}} color='red' />",
        'O',
    ),
    (
        "import * as stylex from '@stylexjs/stylex'; export const s = stylex.create({a(){ return {color:'red'} }});",
        'E',
    ),
    (
        "import * as stylex from '@stylexjs/stylex'; export const t = stylex.createTheme({}, {a(){ return 1 }});",
        'E',
    ),
    (
        "import * as stylex from '@stylexjs/stylex'; export const v = stylex.defineVars({a(){ return 1 }});",
        'E',
    ),
    (
        "import {StyleSheet} from 'react-native'; export const s = StyleSheet.create({a:{color:'red'}});",
        'O',
    ),
    (
        "import {css} from '@emotion/css'; const k = 'x'; export const a = css({color:'red', [k](){ return 1 }});",
        'O',
    ),
    (
        "import {styled} from '@devup-ui/react'; const base = {color:'red', m(){ return 1 }}; export const A = styled.div(base);",
        'E',
    ),
    (
        "import {css} from '@devup-ui/react'; const base = {color:'red', m(){ return 1 }}; export const a = css(base);",
        'E',
    ),
    (
        "import {Box} from '@devup-ui/react'; const t = {primary: 'red', m(){ return 1 }}; export default ()=><Box color={t.primary} />",
        'O',
    ),
    (
        "import {Box} from '@devup-ui/react'; export default ({v})=><Box className={`a ${v ? {toString(){ return 'b' }} : 'c'}`} />",
        'O',
    ),
    (
        "import {Box} from '@devup-ui/react'; export default ({v})=>{ const o = {m(){ return v }}; return <Box bg={o.m()} /> }",
        'O',
    ),
];

#[test]
#[serial]
fn methods_elsewhere_compile_as_before() {
    // Given: methods where elements, rules, themes and selections read them
    let _state = crate::test_state::TestStateGuard::new();
    for (source, expected) in MORE {
        // When / Then
        assert_eq!(compiles(source), expected == 'O', "{source}");
    }
}

#[test]
#[serial]
fn method_params_are_refused_as_an_argument_list() {
    // Given: selector params written as a method, which holds no argument list
    let _state = crate::test_state::TestStateGuard::new();
    let source = "import{css}from'@devup-ui/react';export const card=css({color:'red',_nthChild:{params(){return ['2n']},p:2}});";
    // When
    let error =
        crate::dead_properties::instrument(source, "/method.css.ts", "@devup-ui/react").err();
    // Then: the function it holds is named as what cannot be read
    assert!(
        error
            .as_deref()
            .is_some_and(|error| error.contains("cannot use `(function() {")),
        "{error:?}"
    );
}

/// More places a method is written, each `O` when it compiles, `E` when refused
const READS: [(&str, char); 15] = [
    (
        "export const App = () => <div css={(theme) => ({ color: theme.colors.primary, m(){ return theme.a } })} />;",
        'O',
    ),
    (
        "import { Global } from '@emotion/react'; export const App = () => <Global styles={(theme) => ({ body: { color: theme.colors.text, m(){ return theme.a } } })} />;",
        'O',
    ),
    (
        "import {Box} from '@devup-ui/react'; export default ({v})=><Box className={[v, {m(){ return 1 }}]} />",
        'O',
    ),
    (
        "import {Box} from '@devup-ui/react'; export default ({v})=><Box bg={{a: v, m(){ return 1 }}.a} />",
        'O',
    ),
    (
        "import {Box} from '@devup-ui/react'; export default ({v})=><Box bg={v ? {m(){ return 1 }} : null} />",
        'E',
    ),
    (
        "import {Box} from '@devup-ui/react'; export default ({v})=><Box style={{...v, [v.k](){ return 1 }}} bg={v} />",
        'O',
    ),
    (
        "/** @jsxImportSource @emotion/react */ export default ()=><div css={theme => ({color:'red', m(){ return theme.colors.primary }})} />",
        'O',
    ),
    (
        "import {css} from '@devup-ui/react'; export const a = css({color:'red', boxFlex(){ return 1 }});",
        'E',
    ),
    (
        "import {styled} from '@devup-ui/react'; export const A = styled.div({color: p => ({a:'red', m(){ return 1 }})[p.v]});",
        'O',
    ),
    (
        "import {styled} from '@devup-ui/react'; export const A = styled.div(p => ({color: p.v ? {a:'red', m(){ return 1 }}[p.k] : 'blue'}));",
        'O',
    ),
    (
        "import {styled} from '@devup-ui/react'; export const A = styled.div(({theme}) => ({bg:'red', [theme.k](){ return 1 }}));",
        'E',
    ),
    (
        "import {styled} from '@devup-ui/react'; export const A = styled.div(p => ({bg:'red', _hover: p.on && {[p.k](){ return 1 }}}));",
        'E',
    ),
    (
        "import {Box} from '@devup-ui/react'; export default ({v})=>{ const x = v + 1; return <Box bg={{m(){ return x }}} /> }",
        'E',
    ),
    (
        "import {Box} from '@devup-ui/react'; export default ({v})=><Box bg={v} title={{toString(){ return v }}} color={v} />",
        'O',
    ),
    (
        "import {Box} from '@devup-ui/react'; export default ({v})=><Box {...{[v + 'x'](){ return 1 }}} bg={v} />",
        'O',
    ),
];

#[test]
#[serial]
fn methods_read_by_themes_and_selections_compile_as_before() {
    // Given: methods in theme functions, selected records and element props
    let _state = crate::test_state::TestStateGuard::new();
    for (source, expected) in READS {
        // When / Then
        assert_eq!(compiles(source), expected == 'O', "{source}");
    }
}

#[test]
#[serial]
fn aliased_library_methods_get_no_unit() {
    // Given: a library's rules holding a method, read through an import alias
    let _state = crate::test_state::TestStateGuard::new();
    let option = ExtractOption {
        import_aliases: std::collections::HashMap::from([(
            "@emotion/styled".into(),
            crate::ImportAlias::DefaultToNamed("styled".into()),
        )]),
        ..ExtractOption::default()
    };
    // When
    let output = extract(
        "alias.tsx",
        "import styled from '@emotion/styled'; export const A = styled.div({ width() { return 1 }, ['height']() { return 2 }, height: 1 });",
        option,
    );
    // Then: the functions compile as the props callbacks they are
    let output = output.map_or_else(|error| error.to_string(), |output| output.code);
    assert!(output.contains("return 1"), "{output}");
}

#[test]
#[serial]
fn native_keyframes_refuse_a_method() {
    // Given: a keyframe written as a method, for React Native
    let _state = crate::test_state::TestStateGuard::new();
    let option = ExtractOption {
        target: crate::ExtractTarget::Native(crate::native::NativeTarget {
            platform: crate::native::NativePlatform::Ios,
            runtime: true,
            reanimated: true,
            theme: std::sync::Arc::new(crate::native::NativeTheme::default()),
        }),
        ..ExtractOption::default()
    };
    // When
    let output = extract(
        "native.tsx",
        "import { keyframes } from '@devup-ui/react'; export const a = keyframes({ from() { return 1 }, to: { opacity: 1 } });",
        option,
    )
    .map_or_else(|error| error.to_string(), |output| output.code);
    // Then: the method is named as what holds no styles
    assert!(output.contains("from"), "{output}");
}

#[test]
#[serial]
fn css_prop_methods_are_read_as_their_functions() {
    // Given: methods in Emotion css props, their theme functions and a class branch
    let option = || ExtractOption {
        import_aliases: std::collections::HashMap::from([(
            "@emotion/react".to_string(),
            crate::ImportAlias::NamedToNamed,
        )]),
        ..ExtractOption::default()
    };
    for (source, expected) in [
        (
            "export const App = () => <div css={(theme) => ({ color: theme.colors.primary, m(){ return theme.a } })} />;",
            "cannot use `theme.a`",
        ),
        (
            "export const App = ({v}) => <div css={{ color: v, m(){ return 1 } }} />;",
            "cannot use `(function() { return 1; })`",
        ),
        (
            "import {Box} from '@devup-ui/react'; export default ({v})=><Box className={v ? {m(){}} : {[v](){}}} />",
            "[__devupBranch0[\"1\"]]() {}",
        ),
    ] {
        let _state = crate::test_state::TestStateGuard::new();
        // When
        let output = extract("css.tsx", source, option())
            .map_or_else(|error| error.to_string(), |output| output.code);
        // Then: a theme read or function in a method is what it is in a value
        assert!(output.contains(expected), "{output}");
    }
}
