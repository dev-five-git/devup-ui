use serial_test::serial;

use super::*;

#[test]
#[serial]
fn workers_that_could_not_extract_leave_the_numbering_to_one_by_one() {
    crate::reset_state_internal(|| {});
    let _ = css::keyframes_to_keyframes_name("first", None);
    let snapshot = Snapshot::take();
    let numbered = css::class_map::get_class_map();
    let _ = css::keyframes_to_keyframes_name("second", None);

    let extracted = or_one_by_one(None, snapshot, || vec![css::class_map::get_class_map()]);

    assert_eq!(extracted, (vec![numbered], false));
}

#[test]
#[serial]
fn what_workers_extracted_stands() {
    crate::reset_state_internal(|| {});
    let snapshot = Snapshot::take();
    let _ = css::keyframes_to_keyframes_name("kept", None);

    let extracted = or_one_by_one(Some(vec![1]), snapshot, || vec![2]);

    assert_eq!(extracted, (vec![1], true));
    assert_eq!(css::class_map::get_class_map()[""].len(), 1);
}

#[test]
fn the_default_workers_are_the_cores_at_most_eight() {
    let threads = default_threads();

    assert!((1..=MAX_DEFAULT_THREADS).contains(&threads));
}
