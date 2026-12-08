//! Number classes and files for extractions running at once, as extracting
//! them one after another in a fixed order would.
//!
//! Class and file numbers are handed out first come, first served, so the
//! order extractions number in decides them. An extraction running alongside
//! others first speculates ([`Speculation`]): it reads the numbers already
//! handed out but hands out none, numbers what is new after them as if no
//! other extraction numbered before it, and notes every number it takes. Once
//! every extraction ordered before it has numbered, [`Taken::replay`] checks
//! that numbering one by one from there takes the same numbers, and hands
//! them out. An extraction that would take others extracts again [`InTurn`],
//! handing its numbers out as numbering one by one does; extractions ordered
//! after it only read numbers meanwhile.
//!
//! [`numbering_done`], which the extractor calls once the outermost extraction
//! can hand out no more, names what committing its styles will, so the
//! commit, which can come after later extractions, names nothing new. A
//! number taken after that is out of order.

use std::cell::{Cell, RefCell};
use std::marker::PhantomData;
use std::rc::Rc;

use rustc_hash::FxHashMap;

use crate::class_map::{ClassMap, get_class_map, set_class_map, with_class_map};
use crate::file_map::{FileMap, get_file_map, set_file_map, with_file_map};

/// How this thread numbers.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Mode {
    /// Hands numbers out as it takes them; committing names later.
    OneByOne,
    /// Hands numbers out as it takes them, and names what committing will.
    InTurn,
    /// Takes numbers on top of those handed out, handing out none.
    Speculating,
}

/// A number an extraction took, the first time it took it.
#[derive(Debug, PartialEq, Eq)]
enum Number {
    Class {
        bucket: String,
        key: String,
        number: usize,
    },
    File {
        name: String,
        number: usize,
    },
}

impl Number {
    const fn number(&self) -> usize {
        match self {
            Self::Class { number, .. } | Self::File { number, .. } => *number,
        }
    }

    /// Hand the number out as numbering one by one does.
    fn hand_out(&self) {
        match self {
            Self::Class { bucket, key, .. } => {
                crate::live_class_number(bucket, key);
            }
            Self::File { name, .. } => {
                crate::file_map::live_file_number(name);
            }
        }
    }
}

/// The keys of one bucket taken on top of the numbers handed out: those read
/// there, and new ones, numbered after what was handed out when the first new
/// one was taken.
#[derive(Default)]
struct Keys {
    numbers: FxHashMap<String, usize>,
    handed_out: Option<usize>,
    new: usize,
}

impl Keys {
    /// The number of `key`, and whether this is the first time it is taken:
    /// the number it was taken with before, the one `handed_out` reads for it,
    /// or the next new one after as many as `handed_out` reads were handed out.
    fn take(
        &mut self,
        key: &str,
        handed_out: impl FnOnce() -> (Option<usize>, usize),
    ) -> (usize, bool) {
        if let Some(&number) = self.numbers.get(key) {
            return (number, false);
        }
        let (held, handed) = handed_out();
        let number = held.unwrap_or_else(|| {
            let number = *self.handed_out.get_or_insert(handed) + self.new;
            self.new += 1;
            number
        });
        self.numbers.insert(key.to_string(), number);
        (number, true)
    }
}

/// Class and file numbers taken on top of those handed out.
#[derive(Default)]
struct Numbering {
    buckets: FxHashMap<String, usize>,
    classes: Vec<Keys>,
    files: Keys,
}

impl Numbering {
    fn class(&mut self, bucket: &str, key: &str) -> (usize, bool) {
        let index = if let Some(&index) = self.buckets.get(bucket) {
            index
        } else {
            self.buckets.insert(bucket.to_string(), self.classes.len());
            self.classes.push(Keys::default());
            self.classes.len() - 1
        };
        self.classes[index].take(key, || {
            with_class_map(|map| {
                map.get(bucket)
                    .map_or((None, 0), |keys| (keys.get(key).copied(), keys.len()))
            })
        })
    }

    fn file(&mut self, name: &str) -> (usize, bool) {
        self.files.take(name, || {
            with_file_map(|map| (map.get_by_left(name).copied(), map.len()))
        })
    }

    fn take(&mut self, number: &Number) -> usize {
        match number {
            Number::Class { bucket, key, .. } => self.class(bucket, key).0,
            Number::File { name, .. } => self.file(name).0,
        }
    }
}

/// What a speculating extraction numbered.
#[derive(Default)]
struct Speculating {
    numbering: Numbering,
    taken: Vec<Number>,
}

thread_local! {
    static MODE: Cell<Mode> = const { Cell::new(Mode::OneByOne) };
    /// Whether the outermost extraction named what it commits, and whether it
    /// took a number after that
    static DONE: Cell<(bool, bool)> = const { Cell::new((false, false)) };
    static SPECULATION: RefCell<Speculating> = RefCell::default();
    /// How many extractions run inside one another on this thread
    static DEPTH: Cell<usize> = const { Cell::new(0) };
}

/// Note a number taken, out of order once the extraction named what it
/// commits, and return how this thread numbers.
fn took_number() -> Mode {
    let (done, late) = DONE.get();
    DONE.set((done, late || done));
    MODE.get()
}

/// The number of class `key` in `bucket` while this thread speculates.
pub(crate) fn class_number(bucket: &str, key: &str) -> Option<usize> {
    (took_number() == Mode::Speculating).then(|| {
        SPECULATION.with_borrow_mut(|speculating| {
            let (number, first) = speculating.numbering.class(bucket, key);
            if first {
                speculating.taken.push(Number::Class {
                    bucket: bucket.to_string(),
                    key: key.to_string(),
                    number,
                });
            }
            number
        })
    })
}

/// The number of file `name` while this thread speculates.
pub(crate) fn file_number(name: &str) -> Option<usize> {
    (took_number() == Mode::Speculating).then(|| {
        SPECULATION.with_borrow_mut(|speculating| {
            let (number, first) = speculating.numbering.file(name);
            if first {
                speculating.taken.push(Number::File {
                    name: name.to_string(),
                    number,
                });
            }
            number
        })
    })
}

/// Number as `mode` until the returned guard drops, numbering one by one then.
fn number_as(mode: Mode) -> PhantomData<Rc<()>> {
    MODE.set(mode);
    DONE.set((false, false));
    SPECULATION.take();
    PhantomData
}

/// One extraction speculating on this thread.
#[must_use]
pub struct Speculation {
    thread_bound: PhantomData<Rc<()>>,
}

impl Speculation {
    pub fn begin() -> Self {
        Self {
            thread_bound: number_as(Mode::Speculating),
        }
    }

    /// End the speculation: the numbers it took, or `None` when it took one
    /// out of order.
    pub fn end(self) -> Option<Taken> {
        let late = DONE.get().1;
        let taken = SPECULATION.take().taken;
        (!late).then_some(Taken(taken))
    }
}

impl Drop for Speculation {
    fn drop(&mut self) {
        let _ = number_as(Mode::OneByOne);
    }
}

/// The numbers a speculating extraction took, in the order it first took them.
#[derive(Debug)]
pub struct Taken(Vec<Number>);

impl Taken {
    /// Whether numbering one by one from here takes these numbers; if it does,
    /// hand them out.
    pub fn replay(&self) -> bool {
        let mut numbering = Numbering::default();
        let same = self
            .0
            .iter()
            .all(|number| numbering.take(number) == number.number());
        if same {
            self.0.iter().for_each(Number::hand_out);
        }
        same
    }
}

/// One extraction numbering in its turn on this thread.
#[must_use]
pub struct InTurn {
    thread_bound: PhantomData<Rc<()>>,
}

impl InTurn {
    pub fn begin() -> Self {
        Self {
            thread_bound: number_as(Mode::InTurn),
        }
    }

    /// End the turn, returning whether the extraction took no number out of order.
    pub fn finish(self) -> bool {
        !DONE.get().1
    }
}

impl Drop for InTurn {
    fn drop(&mut self) {
        let _ = number_as(Mode::OneByOne);
    }
}

/// The outermost extraction on this thread takes no more numbers but what
/// `name_committed` names: in a turn or a speculation, run it.
///
/// Committing the extraction's styles names classes too; naming them here
/// leaves the commit, which can come after later extractions, nothing new to
/// name.
pub fn numbering_done(name_committed: impl FnOnce()) {
    if DEPTH.get() == 1 && MODE.get() != Mode::OneByOne && !DONE.get().0 {
        name_committed();
        DONE.set((true, DONE.get().1));
    }
}

/// Marks an extraction running on this thread, inside any it runs within.
#[must_use]
pub struct Extracting {
    thread_bound: PhantomData<Rc<()>>,
}

/// Enter an extraction; only the outermost one names what it commits.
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
