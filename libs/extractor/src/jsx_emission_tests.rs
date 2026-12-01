use crate::parsing::goal_policy;
use oxc_allocator::Allocator;
use oxc_codegen::Codegen;
use oxc_parser::Parser;
use oxc_span::SourceType;
use rstest::rstest;

/// Oxc groups a sequence in a JSX container, so the extractor emits JSX as
/// Oxc prints it, and printing that output again changes nothing.
#[rstest]
#[case("function f(){return <div value={(first(),last())}/>;}")]
#[case("function f(){return <div>{(first(),last())}</div>;}")]
#[case(
    "function f(){return <div value={(first(),<span value={(inner(),2)}>{(child(),3)}</span>)}/>;}"
)]
#[case("function f(){return <>{(first(),last())}</>;}")]
#[case("function f(){return <><>{(first(),last())}</></>;}")]
#[case("async function f(p){return <div>{(first(),await p)}</div>;}")]
#[case("function* f(){return <div>{(first(),yield 1)}</div>;}")]
fn printed_jsx_sequences_stay_grouped(#[case] source: &str) {
    let arena = Allocator::default();
    let parsed = Parser::new(&arena, source, SourceType::tsx()).parse();
    assert!(parsed.diagnostics.is_empty());
    let printed = Codegen::new().build(&parsed.program).code;
    let reparsed = Parser::new(&arena, &printed, SourceType::tsx()).parse();
    assert!(reparsed.diagnostics.is_empty(), "{printed}");
    assert_eq!(Codegen::new().build(&reparsed.program).code, printed);
}

#[rstest]
#[case("input.cjs", "return <div>{(first(),last())}</div>;", false)]
#[case("input.js", "const value=<div>{(first(),last())}</div>;", false)]
#[case(
    "input.mjs",
    "export const value=<div>{(first(),last())}</div>;",
    false
)]
#[case(
    "input.cts",
    "const count:number=1;const value=<div>{(first(),count)}</div>;",
    true
)]
#[case(
    "input.cjs",
    "import x from 'x';console.log(new.target);return <div>{(first(),last())}</div>;export {x};",
    false
)]
fn printed_jsx_sequences_keep_the_physical_goal(
    #[case] filename: &str,
    #[case] source: &str,
    #[case] typescript: bool,
) {
    let source_type = crate::parsing::source_type(filename)
        .unwrap_or_else(|error| panic!("{error:?}"))
        .with_jsx(true);
    assert_eq!(source_type.is_typescript(), typescript);
    let arena = Allocator::default();
    let parsed = Parser::new(&arena, source, source_type).parse();
    assert!(
        !goal_policy::has_diagnostics(&parsed),
        "{:?}",
        parsed.diagnostics
    );
    let printed = Codegen::new().build(&parsed.program).code;
    let reparsed = Parser::new(&arena, &printed, source_type).parse();
    assert!(
        !goal_policy::has_diagnostics(&reparsed),
        "{:?}",
        reparsed.diagnostics
    );
    assert_eq!(
        reparsed.program.source_type.is_commonjs(),
        source_type.is_commonjs()
    );
    assert_eq!(Codegen::new().build(&reparsed.program).code, printed);
}

#[test]
#[serial_test::serial]
fn original_invalid_jsx_remains_a_located_source_error() {
    let error = match crate::extract(
        "original.tsx",
        "import {Box} from '@devup-ui/react';const value=<Box data-value={first(),last()}/>;",
        crate::ExtractOption::default(),
    ) {
        Err(error) => error.to_string(),
        Ok(_) => panic!("original invalid JSX must remain a located error"),
    };
    assert!(error.starts_with("original.tsx:1:"), "{error}");
    assert!(error.contains("comma operator"), "{error}");
}

#[test]
#[serial_test::serial]
fn compiled_elements_keep_sequences_grouped() {
    let source = "import {Box} from '@devup-ui/react';function f(){return <Box data-value={(first(),last())}>{(before(),child())}</Box>;}";
    let output = crate::extract("compiled.tsx", source, crate::ExtractOption::default())
        .unwrap_or_else(|error| panic!("{error:?}"));
    let arena = Allocator::default();
    assert!(
        Parser::new(&arena, &output.code, SourceType::tsx())
            .parse()
            .diagnostics
            .is_empty(),
        "{}",
        output.code
    );
    assert!(
        output.code.contains("(before(), child())"),
        "{}",
        output.code
    );
}

#[rstest]
#[case("<>{(first(),last())}</>")]
#[case("<><>{(first(),last())}</></>")]
#[serial_test::serial]
fn compiled_siblings_keep_fragment_sequences_grouped(#[case] fragment: &str) {
    let source = format!(
        "import {{Box}} from '@devup-ui/react';function f(){{return [<Box color='red'/>,{fragment}];}}"
    );
    let output = crate::extract("fragment.tsx", &source, crate::ExtractOption::default())
        .unwrap_or_else(|error| panic!("{error:?}"));
    let arena = Allocator::default();
    assert!(
        Parser::new(&arena, &output.code, SourceType::tsx())
            .parse()
            .diagnostics
            .is_empty(),
        "{}",
        output.code
    );
    assert!(output.code.contains("(first(), last())"), "{}", output.code);
}
