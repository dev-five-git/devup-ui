//! Number classes and files in a fixed order of extractions running at once.
//!
//! Class and file numbers are handed out first come, first served, so the
//! order extractions number in decides them. Several threads can extract at
//! once and still number as extracting one after another would, when each
//! extraction numbers only in its turn: from its first number until it ends,
//! no other extraction numbers.
//!
//! A thread starts an extraction's turn with [`Turn::begin`]. Its first
//! number waits for the turn, and ending the turn passes it on. What runs
//! before the first number (parsing, resolving imports) runs at once with the
//! other threads.

use std::cell::RefCell;
use std::marker::PhantomData;
use std::rc::Rc;

struct Ordered {
    /// Whether the extraction waited for its turn
    numbering: bool,
    wait: Box<dyn Fn()>,
    pass: Box<dyn Fn()>,
}

thread_local! {
    static ORDERED: RefCell<Option<Ordered>> = const { RefCell::new(None) };
}

/// One extraction's turn to number on this thread.
#[must_use]
pub struct Turn {
    thread_bound: PhantomData<Rc<()>>,
}

impl Turn {
    /// Start an extraction whose first number calls `wait`, which returns once
    /// it is the extraction's turn; ending the turn calls `pass` to pass it on.
    pub fn begin(wait: impl Fn() + 'static, pass: impl Fn() + 'static) -> Self {
        ORDERED.set(Some(Ordered {
            numbering: false,
            wait: Box::new(wait),
            pass: Box::new(pass),
        }));
        Self {
            thread_bound: PhantomData,
        }
    }
}

impl Drop for Turn {
    fn drop(&mut self) {
        if let Some(ordered) = ORDERED.take() {
            (ordered.pass)();
        }
    }
}

/// Wait for this thread's turn before handing out a number.
///
/// Callers hold no lock: an earlier extraction numbers until its turn ends.
pub(crate) fn before_numbering() {
    ORDERED.with_borrow_mut(|ordered| {
        if let Some(ordered) = ordered
            && !ordered.numbering
        {
            (ordered.wait)();
            ordered.numbering = true;
        }
    });
}

#[cfg(test)]
mod tests;
