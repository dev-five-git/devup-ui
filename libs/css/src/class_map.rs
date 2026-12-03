use rustc_hash::FxHashMap;

/// Class numbers handed out per file bucket: file key -> class key -> number.
///
/// Hashed with `FxHash`: the keys are short strings probed for every generated
/// class name, and nothing iterates the map in an order that reaches output
/// (exports sort it), so the faster hasher only changes lookup cost.
pub type ClassMap = FxHashMap<String, FxHashMap<String, usize>>;

#[cfg(target_arch = "wasm32")]
use std::cell::RefCell;

#[cfg(not(target_arch = "wasm32"))]
use std::sync::Mutex;

#[cfg(not(target_arch = "wasm32"))]
use std::sync::LazyLock;

#[cfg(target_arch = "wasm32")]
thread_local! {
    static GLOBAL_CLASS_MAP: RefCell<ClassMap> = RefCell::new(ClassMap::default());
}

#[cfg(not(target_arch = "wasm32"))]
static GLOBAL_CLASS_MAP: LazyLock<Mutex<ClassMap>> =
    LazyLock::new(|| Mutex::new(ClassMap::default()));

#[inline]
pub fn with_class_map<F, R>(f: F) -> R
where
    F: FnOnce(&ClassMap) -> R,
{
    #[cfg(target_arch = "wasm32")]
    #[cfg(not(tarpaulin_include))]
    {
        GLOBAL_CLASS_MAP.with(|map| f(&map.borrow()))
    }
    #[cfg(not(target_arch = "wasm32"))]
    {
        let guard = GLOBAL_CLASS_MAP
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        f(&guard)
    }
}

#[inline]
pub fn with_class_map_mut<F, R>(f: F) -> R
where
    F: FnOnce(&mut ClassMap) -> R,
{
    #[cfg(target_arch = "wasm32")]
    #[cfg(not(tarpaulin_include))]
    {
        GLOBAL_CLASS_MAP.with(|map| f(&mut map.borrow_mut()))
    }
    #[cfg(not(target_arch = "wasm32"))]
    {
        let mut guard = GLOBAL_CLASS_MAP
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        f(&mut guard)
    }
}

/// for test
pub fn reset_class_map() {
    with_class_map_mut(ClassMap::clear);
}

pub fn set_class_map(new_map: ClassMap) {
    with_class_map_mut(|map| *map = new_map);
}

pub fn get_class_map() -> ClassMap {
    with_class_map(Clone::clone)
}

/// Forget the class names handed out in one bucket.
pub fn remove_class_scope(scope: &str) {
    with_class_map_mut(|map| map.remove(scope));
}

#[cfg(test)]
mod tests {
    use serial_test::serial;

    use super::*;

    #[test]
    #[serial]
    fn test_set_and_get_class_map() {
        let _state = crate::test_state::TestStateGuard::new();
        let mut test_map = ClassMap::default();
        test_map.insert(String::new(), FxHashMap::default());
        set_class_map(test_map.clone());
        let got = get_class_map();
        assert_eq!(got.get(""), Some(&FxHashMap::default()));
    }

    #[test]
    #[serial]
    fn test_reset_class_map() {
        let _state = crate::test_state::TestStateGuard::new();
        let mut test_map = ClassMap::default();
        test_map.insert(String::new(), FxHashMap::default());
        set_class_map(test_map);
        reset_class_map();
        let got = get_class_map();
        assert!(got.is_empty());
    }
}
