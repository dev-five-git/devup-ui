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
fn the_first_number_waits_for_the_turn_and_the_outermost_extraction_passes_it() {
    let _state = TestStateGuard::new();
    let (turn, events) = recorded_turn();
    let outer = extracting();
    assert!(events.borrow().is_empty());

    let _ = keyframes_to_keyframes_name("x", None);
    let _ = keyframes_to_keyframes_name("y", None);
    assert_eq!(*events.borrow(), ["wait"]);
    let inner = extracting();
    numbering_done(|| {});
    assert_eq!(
        *events.borrow(),
        ["wait"],
        "a nested extraction keeps the turn"
    );
    drop(inner);
    numbering_done(|| {});
    assert_eq!(*events.borrow(), ["wait", "pass"]);
    drop(outer);

    assert!(turn.finish());
    assert_eq!(*events.borrow(), ["wait", "pass"]);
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

    assert!(turn.finish());
    assert_eq!(*events.borrow(), ["wait", "pass"]);
}

#[test]
#[serial]
fn numbering_after_passing_the_turn_is_out_of_order() {
    let _state = TestStateGuard::new();
    let (turn, _) = recorded_turn();
    let _extracting = extracting();
    numbering_done(|| {});
    let _ = keyframes_to_keyframes_name("x", None);
    let _ = keyframes_to_keyframes_name("y", None);

    assert!(!turn.finish());
}

#[test]
#[serial]
fn reading_a_file_number_after_passing_the_turn_is_out_of_order() {
    let _state = TestStateGuard::new();
    let _ = get_file_num_by_filename("a.tsx");
    let (turn, events) = recorded_turn();
    let _extracting = extracting();
    numbering_done(|| {});
    let _ = get_file_num_by_filename("a.tsx");

    assert!(!turn.finish());
    assert_eq!(*events.borrow(), ["pass"]);
}

#[test]
#[serial]
fn a_turn_that_never_numbers_passes_once_it_ends() {
    let _state = TestStateGuard::new();
    let (turn, events) = recorded_turn();
    drop(turn);

    assert_eq!(*events.borrow(), ["pass"]);
    let _ = keyframes_to_keyframes_name("x", None);
    assert_eq!(
        *events.borrow(),
        ["pass"],
        "numbers outside a turn wait for none"
    );
}

#[test]
#[serial]
fn a_turn_ended_by_a_later_one_numbered_in_order() {
    let _state = TestStateGuard::new();
    let (outer, _) = recorded_turn();
    let (inner, events) = recorded_turn();
    drop(inner);

    assert!(outer.finish());
    assert_eq!(*events.borrow(), ["pass"]);
}

#[test]
#[serial]
fn a_snapshot_restores_the_numbering_it_was_taken_of() {
    let _state = TestStateGuard::new();
    crate::slot_reservation::ScratchSlots::default().commit();
    let _ = get_file_num_by_filename("a.tsx");
    let _ = keyframes_to_keyframes_name("x", None);
    let snapshot = Snapshot::take();
    let (classes, files, misses) = (
        get_class_map(),
        get_file_map(),
        crate::slot_reservation::unreserved_slot_count(),
    );

    let _ = get_file_num_by_filename("b.tsx");
    let _ = keyframes_to_keyframes_name("y", None);
    assert_ne!(crate::slot_reservation::unreserved_slot_count(), misses);
    snapshot.restore();

    assert_eq!(get_class_map(), classes);
    assert_eq!(get_file_map(), files);
    assert_eq!(crate::slot_reservation::unreserved_slot_count(), misses);
}

#[test]
#[serial]
fn the_outermost_extraction_names_what_it_commits_in_its_turn_only() {
    let _state = TestStateGuard::new();
    let named = Rc::new(RefCell::new(0));
    let name = || {
        let named = Rc::clone(&named);
        move || *named.borrow_mut() += 1
    };
    numbering_done(name());
    assert_eq!(*named.borrow(), 0, "no turn");

    let (turn, events) = recorded_turn();
    let outer = extracting();
    let inner = extracting();
    numbering_done(name());
    assert_eq!(*named.borrow(), 0, "a nested extraction");
    drop(inner);
    numbering_done(|| {
        *named.borrow_mut() += 1;
        let _ = keyframes_to_keyframes_name("committed", None);
    });
    assert_eq!(*named.borrow(), 1);
    assert_eq!(*events.borrow(), ["wait", "pass"]);
    numbering_done(name());
    assert_eq!(*named.borrow(), 1, "a turn passed on");
    drop(outer);
    assert!(turn.finish());
}
