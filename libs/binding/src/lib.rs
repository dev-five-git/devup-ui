//! Host-neutral binding orchestration; JavaScript values belong to the host adapter.

pub mod alloc_router;
mod batch;
mod css_cache;
mod lazy_css;
mod native_theme;
mod output;
mod reservation;
mod resolver_state;
pub mod session;

pub use batch::{
    Ask, Batch, BatchOptions, BatchSource, HostAnswer, batch_threads, default_threads,
    extract_batch,
};
pub use css::debug::{is_debug, set_debug};
pub use css::license_banner::{is_license_banner, set_license_banner};
pub use css::slot_reservation::unreserved_slot_count as get_unreserved_class_slot_count;
pub use css::style_resolution::set_style_resolution_option as set_stylex_style_resolution;
pub use css::{get_prefix, set_custom_shorthands as register_shorthands_internal, set_prefix};
pub use css_cache::{SheetCell, SheetGuard};
pub use extractor::{has_devup_ui, has_devup_ui_with};
pub use lazy_css::LazyCss;
pub use native_theme::native_theme;
pub use output::{
    CssOptions, ExtractionMode, Output, SourceMapMode, code_extract, code_extract_native,
};
pub use reservation::{
    ReservationInput, reserve_class_slots_internal, reserve_class_slots_selecting,
};
pub use resolver_state::{ResolverRequest, ResolverState, check_resolved_path, resolved_module};
pub use session::{
    PerSession, create_session, drop_session, live_session, select_session, with_session,
};

use css::class_map::{set_class_map, with_class_map};
use css::file_map::{set_canonical_map, set_file_map, with_canonical_map, with_file_map};
use css_cache::{cached_css, invalidate_css};
use sheet::StyleSheet;
use std::collections::{BTreeMap, HashMap, HashSet};
use std::sync::LazyLock;

/// The single stylesheet shared by extraction, reservation and host test seams.
/// Every mutable borrow of it forgets the serializations of the sheet before.
pub static GLOBAL_STYLE_SHEET: LazyLock<SheetCell> = LazyLock::new(SheetCell::default);

/// Borrow the live stylesheet, recovering its contents after an unwind.
pub fn with_style_sheet<F, R>(f: F) -> R
where
    F: FnOnce(&StyleSheet) -> R,
{
    let guard = GLOBAL_STYLE_SHEET
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    f(&guard)
}

/// Mutably borrow the live stylesheet, recovering its contents after an unwind.
pub fn with_style_sheet_mut<F, R>(f: F) -> R
where
    F: FnOnce(&mut StyleSheet) -> R,
{
    let mut guard = GLOBAL_STYLE_SHEET
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    f(&mut guard)
}

/// Mutably borrow the live stylesheet for a change that settles the unread CSS
/// and forgets the serializations itself, and only when it changed the sheet.
fn with_style_sheet_untracked<F, R>(f: F) -> R
where
    F: FnOnce(&mut StyleSheet) -> R,
{
    let mut guard = GLOBAL_STYLE_SHEET
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    f(guard.untracked())
}

/// Hoist atoms shared by `threshold` routes, or stop hoisting with `None`.
pub fn set_atom_hoist(threshold: Option<usize>) {
    change_setting(|| css::atom_hoist::set_atom_hoist(threshold));
}

/// Restore the routes each file reaches, which plan atom hoisting.
pub fn import_file_routes_internal(map: HashMap<String, HashSet<u32>>) {
    change_setting(|| css::file_routes::set_file_routes(map));
}

/// Change a setting that serializations read: the unread CSS of the latest
/// transform is serialized before, and every serialization forgotten after.
fn change_setting(change: impl FnOnce()) {
    lazy_css::settle_live();
    change();
    invalidate_css();
}

/// The text of an error the internal exports return
fn error_text(error: impl std::fmt::Display) -> String {
    error.to_string()
}

/// Restore the sheet and its frozen atom plan together.
pub fn import_sheet_internal(sheet: StyleSheet) {
    change_setting(|| css::atom_hoist::restore_atom_plan(sheet.atom_plan.clone()));
    with_style_sheet_mut(|global_sheet| *global_sheet = sheet);
}

/// Export the deterministic sheet snapshot without changing live storage.
pub fn export_sheet_internal() -> Result<String, String> {
    with_style_sheet(|sheet| serde_json::to_string(&sheet.export_snapshot())).map_err(error_text)
}

/// Restore class allocations decoded by a host adapter.
pub fn import_class_map_internal(map: css::class_map::ClassMap) {
    set_class_map(map);
}

/// Export class allocations in file and class-key order.
pub fn export_class_map_internal() -> Result<String, String> {
    with_class_map(|map| {
        let sorted: BTreeMap<&String, BTreeMap<&String, &usize>> = map
            .iter()
            .map(|(file, classes)| (file, classes.iter().collect()))
            .collect();
        serde_json::to_string(&sorted)
    })
    .map_err(error_text)
}

/// Restore file numbers decoded by a host adapter.
pub fn import_file_map_internal(map: css::file_map::FileMap) {
    set_file_map(map);
}

/// Export file numbers in path order.
pub fn export_file_map_internal() -> Result<String, String> {
    with_file_map(|map| {
        let sorted: BTreeMap<&String, &usize> = map.iter().collect();
        serde_json::to_string(&sorted)
    })
    .map_err(error_text)
}

/// Restore canonical bucket identities decoded by a host adapter.
pub fn import_canonical_map_internal(map: css::file_map::CanonicalMap) {
    change_setting(|| set_canonical_map(map));
}

/// Export canonical bucket identities in path order.
pub fn export_canonical_map_internal() -> Result<String, String> {
    with_canonical_map(|map| {
        let sorted: BTreeMap<&String, &String> = map.iter().collect();
        serde_json::to_string(&sorted)
    })
    .map_err(error_text)
}

/// Seed deterministic file numbers without replacing existing assignments.
pub fn seed_file_map(files: &[String]) {
    css::file_map::seed_file_numbers(files);
}

/// Forget a deleted source file: its global CSS, its own bucket with the class
/// names handed out in it, and the bucket it collapsed into.
///
/// File numbers stay, as they are handed out by count and a freed one would be
/// handed out twice. Returns whether the sheet changed.
pub fn remove_file_internal(filename: &str) -> bool {
    let (bucket, alone) = css::file_map::remove_bucket_membership(filename);
    if alone {
        css::class_map::remove_class_scope(&bucket);
    }
    with_style_sheet_mut(|sheet| sheet.rm_file(filename, &bucket, alone))
}

/// Clear production build state, retaining theme registries, shorthands and debug.
/// The host adapter separately clears its resolver handle.
pub fn reset_build_state_internal() {
    change_setting(|| {
        css::slot_reservation::reset();
        css::class_map::reset_class_map();
        css::file_map::reset_file_map();
        css::file_map::reset_canonical_map();
        css::file_routes::set_file_routes(HashMap::new());
        css::atom_hoist::set_atom_hoist(None);
        css::atom_hoist::restore_atom_plan(None);
        css::set_prefix(None);
    });
    with_style_sheet_mut(|sheet| *sheet = StyleSheet::default());
}

/// Clear test state at a quiescent boundary, clearing the host resolver before registries.
///
/// Every engine session but 0 goes, and session 0 starts clean.
pub fn reset_state_internal(clear_resolver: impl FnOnce()) {
    session::reset_sessions();
    with_style_sheet_mut(|sheet| *sheet = StyleSheet::default());
    clear_resolver();
    css::test_state::reset_state_for_testing();
    extractor::test_state::reset_caches_for_testing();
    invalidate_css();
}

/// Register a decoded theme in the live stylesheet.
pub fn register_theme_internal(theme: sheet::theme::Theme) {
    with_style_sheet_mut(|sheet| sheet.set_theme(theme));
}

/// Return the theme used without an explicit variant selector.
pub fn get_default_theme() -> Option<String> {
    with_style_sheet(|sheet| sheet.theme.get_default_theme())
}

/// Materialize CSS for a numbered file or the global sheet.
pub fn get_css(file_num: Option<usize>, import_main_css: bool) -> String {
    with_style_sheet(|sheet| {
        if let Some(file_num) = file_num {
            with_file_map(|map| {
                cached_css(
                    sheet,
                    map.get_by_right(&file_num).map(String::as_str),
                    import_main_css,
                )
            })
        } else {
            cached_css(sheet, None, import_main_css)
        }
    })
}

/// Generate declarations with color, typography, length, shadow and theme interface names.
pub fn get_theme_interface(package_name: &str, names: [&str; 5]) -> String {
    let [color, typography, length, shadows, theme] = names;
    with_style_sheet(|sheet| {
        sheet.create_interface(package_name, color, typography, length, shadows, theme)
    })
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;

    #[test]
    fn error_text_is_the_error_message() {
        let error = serde_json::from_str::<u8>("x").unwrap_err();
        assert_eq!(error_text(&error), error.to_string());
    }
}
