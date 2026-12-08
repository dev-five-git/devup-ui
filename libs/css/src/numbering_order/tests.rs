use std::cell::RefCell;
use std::rc::Rc;

use serial_test::serial;

use super::*;
use crate::file_map::get_file_num_by_filename;
use crate::keyframes_to_keyframes_name;
use crate::test_state::TestStateGuard;

/// The class numbers handed out in the global bucket, by key.
fn handed_out() -> FxHashMap<String, usize> {
    get_class_map().remove("").unwrap_or_default()
}

#[test]
#[serial]
fn a_speculation_reads_numbers_handed_out_and_hands_out_none() {
    let _state = TestStateGuard::new();
    let _ = keyframes_to_keyframes_name("a", None);
    let _ = get_file_num_by_filename("a.tsx");
    let before = (get_class_map(), get_file_map());

    let speculation = Speculation::begin();
    let names = [
        keyframes_to_keyframes_name("b", None),
        keyframes_to_keyframes_name("a", None),
        keyframes_to_keyframes_name("c", None),
        keyframes_to_keyframes_name("b", None),
    ];
    let files = [
        get_file_num_by_filename("a.tsx"),
        get_file_num_by_filename("b.tsx"),
        get_file_num_by_filename("b.tsx"),
    ];
    let taken = speculation.end();

    assert_eq!(names, ["b", "a", "c", "b"]);
    assert_eq!(files, [0, 1, 1]);
    assert_eq!((get_class_map(), get_file_map()), before);
    let taken = taken.unwrap_or_else(|| panic!("in order"));
    assert_eq!(taken.0.len(), 5, "each number once");
    assert!(taken.replay());
    let mut speculated = before.0;
    let _ = keyframes_to_keyframes_name("b", None);
    let _ = keyframes_to_keyframes_name("c", None);
    assert_eq!(handed_out().len(), 3);
    let _ = speculated.insert(String::new(), handed_out());
    assert_eq!(get_class_map(), speculated);
    assert_eq!(get_file_num_by_filename("b.tsx"), 1);
}

#[test]
#[serial]
fn a_replay_hands_out_as_numbering_one_by_one_would() {
    let _state = TestStateGuard::new();
    crate::slot_reservation::ScratchSlots::default().commit();
    let speculation = Speculation::begin();
    let _ = keyframes_to_keyframes_name("x", Some("a.tsx"));
    let _ = keyframes_to_keyframes_name("y", Some("a.tsx"));
    let taken = speculation.end().unwrap_or_else(|| panic!("in order"));
    let one_by_one = {
        let _inner = TestStateGuard::new();
        crate::slot_reservation::ScratchSlots::default().commit();
        let _ = keyframes_to_keyframes_name("x", Some("a.tsx"));
        let _ = keyframes_to_keyframes_name("y", Some("a.tsx"));
        (
            get_class_map(),
            get_file_map(),
            crate::slot_reservation::unreserved_slot_count(),
        )
    };

    assert!(taken.replay());

    assert_eq!(
        (
            get_class_map(),
            get_file_map(),
            crate::slot_reservation::unreserved_slot_count()
        ),
        one_by_one
    );
}

#[test]
#[serial]
fn a_replay_after_another_numbered_first_hands_out_nothing() {
    let _state = TestStateGuard::new();
    let speculation = Speculation::begin();
    assert_eq!(keyframes_to_keyframes_name("x", None), "a");
    let taken = speculation.end().unwrap_or_else(|| panic!("in order"));
    let _ = keyframes_to_keyframes_name("y", None);
    let numbered = get_class_map();

    assert!(!taken.replay());

    assert_eq!(get_class_map(), numbered);
}

#[test]
#[serial]
fn a_replay_after_another_numbered_a_file_first_hands_out_nothing() {
    let _state = TestStateGuard::new();
    let speculation = Speculation::begin();
    assert_eq!(get_file_num_by_filename("b.tsx"), 0);
    let taken = speculation.end().unwrap_or_else(|| panic!("in order"));
    let _ = get_file_num_by_filename("a.tsx");

    assert!(!taken.replay());

    assert_eq!(get_file_map().len(), 1);
}

#[test]
#[serial]
fn a_replay_reads_what_another_handed_out_as_the_speculation_did() {
    let _state = TestStateGuard::new();
    let speculation = Speculation::begin();
    let _ = keyframes_to_keyframes_name("x", None);
    let taken = speculation.end().unwrap_or_else(|| panic!("in order"));
    let _ = keyframes_to_keyframes_name("x", None);

    assert!(taken.replay());

    assert_eq!(handed_out().len(), 1);
}

#[test]
#[serial]
fn numbering_after_naming_what_is_committed_is_out_of_order() {
    let _state = TestStateGuard::new();
    let speculation = Speculation::begin();
    let extracting = extracting();
    numbering_done(|| {
        let _ = keyframes_to_keyframes_name("committed", None);
    });
    assert!(speculation.end().is_some(), "naming the commit is in order");

    let speculation = Speculation::begin();
    numbering_done(|| {});
    let _ = keyframes_to_keyframes_name("late", None);
    assert!(speculation.end().is_none());

    let turn = InTurn::begin();
    numbering_done(|| {});
    let _ = get_file_num_by_filename("late.tsx");
    assert!(!turn.finish());

    let turn = InTurn::begin();
    let _ = keyframes_to_keyframes_name("x", None);
    numbering_done(|| {});
    assert!(turn.finish());
    drop(extracting);
}

#[test]
#[serial]
fn a_turn_hands_numbers_out_at_once() {
    let _state = TestStateGuard::new();
    let turn = InTurn::begin();
    let _ = keyframes_to_keyframes_name("x", None);
    let _ = get_file_num_by_filename("a.tsx");
    drop(turn);

    assert_eq!(handed_out().len(), 1);
    assert_eq!(get_file_map().len(), 1);
    let speculation = Speculation::begin();
    drop(speculation);
    let _ = keyframes_to_keyframes_name("y", None);
    assert_eq!(
        handed_out().len(),
        2,
        "one by one after a speculation drops"
    );
}

#[test]
#[serial]
fn the_outermost_extraction_names_what_it_commits_in_a_turn_or_a_speculation_only() {
    let _state = TestStateGuard::new();
    let named = Rc::new(RefCell::new(0));
    let name = || {
        let named = Rc::clone(&named);
        move || *named.borrow_mut() += 1
    };
    let outer = extracting();
    numbering_done(name());
    assert_eq!(*named.borrow(), 0, "one by one");

    for begin in [
        || Box::new(InTurn::begin()) as Box<dyn std::any::Any>,
        || Box::new(Speculation::begin()) as Box<dyn std::any::Any>,
    ] {
        let numbering = begin();
        let inner = extracting();
        numbering_done(name());
        assert_eq!(*named.borrow(), 0, "a nested extraction");
        drop(inner);
        numbering_done(name());
        assert_eq!(*named.borrow(), 1);
        numbering_done(name());
        assert_eq!(*named.borrow(), 1, "named already");
        drop(numbering);
        *named.borrow_mut() = 0;
    }
    drop(outer);
    let _numbering = (InTurn::begin(), extracting());
    numbering_done(name());
    assert_eq!(*named.borrow(), 1, "a fresh outermost extraction");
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
