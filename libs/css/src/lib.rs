pub mod at_rule;
#[cfg(test)]
mod atom_counter_tests;
pub mod atom_hoist;
pub mod atom_name;
pub mod class_map;
mod constant;
pub mod debug;
pub mod engine_state;
pub mod file_map;
pub mod file_routes;
pub mod is_special_property;
pub mod license_banner;
mod num_to_nm_base;
pub mod numbering_order;
pub mod optimize_multi_css_value;
pub mod optimize_value;
mod property_names;
pub mod property_order;
pub mod quoted;
pub mod relational_selector;
pub mod rm_css_comment;
pub mod selector_params;
mod selector_separator;
pub mod shorthand;
pub mod slot_reservation;
pub mod style_resolution;
pub mod style_selector;
pub mod tailwind_definitions;
#[doc(hidden)]
pub mod test_state;
pub mod theme_tokens;
pub mod utils;

use std::borrow::Cow;
use std::collections::BTreeMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{LazyLock, RwLock};

use crate::constant::{FUNCTIONAL_PSEUDOS, GLOBAL_ENUM_STYLE_PROPERTY, GLOBAL_STYLE_PROPERTY};
use crate::debug::is_debug;
use crate::file_map::get_file_num_by_filename;
use crate::num_to_nm_base::num_to_nm_base;
use crate::optimize_value::optimize_value;
use crate::style_selector::StyleSelector;
use crate::utils::to_kebab_case;

#[cfg(target_arch = "wasm32")]
mod prefix_state {
    use std::cell::RefCell;
    thread_local! {
        static GLOBAL_PREFIX: RefCell<Option<String>> = const { RefCell::new(None) };
    }
    pub fn set_prefix(prefix: Option<String>) {
        GLOBAL_PREFIX.with(|p| *p.borrow_mut() = prefix);
    }
    pub fn get_prefix() -> Option<String> {
        GLOBAL_PREFIX.with(|p| p.borrow().clone())
    }
    /// Run `f` with the current prefix as `&str` (empty when unset) without cloning.
    #[cfg(not(tarpaulin_include))]
    pub(crate) fn with_prefix<R>(f: impl FnOnce(&str) -> R) -> R {
        GLOBAL_PREFIX.with(|p| f(p.borrow().as_deref().unwrap_or_default()))
    }
}

#[cfg(not(target_arch = "wasm32"))]
mod prefix_state {
    use std::sync::{Arc, LazyLock, Mutex};
    static GLOBAL_PREFIX: LazyLock<Mutex<Option<Arc<str>>>> = LazyLock::new(|| Mutex::new(None));
    fn current() -> Option<Arc<str>> {
        GLOBAL_PREFIX
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .clone()
    }
    pub fn set_prefix(prefix: Option<String>) {
        *GLOBAL_PREFIX
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner) = prefix.map(Arc::from);
    }
    pub fn get_prefix() -> Option<String> {
        current().as_deref().map(str::to_string)
    }
    /// Run `f` with the current prefix as `&str` (empty when unset) without cloning it.
    ///
    /// The lock is released before `f` runs: `f` names classes, which can wait
    /// for an earlier file's turn, and that file names classes with the prefix too.
    pub(crate) fn with_prefix<R>(f: impl FnOnce(&str) -> R) -> R {
        let prefix = current();
        f(prefix.as_deref().unwrap_or_default())
    }
}

use prefix_state::with_prefix;
pub use prefix_state::{get_prefix, set_prefix};

/// Expand nesting tokens without copying or modifying quoted/escaped text.
fn write_ampersand_expansion(out: &mut String, value: &str, class_name: &str) {
    for (i, seg) in quoted::split_unquoted(value, b'&').enumerate() {
        if i > 0 {
            out.push('.');
            out.push_str(class_name);
        }
        out.push_str(seg);
    }
}

/// Write the merged selector directly into `out`.
///
/// Avoids the throwaway `String` that [`merge_selector`] returns: the common
/// no-selector path pushes `".<class_name>"` in place, while the `&`-replacement
/// cases expand `&` into `out` in place via [`write_ampersand_expansion`].
pub fn write_merge_selector(out: &mut String, class_name: &str, selector: Option<&StyleSelector>) {
    if let Some(selector) = selector {
        match selector {
            StyleSelector::Selector(value) => {
                write_ampersand_expansion(out, value, class_name);
            }
            StyleSelector::At { selector: s, .. } => {
                if let Some(s) = s {
                    write_ampersand_expansion(out, s, class_name);
                } else {
                    out.push('.');
                    out.push_str(class_name);
                }
            }
            StyleSelector::Global(v, _) => out.push_str(v),
        }
    } else {
        out.push('.');
        out.push_str(class_name);
    }
}

#[must_use]
pub fn merge_selector(class_name: &str, selector: Option<&StyleSelector>) -> String {
    // Presize to avoid grow-reallocs in `write_merge_selector`.
    // The `&`-expansion cases push `".<class_name>"` once per `&` in the selector.
    // The base `class_name.len() + selector-len + 2` covers a SINGLE `&` (the
    // common `.a`, `.a:hover`, themed shapes); a selector with N `&` segments
    // (e.g. `:root[data-theme=dark]:hover &` chained variants) would grow-realloc
    // the buffer, so reserve `class_name.len()` extra per additional `&`.
    // Capacity-only: output stays byte-identical.
    let sel = selector.map(StyleSelector::as_class_str);
    // `extra_amps` is `(&-count - 1)`, nonzero ONLY for the rare multi-`&` selector.
    // Locate the FIRST `&` with a `memchr`-backed `find` (bailing to 0 for the common
    // zero/one-`&` selectors — `.a`, `.a:hover`, `theme-dark` — without spinning up the
    // `filter(...).count()` iterator over the whole string), then count only the `&`s in
    // the tail AFTER it. That tail count already excludes the first `&`, so it equals
    // `count - 1` directly, dropping the `saturating_sub`. Byte-identical capacity.
    let extra_amps = sel.as_deref().map_or(0, |s| match s.find('&') {
        Some(first) => s[first + 1..].bytes().filter(|&b| b == b'&').count(),
        None => 0,
    });
    let cap =
        class_name.len() + sel.as_deref().map_or(0, str::len) + class_name.len() * extra_amps + 2;
    let mut result = String::with_capacity(cap);
    write_merge_selector(&mut result, class_name, selector);
    result
}

/// Iterator over the disassembled CSS property names for one style property.
///
/// Yields the same sequence as the former `Vec<Cow<'static, str>>` return of
/// [`disassemble_property`] but WITHOUT the per-prop heap `Vec`: the common
/// mapped case (`GLOBAL_STYLE_PROPERTY` hit) borrows the `&'static str` slice
/// in place, and the fallback yields exactly one owned kebab/`-kebab` `String`.
pub enum DisassembleProperty {
    /// Mapped arm: iterate the borrowed `&'static [&'static str]` slice.
    Mapped(std::slice::Iter<'static, &'static str>),
    /// User-defined shorthand properties registered by a build plugin.
    Custom(std::vec::IntoIter<String>),
    /// Fallback arm: yield a single owned kebab-cased property, then finish.
    Fallback(Option<String>),
}

impl Iterator for DisassembleProperty {
    type Item = Cow<'static, str>;

    fn next(&mut self) -> Option<Self::Item> {
        match self {
            DisassembleProperty::Mapped(iter) => iter.next().map(|s| Cow::Borrowed(*s)),
            DisassembleProperty::Custom(iter) => iter.next().map(Cow::Owned),
            DisassembleProperty::Fallback(slot) => slot.take().map(Cow::Owned),
        }
    }

    fn size_hint(&self) -> (usize, Option<usize>) {
        match self {
            DisassembleProperty::Mapped(iter) => iter.size_hint(),
            DisassembleProperty::Custom(iter) => iter.size_hint(),
            DisassembleProperty::Fallback(slot) => {
                let n = usize::from(slot.is_some());
                (n, Some(n))
            }
        }
    }
}

impl ExactSizeIterator for DisassembleProperty {}

#[must_use]
pub fn disassemble_property(property: &str) -> DisassembleProperty {
    // Nested selector keys (`&:hover`, `:focus`, `.parent &`, `_hover`) are not
    // properties; keep them verbatim so class names and case survive.
    if property.starts_with([':', '_']) || property.contains('&') {
        return DisassembleProperty::Fallback(Some(property.to_string()));
    }
    if let Some(properties) = HAS_CUSTOM_SHORTHANDS
        .load(Ordering::Relaxed)
        .then(|| {
            CUSTOM_SHORTHANDS
                .read()
                .ok()
                .and_then(|shorthands| shorthands.get(property).cloned())
        })
        .flatten()
    {
        return DisassembleProperty::Custom(properties.into_iter());
    }

    GLOBAL_STYLE_PROPERTY.get(property).map_or_else(
        || {
            DisassembleProperty::Fallback(Some(
                // Gate vendor-prefix scans behind a single first-byte check:
                // only `W`/`M`/`m`/`O` can begin `Webkit`/`Moz`/`ms`/`O`.
                if matches!(property.as_bytes().first(), Some(b'W' | b'M' | b'm' | b'O'))
                    && ((property.starts_with("Webkit")
                        && property.len() > 6
                        && property.as_bytes()[6].is_ascii_uppercase())
                        || (property.starts_with("Moz")
                            && property.len() > 3
                            && property.as_bytes()[3].is_ascii_uppercase())
                        || (property.starts_with("ms")
                            && property.len() > 2
                            && property.as_bytes()[2].is_ascii_uppercase())
                        || (property.starts_with('O')
                            && property.len() > 1
                            && property.as_bytes()[1].is_ascii_uppercase()))
                {
                    // Build `-<kebab>` directly into ONE buffer instead of allocating
                    // a `to_kebab_case(property)` String and copying it into a second
                    // presized buffer. This inlines `to_kebab_case`'s exact conversion
                    // (ASCII-uppercase char → `-` before it when not first, then its
                    // lowercase; other chars copied verbatim) after the leading `-`.
                    // The `i != 0` guard matches `to_kebab_case`, so the vendor
                    // prefix's first char (`W`/`M`/`m`/`O`→lowercase) gets no
                    // extra `-`, keeping the conversion in one allocation.
                    let mut s = String::with_capacity(property.len() + 5);
                    s.push('-');
                    for (i, c) in property.chars().enumerate() {
                        if c.is_ascii_uppercase() {
                            if i != 0 {
                                s.push('-');
                            }
                            s.push(c.to_ascii_lowercase());
                        } else {
                            s.push(c);
                        }
                    }
                    s
                } else {
                    to_kebab_case(property).into_owned()
                },
            ))
        },
        |v| DisassembleProperty::Mapped(v.iter()),
    )
}

static CUSTOM_SHORTHANDS: LazyLock<RwLock<BTreeMap<String, Vec<String>>>> =
    LazyLock::new(|| RwLock::new(BTreeMap::new()));
static HAS_CUSTOM_SHORTHANDS: AtomicBool = AtomicBool::new(false);

/// Clear custom aliases at a quiescent test boundary, including the fast-path flag.
pub fn reset_custom_shorthands() {
    engine_state::replace_shorthands((BTreeMap::new(), false));
}

/// Replace the custom shorthand registry used by style extraction.
pub fn set_custom_shorthands(
    shorthands: BTreeMap<String, Vec<String>>,
) -> Result<(), shorthand::InvalidShorthandTarget> {
    let shorthands = shorthand::normalize_shorthands(shorthands)?;
    let mut registry = CUSTOM_SHORTHANDS.write().unwrap_or_else(|poisoned| {
        CUSTOM_SHORTHANDS.clear_poison();
        poisoned.into_inner()
    });
    HAS_CUSTOM_SHORTHANDS.store(!shorthands.is_empty(), Ordering::Relaxed);
    *registry = shorthands;
    drop(registry);
    Ok(())
}

#[must_use]
pub fn get_custom_shorthand_names() -> Vec<String> {
    let registry = CUSTOM_SHORTHANDS.read().ok();
    registry.map_or_else(Vec::new, |registry| registry.keys().cloned().collect())
}

/// Whether `property` is a style property as a style object key writes it: a
/// Devup UI or configured shorthand, or a CSS property
#[must_use]
pub fn is_style_property(property: &str) -> bool {
    GLOBAL_STYLE_PROPERTY.contains_key(property)
        || is_enum_property(property)
        || shorthand::is_css_property(property)
        || CUSTOM_SHORTHANDS
            .read()
            .is_ok_and(|shorthands| shorthands.contains_key(property))
}

/// `selector` with `params` on the last pseudo-class or pseudo-element that
/// takes them and has none yet, wherever nesting put it: a group form reads
/// `:is(...):nth-child(2n) &`, and a parent's selector may follow it
fn with_params(selector: &str, params: &str) -> String {
    let at = params_position(selector).unwrap_or(selector.len());
    format!("{}({params}){}", &selector[..at], &selector[at..])
}

fn params_position(selector: &str) -> Option<usize> {
    let bytes = selector.as_bytes();
    let mut depth = 0usize;
    let mut found = None;
    let mut index = 0;
    let mut quotes = quoted::QuoteState::default();
    while let Some(&byte) = bytes.get(index) {
        if !quotes.is_syntax(byte) {
            index += 1;
            continue;
        }
        match byte {
            b'(' | b'[' => depth += 1,
            b')' | b']' => depth = depth.saturating_sub(1),
            b':' if depth == 0 => {
                let start = index + 1 + usize::from(bytes.get(index + 1) == Some(&b':'));
                let end = selector[start..]
                    .find(|c: char| !(c.is_ascii_alphanumeric() || c == '-'))
                    .map_or(selector.len(), |length| start + length);
                if FUNCTIONAL_PSEUDOS.contains(&selector[start..end])
                    && bytes.get(end) != Some(&b'(')
                {
                    found = Some(end);
                }
                index = end;
                continue;
            }
            _ => {}
        }
        index += 1;
    }
    found
}

#[must_use]
pub fn add_selector_params(selector: StyleSelector, params: &str) -> StyleSelector {
    match selector {
        StyleSelector::Selector(value) => StyleSelector::Selector(with_params(&value, params)),
        StyleSelector::Global(value, file) => {
            StyleSelector::Global(with_params(&value, params), file)
        }
        StyleSelector::At {
            kind,
            query,
            selector,
            outer,
            file,
        } => StyleSelector::At {
            kind,
            query,
            selector: selector.map(|s| with_params(&s, params)),
            outer,
            file,
        },
    }
}

/// True when `property` is a known enum style property (e.g. `display`).
///
/// Holds regardless of whether a specific value maps to an expansion. Cheap
/// phf `contains_key`; lets callers distinguish "not an enum prop" from
/// "enum prop, value not mapped" without materializing an empty `Vec`.
#[must_use]
pub fn is_enum_property(property: &str) -> bool {
    GLOBAL_ENUM_STYLE_PROPERTY.contains_key(property)
}

/// Borrow the phf expansion map for `(property, value)` without materializing a `Vec`.
///
/// The caller iterates `.entries()`/reads `.len()` directly off the static map, so the
/// enum-property extract hot path (every `display`/`alignItems`/… prop per breakpoint
/// level) no longer allocates a throwaway `Vec` per call.
#[must_use]
pub fn get_enum_property_value(
    property: &str,
    value: &str,
) -> Option<&'static phf::Map<&'static str, &'static str>> {
    GLOBAL_ENUM_STYLE_PROPERTY
        .get(property)
        .and_then(|map| map.get(value))
}

#[must_use]
pub fn get_enum_property_map(property: &str) -> Option<BTreeMap<&str, BTreeMap<&str, &str>>> {
    GLOBAL_ENUM_STYLE_PROPERTY.get(property).map(|map| {
        map.entries()
            .map(|(k, v)| (*k, v.entries().map(|(k, v)| (*k, *v)).collect()))
            .collect()
    })
}

thread_local! {
    /// Reusable scratch buffer for building a class-map key. Because the common
    /// path only PROBES the map with a borrowed `&str`, the key never needs its
    /// own heap allocation per call — it is built into this buffer, borrowed for
    /// the probe, and only `.to_string()`-cloned on a genuine insert. Reusing
    /// one buffer removes the per-generated-name key `String` allocation on the
    /// hot repeat-property path.
    static KEY_BUF: std::cell::RefCell<String> = const { std::cell::RefCell::new(String::new()) };
}

/// Get-or-insert a key in the per-file class map and return its base-37 name.
/// `build_key` fills the supplied reusable buffer with the key bytes; the buffer
/// is borrowed for the probe so the common already-present path allocates
/// nothing, and only a real insert clones the key into an owned `String`.
/// Single home for the class naming algorithm shared by keyframes, classname
/// and variable-name generation.
fn class_num_for_key(filename_key: &str, build_key: impl FnOnce(&mut String)) -> String {
    numbering_order::before_numbering();
    KEY_BUF.with(|buf| {
        let mut key = buf.borrow_mut();
        key.clear();
        build_key(&mut key);
        class_map::with_class_map_mut(|map| {
            // Probe first so the owned filename key is only allocated on the
            // first style for a file, not on every generated name.
            if let Some(file_entry) = map.get_mut(filename_key) {
                // Borrow-probe the common already-present-key path so the owned
                // `String` is only materialized on a genuine insert, never on
                // the hot repeat-property path.
                if let Some(&num) = file_entry.get(key.as_str()) {
                    num_to_nm_base(num)
                } else {
                    let len = file_entry.len();
                    file_entry.insert(key.clone(), len);
                    slot_reservation::record_insert();
                    num_to_nm_base(len)
                }
            } else {
                // First style seen for this file: build the inner map presized to
                // exactly the one entry we insert, so the initial insert never starts
                // from a zero-capacity map (which would rehash/grow on the first few
                // inserts). Output/behavior is byte-identical — same single entry,
                // same `0` numbering — this only fixes the allocation shape.
                let mut inner =
                    rustc_hash::FxHashMap::with_capacity_and_hasher(1, Default::default());
                inner.insert(key.clone(), 0);
                map.insert(filename_key.to_string(), inner);
                slot_reservation::record_insert();
                num_to_nm_base(0)
            }
        })
    })
}

#[must_use]
pub fn keyframes_to_keyframes_name(keyframes: &str, filename: Option<&str>) -> String {
    if atom_hoist::is_atom_hoist() {
        // Keyframes remain in their file chunk, even when declarations are hoisted.
        let scope = filename.map_or_else(
            || "g".to_string(),
            |file| format!("l-{}", atom_name::hex(&file_map::canonical(file))),
        );
        return atom_name::counter_name(
            &format!("k1-{scope}-{}", atom_name::hex(keyframes)),
            filename,
        );
    }
    with_prefix(|prefix| {
        let filename_key = filename.unwrap_or_default();
        let class_num = class_num_for_key(filename_key, |key| {
            key.reserve(2 + keyframes.len());
            key.push_str("k-");
            key.push_str(keyframes);
        });
        if let Some(fname) = filename {
            let file_num = num_to_nm_base(get_file_num_by_filename(fname));
            let mut result =
                String::with_capacity(prefix.len() + file_num.len() + 1 + class_num.len());
            result.push_str(prefix);
            result.push_str(&file_num);
            result.push('-');
            result.push_str(&class_num);
            result
        } else {
            let mut result = String::with_capacity(prefix.len() + class_num.len());
            result.push_str(prefix);
            result.push_str(&class_num);
            result
        }
    })
}

/// The class marking the component `name` that `filename` defines.
///
/// Other styles, in this file or another, select the component by it. It is
/// `index` among the components of the file, so it comes from the file and the
/// component alone: every file that selects the component computes the same
/// class, in any process. Two dashes keep it apart from every class styles are
/// named by.
#[must_use]
pub fn component_marker(name: &str, index: usize, filename: &str) -> String {
    with_prefix(|prefix| {
        let file = get_file_num_by_filename(filename);
        if is_debug() {
            format!("{prefix}c-{file}-{name}")
        } else {
            format!(
                "{prefix}{}--{}",
                num_to_nm_base(file),
                num_to_nm_base(index)
            )
        }
    })
}

/// ASCII lookup table for selector encoding. `None` means pass through (alphanumeric, `-`, `_`)
/// or fall through to the Unicode escape path.
const SELECTOR_ENCODE: [Option<&str>; 128] = {
    let mut table: [Option<&str>; 128] = [None; 128];
    table[b'&' as usize] = Some("_a_");
    table[b':' as usize] = Some("_c_");
    table[b'(' as usize] = Some("_lp_");
    table[b')' as usize] = Some("_rp_");
    table[b'[' as usize] = Some("_lb_");
    table[b']' as usize] = Some("_rb_");
    table[b'=' as usize] = Some("_eq_");
    table[b'>' as usize] = Some("_gt_");
    table[b'<' as usize] = Some("_lt_");
    table[b'~' as usize] = Some("_tl_");
    table[b'+' as usize] = Some("_pl_");
    table[b' ' as usize] = Some("_s_");
    table[b'*' as usize] = Some("_st_");
    table[b'.' as usize] = Some("_d_");
    table[b'#' as usize] = Some("_h_");
    table[b',' as usize] = Some("_cm_");
    table[b'"' as usize] = Some("_dq_");
    table[b'\'' as usize] = Some("_sq_");
    table[b'/' as usize] = Some("_sl_");
    table[b'\\' as usize] = Some("_bs_");
    table[b'%' as usize] = Some("_pc_");
    table[b'^' as usize] = Some("_cr_");
    table[b'$' as usize] = Some("_dl_");
    table[b'|' as usize] = Some("_pp_");
    table[b'@' as usize] = Some("_at_");
    table[b'!' as usize] = Some("_ex_");
    table[b'?' as usize] = Some("_qm_");
    table[b';' as usize] = Some("_sc_");
    table[b'{' as usize] = Some("_lc_");
    table[b'}' as usize] = Some("_rc_");
    table
};

fn encode_selector(selector: &str) -> String {
    use std::fmt::Write;
    let mut result = String::with_capacity(selector.len() + 8);
    for c in selector.chars() {
        if c.is_ascii() {
            let byte = c as u8;
            if let Some(encoded) = SELECTOR_ENCODE[byte as usize] {
                result.push_str(encoded);
            } else if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                result.push(c);
            } else {
                // ASCII but not in table and not alphanumeric/-/_
                let _ = write!(result, "_u{:04x}_", c as u32);
            }
        } else {
            let _ = write!(result, "_u{:04x}_", c as u32);
        }
    }
    result
}

pub fn sheet_to_classname(
    property: &str,
    level: u8,
    value: Option<&str>,
    selector: Option<&str>,
    style_order: Option<u8>,
    filename: Option<&str>,
) -> String {
    // base style
    let filename = if style_order == Some(0) {
        None
    } else {
        filename
    };
    // `optimize_value` returns `Cow`: unmodifiable values (`red`, `14px`,
    // `$primary`) borrow straight from `value` with zero allocation, and the
    // key/result builders below only ever read `&optimized` as `&str`.
    let optimized = value.map_or(Cow::Borrowed(""), optimize_value);
    if atom_hoist::is_atom_hoist() {
        let scope = atom_name::scope(filename);
        let value = match value {
            None => "n".to_string(),
            Some(_) => format!("s-{}", atom_name::hex(&optimized)),
        };
        let identity = format!(
            "a1-{scope}-{}-{level}-{value}-{}-{}",
            atom_name::hex(property.trim()),
            atom_name::hex(selector.unwrap_or_default()),
            style_order.unwrap_or(255),
        );
        return atom_name::counter_name(
            &identity,
            filename.filter(|file| !atom_hoist::is_hoisted_bucket(file)),
        );
    }
    if is_debug() {
        let selector = quoted::trim_css(selector.unwrap_or_default());
        let encoded = if selector.is_empty() {
            String::new()
        } else {
            encode_selector(selector)
        };
        // Encode the value like the selector: `.8`, `$text` or `#FFF` would break the
        // CSS selector, and spaces would split the class attribute into several classes.
        let value = encode_selector(&optimized);
        let file_suffix = filename.map(get_file_num_by_filename);
        let order = style_order.unwrap_or(255);
        let prop = property.trim();
        with_prefix(|prefix| {
            // Estimate capacity: prefix + prop + separators + level(1-3) + value + encoded + order(1-3) + file
            let mut result =
                String::with_capacity(prefix.len() + prop.len() + value.len() + encoded.len() + 16);
            result.push_str(prefix);
            result.push_str(prop);
            result.push('-');
            write_u8(&mut result, level);
            result.push('-');
            result.push_str(&value);
            result.push('-');
            result.push_str(&encoded);
            result.push('-');
            write_u8(&mut result, order);
            if let Some(fnum) = file_suffix {
                result.push('-');
                result.push_str(&num_to_nm_base(fnum));
            }
            result
        })
    } else {
        let trimmed_selector = quoted::trim_css(selector.unwrap_or_default());
        let order = style_order.unwrap_or(255);
        let file_num_str = filename.map(|f| num_to_nm_base(get_file_num_by_filename(f)));
        let trimmed_prop = property.trim();

        let filename_key = filename.unwrap_or_default();
        // Build key into the reusable buffer; probe borrows it, insert clones it.
        let clas_num = class_num_for_key(filename_key, |key| {
            key.reserve(trimmed_prop.len() + optimized.len() + trimmed_selector.len() + 16);
            key.push_str(trimmed_prop);
            key.push('-');
            write_u8(key, level);
            key.push('-');
            key.push_str(&optimized);
            key.push('-');
            key.push_str(trimmed_selector);
            key.push('-');
            write_u8(key, order);
            if let Some(fstr) = &file_num_str {
                key.push('-');
                key.push_str(fstr);
            }
        });
        with_prefix(|prefix| {
            if let Some(fstr) = &file_num_str {
                let mut result = String::with_capacity(prefix.len() + 8 + clas_num.len());
                result.push_str(prefix);
                result.push_str(fstr);
                result.push('-');
                result.push_str(&clas_num);
                result
            } else {
                let mut result = String::with_capacity(prefix.len() + clas_num.len());
                result.push_str(prefix);
                result.push_str(&clas_num);
                result
            }
        })
    }
}

/// Write a u8 value to a string without allocating via format!
#[inline]
fn write_u8(s: &mut String, v: u8) {
    if v >= 100 {
        s.push((b'0' + v / 100) as char);
        s.push((b'0' + (v / 10) % 10) as char);
        s.push((b'0' + v % 10) as char);
    } else if v >= 10 {
        s.push((b'0' + v / 10) as char);
        s.push((b'0' + v % 10) as char);
    } else {
        s.push((b'0' + v) as char);
    }
}

#[must_use]
pub fn sheet_to_variable_name(property: &str, level: u8, selector: Option<&str>) -> String {
    if atom_hoist::is_atom_hoist() {
        let identity = format!(
            "v1-{}-{level}-{}",
            atom_name::hex(property.trim()),
            atom_name::hex(selector.unwrap_or_default())
        );
        return format!("--{}", atom_name::counter_name(&identity, None));
    }
    if is_debug() {
        let selector = quoted::trim_css(selector.unwrap_or_default());
        let encoded = if selector.is_empty() {
            String::new()
        } else {
            encode_selector(selector)
        };
        with_prefix(|prefix| {
            let mut result =
                String::with_capacity(2 + prefix.len() + property.len() + 4 + encoded.len());
            result.push_str("--");
            result.push_str(prefix);
            result.push_str(property);
            result.push('-');
            write_u8(&mut result, level);
            result.push('-');
            result.push_str(&encoded);
            result
        })
    } else {
        let trimmed_selector = quoted::trim_css(selector.unwrap_or_default());
        let base_name = class_num_for_key("", |key| {
            key.reserve(property.len() + 4 + trimmed_selector.len());
            key.push_str(property);
            key.push('-');
            write_u8(key, level);
            key.push('-');
            key.push_str(trimmed_selector);
        });
        with_prefix(|prefix| {
            let mut result = String::with_capacity(2 + prefix.len() + base_name.len());
            result.push_str("--");
            result.push_str(prefix);
            result.push_str(&base_name);
            result
        })
    }
}

#[cfg(test)]
mod tests {

    use crate::{
        class_map::{get_class_map, reset_class_map, set_class_map},
        debug::set_debug,
        style_selector::AtRuleKind,
    };

    use super::*;
    use rstest::rstest;
    use serial_test::serial;

    #[cfg(not(target_arch = "wasm32"))]
    #[test]
    #[serial]
    fn test_with_prefix_borrows_host_prefix() {
        let _state = test_state::TestStateGuard::new();
        set_prefix(Some("host-".to_string()));

        let prefix = with_prefix(str::to_string);

        assert_eq!(prefix, "host-");
        set_prefix(None);
    }

    #[cfg(not(target_arch = "wasm32"))]
    #[test]
    #[serial]
    fn test_with_prefix_holds_no_lock_while_naming() {
        // Given: a naming step that reads the prefix again (as a worker
        // waiting for its turn lets an earlier file do)
        let _state = test_state::TestStateGuard::new();
        set_prefix(Some("host-".to_string()));

        // When
        let prefixes = with_prefix(|outer| (outer.to_string(), get_prefix()));

        // Then: the inner read does not wait on the outer one
        assert_eq!(prefixes, ("host-".to_string(), Some("host-".to_string())));
        set_prefix(None);
    }

    #[rstest]
    #[case("hover", "hover")]
    #[case("&:hover", "_a__c_hover")]
    #[case("&::before", "_a__c__c_before")]
    #[case("nth(1)", "nth_lp_1_rp_")]
    #[case("nth-child(2)", "nth-child_lp_2_rp_")]
    #[case("&:nth-child(2n+1)", "_a__c_nth-child_lp_2n_pl_1_rp_")]
    #[case("[data-theme=dark]", "_lb_data-theme_eq_dark_rb_")]
    #[case("& > div", "_a__s__gt__s_div")]
    #[case("& + span", "_a__s__pl__s_span")]
    #[case("& ~ p", "_a__s__tl__s_p")]
    #[case(".class-name", "_d_class-name")]
    #[case("#id-name", "_h_id-name")]
    #[case("&:hover:focus", "_a__c_hover_c_focus")]
    #[case("&::placeholder", "_a__c__c_placeholder")]
    #[case(
        ":root[data-theme=\"dark\"]",
        "_c_root_lb_data-theme_eq__dq_dark_dq__rb_"
    )]
    #[case("&:not(.active)", "_a__c_not_lp__d_active_rp_")]
    #[case("simple", "simple")]
    #[case("with-dash", "with-dash")]
    #[case("with_underscore", "with_underscore")]
    #[case("CamelCase123", "CamelCase123")]
    // Additional cases for full coverage of special characters
    #[case("<", "_lt_")]
    #[case("*", "_st_")]
    #[case(",", "_cm_")]
    #[case("'", "_sq_")]
    #[case("/", "_sl_")]
    #[case("\\", "_bs_")]
    #[case("%", "_pc_")]
    #[case("^", "_cr_")]
    #[case("$", "_dl_")]
    #[case("|", "_pp_")]
    #[case("@", "_at_")]
    #[case("!", "_ex_")]
    #[case("?", "_qm_")]
    #[case(";", "_sc_")]
    #[case("{", "_lc_")]
    #[case("}", "_rc_")]
    // ASCII not in lookup table and not alphanumeric/-/_  (line 212 branch)
    #[case("`", "_u0060_")]
    #[case("\t", "_u0009_")]
    #[case("\x01", "_u0001_")]
    // Unicode character (non-ASCII)
    #[case("한글", "_ud55c__uae00_")]
    #[case("emoji😀", "emoji_u1f600_")]
    fn test_encode_selector(#[case] input: &str, #[case] expected: &str) {
        assert_eq!(encode_selector(input), expected);
    }

    #[test]
    #[serial]
    fn test_sheet_to_variable_name() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        set_debug(false);
        assert_eq!(sheet_to_variable_name("background", 0, None), "--a");
        assert_eq!(
            sheet_to_variable_name("background", 0, Some("hover")),
            "--b"
        );
        assert_eq!(sheet_to_variable_name("background", 1, None), "--c");
        assert_eq!(
            sheet_to_variable_name("background", 1, Some("hover")),
            "--d"
        );
    }

    #[test]
    #[serial]
    fn test_debug_sheet_to_variable_name() {
        let _state = test_state::TestStateGuard::new();
        set_debug(true);
        assert_eq!(
            sheet_to_variable_name("background", 0, None),
            "--background-0-"
        );
        assert_eq!(
            sheet_to_variable_name("background", 0, Some("hover")),
            "--background-0-hover"
        );
        assert_eq!(
            sheet_to_variable_name("background", 1, None),
            "--background-1-"
        );
        assert_eq!(
            sheet_to_variable_name("background", 1, Some("hover")),
            "--background-1-hover"
        );
    }

    #[test]
    #[serial]
    fn quoted_strings_keep_their_own_class() {
        let _state = test_state::TestStateGuard::new();
        set_debug(false);
        reset_class_map();
        let class = |value: &str| sheet_to_classname("content", 0, Some(value), None, None, None);
        let exact = class("'0.5'");
        assert_ne!(exact, class("'.5'"));
        assert_ne!(class("'#ff0000'"), class("'#F00'"));
        assert_ne!(class("'a, b'"), class("'a,b'"));
        assert_ne!(class("'a;'"), class("'a'"));
        assert_eq!(exact, class("  '0.5'  "));
        assert_eq!(class("0.5"), class(".5"));
    }

    #[test]
    #[serial]
    fn test_component_marker() {
        set_debug(false);
        reset_class_map();
        crate::file_map::reset_file_map();
        let child = component_marker("Child", 0, "a.tsx");
        assert_eq!(child, "a--a");
        assert_eq!(component_marker("Child", 0, "a.tsx"), child);
        assert_eq!(component_marker("Child", 0, "b.tsx"), "b--a");
        assert_eq!(component_marker("Other", 2, "a.tsx"), "a--c");
        assert_eq!(
            sheet_to_classname("color", 0, Some("red"), None, None, None),
            "a"
        );
        set_debug(true);
        assert_eq!(component_marker("Child", 0, "a.tsx"), "c-0-Child");
        set_debug(false);
    }

    #[test]
    #[serial]
    fn test_sheet_to_classname() {
        let _state = test_state::TestStateGuard::new();
        set_debug(false);
        reset_class_map();
        assert_eq!(
            sheet_to_classname("background", 0, Some("red"), None, None, None),
            "a"
        );
        assert_eq!(
            sheet_to_classname("background", 0, Some("red"), Some("hover"), None, None),
            "b"
        );
        assert_eq!(
            sheet_to_classname("background", 1, None, None, None, None),
            "c"
        );
        assert_eq!(
            sheet_to_classname("background", 1, None, Some("hover"), None, None),
            "d"
        );

        reset_class_map();
        assert_eq!(
            sheet_to_classname("background", 0, None, None, None, None),
            sheet_to_classname("background", 0, None, None, None, None)
        );
        assert_eq!(
            sheet_to_classname("background", 0, Some("red"), None, None, None),
            sheet_to_classname("background", 0, Some("red"), None, None, None),
        );
        assert_eq!(
            sheet_to_classname("background", 0, Some("red"), None, None, None),
            sheet_to_classname("  background  ", 0, Some("  red  "), None, None, None),
        );
        assert_eq!(
            sheet_to_classname("background", 0, Some("red"), None, None, None),
            sheet_to_classname("  background  ", 0, Some("red;"), None, None, None),
        );
        assert_eq!(
            sheet_to_classname(
                "background",
                0,
                Some("rgba(255, 0, 0,    0.5)"),
                None,
                None,
                None
            ),
            sheet_to_classname("background", 0, Some("rgba(255,0,0,0.5)"), None, None, None),
        );

        assert_eq!(
            sheet_to_classname(
                "background",
                0,
                Some("rgba(255, 0, 0,    0.5)"),
                None,
                None,
                None
            ),
            sheet_to_classname("background", 0, Some("rgba(255,0,0,.5)"), None, None, None),
        );

        assert_eq!(
            sheet_to_classname(
                "background",
                0,
                Some("rgba(255, 0, 0,    0.5)"),
                None,
                None,
                None
            ),
            sheet_to_classname("background", 0, Some("#FF000080"), None, None, None),
        );

        class_map::with_class_map(|map| {
            assert_eq!(
                map.get("")
                    .and_then(|entry| entry.get("background-0-#FF000080--255")),
                Some(&2)
            );
        });
        assert_eq!(
            sheet_to_classname("background", 0, Some("#fff"), None, None, None),
            sheet_to_classname("  background  ", 0, Some("#FFF"), None, None, None),
        );

        assert_eq!(
            sheet_to_classname("background", 0, Some("#ffffff"), None, None, None),
            sheet_to_classname("background", 0, Some("#FFF"), None, None, None),
        );

        class_map::with_class_map(|map| {
            assert_eq!(
                map.get("")
                    .and_then(|entry| entry.get("background-0-#FFF--255")),
                Some(&3)
            );
        });

        assert_eq!(
            sheet_to_classname("background", 0, Some("#ffffff"), None, None, None),
            sheet_to_classname("background", 0, Some("#FFFFFF"), None, None, None),
        );

        assert_eq!(
            sheet_to_classname("background", 0, Some("#ffffffAA"), None, None, None),
            sheet_to_classname("background", 0, Some("#FFFFFFaa"), None, None, None),
        );

        class_map::with_class_map(|map| {
            assert_eq!(
                map.get("")
                    .and_then(|entry| entry.get("background-0-#FFFA--255")),
                Some(&4)
            );
        });
        assert_eq!(
            sheet_to_classname(
                "background",
                0,
                Some("color-mix(in srgb,var(--primary) 80%,    #000 20%)"),
                None,
                None,
                None
            ),
            sheet_to_classname(
                "background",
                0,
                Some("color-mix(in srgb,    var(--primary) 80%, #000000 20%)"),
                None,
                None,
                None
            ),
        );

        reset_class_map();
        assert_eq!(
            sheet_to_classname("background", 0, None, None, None, None),
            "a"
        );
        assert_eq!(
            sheet_to_classname("background", 0, None, None, Some(1), None),
            "b"
        );

        reset_class_map();
        assert_eq!(
            sheet_to_classname("width", 0, Some("0px"), None, None, None),
            "a"
        );
        assert_eq!(
            sheet_to_classname("width", 0, Some("0em"), None, None, None),
            "a"
        );
        assert_eq!(
            sheet_to_classname("width", 0, Some("0rem"), None, None, None),
            "a"
        );
        assert_eq!(
            sheet_to_classname("width", 0, Some("0vh"), None, None, None),
            "a"
        );
        assert_eq!(
            sheet_to_classname("width", 0, Some("0%"), None, None, None),
            "a"
        );
        assert_eq!(
            sheet_to_classname("width", 0, Some("0dvh"), None, None, None),
            "a"
        );
        assert_eq!(
            sheet_to_classname("width", 0, Some("0dvw"), None, None, None),
            "a"
        );
        assert_eq!(
            sheet_to_classname("width", 0, Some("0vw"), None, None, None),
            "a"
        );
        assert_eq!(
            sheet_to_classname("width", 0, Some("0"), None, None, None),
            "a"
        );
        assert_eq!(
            sheet_to_classname("border", 0, Some("solid 0px red"), None, None, None),
            "b"
        );
        assert_eq!(
            sheet_to_classname("border", 0, Some("solid 0% red"), None, None, None),
            "b"
        );
        assert_eq!(
            sheet_to_classname("border", 0, Some("solid 0em red"), None, None, None),
            "b"
        );
        assert_eq!(
            sheet_to_classname("border", 0, Some("solid 0rem red"), None, None, None),
            "b"
        );
        assert_eq!(
            sheet_to_classname("border", 0, Some("solid 0vh red"), None, None, None),
            "b"
        );
        assert_eq!(
            sheet_to_classname("border", 0, Some("solid 0vw red"), None, None, None),
            "b"
        );
        assert_eq!(
            sheet_to_classname("border", 0, Some("solid 0dvh red"), None, None, None),
            "b"
        );
        assert_eq!(
            sheet_to_classname("border", 0, Some("solid 0dvw red"), None, None, None),
            "b"
        );

        assert_eq!(
            sheet_to_classname("test", 0, Some("0px 0"), None, None, None),
            "c"
        );
        assert_eq!(
            sheet_to_classname("test", 0, Some("0em 0"), None, None, None),
            "c"
        );
        assert_eq!(
            sheet_to_classname("test", 0, Some("0rem 0"), None, None, None),
            "c"
        );
        assert_eq!(
            sheet_to_classname("test", 0, Some("0vh 0"), None, None, None),
            "c"
        );
        assert_eq!(
            sheet_to_classname("test", 0, Some("0vw 0"), None, None, None),
            "c"
        );
        assert_eq!(
            sheet_to_classname("test", 0, Some("0dvh 0"), None, None, None),
            "c"
        );

        assert_eq!(
            sheet_to_classname("test", 0, Some("0 0vh"), None, None, None),
            "c"
        );
        assert_eq!(
            sheet_to_classname("test", 0, Some("0 0vw"), None, None, None),
            "c"
        );

        reset_class_map();
        assert_eq!(
            sheet_to_classname(
                "transition",
                0,
                Some("all 0.3s ease-in-out"),
                None,
                None,
                None
            ),
            "a"
        );
        assert_eq!(
            sheet_to_classname(
                "transition",
                0,
                Some("all .3s ease-in-out"),
                None,
                None,
                None
            ),
            "a"
        );
    }

    #[test]
    #[serial]
    fn test_debug_sheet_to_classname() {
        let _state = test_state::TestStateGuard::new();
        set_debug(true);
        assert_eq!(
            sheet_to_classname("background", 0, None, None, None, None),
            "background-0---255"
        );
        assert_eq!(
            sheet_to_classname("background", 0, Some("red"), Some("hover"), None, None),
            "background-0-red-hover-255"
        );
        assert_eq!(
            sheet_to_classname("background", 1, None, None, None, None),
            "background-1---255"
        );
        assert_eq!(
            sheet_to_classname("background", 1, Some("red"), Some("hover"), None, None),
            "background-1-red-hover-255"
        );
    }

    #[test]
    #[serial]
    fn test_debug_sheet_to_classname_encodes_value() {
        let _state = test_state::TestStateGuard::new();
        set_debug(true);
        for (property, value, expected) in [
            ("scale", "0.8", "scale-0-_d_8--255"),
            ("background", "$text", "background-0-_dl_text--255"),
            ("color", "#fff", "color-0-_h_FFF--255"),
            ("height", "50%", "height-0-50_pc_--255"),
            (
                "transition",
                "all .2s ease-in-out",
                "transition-0-all_s__d_2s_s_ease-in-out--255",
            ),
        ] {
            assert_eq!(
                sheet_to_classname(property, 0, Some(value), None, None, None),
                expected
            );
        }
        set_debug(false);
    }

    #[test]
    #[serial]
    fn test_debug_sheet_to_classname_with_filename() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        set_debug(true);
        // Debug mode + filename triggers the file_suffix branch (lines 234-235)
        let class_name =
            sheet_to_classname("background", 0, Some("red"), None, None, Some("test.tsx"));
        assert!(class_name.contains("background-0-red--255-"));
        // Should have a file number suffix
        assert!(
            class_name.split('-').count() >= 6,
            "Expected file suffix in debug classname: {class_name}"
        );
        set_debug(false);
    }

    #[test]
    fn test_merge_selector() {
        assert_eq!(merge_selector("cls", Some(&"hover".into())), ".cls:hover");
        assert_eq!(
            merge_selector("cls", Some(&"placeholder".into())),
            ".cls::placeholder"
        );
        assert_eq!(
            merge_selector("cls", Some(&"theme-dark".into())),
            ":root[data-theme=dark] .cls"
        );
        assert_eq!(
            merge_selector(
                "cls",
                Some(&StyleSelector::Selector(
                    ":root[data-theme=dark]:hover &".to_string(),
                )),
            ),
            ":root[data-theme=dark]:hover .cls"
        );
        assert_eq!(
            merge_selector(
                "cls",
                Some(&StyleSelector::Selector(
                    ":root[data-theme=dark]::placeholder &".to_string()
                )),
            ),
            ":root[data-theme=dark]::placeholder .cls"
        );

        assert_eq!(
            merge_selector("cls", Some(&["theme-dark", "hover"].into()),),
            ":root[data-theme=dark] .cls:hover"
        );
        assert_eq!(
            merge_selector(
                "cls",
                Some(&StyleSelector::At {
                    kind: AtRuleKind::Media,
                    query: "print".to_string(),
                    selector: None,
                    outer: vec![],
                    file: None,
                })
            ),
            ".cls"
        );

        assert_eq!(
            merge_selector(
                "cls",
                Some(&StyleSelector::At {
                    kind: AtRuleKind::Media,
                    query: "print".to_string(),
                    selector: Some("&:hover".to_string()),
                    outer: vec![],
                    file: None,
                })
            ),
            ".cls:hover"
        );

        assert_eq!(
            merge_selector(
                "cls",
                Some(&StyleSelector::Global(
                    "&".to_string(),
                    "file.ts".to_string()
                ))
            ),
            "&"
        );
    }

    #[test]
    #[serial]
    fn test_set_class_map() {
        let _state = test_state::TestStateGuard::new();
        let mut map = crate::class_map::ClassMap::default();
        map.insert(String::new(), rustc_hash::FxHashMap::default());
        map.entry(String::new())
            .or_default()
            .insert("background-0-rgba(255,0,0,0.5)-".to_string(), 1);
        set_class_map(map);
        assert_eq!(get_class_map().len(), 1);
    }

    #[test]
    #[serial]
    fn test_keyframes_to_keyframes_name() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        set_debug(false);
        assert_eq!(keyframes_to_keyframes_name("spin", None), num_to_nm_base(0));
        assert_eq!(keyframes_to_keyframes_name("spin", None), num_to_nm_base(0));
        assert_eq!(
            keyframes_to_keyframes_name("spin2", None),
            num_to_nm_base(1)
        );
        reset_class_map();
        set_debug(true);
        assert_eq!(keyframes_to_keyframes_name("spin", None), "a");
        assert_eq!(keyframes_to_keyframes_name("spin1", None), "b");
    }

    #[test]
    fn test_add_selector_params() {
        assert_eq!(
            add_selector_params(StyleSelector::Selector("hover:is".to_string()), "test"),
            StyleSelector::Selector("hover:is(test)".to_string())
        );
        for (selector, expected) in [
            (
                ":is([role=group],[data-group]):nth-child &",
                ":is([role=group],[data-group]):nth-child(2n) &",
            ),
            (
                ":is([role=group],[data-group]):nth-child &:hover",
                ":is([role=group],[data-group]):nth-child(2n) &:hover",
            ),
            ("&:not(.x):nth-child", "&:not(.x):nth-child(2n)"),
            ("&[title=\":not\"]::part", "&[title=\":not\"]::part(2n)"),
            ("&:hover", "&:hover(2n)"),
        ] {
            assert_eq!(
                add_selector_params(StyleSelector::Selector(selector.to_string()), "2n"),
                StyleSelector::Selector(expected.to_string()),
                "{selector}"
            );
        }
        assert_eq!(
            add_selector_params(
                StyleSelector::Global("&:is".to_string(), "file.ts".to_string()),
                "test"
            ),
            StyleSelector::Global("&:is(test)".to_string(), "file.ts".to_string())
        );
        assert_eq!(
            add_selector_params(
                StyleSelector::At {
                    kind: AtRuleKind::Media,
                    query: "print".to_string(),
                    selector: Some("&:is".to_string()),
                    outer: vec![],
                    file: None,
                },
                "test"
            ),
            StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "print".to_string(),
                selector: Some("&:is(test)".to_string()),
                outer: vec![],
                file: None,
            }
        );
    }

    #[test]
    #[serial]
    fn test_sheet_to_classname_with_prefix() {
        let _state = test_state::TestStateGuard::new();
        set_debug(false);
        reset_class_map();
        set_prefix(Some("app-".to_string()));

        let class1 = sheet_to_classname("background", 0, Some("red"), None, None, None);
        assert!(class1.starts_with("app-"));
        assert_eq!(class1, "app-a");

        let class2 = sheet_to_classname("color", 0, Some("blue"), None, None, None);
        assert!(class2.starts_with("app-"));

        set_prefix(None);
        reset_class_map();
    }

    #[test]
    #[serial]
    fn test_debug_sheet_to_classname_with_prefix() {
        let _state = test_state::TestStateGuard::new();
        set_debug(true);
        set_prefix(Some("my-".to_string()));

        let class_name = sheet_to_classname("background", 0, Some("red"), None, None, None);
        assert_eq!(class_name, "my-background-0-red--255");

        let with_selector =
            sheet_to_classname("background", 0, Some("red"), Some("hover"), None, None);
        assert!(with_selector.starts_with("my-"));

        set_prefix(None);
    }

    #[test]
    #[serial]
    fn test_sheet_to_variable_name_with_prefix() {
        let _state = test_state::TestStateGuard::new();
        set_debug(false);
        reset_class_map();
        set_prefix(Some("app-".to_string()));

        assert_eq!(sheet_to_variable_name("background", 0, None), "--app-a");

        set_prefix(None);
        reset_class_map();
    }

    #[test]
    #[serial]
    fn test_keyframes_with_prefix() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        set_debug(false);
        set_prefix(Some("app-".to_string()));

        let name = keyframes_to_keyframes_name("spin", None);
        assert!(name.starts_with("app-"));

        set_prefix(None);
    }

    #[test]
    #[serial]
    fn test_empty_prefix_is_same_as_none() {
        let _state = test_state::TestStateGuard::new();
        set_debug(false);
        reset_class_map();

        set_prefix(Some(String::new()));
        let class1 = sheet_to_classname("background", 0, Some("red"), None, None, None);

        reset_class_map();
        set_prefix(None);
        let class2 = sheet_to_classname("background", 0, Some("red"), None, None, None);

        assert_eq!(class1, class2);
    }

    #[test]
    #[serial]
    fn test_keyframes_to_keyframes_name_with_filename() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        set_debug(false);
        // Test with filename to cover lines 148-151
        let name = keyframes_to_keyframes_name("spin", Some("test.tsx"));
        // Should include file number prefix
        assert!(name.contains('-'));

        // Same keyframe in same file should return same name
        let name2 = keyframes_to_keyframes_name("spin", Some("test.tsx"));
        assert_eq!(name, name2);

        // Different file should have different prefix
        let name3 = keyframes_to_keyframes_name("spin", Some("other.tsx"));
        assert_ne!(name, name3);
    }

    #[test]
    #[serial]
    fn test_sheet_to_classname_with_filename() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        set_debug(false);
        // Test with filename to cover the filename branch
        let class1 = sheet_to_classname("background", 0, Some("red"), None, None, Some("test.tsx"));
        // Should include file number prefix
        assert!(class1.contains('-'));

        // Same property in same file should return same classname
        let class2 = sheet_to_classname("background", 0, Some("red"), None, None, Some("test.tsx"));
        assert_eq!(class1, class2);

        // Different file should have different prefix
        let class3 =
            sheet_to_classname("background", 0, Some("red"), None, None, Some("other.tsx"));
        assert_ne!(class1, class3);
    }

    #[rstest]
    #[case("OAnimationDuration", "-o-animation-duration")]
    #[case("OTransitionDelay", "-o-transition-delay")]
    #[case("OTransform", "-o-transform")]
    #[case("Order", "order")]
    #[case("ObjectFit", "object-fit")]
    #[case("O", "o")]
    #[case("order", "order")]
    #[case("objectFit", "object-fit")]
    #[case("WebkitAnimationDuration", "-webkit-animation-duration")]
    #[case("MozTransitionDelay", "-moz-transition-delay")]
    #[case("msTransform", "-ms-transform")]
    #[serial]
    fn disassemble_property_when_vendor_or_ordinary_name(
        #[case] property: &str,
        #[case] expected: &str,
    ) {
        let properties = disassemble_property(property).collect::<Vec<_>>();

        assert_eq!(properties, [expected]);
    }

    #[test]
    #[serial]
    fn test_disassemble_property_size_hint() {
        let _state = test_state::TestStateGuard::new();
        // Mapped arm: the hint comes straight from the borrowed slice iterator.
        let mapped = disassemble_property("bg");
        assert_eq!(mapped.size_hint(), (1, Some(1)));
        assert_eq!(mapped.count(), 1);

        // Fallback arm: one pending kebab-cased property, then nothing.
        let mut fallback = disassemble_property("someUnmappedProperty");
        assert_eq!(fallback.size_hint(), (1, Some(1)));
        assert_eq!(fallback.next().as_deref(), Some("some-unmapped-property"));
        assert_eq!(fallback.size_hint(), (0, Some(0)));
    }

    #[test]
    #[serial]
    fn test_custom_shorthand() -> Result<(), shorthand::InvalidShorthandTarget> {
        let _state = test_state::TestStateGuard::new();
        set_custom_shorthands(BTreeMap::from([(
            "insetX".to_string(),
            vec![
                "left".to_string(),
                "marginRight".to_string(),
                "py".to_string(),
            ],
        )]))?;

        assert_eq!(
            disassemble_property("insetX").collect::<Vec<_>>(),
            ["left", "margin-right", "padding-top", "padding-bottom"]
        );

        set_custom_shorthands(BTreeMap::new())?;
        assert_eq!(
            disassemble_property("insetX").collect::<Vec<_>>(),
            ["inset-x"]
        );
        Ok(())
    }

    #[rstest]
    #[case("bg", true)]
    #[case("p", true)]
    #[case("positioning", true)]
    #[case("fontSize", true)]
    #[case("font-size", true)]
    #[case("WebkitLineClamp", true)]
    #[case("--brand", true)]
    #[case("span", false)]
    #[case("h1, h2", false)]
    #[case("colr", false)]
    #[case("insetX", false)]
    #[serial]
    fn test_is_style_property(#[case] property: &str, #[case] expected: bool) {
        let _state = test_state::TestStateGuard::new();
        assert_eq!(is_style_property(property), expected);
    }

    #[test]
    #[serial]
    fn test_is_style_property_reads_custom_shorthands()
    -> Result<(), shorthand::InvalidShorthandTarget> {
        let _state = test_state::TestStateGuard::new();
        set_custom_shorthands(BTreeMap::from([(
            "insetX".to_string(),
            vec!["left".to_string()],
        )]))?;
        assert!(is_style_property("insetX"));
        Ok(())
    }
}
