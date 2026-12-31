use rustc_hash::FxHashMap;
use serde::de::{MapAccess, Visitor};
use serde::{Deserialize, Deserializer};
use std::sync::Arc;

/// File numbers: file key <-> number, probed for every file-scoped class name.
///
/// Hashed with `FxHash` on both sides; exports sort it, so only lookup cost changes.
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct FileMap {
    nums: FxHashMap<Arc<str>, usize>,
    names: FxHashMap<usize, Arc<str>>,
}

impl FileMap {
    #[must_use]
    pub fn num(&self, filename: &str) -> Option<usize> {
        self.nums.get(filename).copied()
    }

    #[must_use]
    pub fn filename(&self, num: usize) -> Option<&str> {
        self.names.get(&num).map(AsRef::as_ref)
    }

    #[must_use]
    pub fn len(&self) -> usize {
        self.nums.len()
    }

    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.nums.is_empty()
    }

    /// Every file with its number, in no order
    pub fn iter(&self) -> impl Iterator<Item = (&str, usize)> {
        self.nums.iter().map(|(filename, num)| (&**filename, *num))
    }

    /// Pair `filename` and `num`, ending the pairs either was in
    pub fn insert(&mut self, filename: &str, num: usize) {
        let filename: Arc<str> = filename.into();
        if let Some(old) = self.nums.insert(Arc::clone(&filename), num) {
            self.names.remove(&old);
        }
        if let Some(old) = self.names.insert(num, filename) {
            self.nums.remove(&old);
        }
    }
}

impl FromIterator<(String, usize)> for FileMap {
    fn from_iter<I: IntoIterator<Item = (String, usize)>>(pairs: I) -> Self {
        let mut map = Self::default();
        for (filename, num) in pairs {
            map.insert(&filename, num);
        }
        map
    }
}

/// Pairs are inserted in the order the host gives them, and none is reserved for a
/// length it only claims.
impl<'de> Deserialize<'de> for FileMap {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        deserializer.deserialize_map(FileMapVisitor)
    }
}

struct FileMapVisitor;

impl<'de> Visitor<'de> for FileMapVisitor {
    type Value = FileMap;

    fn expecting(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("a map")
    }

    fn visit_map<A: MapAccess<'de>>(self, mut entries: A) -> Result<FileMap, A::Error> {
        let mut map = FileMap::default();
        while let Some((filename, num)) = entries.next_entry::<String, usize>()? {
            map.insert(&filename, num);
        }
        Ok(map)
    }
}

/// Real filename -> bucket-root filename, probed per class name under atom hoisting.
pub type CanonicalMap = FxHashMap<String, String>;

#[cfg(target_arch = "wasm32")]
use std::cell::RefCell;

#[cfg(not(target_arch = "wasm32"))]
use std::sync::Mutex;

#[cfg(not(target_arch = "wasm32"))]
use std::sync::LazyLock;

#[cfg(target_arch = "wasm32")]
thread_local! {
    static GLOBAL_FILE_MAP: RefCell<FileMap> = RefCell::new(FileMap::default());
}

#[cfg(not(target_arch = "wasm32"))]
static GLOBAL_FILE_MAP: LazyLock<Mutex<FileMap>> = LazyLock::new(|| Mutex::new(FileMap::default()));

#[inline]
pub fn with_file_map<F, R>(f: F) -> R
where
    F: FnOnce(&FileMap) -> R,
{
    #[cfg(target_arch = "wasm32")]
    #[cfg(not(tarpaulin_include))]
    {
        GLOBAL_FILE_MAP.with(|map| f(&map.borrow()))
    }
    #[cfg(not(target_arch = "wasm32"))]
    {
        let guard = GLOBAL_FILE_MAP
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        f(&guard)
    }
}

#[inline]
pub(crate) fn with_file_map_mut<F, R>(f: F) -> R
where
    F: FnOnce(&mut FileMap) -> R,
{
    #[cfg(target_arch = "wasm32")]
    #[cfg(not(tarpaulin_include))]
    {
        GLOBAL_FILE_MAP.with(|map| f(&mut map.borrow_mut()))
    }
    #[cfg(not(target_arch = "wasm32"))]
    {
        let mut guard = GLOBAL_FILE_MAP
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        f(&mut guard)
    }
}

/// for test
pub fn reset_file_map() {
    set_file_map(FileMap::default());
}

pub fn set_file_map(new_map: FileMap) {
    with_file_map_mut(|map| *map = new_map);
}

pub fn get_file_map() -> FileMap {
    with_file_map(Clone::clone)
}

#[inline]
#[must_use]
pub fn get_file_num_by_filename(filename: &str) -> usize {
    // Hot path: a file is inserted once but read on every one of its many styles,
    // so the overwhelmingly common case is a repeat lookup of an already-registered
    // file. Probe under the shared read guard first (no exclusive lock / no
    // RefCell::borrow_mut contention); only fall back to the write guard on a
    // genuine miss.
    if let Some(file_num) = with_file_map(|map| map.num(filename)) {
        crate::numbering_order::observe();
        return file_num;
    }
    crate::numbering_order::before_numbering();
    with_file_map_mut(|map| {
        // Re-check under the write lock in case another registration slipped in
        // during the brief unlocked window between the two guards.
        if let Some(file_num) = map.num(filename) {
            file_num
        } else {
            let file_num = map.len();
            map.insert(filename, file_num);
            crate::slot_reservation::record_insert();
            file_num
        }
    })
}

/// Give every file in `files` a number now, in path order.
///
/// Numbers files already hold are kept, and a file collapsed into a bucket is numbered as the bucket. The numbers files get then depend on the paths alone,
/// not on which file a worker reaches first; files that appear later (in
/// development) are numbered after the existing ones.
pub fn seed_file_numbers(files: &[String]) {
    let _reservation = crate::slot_reservation::FileSeedGuard::default();
    let mut sorted: Vec<String> = files.iter().map(|file| canonical(file)).collect();
    sorted.sort_unstable();
    sorted.dedup();
    for file in sorted {
        let _ = get_file_num_by_filename(&file);
    }
}
#[must_use]
pub fn get_filename_by_file_num(file_num: usize) -> String {
    with_file_map(|map| map.filename(file_num).unwrap_or_default().to_string())
}

// CANONICAL_MAP: real filename -> bucket-root filename. Populated by a build-time
// pre-pass (single-importer collapse). When empty, `canonical()` is the identity
// so existing behavior (and all snapshots) is unchanged — the dedup is opt-in.
#[cfg(target_arch = "wasm32")]
thread_local! {
    static GLOBAL_CANONICAL_MAP: RefCell<CanonicalMap> =
        RefCell::new(CanonicalMap::default());
}

#[cfg(not(target_arch = "wasm32"))]
static GLOBAL_CANONICAL_MAP: LazyLock<Mutex<CanonicalMap>> =
    LazyLock::new(|| Mutex::new(CanonicalMap::default()));

#[inline]
pub fn with_canonical_map<F, R>(f: F) -> R
where
    F: FnOnce(&CanonicalMap) -> R,
{
    #[cfg(target_arch = "wasm32")]
    #[cfg(not(tarpaulin_include))]
    {
        GLOBAL_CANONICAL_MAP.with(|map| f(&map.borrow()))
    }
    #[cfg(not(target_arch = "wasm32"))]
    {
        let guard = GLOBAL_CANONICAL_MAP
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        f(&guard)
    }
}

#[inline]
pub(crate) fn with_canonical_map_mut<F, R>(f: F) -> R
where
    F: FnOnce(&mut CanonicalMap) -> R,
{
    #[cfg(target_arch = "wasm32")]
    #[cfg(not(tarpaulin_include))]
    {
        GLOBAL_CANONICAL_MAP.with(|map| f(&mut map.borrow_mut()))
    }
    #[cfg(not(target_arch = "wasm32"))]
    {
        let mut guard = GLOBAL_CANONICAL_MAP
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        f(&mut guard)
    }
}

/// for test
pub fn reset_canonical_map() {
    with_canonical_map_mut(CanonicalMap::clear);
}

pub fn set_canonical_map(new_map: CanonicalMap) {
    with_canonical_map_mut(|map| *map = new_map);
}

#[must_use]
pub fn get_canonical_map() -> CanonicalMap {
    with_canonical_map(Clone::clone)
}

/// Forget the bucket `filename` collapses into, returning that bucket and
/// whether it is the file's own one with no other file collapsed into it.
#[must_use]
pub fn remove_bucket_membership(filename: &str) -> (String, bool) {
    with_canonical_map_mut(|map| {
        let bucket = map.remove(filename).unwrap_or_else(|| filename.to_string());
        let alone = bucket == filename && !map.values().any(|root| root == filename);
        (bucket, alone)
    })
}

/// Resolve a filename to its bucket-root via `CANONICAL_MAP`, or identity when absent.
#[must_use]
pub fn canonical(filename: &str) -> String {
    with_canonical_map(|map| {
        map.get(filename)
            .map_or_else(|| filename.to_string(), Clone::clone)
    })
}

/// Sentinel `CANONICAL_MAP` value marking a file for global emission.
///
/// Such a file's styles are hoisted into the global `devup-ui.css` (shared chunk)
/// with single-css naming, so styles shared across many routes ship once. Set by
/// the route-reachability pre-pass.
pub const GLOBAL_BUCKET: &str = "@global";

/// Whether a file is marked for global (shared-chunk) emission.
#[must_use]
pub fn is_global(filename: &str) -> bool {
    with_canonical_map(|map| map.get(filename).map(String::as_str) == Some(GLOBAL_BUCKET))
}

#[cfg(test)]
mod tests {
    use serial_test::serial;

    use super::*;

    #[test]
    #[serial]
    fn test_seed_file_numbers_numbers_buckets_not_their_members() {
        reset_file_map();
        set_canonical_map(std::iter::once(("x.tsx".to_string(), "a.tsx".to_string())).collect());
        seed_file_numbers(&[
            "x.tsx".to_string(),
            "b.tsx".to_string(),
            "a.tsx".to_string(),
        ]);
        assert_eq!(get_file_num_by_filename("a.tsx"), 0);
        assert_eq!(get_file_num_by_filename("b.tsx"), 1);
        assert_eq!(get_file_map().len(), 2);
        reset_canonical_map();
        reset_file_map();
    }

    #[test]
    #[serial]
    fn test_seed_file_numbers_is_independent_of_order() {
        reset_file_map();
        seed_file_numbers(&[
            "b.tsx".to_string(),
            "a.tsx".to_string(),
            "b.tsx".to_string(),
        ]);
        assert_eq!(get_file_num_by_filename("a.tsx"), 0);
        assert_eq!(get_file_num_by_filename("b.tsx"), 1);
        seed_file_numbers(&[
            "c.tsx".to_string(),
            "0.tsx".to_string(),
            "a.tsx".to_string(),
        ]);
        assert_eq!(get_file_num_by_filename("a.tsx"), 0);
        assert_eq!(get_file_num_by_filename("0.tsx"), 2);
        assert_eq!(get_file_num_by_filename("c.tsx"), 3);
        reset_file_map();
    }
    #[test]
    #[serial]
    fn test_set_and_get_file_map() {
        let _state = crate::test_state::TestStateGuard::new();
        let mut test_map = FileMap::default();
        test_map.insert("test-key", 42);
        set_file_map(test_map.clone());
        let got = get_file_map();
        assert_eq!(got.num("test-key"), Some(42));
        assert_eq!(got.filename(42), Some("test-key"));
        assert_eq!(get_file_num_by_filename("test-key"), 42);
        assert_eq!(get_filename_by_file_num(42), "test-key");
    }

    #[test]
    fn test_file_map_pairs_are_unique() {
        let mut map = FileMap::default();
        for (filename, num) in [("a", 0), ("a", 0), ("b", 1)] {
            map.insert(filename, num);
        }
        assert_eq!(
            (map.len(), map.num("a"), map.filename(0)),
            (2, Some(0), Some("a"))
        );
        // A new number for `a` frees 0, and `b` loses 1 to it
        map.insert("a", 1);
        assert_eq!(map.iter().collect::<Vec<_>>(), [("a", 1)]);
        assert_eq!((map.filename(0), map.filename(1)), (None, Some("a")));
    }

    #[test]
    #[serial]
    fn test_reset_file_map() {
        let _state = crate::test_state::TestStateGuard::new();
        let mut test_map = FileMap::default();
        test_map.insert("reset-key", 1);
        set_file_map(test_map);
        reset_file_map();
        let got = get_file_map();
        assert!(got.is_empty());
    }

    #[test]
    #[serial]
    fn test_canonical_identity_when_empty() {
        let _state = crate::test_state::TestStateGuard::new();
        reset_canonical_map();
        assert_eq!(canonical("a.tsx"), "a.tsx");
    }

    #[test]
    #[serial]
    fn test_canonical_mapped_and_unmapped() {
        let _state = crate::test_state::TestStateGuard::new();
        let mut m = CanonicalMap::default();
        m.insert("child.tsx".to_string(), "parent.tsx".to_string());
        set_canonical_map(m);
        // mapped -> bucket root
        assert_eq!(canonical("child.tsx"), "parent.tsx");
        // unmapped -> identity
        assert_eq!(canonical("other.tsx"), "other.tsx");
        reset_canonical_map();
    }

    #[test]
    #[serial]
    fn test_canonical_map_roundtrip() {
        let _state = crate::test_state::TestStateGuard::new();
        let mut m = CanonicalMap::default();
        m.insert("a".to_string(), "b".to_string());
        set_canonical_map(m.clone());
        assert_eq!(get_canonical_map(), m);
        reset_canonical_map();
        assert!(get_canonical_map().is_empty());
    }

    /// Drives the double-checked-locking re-check inside `get_file_num_by_filename`.
    ///
    /// Every thread meets at a barrier before racing for the SAME unregistered
    /// filename, so exactly one wins the write guard and the losers observe the
    /// entry that appeared between their read probe and their own write guard -
    /// the re-check arm. Whichever way each thread got there, they must all agree
    /// on the number, which is what the assertion below pins down.
    // The handles must all be spawned before any is joined, otherwise the
    // threads run one at a time and never contend - so the `collect` clippy
    // flags as needless is exactly what makes this test do its job.
    #[allow(clippy::needless_collect)]
    #[test]
    #[serial]
    fn test_get_file_num_by_filename_is_consistent_under_contention() {
        use std::sync::Arc;
        use std::sync::Barrier;

        const THREADS: usize = 8;
        const FILES: usize = 200;
        let _state = crate::test_state::TestStateGuard::new();

        reset_file_map();

        let barrier = Arc::new(Barrier::new(THREADS));
        let handles: Vec<_> = (0..THREADS)
            .map(|_| {
                let barrier = Arc::clone(&barrier);
                std::thread::spawn(move || {
                    (0..FILES)
                        .map(|i| {
                            barrier.wait();
                            get_file_num_by_filename(&format!("contended-{i}.tsx"))
                        })
                        .collect::<Vec<_>>()
                })
            })
            .collect();

        let mut expected: Option<Vec<usize>> = None;
        for handle in handles {
            let Ok(observed) = handle.join() else {
                panic!("worker thread panicked")
            };
            match &expected {
                Some(first) => assert_eq!(&observed, first),
                None => expected = Some(observed),
            }
        }
        assert_eq!(get_file_map().len(), FILES);

        reset_file_map();
    }

    #[test]
    #[serial]
    fn test_is_global() {
        reset_canonical_map();
        assert!(!is_global("shared.tsx"));
        let mut m = CanonicalMap::default();
        m.insert("shared.tsx".to_string(), GLOBAL_BUCKET.to_string());
        m.insert("child.tsx".to_string(), "parent.tsx".to_string());
        set_canonical_map(m);
        assert!(is_global("shared.tsx")); // sentinel => global
        assert!(!is_global("child.tsx")); // normal collapse => not global
        assert!(!is_global("absent.tsx")); // absent => not global
        reset_canonical_map();
    }
}
