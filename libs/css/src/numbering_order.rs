//! Number classes and files in a fixed order of extractions running at once.
//!
//! Class and file numbers are handed out first come, first served, so the
//! order extractions number in decides them. Several threads can extract at
//! once and still number as extracting one after another would, when each
//! extraction numbers only in its turn: from its first number to the point
//! where its outermost extraction has handed out its last, no other numbers.
//!
//! A thread starts an extraction's turn with [`Turn::begin`]. Its first
//! number waits for the turn, and [`numbering_done`], which the extractor calls
//! once the outermost extraction can hand out no more, names what committing
//! its styles to the stylesheet will and passes the turn on, as ending the
//! turn does. A number taken after that is out of order, and
//! [`Turn::finish`] reports it.

use std::cell::{Cell, RefCell};
use std::marker::PhantomData;
use std::rc::Rc;

use crate::class_map::{ClassMap, get_class_map, set_class_map};
use crate::file_map::{FileMap, get_file_map, set_file_map};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Phase {
    /// Has not numbered yet
    Before,
    /// Numbers in its turn
    Numbering,
    /// Passed its turn on
    Passed,
    /// Numbered after passing its turn on
    OutOfOrder,
}

struct Ordered {
    phase: Phase,
    wait: Box<dyn Fn()>,
    pass: Box<dyn Fn()>,
}

impl Ordered {
    fn pass_on(&mut self) {
        if matches!(self.phase, Phase::Before | Phase::Numbering) {
            (self.pass)();
            self.phase = Phase::Passed;
        }
    }
}

thread_local! {
    static ORDERED: RefCell<Option<Ordered>> = const { RefCell::new(None) };
    /// How many extractions run inside one another on this thread
    static DEPTH: Cell<usize> = const { Cell::new(0) };
}

/// One extraction's turn to number on this thread.
#[must_use]
pub struct Turn {
    thread_bound: PhantomData<Rc<()>>,
}

impl Turn {
    /// Start an extraction whose first number calls `wait`, which returns once
    /// it is the extraction's turn, and which calls `pass` once to pass the
    /// turn on, by the end at the latest.
    pub fn begin(wait: impl Fn() + 'static, pass: impl Fn() + 'static) -> Self {
        ORDERED.set(Some(Ordered {
            phase: Phase::Before,
            wait: Box::new(wait),
            pass: Box::new(pass),
        }));
        Self {
            thread_bound: PhantomData,
        }
    }

    /// End the turn, passing it on if it was not, and return whether the
    /// extraction numbered only in its turn.
    pub fn finish(self) -> bool {
        ORDERED.with_borrow_mut(|ordered| {
            ordered.as_mut().is_none_or(|ordered| {
                ordered.pass_on();
                ordered.phase != Phase::OutOfOrder
            })
        })
    }
}

impl Drop for Turn {
    fn drop(&mut self) {
        if let Some(mut ordered) = ORDERED.take() {
            ordered.pass_on();
        }
    }
}

/// Wait for this thread's turn before handing out a number.
pub(crate) fn before_numbering() {
    ORDERED.with_borrow_mut(|ordered| {
        if let Some(ordered) = ordered {
            match ordered.phase {
                Phase::Before => {
                    (ordered.wait)();
                    ordered.phase = Phase::Numbering;
                }
                Phase::Numbering | Phase::OutOfOrder => {}
                Phase::Passed => ordered.phase = Phase::OutOfOrder,
            }
        }
    });
}

/// Note that this thread read a number already handed out.
///
/// Before the turn it was handed out by an extraction ordered earlier, as
/// only those number before this turn; after it, maybe by a later one.
pub(crate) fn observe() {
    ORDERED.with_borrow_mut(|ordered| {
        if let Some(ordered) = ordered
            && ordered.phase == Phase::Passed
        {
            ordered.phase = Phase::OutOfOrder;
        }
    });
}

/// The outermost extraction on this thread hands out no more numbers but
/// what `name_committed` names: in its turn, run it, then pass the turn on.
///
/// Committing the extraction's styles names classes too; naming them in the
/// turn leaves the commit, which can come after later extractions, nothing
/// new to name.
pub fn numbering_done(name_committed: impl FnOnce()) {
    let in_turn = DEPTH.get() == 1
        && ORDERED.with_borrow(|ordered| {
            ordered
                .as_ref()
                .is_some_and(|ordered| matches!(ordered.phase, Phase::Before | Phase::Numbering))
        });
    if in_turn {
        name_committed();
        ORDERED.with_borrow_mut(|ordered| {
            if let Some(ordered) = ordered {
                ordered.pass_on();
            }
        });
    }
}

/// Marks an extraction running on this thread, inside any it runs within.
#[must_use]
pub struct Extracting {
    thread_bound: PhantomData<Rc<()>>,
}

/// Enter an extraction; only the outermost one passes the turn on.
pub fn extracting() -> Extracting {
    DEPTH.set(DEPTH.get() + 1);
    Extracting {
        thread_bound: PhantomData,
    }
}

impl Drop for Extracting {
    fn drop(&mut self) {
        DEPTH.set(DEPTH.get() - 1);
    }
}

/// The class and file numbering as it was, to number again from.
pub struct Snapshot {
    classes: ClassMap,
    files: FileMap,
    reservation: crate::slot_reservation::State,
}

impl Snapshot {
    pub fn take() -> Self {
        Self {
            classes: get_class_map(),
            files: get_file_map(),
            reservation: crate::slot_reservation::current_state(),
        }
    }

    /// Make the numbering what it was when taken.
    pub fn restore(self) {
        set_class_map(self.classes);
        set_file_map(self.files);
        crate::slot_reservation::replace_state(self.reservation);
    }
}

#[cfg(test)]
mod tests;
