use super::whole::evaluate;
use super::*;
use rstest::rstest;
use serial_test::serial;

#[rstest]
#[case("false && load()", false)]
#[case("true && load()", true)]
#[case("null ?? load()", true)]
#[case("false || load()", true)]
#[serial]
fn literal_logical_when_the_right_side_runs_only_if_selected(
    #[case] value: &str,
    #[case] called: bool,
) {
    let source = format!("{BOX}export const a=(load)=><Box color={{{value}}}/>;");
    let actual = evaluate(&source, "a(()=>{trace.push('load');return 'blue';})");
    assert_eq!(
        actual.trace,
        if called {
            serde_json::json!(["load"])
        } else {
            serde_json::json!([])
        }
    );
}

#[test]
#[serial]
fn responsive_iterator_when_captured_runs_before_later_props_and_keeps_holes() {
    let source = format!(
        "{BOX}export const a=(items,take,later)=><Box p={{[...items,,take()]}} id={{later()}}/>;"
    );
    let actual = evaluate(
        &source,
        "a({[Symbol.iterator](){trace.push('iterator');return [1][Symbol.iterator]();}},()=>{trace.push('take');return '8px';},()=>{trace.push('later');return 'id';})",
    );
    assert_eq!(
        actual.trace,
        serde_json::json!(["iterator", "take", "later"])
    );
}

#[test]
#[serial]
fn child_suspension_when_empty_and_constant_children_precede_it_keeps_them() {
    let source = format!(
        "{BOX}export function* a(rest){{return <Box color='red' {{...rest}}>{{/* empty */}}{{'constant'}}{{yield 'pause'}}</Box>;}}"
    );
    let actual = evaluate(
        &source,
        "(()=>{const iterator=a({});iterator.next();return iterator.next('child').value;})()",
    );
    assert_eq!(
        actual.element["children"],
        serde_json::json!(["constant", "child"])
    );
}

#[test]
#[serial]
fn unrelated_react_call_when_it_receives_a_compile_only_component_is_not_a_factory() {
    let message = error(&format!(
        "{BOX}import * as React from 'react';export const a=React.cloneElement(Box,{{}});"
    ));
    assert!(
        message.starts_with("a.tsx:2:") && message.contains("Box"),
        "{message}"
    );
}

// A branch not taken gives no values, so a style reading a nested branch's
// value is read only where its own branch ran (#1186)
#[rstest]
#[case("region ? 0 : continuous ? `${x}px` : `${y}px`")]
#[case("region ? continuous ? `${x}px` : `${y}px` : 0")]
#[case("region ? 0 : continuous ? `${x}px` : y")]
#[case("region ? 0 : continuous ? x : y")]
#[case("region ? 0 : x")]
#[case("region ? 0 : continuous && `${x}px`")]
#[case("region ? 0 : other ? 1 : continuous ? `${x}px` : `${y}px`")]
#[case("region ? `${x}px` : continuous ? `${x}px` : `${y}px`")]
#[serial]
fn nested_conditional_when_its_branch_is_not_taken_reads_no_value(#[case] value: &str) {
    let source =
        format!("{BOX}export const a=({{region,continuous,other,x,y}})=><Box left={{{value}}}/>;");
    for region in [true, false] {
        for continuous in [true, false] {
            let actual = evaluate(
                &source,
                &format!("a({{region:{region},continuous:{continuous},other:false,x:1,y:2}})"),
            );
            assert!(actual.element["props"]["className"].is_string());
        }
    }
}

// The value of the branch that ran is the one the variable is given, and a
// branch giving a class of its own gives the variable none (#1186)
#[test]
#[serial]
fn nested_conditional_when_a_branch_runs_sets_its_value_only() {
    let source = format!(
        "{BOX}export const a=({{region,continuous,x,y}})=><Box left={{region ? 0 : continuous ? `${{x}}px` : `${{y}}px`}}/>;"
    );
    let left = |region: bool, continuous: bool| {
        let actual = evaluate(
            &source,
            &format!("a({{region:{region},continuous:{continuous},x:1,y:2}})"),
        );
        let style = actual.element["props"]["style"].clone();
        style
            .as_object()
            .and_then(|style| style.values().next().cloned())
            .unwrap_or(serde_json::Value::Null)
    };
    assert_eq!(left(true, true), serde_json::Value::Null);
    assert_eq!(left(true, false), serde_json::Value::Null);
    assert_eq!(left(false, true), "1px");
    assert_eq!(left(false, false), "2px");
}
