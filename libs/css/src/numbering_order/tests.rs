use std::cell::RefCell;
use std::rc::Rc;

use serial_test::serial;

use super::*;
use crate::file_map::get_file_num_by_filename;
use crate::keyframes_to_keyframes_name;
use crate::test_state::TestStateGuard;

/// A turn that records when it waits and passes.
fn recorded_turn() -> (Turn, Rc<RefCell<Vec<&'static str>>>) {
    let events = Rc::new(RefCell::new(Vec::new()));
    let (waits, passes) = (Rc::clone(&events), Rc::clone(&events));
    let turn = Turn::begin(
        move || waits.borrow_mut().push("wait"),
        move || passes.borrow_mut().push("pass"),
    );
    (turn, events)
}

#[test]
#[serial]
fn the_first_number_waits_for_the_turn_and_ending_it_passes_it() {
    let _state = TestStateGuard::new();
    let (turn, events) = recorded_turn();
    assert!(events.borrow().is_empty());

    let _ = keyframes_to_keyframes_name("x", None);
    let _ = keyframes_to_keyframes_name("y", None);
    assert_eq!(*events.borrow(), ["wait"]);

    drop(turn);
    assert_eq!(*events.borrow(), ["wait", "pass"]);
    let _ = keyframes_to_keyframes_name("z", None);
    assert_eq!(
        *events.borrow(),
        ["wait", "pass"],
        "numbers outside a turn wait for none"
    );
}

#[test]
#[serial]
fn a_file_number_handed_out_waits_for_the_turn_but_one_read_does_not() {
    let _state = TestStateGuard::new();
    let _ = get_file_num_by_filename("a.tsx");
    let (turn, events) = recorded_turn();

    assert_eq!(get_file_num_by_filename("a.tsx"), 0);
    assert!(events.borrow().is_empty());
    assert_eq!(get_file_num_by_filename("b.tsx"), 1);
    assert_eq!(*events.borrow(), ["wait"]);

    drop(turn);
    assert_eq!(*events.borrow(), ["wait", "pass"]);
}

#[test]
#[serial]
fn a_turn_that_never_numbers_passes_once_it_ends() {
    let _state = TestStateGuard::new();
    let (turn, events) = recorded_turn();
    drop(turn);

    assert_eq!(*events.borrow(), ["pass"]);
}

#[test]
#[serial]
fn a_turn_ended_by_a_later_one_on_the_thread_passes_once() {
    let _state = TestStateGuard::new();
    let (outer, outer_events) = recorded_turn();
    let (inner, events) = recorded_turn();
    drop(inner);
    drop(outer);

    assert_eq!(*events.borrow(), ["pass"]);
    assert!(outer_events.borrow().is_empty());
}
