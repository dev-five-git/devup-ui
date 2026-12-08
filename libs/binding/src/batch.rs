//! Extract many sources at once, as extracting them one by one in their order
//! would, but on several threads.
//!
//! Worker threads take the sources in order and extract them at once, each
//! speculating on the class and file numbers extracting one by one would
//! hand out (see [`css::numbering_order`]). In its turn, once every source
//! before it has numbered, a source hands out the numbers it took if numbering
//! one by one takes them too, and otherwise extracts again, so every number
//! comes out as one by one. The calling thread, the only one that may run the
//! host's module resolver, answers the workers' resolver requests, then
//! commits the outputs to the stylesheet in source order. An extraction that
//! numbered out of order in its turn sends the whole batch back to extracting
//! one by one.

use std::cell::RefCell;
use std::collections::HashMap;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::rc::Rc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::mpsc::{Receiver, Sender, SyncSender, channel, sync_channel};
use std::sync::{Arc, Condvar, Mutex, MutexGuard, PoisonError};
use std::thread::{Builder, Scope};

use css::numbering_order::{InTurn, Snapshot, Speculation, Taken};
use extractor::{
    ExtractOption, ExtractOutput, ResolvedModule, extract, extract_with_modules,
    extract_without_source_map,
};

use crate::output::{CssOptions, Output, SourceMapMode};
use crate::resolver_state::{ResolverState, resolved_module};

/// Worker stacks: the build-time evaluator recurses deeply.
const STACK_SIZE: usize = 16 * 1024 * 1024;

/// Past this many workers the resolver on the calling thread is the bottleneck.
const MAX_DEFAULT_THREADS: usize = 8;

/// [`MAX_DEFAULT_THREADS`] as a requested count is compared.
const MAX_THREADS: f64 = 8.0;

/// Workers to use when the caller names none: the cores, at most eight.
#[must_use]
pub fn default_threads() -> usize {
    std::thread::available_parallelism()
        .map_or(1, std::num::NonZero::get)
        .min(MAX_DEFAULT_THREADS)
}

/// Workers for the count a caller asks for: a whole number from one up,
/// at most eight like the default; none, zero, a negative, a fraction or a
/// number that is not finite gets the default.
#[must_use]
pub fn batch_threads(requested: Option<f64>) -> usize {
    match requested {
        Some(threads) if threads >= 1.0 && threads.fract() == 0.0 => {
            threads.min(MAX_THREADS) as usize
        }
        _ => default_threads(),
    }
}

/// One source of a batch: its name, its code and the directory its CSS goes to.
pub struct BatchSource {
    pub filename: String,
    pub code: String,
    pub css_dir: String,
}

/// What every source of a batch is extracted with.
pub struct BatchOptions {
    /// The extraction options; each source's `css_dir` replaces theirs.
    pub option: ExtractOption,
    pub source_map: SourceMapMode,
    /// Import the main stylesheet from emitted file CSS.
    pub import_main_css_in_css: bool,
    /// Worker threads to extract on; below two, the batch extracts one by one.
    pub threads: usize,
}

/// What the host's module resolver answered.
#[derive(Clone)]
pub enum HostAnswer {
    /// The module the import resolves to.
    Module { path: String, code: String },
    /// The resolver's own failure, reported at the import.
    Failed(String),
    /// The import names no module the resolver knows.
    Unresolved,
    /// Calling the resolver failed; the extraction fails with this error.
    Transport(String),
}

/// Asks the host to resolve an import, on the thread that holds it.
pub type Ask = Rc<dyn Fn(&str, &str) -> HostAnswer>;

/// The outputs of a batch, in source order. Outputs keep no CSS: committing
/// the next source changes the sheet, and a batch serializes none.
pub struct Batch {
    pub outputs: Vec<Result<Output, String>>,
    /// Whether the outputs come from worker threads: not when the batch ran
    /// one by one from the start, or again after a source numbered out of turn.
    pub parallel: bool,
}

/// What a worker tells the calling thread.
enum Event {
    /// Resolve an import and send the answer back.
    Resolve {
        specifier: String,
        importer: String,
        reply: SyncSender<HostAnswer>,
    },
    /// A source is extracted, numbering only in its turn or not.
    Extracted {
        index: usize,
        result: Result<ExtractOutput, String>,
        in_order: bool,
    },
}

/// Ask the calling thread to resolve an import and wait for its answer.
fn ask_remote(events: &Sender<Event>, specifier: &str, importer: &str) -> HostAnswer {
    let (reply, answer) = sync_channel(1);
    let event = Event::Resolve {
        specifier: specifier.to_string(),
        importer: importer.to_string(),
        reply,
    };
    let dropped = || HostAnswer::Transport("module resolver request was dropped".to_string());
    events.send(event).map_or_else(
        |_| dropped(),
        |()| answer.recv().unwrap_or_else(|_| dropped()),
    )
}

/// The host's answers in this batch, by import and importer. The resolver
/// answers alike while the batch runs, so workers ask for each import once.
type Answers = Mutex<HashMap<(String, String), HostAnswer>>;

/// The host's answer for an import, asked of the calling thread only once.
fn ask_once(
    answers: &Answers,
    events: &Sender<Event>,
    specifier: &str,
    importer: &str,
) -> HostAnswer {
    let key = (specifier.to_string(), importer.to_string());
    let known = answers
        .lock()
        .unwrap_or_else(PoisonError::into_inner)
        .get(&key)
        .cloned();
    known.unwrap_or_else(|| {
        let answer = ask_remote(events, specifier, importer);
        // A transport failure is no answer
        if !matches!(answer, HostAnswer::Transport(_)) {
            answers
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .insert(key, answer.clone());
        }
        answer
    })
}

/// Resolve an import through `ask`, keeping the diagnostics a resolver failure
/// reports and the first transport failure, as a single extraction does.
fn resolve(
    (diagnostics, transport): (&RefCell<ResolverState>, &RefCell<Option<String>>),
    ask: &Ask,
    specifier: &str,
    importer: &str,
) -> Option<ResolvedModule> {
    let request = diagnostics.borrow().request(specifier, importer)?;
    let cause = match ask(specifier, importer) {
        HostAnswer::Module { path, code } => match resolved_module(path, code) {
            Ok(module) => {
                diagnostics.borrow_mut().cache(&module, &request);
                return Some(module);
            }
            Err(cause) => cause,
        },
        HostAnswer::Failed(cause) => cause,
        HostAnswer::Unresolved => return None,
        HostAnswer::Transport(error) => {
            transport.borrow_mut().get_or_insert(error);
            return None;
        }
    };
    diagnostics.borrow_mut().record(&request, &cause);
    None
}

/// Extract one source, its imports resolved through `ask` when given.
fn extract_source(
    source: &BatchSource,
    options: &BatchOptions,
    ask: Option<&Ask>,
) -> Result<ExtractOutput, String> {
    let option = ExtractOption {
        css_dir: source.css_dir.clone(),
        ..options.option.clone()
    };
    let (filename, code) = (source.filename.as_str(), source.code.as_str());
    let source_map = matches!(options.source_map, SourceMapMode::Generate);
    let Some(ask) = ask else {
        let extracted = if source_map {
            extract(filename, code, option)
        } else {
            extract_without_source_map(filename, code, option)
        };
        return extracted.map_err(|error| error.to_string());
    };
    let diagnostics = Rc::new(RefCell::new(ResolverState::new(filename, code)));
    let transport = Rc::new(RefCell::new(None));
    let resolver = {
        let (diagnostics, transport, ask) = (
            Rc::clone(&diagnostics),
            Rc::clone(&transport),
            Rc::clone(ask),
        );
        move |specifier: &str, importer: &str| {
            resolve((&diagnostics, &transport), &ask, specifier, importer)
        }
    };
    let extracted = extract_with_modules(filename, code, option, source_map, &resolver);
    if let Some(error) = transport.take() {
        return Err(error);
    }
    diagnostics.borrow().check()?;
    extracted.map_err(|error| error.to_string())
}

/// Whose turn it is to number: the first source that has not passed it on.
struct Turns {
    passed: Mutex<(usize, Vec<bool>)>,
    changed: Condvar,
}

impl Turns {
    fn new(sources: usize) -> Self {
        Self {
            passed: Mutex::new((0, vec![false; sources])),
            changed: Condvar::new(),
        }
    }

    fn lock(&self) -> MutexGuard<'_, (usize, Vec<bool>)> {
        self.passed.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Wait until every source before `index` passed its turn on.
    fn wait(&self, index: usize) {
        drop(
            self.changed
                .wait_while(self.lock(), |passed| passed.0 < index)
                .unwrap_or_else(PoisonError::into_inner),
        );
    }

    /// Pass the turn of `index` on.
    fn pass(&self, index: usize) {
        let mut passed = self.lock();
        passed.1[index] = true;
        while passed.1.get(passed.0) == Some(&true) {
            passed.0 += 1;
        }
        drop(passed);
        self.changed.notify_all();
    }
}

/// The turn of source `index`, passed on when dropped: by the end of its
/// extraction at the latest, so no later source waits for one that panicked.
struct Turn<'a> {
    turns: &'a Turns,
    index: usize,
}

impl Drop for Turn<'_> {
    fn drop(&mut self) {
        self.turns.pass(self.index);
    }
}

/// What every worker of a batch shares.
struct Shared<'a> {
    sources: &'a [BatchSource],
    options: &'a BatchOptions,
    /// The next source a worker takes.
    next: AtomicUsize,
    turns: Turns,
    answers: Arc<Answers>,
    /// Whether the calling thread resolves imports.
    resolves: bool,
}

/// Extract `source` speculating: its output and the numbers it took, or none
/// when it took one out of order.
fn speculate(
    source: &BatchSource,
    options: &BatchOptions,
    ask: Option<&Ask>,
) -> (Result<ExtractOutput, String>, Option<Taken>) {
    let speculation = Speculation::begin();
    let result = extract_source(source, options, ask);
    (result, speculation.end())
}

/// Extract `source` in its turn: its output and whether it numbered in order.
fn in_turn(
    source: &BatchSource,
    options: &BatchOptions,
    ask: Option<&Ask>,
) -> (Result<ExtractOutput, String>, bool) {
    let turn = InTurn::begin();
    let result = extract_source(source, options, ask);
    (result, turn.finish())
}

/// Extract sources on a worker, starting with the one whose turn `redo`
/// holds, then taking them in order until none are left.
///
/// Each source speculates, then, in its turn, hands out the numbers it took
/// when numbering one by one takes them too. Otherwise a fresh worker, whose
/// caches hold no number this one took, extracts it again in its turn and
/// goes on in its place.
fn work<'scope, 'env>(
    scope: &'scope Scope<'scope, 'env>,
    shared: &'env Shared<'env>,
    events: Sender<Event>,
    redo: Option<Turn<'env>>,
) {
    let ask = shared.resolves.then(|| {
        let (events, answers) = (events.clone(), Arc::clone(&shared.answers));
        Rc::new(move |specifier: &str, importer: &str| {
            ask_once(&answers, &events, specifier, importer)
        }) as Ask
    });
    if let Some(turn) = redo {
        let index = turn.index;
        let (result, in_order) = in_turn(&shared.sources[index], shared.options, ask.as_ref());
        drop(turn);
        // The calling thread receives until every worker is done
        let _ = events.send(Event::Extracted {
            index,
            result,
            in_order,
        });
    }
    loop {
        let index = shared.next.fetch_add(1, Ordering::Relaxed);
        let Some(source) = shared.sources.get(index) else {
            break;
        };
        let turn = Turn {
            turns: &shared.turns,
            index,
        };
        let (result, taken) = speculate(source, shared.options, ask.as_ref());
        shared.turns.wait(index);
        if !taken.is_some_and(|taken| taken.replay()) {
            spawn(scope, shared, events, Some(turn));
            return;
        }
        drop(turn);
        let _ = events.send(Event::Extracted {
            index,
            result,
            in_order: true,
        });
    }
}

/// Start a worker. One that cannot start leaves the source whose turn `redo`
/// holds unextracted.
fn spawn<'scope, 'env>(
    scope: &'scope Scope<'scope, 'env>,
    shared: &'env Shared<'env>,
    events: Sender<Event>,
    redo: Option<Turn<'env>>,
) {
    let _ = Builder::new()
        .stack_size(STACK_SIZE)
        .spawn_scoped(scope, move || {
            // A worker that panicked leaves its source unextracted
            let _ = catch_unwind(AssertUnwindSafe(|| work(scope, shared, events, redo)));
        });
}

/// Answer the workers' requests until every worker is done, returning what
/// they extracted in source order and whether all of it numbered in turn.
fn serve(
    events: &Receiver<Event>,
    ask: Option<&Ask>,
    sources: usize,
) -> (Vec<Option<Result<ExtractOutput, String>>>, bool) {
    let mut extracted: Vec<Option<Result<ExtractOutput, String>>> =
        (0..sources).map(|_| None).collect();
    let mut in_order = true;
    for event in events {
        match event {
            Event::Resolve {
                specifier,
                importer,
                reply,
            } => {
                let answer = ask.map_or(HostAnswer::Unresolved, |ask| ask(&specifier, &importer));
                // A worker waits for every answer it asks for
                let _ = reply.send(answer);
            }
            Event::Extracted {
                index,
                result,
                in_order: ordered,
            } => {
                extracted[index] = Some(result);
                in_order &= ordered;
            }
        }
    }
    (extracted, in_order)
}

/// Every source extracted on worker threads, or `None` when one numbered out
/// of order or no worker extracted it.
fn extract_parallel(
    sources: &[BatchSource],
    options: &BatchOptions,
    ask: Option<&Ask>,
) -> Option<Vec<Result<ExtractOutput, String>>> {
    let shared = Shared {
        sources,
        options,
        next: AtomicUsize::new(0),
        turns: Turns::new(sources.len()),
        answers: Arc::default(),
        resolves: ask.is_some(),
    };
    let (extracted, in_order) = std::thread::scope(|scope| {
        // Dropped here should serving unwind, so no worker waits for an answer
        let (sender, events) = channel();
        for _ in 0..options.threads.min(sources.len()) {
            spawn(scope, &shared, sender.clone(), None);
        }
        drop(sender);
        serve(&events, ask, sources.len())
    });
    in_order
        .then(|| extracted.into_iter().collect::<Option<Vec<_>>>())
        .flatten()
}

/// Commit an extracted source to the stylesheet, keeping no CSS.
fn commit(
    source: &BatchSource,
    extracted: Result<ExtractOutput, String>,
    css: CssOptions,
) -> Result<Output, String> {
    extracted.map(|output| Output {
        css: None,
        ..Output::new(output, source.filename.clone(), css)
    })
}

/// Extract the sources one after another on this thread, committing each
/// before extracting the next: committing a source can name classes too.
fn extract_sequential(
    sources: &[BatchSource],
    options: &BatchOptions,
    ask: Option<&Ask>,
    css: CssOptions,
) -> Vec<Result<Output, String>> {
    sources
        .iter()
        .map(|source| commit(source, extract_source(source, options, ask), css))
        .collect()
}

/// What the workers extracted and that they did, or when they could not, the
/// numbering they changed put back as `snapshot` holds it and every source
/// extracted one by one.
fn or_one_by_one<T>(
    parallel: Option<Vec<T>>,
    snapshot: Snapshot,
    one_by_one: impl FnOnce() -> Vec<T>,
) -> (Vec<T>, bool) {
    parallel.map_or_else(
        || {
            snapshot.restore();
            (one_by_one(), false)
        },
        |parallel| (parallel, true),
    )
}

/// Extract `sources` as extracting them one by one in their order would,
/// resolving imports through `ask` on this thread.
pub fn extract_batch(sources: &[BatchSource], options: &BatchOptions, ask: Option<&Ask>) -> Batch {
    let css = CssOptions {
        single_css: options.option.single_css,
        import_main_css: options.import_main_css_in_css,
    };
    // Hoisted atoms are named from a plan the first extraction freezes
    if options.threads < 2 || css::atom_hoist::atom_hoist_threshold().is_some() {
        return Batch {
            outputs: extract_sequential(sources, options, ask, css),
            parallel: false,
        };
    }
    let snapshot = Snapshot::take();
    // Each worker named what committing its source names in its turn, so the
    // sources are committed in order once all are extracted
    let parallel = extract_parallel(sources, options, ask).map(|extracted| {
        sources
            .iter()
            .zip(extracted)
            .map(|(source, extracted)| commit(source, extracted, css))
            .collect()
    });
    let (outputs, parallel) = or_one_by_one(parallel, snapshot, || {
        extract_sequential(sources, options, ask, css)
    });
    Batch { outputs, parallel }
}

#[cfg(test)]
mod tests;
