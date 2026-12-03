pub mod theme;

#[cfg(test)]
mod atom_identity_tests;
#[cfg(test)]
mod global_order_tests;

use crate::theme::Theme;
use css::{
    at_rule::{MediaCombination, combine_media_queries, query_order},
    atom_hoist::{atom_plan, freeze_atom_plan, is_atom_hoist, is_hoisted_bucket},
    file_map::canonical,
    get_custom_shorthand_names,
    property_order::cmp_properties,
    style_selector::{
        AtRule, AtRuleKind, StyleSelector, get_selector_order, global_selector_order, write_at_rule,
    },
    tailwind_definitions::set_tailwind_css,
    theme_tokens::{
        set_color_tokens, set_theme_token_levels, set_theme_token_values, set_typography_keys,
    },
    utils::compile_regex,
    write_merge_selector,
};
use extractor::extract_style::ExtractStyleProperty;
use extractor::extract_style::extract_style_value::ExtractStyleValue;
use extractor::extract_style::style_property::StyleProperty;
use regex_lite::Regex;
use rustc_hash::FxHashSet;
use serde::de::Error;
use serde::{Deserialize, Deserializer, Serialize};
use std::borrow::Cow;
use std::cmp::Ordering::Equal;
use std::collections::{BTreeMap, BTreeSet};
use std::sync::LazyLock;

macro_rules! push_fmt {
    ($target:expr, $($arg:tt)*) => {{
        // `std::fmt::Write::write_fmt` on `&mut String` is infallible; discard result.
        let _ = std::fmt::Write::write_fmt($target, format_args!($($arg)*));
    }};
}

const TYPOGRAPHY_LAYER: &str = "t";
/// Shared owner from extractor's private `tailwind::PROPERTY_RULES_FILE`, not a source file.
const TAILWIND_PROPERTY_RULES_FILE: &str = "@devup-ui/tailwind";

/// Plain rules first, then the `StyleX` `when.*()` conditions in the order
/// `StyleX` gives them, then pseudo selectors in `SELECTOR_ORDER`.
fn selector_group(selector: Option<&str>) -> (u8, u16) {
    selector.map_or((0, 0), |selector| {
        stylex_condition_priority(selector).map_or_else(
            || (2, u16::from(get_selector_order(selector))),
            |priority| (1, priority),
        )
    })
}

/// The priority `StyleX` gives a `:where(...)` condition, which its class
/// written twice (`&&`) marks as compiled from `StyleX`
fn stylex_condition_priority(selector: &str) -> Option<u16> {
    css::relational_selector::relational_priority(selector.strip_prefix("&&")?)
}

/// Typography preset declarations come first so a declaration written directly
/// on the same selector wins, and each preset stays contiguous so its rules merge.
/// Properties follow `cmp_properties`, so a longhand wins over a shorthand covering it.
fn prop_cmp(a: &StyleSheetProperty, b: &StyleSheetProperty) -> std::cmp::Ordering {
    b.typography.cmp(&a.typography).then_with(|| {
        if a.typography {
            a.class_name
                .cmp(&b.class_name)
                .then_with(|| cmp_properties(&a.property, &b.property))
                .then_with(|| a.value.cmp(&b.value))
        } else {
            cmp_properties(&a.property, &b.property)
                .then_with(|| a.value.cmp(&b.value))
                .then_with(|| a.class_name.cmp(&b.class_name))
        }
    })
}

/// (selector group, level, selector)
type RuleOrder<'a> = ((u8, u16), u8, &'a str);
/// (enclosing at-rules outermost first, selector group, level, selector)
type AtRuleOrder<'a> = (Vec<(u8, (u8, i64), &'a str)>, (u8, u16), u8, &'a str);

/// The blocks a rule sits in: its breakpoint level and at-rule chain.
#[derive(Clone, Copy, PartialEq, Eq)]
struct Wrapper<'a> {
    level: u8,
    at_rule: Option<(&'a [AtRule], AtRuleKind, &'a str)>,
}

/// Global selectors without a pseudo part first, then by `SELECTOR_ORDER`.
fn global_selector_group(selector: &str) -> (bool, u8) {
    selector.find(':').map_or((false, 0), |i| {
        (true, global_selector_order(&selector[i..]))
    })
}

/// (level, selector, file the rule is written in, property)
type GlobalProp<'a> = (u8, &'a str, &'a str, &'a StyleSheetProperty);

#[derive(Debug, Hash, Eq, PartialEq, Deserialize, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct StyleSheetProperty {
    #[serde(rename = "c")]
    pub class_name: String,
    #[serde(rename = "p")]
    pub property: String,
    #[serde(rename = "v")]
    pub value: String,
    #[serde(rename = "s")]
    pub selector: Option<StyleSelector>,
    /// CSS layer name (from vanilla-extract `layer()`)
    #[serde(rename = "l", skip_serializing_if = "Option::is_none")]
    pub layer: Option<String>,
    /// Declaration expanded from a conditional `typography` preset
    #[serde(rename = "t", default, skip_serializing_if = "std::ops::Not::not")]
    pub typography: bool,
    /// Placement decided before extraction, independent of later configuration.
    #[serde(rename = "h", default, skip_serializing_if = "std::ops::Not::not")]
    pub hoisted: bool,
    /// Where a global declaration is written in its file
    #[serde(rename = "o", default, skip_serializing_if = "is_zero")]
    pub order: u32,
}

const fn is_zero(order: &u32) -> bool {
    *order == 0
}

#[derive(Debug, Hash, Eq, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StyleSheetKeyframes {
    pub name: String,
    pub keyframes: BTreeMap<String, BTreeSet<StyleSheetProperty>>,
}

impl PartialOrd for StyleSheetProperty {
    fn partial_cmp(&self, other: &Self) -> Option<std::cmp::Ordering> {
        Some(self.cmp(other))
    }
}

impl Ord for StyleSheetProperty {
    fn cmp(&self, other: &Self) -> std::cmp::Ordering {
        match (self.selector.is_some(), other.selector.is_some()) {
            (true, true) => match self.selector.cmp(&other.selector) {
                Equal => match self.property.cmp(&other.property) {
                    Equal => self.value.cmp(&other.value),
                    val => val,
                },
                val => val,
            },
            (false, false) => match self.property.cmp(&other.property) {
                Equal => self.value.cmp(&other.value),
                prop => prop,
            },
            (a, b) => a.cmp(&b),
        }
    }
}

impl StyleSheetProperty {
    fn emission_identity(&self) -> Self {
        let mut emitted = self.clone();
        match emitted.selector.as_mut() {
            // Authored globals need their owner to sort by file before source order.
            Some(StyleSelector::Global(_, owner)) if emitted.order == 0 => owner.clear(),
            Some(StyleSelector::At { file, .. }) => *file = None,
            Some(StyleSelector::Global(..) | StyleSelector::Selector(_)) | None => {}
        }
        emitted
    }

    fn same_rule(&self, other: &Self) -> bool {
        self.class_name == other.class_name && self.selector == other.selector
    }

    fn write_declaration(&self, css: &mut String) {
        css.push_str(&self.property);
        css.push(':');
        css.push_str(&convert_theme_variable_value(&self.value));
    }
}

static VAR_RE: LazyLock<Regex> = LazyLock::new(|| compile_regex(r"\$\w[\w.-]*"));
static INTERFACE_KEY_RE: LazyLock<Regex> =
    LazyLock::new(|| compile_regex(r"^[a-zA-Z_$][a-zA-Z0-9_$]*$"));

/// Cached header string — computed once from compile-time included package.json.
/// The version is the published npm version of `@devup-ui/wasm` (the Cargo
/// crates stay at `0.1.0`); both engines build this crate, so they share it.
static HEADER: LazyLock<String> = LazyLock::new(|| {
    format!(
        "/*! devup-ui v{version} | Apache License 2.0 | https://devup-ui.com */",
        version = package_version(include_str!("../../../bindings/devup-ui-wasm/package.json")),
    )
});

/// The `version` field of a `package.json` manifest, or `unknown` without one
fn package_version(manifest: &str) -> String {
    serde_json::from_str::<serde_json::Value>(manifest)
        .ok()
        .and_then(|manifest| manifest.get("version")?.as_str().map(str::to_owned))
        .unwrap_or_else(|| "unknown".to_string())
}

/// The license banner, or nothing when the build turned it off
fn license_header(enabled: bool) -> &'static str {
    if enabled { &HEADER } else { "" }
}

/// A sheet without any rule is emitted empty rather than as a bare banner. The
/// shared base sheet is `@import`ed by every per-file sheet, so a banner-only
/// base would put the banner twice into one stylesheet chain.
fn without_bare_header(css: String, header: &str) -> String {
    if css.len() == header.len() {
        String::new()
    } else {
        css
    }
}

fn convert_interface_key(key: &str) -> Cow<'_, str> {
    if INTERFACE_KEY_RE.is_match(key) {
        Cow::Borrowed(key)
    } else {
        // Only allocate the `key.replace('`', "\\`")` intermediate when `key` actually holds a
        // backtick (the common non-identifier key — e.g. `(primary)`, `a.b` — has none). Escaping
        // a backtick-free key is a no-op, so borrowing it is byte-identical and drops one heap
        // allocation per backtick-free non-identifier key.
        let escaped = if key.contains('`') {
            Cow::Owned(key.replace('`', "\\`"))
        } else {
            Cow::Borrowed(key)
        };
        Cow::Owned(format!("[`{escaped}`]"))
    }
}

fn convert_theme_variable_value(value: &str) -> Cow<'_, str> {
    if value.contains('$') {
        // `replace_all` already returns a `Cow`; forward the owned result directly and, on the
        // borrowed arm (a `$` with no `VAR_RE` match), re-borrow the input instead of allocating
        // an owned copy. The borrow must be tied to `value`, not the `replace_all` temporary.
        match VAR_RE.replace_all(value, |caps: &regex_lite::Captures| {
            let tok = &caps[0][1..];
            // Build the `var(--<tok>)` expansion in ONE pre-sized buffer for both arms,
            // instead of a throwaway `tok.replace('.', "-")` String plus a `format!`
            // (dot case) or a lone `format!` spinning up the fmt machinery (no-dot case).
            // Output is byte-identical.
            let mut out = String::with_capacity(6 + tok.len() + 1); // "var(--" + tok + ")"
            out.push_str("var(--");
            if tok.contains('.') {
                // Translate `.`→`-` by copying dot-free runs with `push_str` and a
                // `-` between them — no per-char UTF-8 decode. The token is an ASCII
                // identifier, so this is byte-identical to the former `chars()` copy.
                let mut runs = tok.split('.');
                if let Some(first) = runs.next() {
                    out.push_str(first);
                    for run in runs {
                        out.push('-');
                        out.push_str(run);
                    }
                }
            } else {
                out.push_str(tok);
            }
            out.push(')');
            out
        }) {
            Cow::Owned(s) => Cow::Owned(s),
            Cow::Borrowed(_) => Cow::Borrowed(value),
        }
    } else {
        Cow::Borrowed(value)
    }
}

#[derive(Debug, Hash, Eq, PartialEq, Deserialize, Serialize, Ord, PartialOrd)]
pub struct StyleSheetCss {
    pub css: String,
}

type PropertyMap = BTreeMap<u8, BTreeMap<u8, FxHashSet<StyleSheetProperty>>>;
type KeyframesMap = BTreeMap<String, BTreeMap<String, BTreeMap<String, Vec<(String, String)>>>>;
/// layer name -> Vec<(selector, property, value)> collected for `@layer` output.
type LayeredStyles = BTreeMap<String, String>;

fn serialize_properties<S>(
    properties: &BTreeMap<String, PropertyMap>,
    serializer: S,
) -> Result<S::Ok, S::Error>
where
    S: serde::Serializer,
{
    let mut files = BTreeMap::new();
    for (file, levels) in properties {
        let mut sorted_levels = BTreeMap::new();
        for (level, orders) in levels {
            let mut sorted_orders = BTreeMap::new();
            for (order, properties) in orders {
                let mut records = properties
                    .iter()
                    .map(|property| serde_json::to_vec(property).map(|bytes| (bytes, property)))
                    .collect::<Result<Vec<_>, _>>()
                    .map_err(serde::ser::Error::custom)?;
                records.sort_unstable_by(|left, right| left.0.cmp(&right.0));
                sorted_orders.insert(
                    order,
                    records
                        .into_iter()
                        .map(|(_, property)| property)
                        .collect::<Vec<_>>(),
                );
            }
            sorted_levels.insert(level, sorted_orders);
        }
        files.insert(file, sorted_levels);
    }
    files.serialize(serializer)
}

fn deserialize_btree_map_u8<'de, D>(
    deserializer: D,
) -> Result<BTreeMap<String, PropertyMap>, D::Error>
where
    D: Deserializer<'de>,
{
    let mut result: BTreeMap<String, PropertyMap> = BTreeMap::new();
    for (key, value) in BTreeMap::<
        String,
        BTreeMap<String, BTreeMap<String, FxHashSet<StyleSheetProperty>>>,
    >::deserialize(deserializer)?
    {
        let mut tmp_map: PropertyMap = BTreeMap::new();

        for (key, value) in value {
            let mut inner_tmp_map = BTreeMap::new();
            for (key, value) in value {
                inner_tmp_map.insert(key.parse().map_err(Error::custom)?, value);
            }
            tmp_map.insert(key.parse().map_err(Error::custom)?, inner_tmp_map);
        }

        result.insert(key, tmp_map);
    }

    Ok(result)
}
#[derive(Default, Deserialize, Serialize, Debug)]
pub struct StyleSheet {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub atom_plan: Option<BTreeSet<String>>,
    #[serde(
        deserialize_with = "deserialize_btree_map_u8",
        serialize_with = "serialize_properties",
        default
    )]
    pub properties: BTreeMap<String, PropertyMap>,
    #[serde(default)]
    pub css: BTreeMap<String, Vec<StyleSheetCss>>,
    #[serde(default)]
    pub keyframes: KeyframesMap,
    #[serde(default)]
    pub global_css_files: BTreeSet<String>,
    #[serde(default)]
    pub imports: BTreeMap<String, Vec<String>>,
    #[serde(default)]
    pub font_faces: BTreeMap<String, Vec<BTreeMap<String, String>>>,
    /// The cascade layers of each file, in the order the file first uses them
    #[serde(default)]
    pub layer_orders: BTreeMap<String, Vec<String>>,
    #[serde(skip)]
    pub theme: Theme,
}

impl StyleSheet {
    /// Borrow the sheet with its naming generation for build-cache fingerprints.
    pub fn export_snapshot(&self) -> impl Serialize + '_ {
        #[derive(Serialize)]
        struct Export<'a> {
            #[serde(flatten)]
            sheet: &'a StyleSheet,
            #[serde(rename = "atomNamingVersion")]
            atom_naming_version: u8,
        }

        Export {
            sheet: self,
            atom_naming_version: 3,
        }
    }

    #[allow(clippy::too_many_arguments)]
    pub fn add_property(
        &mut self,
        class_name: &str,
        property: &str,
        level: u8,
        value: &str,
        selector: Option<&StyleSelector>,
        style_order: Option<u8>,
        filename: Option<&str>,
    ) -> bool {
        self.add_property_with_layer(
            class_name,
            property,
            level,
            value,
            selector,
            style_order,
            filename,
            None,
        )
    }

    #[allow(clippy::too_many_arguments)]
    pub fn add_property_with_layer(
        &mut self,
        class_name: &str,
        property: &str,
        level: u8,
        value: &str,
        selector: Option<&StyleSelector>,
        style_order: Option<u8>,
        filename: Option<&str>,
        layer: Option<&str>,
    ) -> bool {
        self.insert_property(
            level,
            style_order,
            filename,
            StyleSheetProperty {
                class_name: class_name.to_string(),
                property: property.to_string(),
                value: value.to_string(),
                selector: selector.cloned(),
                layer: layer.map(ToString::to_string),
                typography: false,
                hoisted: false,
                order: 0,
            },
        )
    }

    fn insert_property(
        &mut self,
        level: u8,
        style_order: Option<u8>,
        filename: Option<&str>,
        mut prop: StyleSheetProperty,
    ) -> bool {
        freeze_atom_plan();
        if is_atom_hoist() && self.atom_plan.is_none() {
            self.atom_plan = atom_plan();
        }
        prop.hoisted =
            is_atom_hoist() && style_order != Some(0) && filename.is_some_and(is_hoisted_bucket);
        // register global css file for cache
        if let Some(
            StyleSelector::Global(_, file)
            | StyleSelector::At {
                file: Some(file), ..
            },
        ) = &prop.selector
        {
            // Probe with the borrowed `&str` first so the owned `String` is only
            // allocated on first registration, not on repeat (HMR/multi-property) calls.
            // Matches the borrow-probe-first pattern in add_import/add_font_face/add_css.
            if !self.global_css_files.contains(file.as_str()) {
                self.global_css_files.insert(file.clone());
            }
        }

        // Look the file bucket up once (one probe on the common existing-file path) and only
        // allocate the owned key `String` when the bucket has to be created for the first time.
        let filename_key = filename.unwrap_or_default();
        let bucket = match self.properties.get_mut(filename_key) {
            Some(bucket) => bucket,
            None => self.properties.entry(filename_key.to_string()).or_default(),
        };
        bucket
            .entry(style_order.unwrap_or(255))
            .or_default()
            .entry(level)
            .or_default()
            .insert(prop)
    }

    pub fn add_import(&mut self, file: &str, import: &str) {
        // Probe with the borrowed `&str` first so the owned `String` is only
        // allocated on first registration, not on repeat (HMR/multi-property) calls.
        if !self.global_css_files.contains(file) {
            self.global_css_files.insert(file.to_string());
        }
        let bucket = match self.imports.get_mut(file) {
            Some(bucket) => bucket,
            None => self.imports.entry(file.to_string()).or_default(),
        };
        if !bucket.iter().any(|written| written == import) {
            bucket.push(import.to_string());
        }
    }

    pub fn add_font_face(&mut self, file: &str, properties: &BTreeMap<String, String>) {
        // Probe with the borrowed `&str` first so the owned `String` is only
        // allocated on first registration, not on repeat (HMR/multi-property) calls.
        if !self.global_css_files.contains(file) {
            self.global_css_files.insert(file.to_string());
        }
        let bucket = match self.font_faces.get_mut(file) {
            Some(bucket) => bucket,
            None => self.font_faces.entry(file.to_string()).or_default(),
        };
        if !bucket.contains(properties) {
            bucket.push(properties.clone());
        }
    }

    pub fn add_css(&mut self, file: &str, css: &str) -> bool {
        // Probe with the borrowed `&str` first so the owned `String` is only
        // allocated on first registration, not on repeat (HMR/multi-property) calls.
        if !self.global_css_files.contains(file) {
            self.global_css_files.insert(file.to_string());
        }
        let bucket = match self.css.get_mut(file) {
            Some(bucket) => bucket,
            None => self.css.entry(file.to_string()).or_default(),
        };
        if bucket.iter().any(|written| written.css == css) {
            return false;
        }
        bucket.push(StyleSheetCss {
            css: css.to_string(),
        });
        if file == TAILWIND_PROPERTY_RULES_FILE {
            bucket.sort_unstable();
        }
        true
    }

    pub fn add_keyframes(
        &mut self,
        name: &str,
        keyframes: BTreeMap<String, Vec<(String, String)>>,
        filename: Option<&str>,
    ) -> bool {
        let filename_key = filename.unwrap_or_default();
        // Probe the outer filename key with borrowed &str first; allocate owned String only on miss.
        let inner_map = match self.keyframes.get_mut(filename_key) {
            Some(inner_map) => inner_map,
            None => self.keyframes.entry(filename_key.to_string()).or_default(),
        };
        // Probe the inner name key with borrowed &str first; allocate owned String only on miss.
        let map = match inner_map.get_mut(name) {
            Some(map) => map,
            None => inner_map.entry(name.to_string()).or_default(),
        };
        if map == &keyframes {
            return false;
        }
        map.clear();
        map.extend(keyframes);
        true
    }

    pub fn rm_global_css(&mut self, file: &str, single_css: bool) -> bool {
        if !self.global_css_files.contains(file) {
            return false;
        }
        self.global_css_files.remove(file);
        self.css.remove(file);

        self.font_faces.remove(file);
        // @import rules are per-source-file globalCss (keyed by raw filename),
        // like `css`/`font_faces`; clear them so an @import removed from source
        // does not linger across re-extraction (HMR).
        self.imports.remove(file);
        self.layer_orders.remove(file);
        // `file` is the RAW source filename (globalCss is per-source-file). Atoms
        // were bucketed by canonical(file) in update_styles, so global-selector
        // atom removal must read from the canonical bucket while still matching
        // the raw owner via `f == file` below.
        let property_key = if single_css {
            String::new()
        } else {
            canonical(file)
        };
        self.rm_global_atoms(file, &property_key);
        true
    }

    /// Drop the global-selector atoms `file` wrote into the `property_key` bucket.
    fn rm_global_atoms(&mut self, file: &str, property_key: &str) {
        let bucket_empty = if let Some(prop_map) = self.properties.get_mut(property_key) {
            for map in prop_map.values_mut() {
                for props in map.values_mut() {
                    props.retain(|prop| match prop.selector.as_ref() {
                        Some(
                            StyleSelector::Global(_, f) | StyleSelector::At { file: Some(f), .. },
                        ) => f != file,
                        _ => true,
                    });
                }
                // remove empty map
                if map.iter().all(|(_, v)| v.is_empty()) {
                    map.clear();
                }
            }
            prop_map.is_empty()
        } else {
            // Bucket absent entirely: treat as empty so it is (already) not present.
            true
        };
        if bucket_empty {
            self.properties.remove(property_key);
        }
    }

    /// Forget a deleted source file: everything it wrote globally and, when
    /// `drop_bucket` says no other file shares it, its whole `bucket`.
    ///
    /// Atoms other files share (the single-CSS sheet, a bucket other files
    /// collapse into) stay: nothing records which file added them, and a class
    /// no module references any more styles nothing. Returns whether the sheet
    /// changed.
    pub fn rm_file(&mut self, file: &str, bucket: &str, drop_bucket: bool) -> bool {
        // Global CSS of a single-CSS or global file sits in the shared bucket,
        // otherwise in the file's own one.
        let mut removed = self.rm_global_css(file, true);
        if removed {
            self.rm_global_atoms(file, bucket);
        }
        if drop_bucket {
            removed |= self.properties.remove(bucket).is_some();
            removed |= self.keyframes.remove(bucket).is_some();
        }
        removed
    }

    pub fn set_theme(&mut self, theme: Theme) {
        let length = theme.get_length_token_levels();
        let shadow = theme.get_shadow_token_levels();
        let first_length = length
            .keys()
            .filter_map(|token| {
                theme
                    .get_default_length_value(token)
                    .map(|value| (token.clone(), value.to_string()))
            })
            .collect();
        let first_shadow = shadow
            .keys()
            .filter_map(|token| {
                theme
                    .get_default_shadow_value(token)
                    .map(|value| (token.clone(), value.to_string()))
            })
            .collect();
        set_theme_token_levels(length, shadow);
        set_theme_token_values(first_length, first_shadow);
        set_typography_keys(theme.typography.keys().cloned().collect());
        set_color_tokens(theme.get_color_token_names());
        set_tailwind_css(&theme.tailwind_css);
        self.theme = theme;
    }

    pub fn update_styles(
        &mut self,
        styles: &FxHashSet<ExtractStyleValue>,
        filename: &str,
        single_css: bool,
    ) -> (bool, bool) {
        let _atom_mode = css::atom_hoist::AtomModeGuard::new(single_css);
        self.update_styles_in_bucket(styles, filename, single_css)
    }

    /// Update placement under the caller's effective mode; global buckets are not single-CSS mode.
    pub fn update_styles_in_bucket(
        &mut self,
        styles: &FxHashSet<ExtractStyleValue>,
        filename: &str,
        global_bucket: bool,
    ) -> (bool, bool) {
        let mut collected = false;
        let mut updated_base_style = false;
        freeze_atom_plan();
        if is_atom_hoist() && self.atom_plan.is_none() {
            self.atom_plan = atom_plan();
        }
        let name_scope = if global_bucket { None } else { Some(filename) };
        let bucket_scope = if global_bucket { None } else { Some(filename) };
        let atom_mode = is_atom_hoist();
        let shared_bucket = global_bucket || (atom_mode && is_hoisted_bucket(filename));
        let updates_shared = |order: Option<u8>| {
            order == Some(0)
                || (atom_mode && (shared_bucket || order.is_some_and(|order| order != 255)))
        };
        let mut rules: Vec<(&str, u32, &str)> = Vec::new();
        let mut imports: Vec<(&str, u32, &str)> = Vec::new();
        let mut font_faces: Vec<(&str, u32, &BTreeMap<String, String>)> = Vec::new();
        // Names are handed out in the order styles are first seen, so the
        // set is walked in a fixed order, not the hash order.
        let mut ordered: Vec<&ExtractStyleValue> = styles.iter().collect();
        ordered.sort_unstable();
        for style in ordered {
            match style {
                // A conditional `typography` preset: its class is the atom, and the
                // preset's declarations are emitted under the atom's selector.
                ExtractStyleValue::Static(st) if st.property() == "typography" => {
                    let (StyleProperty::ClassName(class_name)
                    | StyleProperty::Variable { class_name, .. }) = st.extract(name_scope);
                    // `preset|property:level,...` lists the properties declared
                    // directly beside the preset and the breakpoint each starts at
                    let (preset, yielded) = st
                        .value()
                        .split_once('|')
                        .unwrap_or_else(|| (st.value(), ""));
                    let yielded: Vec<(&str, u8)> = yielded
                        .split(',')
                        .filter_map(|item| {
                            let (property, level) = item.split_once(':')?;
                            Some((property, level.parse().ok()?))
                        })
                        .collect();
                    for (level, property, value) in
                        self.theme.typography_declarations(preset, st.level())
                    {
                        if yielded
                            .iter()
                            .any(|(yielded, from)| *yielded == property && level >= *from)
                        {
                            continue;
                        }
                        if self.insert_property(
                            level,
                            st.style_order(),
                            bucket_scope,
                            StyleSheetProperty {
                                class_name: class_name.clone(),
                                property: property.to_string(),
                                value,
                                selector: st.selector().cloned(),
                                // Under the declarations written directly, like the
                                // theme's typography classes, even when those only
                                // apply on a condition
                                layer: Some(st.layer().map_or_else(
                                    || TYPOGRAPHY_LAYER.to_string(),
                                    |layer| format!("{layer}.{TYPOGRAPHY_LAYER}"),
                                )),
                                typography: true,
                                hoisted: false,
                                order: 0,
                            },
                        ) {
                            collected = true;
                            if updates_shared(st.style_order()) {
                                updated_base_style = true;
                            }
                        }
                    }
                }
                ExtractStyleValue::Static(st) => {
                    let resolved_value = st.resolved_value();
                    let class_name = match st.extract(name_scope) {
                        StyleProperty::ClassName(cls)
                        | StyleProperty::Variable {
                            class_name: cls, ..
                        } => cls,
                    };

                    if self.insert_property(
                        st.level(),
                        st.style_order(),
                        bucket_scope,
                        StyleSheetProperty {
                            class_name,
                            property: st.property().to_string(),
                            value: resolved_value.into_owned(),
                            selector: st.selector().cloned(),
                            layer: st.layer().map(ToString::to_string),
                            typography: false,
                            hoisted: false,
                            order: st.order(),
                        },
                    ) {
                        collected = true;
                        if updates_shared(st.style_order()) {
                            updated_base_style = true;
                        }
                    }
                }
                ExtractStyleValue::Dynamic(dy) => {
                    if let Some(StyleProperty::Variable {
                        class_name,
                        variable_name,
                        ..
                    }) = style.extract(name_scope)
                        && {
                            // Build `var(<name>)` / `var(<name>) !important` without the
                            // `format!` `Arguments` machinery + its grow path: presize once and
                            // `push_str`. Byte-identical to the two `format!` calls it replaces.
                            let important = dy.important();
                            let mut dynamic_value = String::with_capacity(
                                "var(".len()
                                    + variable_name.len()
                                    + 1
                                    + if important { " !important".len() } else { 0 },
                            );
                            dynamic_value.push_str("var(");
                            dynamic_value.push_str(&variable_name);
                            dynamic_value.push(')');
                            if important {
                                dynamic_value.push_str(" !important");
                            }
                            self.add_property_with_layer(
                                &class_name,
                                dy.property(),
                                dy.level(),
                                &dynamic_value,
                                dy.selector(),
                                dy.style_order(),
                                bucket_scope,
                                dy.layer(),
                            )
                        }
                    {
                        collected = true;
                        if updates_shared(dy.style_order()) {
                            updated_base_style = true;
                        }
                    }
                }

                ExtractStyleValue::Keyframes(keyframes) => {
                    let name = match keyframes.extract(name_scope) {
                        StyleProperty::ClassName(cls)
                        | StyleProperty::Variable {
                            class_name: cls, ..
                        } => cls,
                    };
                    if self.add_keyframes(
                        &name,
                        keyframes
                            .keyframes
                            .iter()
                            .map(|(key, value)| {
                                // Presize the per-step Vec to the known property count so
                                // multi-property keyframe steps skip the intermediate grow-reallocs.
                                let mut props = Vec::with_capacity(value.len());
                                for style in value {
                                    props.push((
                                        style.property().to_string(),
                                        style.value().to_string(),
                                    ));
                                }
                                (key.clone(), props)
                            })
                            .collect(),
                        // Keyframes the code names are global, like the rules naming them
                        keyframes.name.as_ref().map_or(bucket_scope, |_| None),
                    ) {
                        collected = true;
                        updated_base_style |=
                            keyframes.name.is_some() || (atom_mode && global_bucket);
                    }
                }
                ExtractStyleValue::Css(cs) => {
                    if cs.file == TAILWIND_PROPERTY_RULES_FILE {
                        updated_base_style |= self.add_css(&cs.file, &cs.css);
                    } else {
                        rules.push((&cs.file, cs.order, &cs.css));
                    }
                }
                ExtractStyleValue::Typography(_) => {}
                ExtractStyleValue::Import(st) => imports.push((&st.file, st.order, &st.url)),
                ExtractStyleValue::FontFace(font) => {
                    font_faces.push((&font.file, font.order, &font.properties));
                }
                ExtractStyleValue::LayerOrder(order) => {
                    if self.layer_orders.get(&order.file) != Some(&order.layers) {
                        self.global_css_files.insert(order.file.clone());
                        self.layer_orders
                            .insert(order.file.clone(), order.layers.clone());
                        updated_base_style = true;
                    }
                }
            }
        }
        // Each file's global rules, imports and font faces in the order it writes them
        rules.sort_unstable();
        imports.sort_unstable();
        font_faces.sort_unstable();
        let rules_changed = replace_by_file(
            &mut self.css,
            &mut self.global_css_files,
            rules.into_iter().map(|(file, _, css)| {
                (
                    file,
                    StyleSheetCss {
                        css: css.to_string(),
                    },
                )
            }),
        );
        let imports_changed = replace_by_file(
            &mut self.imports,
            &mut self.global_css_files,
            imports
                .into_iter()
                .map(|(file, _, url)| (file, url.to_string())),
        );
        let font_faces_changed = replace_by_file(
            &mut self.font_faces,
            &mut self.global_css_files,
            font_faces
                .into_iter()
                .map(|(file, _, properties)| (file, properties.clone())),
        );
        (
            collected,
            updated_base_style || rules_changed || imports_changed || font_faces_changed,
        )
    }

    #[must_use]
    pub fn create_interface(
        &self,
        package_name: &str,
        color_interface_name: &str,
        typography_interface_name: &str,
        length_interface_name: &str,
        shadows_interface_name: &str,
        theme_interface_name: &str,
    ) -> String {
        // Collect a `BTreeSet<&str>` that borrows each key straight from the
        // theme via `String::as_str` — no per-key `String` clone; the set only
        // owns its tree nodes, not the key bytes. Unifies the four
        // near-identical key-collection blocks (color/typography/length/shadow
        // + the theme-variant set) so which keys go into which set stays
        // byte-identical while removing the copy-paste.
        fn collect_keys<'k>(keys: &mut dyn Iterator<Item = &'k String>) -> BTreeSet<&'k str> {
            keys.map(String::as_str).collect::<BTreeSet<&'k str>>()
        }

        let color_keys = collect_keys(
            &mut self
                .theme
                .colors
                .values()
                .flat_map(theme::ColorTheme::interface_keys),
        );
        let typography_keys = collect_keys(&mut self.theme.typography.keys());
        let length_keys = collect_keys(&mut self.theme.length.values().flat_map(|t| t.keys()));
        let shadows_keys = collect_keys(&mut self.theme.shadows.values().flat_map(|t| t.keys()));
        let shorthand_keys = get_custom_shorthand_names();

        if color_keys.is_empty()
            && typography_keys.is_empty()
            && length_keys.is_empty()
            && shadows_keys.is_empty()
            && shorthand_keys.is_empty()
        {
            String::new()
        } else {
            // `theme_keys` borrows `colors.keys()` into a `BTreeSet<&str>` — no
            // key clones, but building it still costs a tree allocation plus one
            // node insert per key. It is only consumed by the
            // `emit_keys(theme_keys, false)` below, so collect it lazily here: the
            // empty-theme early-return above never builds this set just to drop it.
            let theme_keys = collect_keys(&mut self.theme.colors.keys());
            // Single emitter parameterized by whether each key is prefixed with
            // `$` (color/length/shadow interfaces) or not (typography/theme).
            // The `$` path reuses one scratch `String` across keys; the plain
            // path feeds the key straight to `convert_interface_key` so its
            // allocation profile stays identical to the former `plain_keys`.
            let emit_keys = |keys: BTreeSet<&str>, dollar: bool| {
                // Presize the buffer from the known key count: each key emits its
                // (possibly `$`-prefixed) converted name plus `:null` and a `;`
                // separator. `keys.len() * 12` is a cheap lower-bound estimate that
                // removes the 0→8→16→… grow-realloc chain; output stays byte-identical.
                let mut contents = String::with_capacity(keys.len() * 12);
                // The `$`-prefix scratch is reused across every key. Presize it
                // once to `1 + longest key len` so the very first `push_str(key)`
                // never triggers the 1→N grow-realloc; thereafter it is reused with
                // no further reallocs. The `'$'` prefix is invariant, so seed it once
                // and only rewrite the suffix each key (`truncate(1)` keeps the `$`,
                // skipping a re-push per key); output stays byte-identical.
                let dollar_cap = 1 + keys.iter().map(|k| k.len()).max().unwrap_or(0);
                let mut dollar_key = String::with_capacity(dollar_cap);
                dollar_key.push('$');
                for key in keys {
                    if !contents.is_empty() {
                        contents.push(';');
                    }
                    if dollar {
                        dollar_key.truncate(1);
                        dollar_key.push_str(key);
                        contents.push_str(&convert_interface_key(&dollar_key));
                    } else {
                        contents.push_str(&convert_interface_key(key));
                    }
                    contents.push_str(":null");
                }
                contents
            };
            let shorthand_interface = if shorthand_keys.is_empty() {
                String::new()
            } else {
                format!(
                    "interface DevupCustomShorthands{{{}}}",
                    shorthand_keys
                        .iter()
                        .map(|key| format!("{}?:DevupProps[\"w\"]", convert_interface_key(key)))
                        .collect::<Vec<_>>()
                        .join(";")
                )
            };
            let shorthand_import = if shorthand_keys.is_empty() {
                String::new()
            } else {
                format!("import type{{DevupProps}}from\"{package_name}\";")
            };
            format!(
                "import \"{}\";{}declare module \"{}\"{{interface {}{{{}}}interface {}{{{}}}interface {}{{{}}}interface {}{{{}}}{}interface {}{{{}}}}}",
                package_name,
                shorthand_import,
                package_name,
                color_interface_name,
                emit_keys(color_keys, true),
                typography_interface_name,
                emit_keys(typography_keys, false),
                length_interface_name,
                emit_keys(length_keys, true),
                shadows_interface_name,
                emit_keys(shadows_keys, true),
                shorthand_interface,
                theme_interface_name,
                emit_keys(theme_keys, false)
            )
        }
    }
    fn create_style(&self, map: &BTreeMap<u8, FxHashSet<StyleSheetProperty>>) -> String {
        // Callers here discard layered output, so pass `None` to skip the
        // throwaway `BTreeMap` allocation (and the per-prop `String` clones it
        // would collect) entirely.
        self.create_style_with_layers(map, None)
    }

    // Generic over the per-level set element `P: Borrow<StyleSheetProperty>` so this one
    // implementation serves BOTH the owned `FxHashSet<StyleSheetProperty>` callers and the
    // borrowed `FxHashSet<&StyleSheetProperty>` base-style path in `create_css` — the latter
    // aggregates cross-file base props by reference (deduped by value in the set) instead of
    // deep-cloning every `StyleSheetProperty` (3 owned `String`s + `Option<StyleSelector>`).
    // Each `prop` here is a `&P`; `.borrow()` yields the `&StyleSheetProperty` all downstream
    // buckets already hold. Output is byte-identical.
    /// Layered properties are written with the same rules as the others, each
    /// layer on its own: into `layered_styles` when given, else as trailing
    /// `@layer` blocks.
    fn create_style_with_layers<P: std::borrow::Borrow<StyleSheetProperty>>(
        &self,
        map: &BTreeMap<u8, FxHashSet<P>>,
        mut layered_styles: Option<&mut LayeredStyles>,
    ) -> String {
        let mut css = self.create_layer_style(map, None);
        let layers: BTreeSet<&str> = map
            .values()
            .flatten()
            .filter_map(|prop| prop.borrow().layer.as_deref())
            .collect();
        for layer in layers {
            let layer_css = self.create_layer_style(map, Some(layer));
            match layered_styles.as_deref_mut() {
                // Typography stays nested in the origin it was written in, below
                // what that origin declares directly
                Some(layered) if layer != TYPOGRAPHY_LAYER => layered
                    .entry(layer.to_string())
                    .or_default()
                    .push_str(&layer_css),
                _ => push_fmt!(&mut css, "@layer {layer}{{{layer_css}}}"),
            }
        }
        css
    }

    /// The properties of `map` in `layer` (`None`: in no layer)
    fn create_layer_style<P: std::borrow::Borrow<StyleSheetProperty>>(
        &self,
        map: &BTreeMap<u8, FxHashSet<P>>,
        layer: Option<&str>,
    ) -> String {
        // Estimate ~64 bytes per property for pre-allocation
        let prop_count: usize = map.values().map(FxHashSet::len).sum();
        let mut current_css = String::with_capacity(prop_count * 64);
        let mut class_rules: Vec<(RuleOrder<'_>, Wrapper<'_>, &StyleSheetProperty)> =
            Vec::with_capacity(prop_count);
        let mut at_rules: Vec<(AtRuleOrder<'_>, Wrapper<'_>, &StyleSheetProperty)> = Vec::new();
        let mut global_props: Vec<GlobalProp<'_>> = Vec::new();
        for (level, props) in map {
            for prop in props {
                let prop: &StyleSheetProperty = prop.borrow();
                if prop.layer.as_deref() != layer {
                    continue;
                }
                match &prop.selector {
                    Some(StyleSelector::Global(selector, file)) => {
                        global_props.push((*level, selector.as_str(), file.as_str(), prop));
                    }
                    Some(StyleSelector::At {
                        kind,
                        query,
                        selector,
                        outer,
                        file,
                    }) => {
                        let wrapper = Wrapper {
                            level: *level,
                            at_rule: Some((outer.as_slice(), *kind, query.as_str())),
                        };
                        let selector = selector.as_deref();
                        if *level == 0
                            && *kind == AtRuleKind::Media
                            && query == "(hover:hover)"
                            && outer.is_empty()
                            && file.is_none()
                            && selector.is_some()
                        {
                            class_rules.push((
                                (selector_group(selector), *level, selector.unwrap_or("")),
                                wrapper,
                                prop,
                            ));
                            continue;
                        }
                        let chain = outer
                            .iter()
                            .map(|rule| (rule.kind, rule.query.as_str()))
                            .chain(std::iter::once((*kind, query.as_str())))
                            .map(|(kind, query)| (kind as u8, query_order(kind, query), query))
                            .collect();
                        at_rules.push((
                            (
                                chain,
                                selector_group(selector),
                                *level,
                                selector.unwrap_or(""),
                            ),
                            wrapper,
                            prop,
                        ));
                    }
                    Some(StyleSelector::Selector(selector)) => class_rules.push((
                        (selector_group(Some(selector)), *level, selector.as_str()),
                        Wrapper {
                            level: *level,
                            at_rule: None,
                        },
                        prop,
                    )),
                    None => class_rules.push((
                        (selector_group(None), *level, ""),
                        Wrapper {
                            level: *level,
                            at_rule: None,
                        },
                        prop,
                    )),
                }
            }
        }
        if !global_props.is_empty() {
            self.write_global_props(&mut current_css, global_props);
        }

        // Selector group (plain, then `SELECTOR_ORDER`) sorts before the breakpoint
        // level, so `:active` still follows a `:hover` set at a wider breakpoint while
        // one selector's responsive values keep ascending. Standalone level-0 hover
        // guards share that order without losing their media wrapper. Other at-rules,
        // including responsive hover guards, follow these rules and keep ordering by
        // condition, then selector group, then level.
        class_rules.sort_by(|a, b| {
            a.0.cmp(&b.0)
                .then_with(|| prop_cmp(a.2, b.2))
                .then_with(|| a.2.selector.cmp(&b.2.selector))
        });
        at_rules.sort_by(|a, b| a.0.cmp(&b.0).then_with(|| prop_cmp(a.2, b.2)));

        let mut open: Option<(Wrapper<'_>, Option<usize>)> = None;
        let mut open_rule: Option<&StyleSheetProperty> = None;
        for (wrapper, prop) in class_rules
            .iter()
            .map(|(_, wrapper, prop)| (*wrapper, *prop))
            .chain(at_rules.iter().map(|(_, wrapper, prop)| (*wrapper, *prop)))
        {
            if open.as_ref().is_none_or(|(current, _)| *current != wrapper) {
                if open_rule.take().is_some() {
                    current_css.push('}');
                }
                if let Some((_, Some(depth))) = open {
                    current_css.extend(std::iter::repeat_n('}', depth));
                }
                let depth = self.open_wrapper(&mut current_css, wrapper);
                open = Some((wrapper, depth));
            }
            if let Some((_, Some(_))) = open {
                if open_rule.is_some_and(|rule| rule.same_rule(prop)) {
                    current_css.push(';');
                } else {
                    if open_rule.is_some() {
                        current_css.push('}');
                    }
                    write_merge_selector(
                        &mut current_css,
                        &prop.class_name,
                        prop.selector.as_ref(),
                    );
                    current_css.push('{');
                    open_rule = Some(prop);
                }
                prop.write_declaration(&mut current_css);
            }
        }
        if open_rule.is_some() {
            current_css.push('}');
        }
        if let Some((_, Some(depth))) = open {
            current_css.extend(std::iter::repeat_n('}', depth));
        }
        current_css
    }

    fn break_point(&self, level: u8) -> u16 {
        self.theme
            .breakpoints
            .get(level as usize)
            .copied()
            .unwrap_or_else(|| self.theme.breakpoints.last().copied().unwrap_or(0))
    }

    /// Open the blocks `wrapper` needs and return how many to close, or `None`
    /// when the breakpoint and the media query can never hold together.
    fn open_wrapper(&self, css: &mut String, wrapper: Wrapper<'_>) -> Option<usize> {
        let mut rules: Vec<(AtRuleKind, Cow<'_, str>)> =
            wrapper
                .at_rule
                .map_or_else(Vec::new, |(outer, kind, query)| {
                    outer
                        .iter()
                        .map(|rule| (rule.kind, Cow::Borrowed(rule.query.as_str())))
                        .chain(std::iter::once((kind, Cow::Borrowed(query))))
                        .collect()
                });
        if wrapper.level > 0 {
            let bp_query = format!("(min-width:{}px)", self.break_point(wrapper.level));
            // The breakpoint folds into the outermost `@media` when one query can
            // express both; otherwise it wraps the whole chain.
            let combined = match rules.first() {
                Some((AtRuleKind::Media, query)) => combine_media_queries(&bp_query, query),
                _ => MediaCombination::Nest,
            };
            match combined {
                MediaCombination::Merged(merged) => rules[0].1 = Cow::Owned(merged),
                MediaCombination::Never => return None,
                MediaCombination::Nest => {
                    rules.insert(0, (AtRuleKind::Media, Cow::Owned(bp_query)));
                }
            }
        }
        for (kind, query) in &rules {
            let _ = write_at_rule(css, *kind, query);
            css.push('{');
        }
        Some(rules.len())
    }

    fn write_global_props(&self, css: &mut String, mut global_props: Vec<GlobalProp<'_>>) {
        // Same order as class rules: selector group before breakpoint level, so a
        // `:hover` set at a wider breakpoint still precedes `:active`. Within
        // them each file keeps the order it writes its declarations in, as the
        // later of two equally specific ones wins.
        global_props.sort_by(|a, b| {
            global_selector_group(a.1)
                .cmp(&global_selector_group(b.1))
                .then_with(|| a.0.cmp(&b.0))
                .then_with(|| a.2.cmp(b.2))
                .then_with(|| a.3.order.cmp(&b.3.order))
                .then_with(|| a.1.cmp(b.1))
                .then_with(|| a.3.property.cmp(&b.3.property))
                .then_with(|| a.3.value.cmp(&b.3.value))
        });
        if self.atom_plan.is_some() {
            // Dedup only adjacent declarations: red/blue/red must keep its last red.
            global_props.dedup_by(|a, b| {
                a.0 == b.0 && a.1 == b.1 && a.3.property == b.3.property && a.3.value == b.3.value
            });
        }

        let mut open_level: Option<u8> = None;
        let mut open_selector: Option<&str> = None;
        for (level, selector, _, prop) in global_props {
            if open_level != Some(level) {
                if open_selector.take().is_some() {
                    css.push('}');
                }
                if open_level.is_some_and(|open| open > 0) {
                    css.push('}');
                }
                if level > 0 {
                    push_fmt!(css, "@media(min-width:{}px){{", self.break_point(level));
                }
                open_level = Some(level);
            }
            if open_selector == Some(selector) {
                css.push(';');
            } else {
                if open_selector.is_some() {
                    css.push('}');
                }
                css.push_str(selector);
                css.push('{');
                open_selector = Some(selector);
            }
            prop.write_declaration(css);
        }
        if open_selector.is_some() {
            css.push('}');
        }
        if open_level.is_some_and(|open| open > 0) {
            css.push('}');
        }
    }

    #[inline]
    fn create_header() -> &'static str {
        license_header(css::license_banner::is_license_banner())
    }

    #[must_use]
    pub fn create_css(&self, filename: Option<&str>, import_main_css: bool) -> String {
        let mut css = String::with_capacity(4096);
        let header = Self::create_header();
        css.push_str(header);
        // An import written again takes effect where it is written last
        let imports: Vec<&String> = self.imports.values().flatten().collect();
        for (index, import) in imports.iter().enumerate() {
            if imports[index + 1..].contains(import) {
                continue;
            }
            if import.starts_with('"') {
                push_fmt!(&mut css, "@import {import};");
            } else {
                push_fmt!(&mut css, "@import \"{import}\";");
            }
        }

        let write_global = filename.is_none();

        if write_global {
            let mut style_orders: BTreeSet<u8> = BTreeSet::new();
            // Aggregate the `order == 0` base props by BORROWED reference rather than
            // deep-cloning each `StyleSheetProperty` (3 owned `String`s + selector) just to
            // hand `create_style_with_layers` refs it would only borrow. The set element is
            // `&StyleSheetProperty`, so cross-file dedup is preserved (values hash/eq the same
            // as the owned set), and the emitted CSS stays byte-identical.
            let mut base_styles = BTreeMap::<u8, FxHashSet<&StyleSheetProperty>>::new();
            self.properties.values().for_each(|map| {
                // Single walk of the top-level order map: record non-empty style
                // orders AND fold the `order == 0` base bucket in the same pass,
                // dropping the separate `map.get(&0)` probe per file. Output is
                // byte-identical (same `style_orders` set and `base_styles` map).
                for (order, props) in map {
                    if !props.is_empty() {
                        style_orders.insert(*order);
                    }
                    if *order == 0 {
                        props.iter().for_each(|prop| {
                            base_styles
                                .entry(*prop.0)
                                .or_default()
                                .extend(prop.1.iter());
                        });
                    }
                }
            });
            // default
            style_orders.remove(&255);
            // base style

            let theme_css = self.theme.to_css();
            let has_base = style_orders.remove(&0);
            let has_theme = !theme_css.is_empty();
            let has_orders = !style_orders.is_empty();
            if has_base || has_theme || has_orders {
                css.push_str("@layer ");
                let mut first = if has_base {
                    css.push('b');
                    false
                } else {
                    true
                };
                if has_theme {
                    if !first {
                        css.push(',');
                    }
                    css.push('t');
                    first = false;
                }
                for v in &style_orders {
                    if !first {
                        css.push(',');
                    }
                    first = false;
                    push_fmt!(&mut css, "o{v}");
                }
                css.push(';');
            }
            if !theme_css.is_empty() {
                push_fmt!(&mut css, "@layer t{{{theme_css}}}");
            }
            // One source file extracted under multiple passes (e.g. Next
            // server + client compilations) registers identical @font-face rules
            // under multiple file keys; emit each distinct rule only once, where it
            // is written last, as the last of equal rules is the one used.
            let font_faces: Vec<&BTreeMap<String, String>> =
                self.font_faces.values().flatten().collect();
            for (index, font_face) in font_faces.iter().enumerate() {
                if font_faces[index + 1..].contains(font_face) {
                    continue;
                }
                css.push_str("@font-face{");
                let mut first = true;
                for (key, value) in *font_face {
                    if !first {
                        css.push(';');
                    }
                    first = false;
                    push_fmt!(&mut css, "{key}:{value}");
                }
                css.push('}');
            }

            // global css
            for _css in self.css.values() {
                for _css in _css {
                    css.push_str(&_css.css);
                }
            }

            // Collect layered styles while creating base CSS
            let mut layered_styles: LayeredStyles = BTreeMap::new();
            let base_css = if self.atom_plan.is_some() {
                let base_styles: BTreeMap<u8, FxHashSet<StyleSheetProperty>> = base_styles
                    .iter()
                    .map(|(level, props)| {
                        (
                            *level,
                            props.iter().map(|prop| prop.emission_identity()).collect(),
                        )
                    })
                    .collect();
                self.create_style_with_layers(&base_styles, Some(&mut layered_styles))
            } else {
                self.create_style_with_layers(&base_styles, Some(&mut layered_styles))
            };
            if !base_css.is_empty() {
                push_fmt!(&mut css, "@layer b{{{base_css}}}");
            }

            // Declare the custom layers in the order files first use them, as the
            // later layer wins, then any others; then their styles
            let mut layer_names: Vec<&str> = Vec::new();
            for name in self
                .layer_orders
                .values()
                .flatten()
                .map(String::as_str)
                .chain(layered_styles.keys().map(String::as_str))
            {
                if !layer_names.contains(&name) {
                    layer_names.push(name);
                }
            }
            if !layer_names.is_empty() {
                push_fmt!(&mut css, "@layer {};", layer_names.join(","));
            }
            for (layer_name, layer_css) in &layered_styles {
                push_fmt!(&mut css, "@layer {layer_name}{{{layer_css}}}");
            }
            // Atom hoisting: emit shared (hoisted) order!=0 atoms into the global
            // stylesheet, aggregated across every file and deduplicated by atom
            // identity (class_name).
            {
                let mut aggregated: BTreeMap<u8, BTreeMap<u8, FxHashSet<StyleSheetProperty>>> =
                    BTreeMap::new();
                for property_map in self.properties.values() {
                    for (style_order, level_map) in property_map {
                        if *style_order == 0 {
                            continue;
                        }
                        for (level, props) in level_map {
                            for prop in props {
                                if prop.hoisted {
                                    aggregated
                                        .entry(*style_order)
                                        .or_default()
                                        .entry(*level)
                                        .or_default()
                                        .insert(prop.emission_identity());
                                }
                            }
                        }
                    }
                }
                for (style_order, map) in aggregated {
                    let current_css = self.create_style(&map);
                    if style_order == 255 {
                        css.push_str(&current_css);
                    } else {
                        push_fmt!(&mut css, "@layer o{style_order}{{{current_css}}}");
                    }
                }
            }
        } else {
            // avoid inline import issue (vite plugin)
            if import_main_css {
                // import global css
                css.push_str("@import \"./devup-ui.css\";");
            }
        }

        // Bind the `Option<&str>` filename key once: both the keyframes and
        // properties lookups below use the same `""`-defaulted key, so computing
        // `unwrap_or_default()` a single time removes the duplicated call and
        // documents that both maps are keyed identically.
        let fkey = filename.unwrap_or_default();
        if let Some(keyframes) = self.keyframes.get(fkey) {
            for (name, map) in keyframes {
                push_fmt!(&mut css, "@keyframes {name}{{");
                for (key, props) in map {
                    push_fmt!(&mut css, "{key}{{");
                    let mut first = true;
                    for (k, v) in props {
                        if !first {
                            css.push(';');
                        }
                        first = false;
                        push_fmt!(&mut css, "{k}:{v}");
                    }
                    css.push('}');
                }
                css.push('}');
            }
        }

        // order
        if let Some(maps) = self.properties.get(fkey) {
            for (style_order, map) in maps {
                if *style_order == 0 {
                    // base style was created in global css
                    continue;
                }
                // Under atom hoisting, hoisted atoms were emitted globally; the
                // per-route chunk keeps only its route-private atoms.
                let current_css = {
                    // Common case: none of this map's atoms were hoisted, so the
                    // filtered map would equal the original — skip the clone-collect
                    // entirely and borrow `map` directly.
                    let any_hoisted = map.values().flatten().any(|prop| prop.hoisted);
                    if any_hoisted {
                        let filtered: BTreeMap<u8, FxHashSet<StyleSheetProperty>> = map
                            .iter()
                            .filter_map(|(level, props)| {
                                let kept: FxHashSet<StyleSheetProperty> =
                                    props.iter().filter(|prop| !prop.hoisted).cloned().collect();
                                (!kept.is_empty()).then_some((*level, kept))
                            })
                            .collect();
                        if filtered.is_empty() {
                            continue;
                        }
                        self.create_style(&filtered)
                    } else {
                        self.create_style(map)
                    }
                };

                if !current_css.is_empty() {
                    // order style 255 is user css
                    if *style_order == 255 {
                        css.push_str(&current_css);
                    } else {
                        push_fmt!(&mut css, "@layer o{style_order}{{{current_css}}}");
                    }
                }
            }
        }
        without_bare_header(css, header)
    }
}

/// Put the entries of each file written in `entries` in place of the ones it
/// had, and tell whether any changed
fn replace_by_file<'a, T: PartialEq>(
    map: &mut BTreeMap<String, Vec<T>>,
    global_css_files: &mut BTreeSet<String>,
    entries: impl Iterator<Item = (&'a str, T)>,
) -> bool {
    let mut by_file: BTreeMap<&str, Vec<T>> = BTreeMap::new();
    for (file, entry) in entries {
        by_file.entry(file).or_default().push(entry);
    }
    let mut changed = false;
    for (file, entries) in by_file {
        global_css_files.insert(file.to_string());
        if map.get(file) != Some(&entries) {
            map.insert(file.to_string(), entries);
            changed = true;
        }
    }
    changed
}

#[cfg(test)]
#[allow(clippy::expect_used, clippy::unwrap_used)]
mod tests {
    use crate::theme::{ColorTheme, Typography};

    use super::*;
    use css::{class_map::reset_class_map, file_map::reset_file_map};
    use extractor::extract_style::extract_static_style::{
        ExtractStaticStyle, ThemeTokenResolution,
    };
    use extractor::{ExtractOption, extract};
    use insta::assert_debug_snapshot;

    use rstest::rstest;
    use rustc_hash::FxHashSet;
    use serial_test::serial;

    #[test]
    #[serial]
    fn export_snapshot_totally_orders_complete_property_records() {
        let _state = css::test_state::TestStateGuard::new();
        // Given an explicitly noncanonical set, including ties in both existing Ord impls.
        let (properties, expected) = (0..8)
            .find_map(|salt| {
                let properties: FxHashSet<_> = (0..64)
                    .map(|i| StyleSheetProperty {
                        class_name: format!("{salt}-{}", i & 1),
                        property: "color".into(),
                        value: "red".into(),
                        selector: Some(StyleSelector::Global("body".into(), (i & 32).to_string())),
                        layer: Some((i & 2).to_string()),
                        typography: i & 4 != 0,
                        hoisted: i & 8 != 0,
                        order: i & 16,
                    })
                    .collect();
                let actual: Vec<_> = properties
                    .iter()
                    .map(|p| serde_json::to_string(p).unwrap())
                    .collect();
                let mut expected = actual.clone();
                expected.sort();
                (actual != expected).then_some((properties, expected))
            })
            .expect("fixture must expose noncanonical hash iteration");
        let mut sheet = StyleSheet::default();
        sheet.properties.insert(
            String::new(),
            BTreeMap::from([(0, BTreeMap::from([(0, properties)]))]),
        );
        let css = sheet.create_css(None, false);
        // When
        let raw = serde_json::to_string(&sheet.export_snapshot()).unwrap();
        // Then: compare raw array bytes, preserving all 64 unequal records.
        assert!(
            raw.contains(&format!("\"0\":[{}]", expected.join(","))),
            "{raw}"
        );
        assert_eq!(sheet.create_css(None, false), css);
    }

    #[rstest]
    #[serial]
    #[case("1px", "1px")]
    #[case("$var", "var(--var)")]
    #[case("$var $var", "var(--var) var(--var)")]
    #[case("1px solid $red", "1px solid var(--red)")]
    // Test dot notation theme variables (e.g., $primary.100)
    // Dots should be converted to dashes for CSS variable names
    #[case("$primary.100", "var(--primary-100)")]
    #[case("$gray.200 $blue.500", "var(--gray-200) var(--blue-500)")]
    #[case("1px solid $border.primary", "1px solid var(--border-primary)")]
    #[case("$-", "$-")]
    #[case("$text-primary", "var(--text-primary)")]
    #[case("1px solid $line-color.100", "1px solid var(--line-color-100)")]
    // Test deep nested dot notation
    #[case("$color.brand.primary.100", "var(--color-brand-primary-100)")]
    fn test_convert_theme_variable_value(#[case] input: &str, #[case] expected: &str) {
        assert_eq!(convert_theme_variable_value(input), expected);
    }

    #[rstest]
    #[case(r#"{"name":"a","version":"1.0.83","b":1}"#, "1.0.83")]
    #[case("{\n  \"version\": \"2.3.4\",\n  \"x\": 1\n}", "2.3.4")]
    #[case(r#"{"name":"a"}"#, "unknown")]
    #[case(r#"{"version":1}"#, "unknown")]
    #[case("not json", "unknown")]
    fn test_package_version(#[case] manifest: &str, #[case] expected: &str) {
        assert_eq!(package_version(manifest), expected);
    }

    #[test]
    fn test_header_names_the_published_version() {
        // `@devup-ui/wasm`'s package.json holds the npm version; the old line
        // split left the JSON comma in it (`v1.0.83,`).
        let version = package_version(include_str!("../../../bindings/devup-ui-wasm/package.json"));
        assert!(
            compile_regex(r"^\d+\.\d+\.\d+").is_match(&version),
            "{version}"
        );
        assert_eq!(
            license_header(true),
            format!("/*! devup-ui v{version} | Apache License 2.0 | https://devup-ui.com */")
        );
        assert_eq!(license_header(false), "");
    }

    #[test]
    fn test_without_bare_header() {
        assert_eq!(without_bare_header(HEADER.clone(), &HEADER), "");
        assert_eq!(without_bare_header(String::new(), ""), "");
        assert_eq!(
            without_bare_header(format!("{}a{{}}", *HEADER), &HEADER),
            format!("{}a{{}}", *HEADER)
        );
    }

    #[test]
    #[serial]
    fn test_license_banner_option() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        // A sheet without rules ships nothing, banner or not
        assert_eq!(sheet.create_css(None, false), "");
        assert_eq!(sheet.create_css(Some("a.tsx"), false), "");
        sheet.add_property("a", "color", 0, "red", None, Some(255), None);
        // On by default
        let with_banner = sheet.create_css(None, false);
        assert_eq!(with_banner, format!("{}.a{{color:red}}", *HEADER));
        // The per-file sheet keeps importing the shared base, banner or not
        assert_eq!(
            sheet.create_css(Some("other.tsx"), true),
            format!("{}@import \"./devup-ui.css\";", *HEADER)
        );
        css::license_banner::set_license_banner(false);
        assert_eq!(sheet.create_css(None, false), ".a{color:red}");
        assert_eq!(
            sheet.create_css(Some("other.tsx"), true),
            "@import \"./devup-ui.css\";"
        );
        assert_eq!(sheet.create_css(Some("other.tsx"), false), "");
        css::license_banner::set_license_banner(true);
        assert_eq!(sheet.create_css(None, false), with_banner);
    }

    /// `StyleX` `when.*()` conditions follow the plain rule in the order
    /// `StyleX` gives them, ahead of the pseudo-classes they share a
    /// specificity with
    #[test]
    #[serial]
    fn test_stylex_condition_order() {
        let _state = css::test_state::TestStateGuard::new();
        css::license_banner::set_license_banner(false);
        let mut sheet = StyleSheet::default();
        for (class, value, selector) in [
            ("h", "gray", Some("&:hover")),
            ("s", "teal", Some("&&:where(:has(~ .m:hover))")),
            ("d", "blue", Some("&&:where(:has(.m:focus))")),
            ("b", "black", None),
            ("o", "pink", Some("&&:where(.m:hover ~ *)")),
            ("a", "red", Some("&&:where(.m:hover *)")),
            (
                "y",
                "green",
                Some("&&:where(.m:active ~ *, :has(~ .m:active))"),
            ),
            ("w", "white", Some("&&:hover")),
        ] {
            let selector = selector.map(|selector| StyleSelector::Selector(selector.to_string()));
            sheet.add_property(class, "color", 0, value, selector.as_ref(), Some(255), None);
        }
        insta::assert_snapshot!(sheet.create_css(None, false));
        css::license_banner::set_license_banner(true);
    }

    #[test]
    #[serial]
    fn test_create_css_sort_test() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        sheet.add_property("test", "background-color", 1, "red", None, None, None);
        sheet.add_property("test", "background", 1, "some", None, None, None);
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        let mut sheet = StyleSheet::default();
        sheet.add_property("test", "border", 0, "1px solid", None, None, None);
        sheet.add_property("test", "border-color", 0, "red", None, None, None);
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());
    }

    #[test]
    #[serial]
    fn test_compute_hoisted_atoms_skips_base_style_order() {
        let _state = css::test_state::TestStateGuard::new();
        css::atom_hoist::restore_atom_plan(None);
        css::atom_hoist::set_atom_hoist(Some(1));
        css::file_routes::set_file_routes(std::collections::HashMap::from([(
            "test.tsx".to_string(),
            std::collections::HashSet::from([0u32]),
        )]));
        let mut sheet = StyleSheet::default();
        sheet.add_property("base", "color", 0, "red", None, Some(0), Some("test.tsx"));
        assert!(css::atom_hoist::is_hoisted_bucket("test.tsx"));

        let global_css = sheet.create_css(None, false);
        let file_css = sheet.create_css(Some("test.tsx"), false);

        assert!(
            global_css.contains(concat!("@layer b{.base{", "color:red", "}}")),
            "{global_css}"
        );
        assert_eq!(global_css.matches("color:red").count(), 1, "{global_css}");
        assert!(!file_css.contains("color:red"), "{file_css}");
    }

    #[test]
    #[serial]
    fn create_css_atom_hoisting_emission() {
        use css::atom_hoist::set_atom_hoist;
        use css::file_routes::{reset_file_routes, set_file_routes};
        use std::collections::{HashMap, HashSet};
        let _state = css::test_state::TestStateGuard::new();

        reset_class_map();
        reset_file_map();
        reset_file_routes();
        css::atom_hoist::restore_atom_plan(None);
        let mut routes = HashMap::new();
        routes.insert("a.tsx".to_string(), HashSet::from([0u32, 1]));
        routes.insert("b.tsx".to_string(), HashSet::from([0u32, 1]));
        routes.insert("private.tsx".to_string(), HashSet::from([0u32]));
        set_file_routes(routes);
        set_atom_hoist(Some(2));

        let mut sheet = StyleSheet::default();
        // Hoisted user atom (style_order 255), in both files.
        sheet.add_property("hu", "color", 0, "red", None, Some(255), Some("a.tsx"));
        sheet.add_property("hu", "color", 0, "red", None, Some(255), Some("b.tsx"));
        // Hoisted ordered atom (style_order 1) -> emitted as `@layer o1`.
        sheet.add_property("ho", "padding", 0, "1px", None, Some(1), Some("a.tsx"));
        sheet.add_property("ho", "padding", 0, "1px", None, Some(1), Some("b.tsx"));
        // Base style (style_order 0) -> exercises the style_order == 0 skips.
        sheet.add_property("hb", "margin", 0, "0", None, Some(0), Some("a.tsx"));
        // Hoisted layered global atom (style_order 2). Hoist emission does not
        // collect custom layers, so create_style emits this directly in o2.
        let ga = StyleSelector::Global("div".to_string(), "a.tsx".to_string());
        sheet.add_property_with_layer(
            "hg",
            "border-radius",
            0,
            "9px",
            Some(&ga),
            Some(2),
            Some("a.tsx"),
            Some("lyr"),
        );
        let gb = StyleSelector::Global("div".to_string(), "b.tsx".to_string());
        sheet.add_property_with_layer(
            "hg",
            "border-radius",
            0,
            "9px",
            Some(&gb),
            Some(2),
            Some("b.tsx"),
            Some("lyr"),
        );
        let at = StyleSelector::At {
            kind: AtRuleKind::Media,
            query: "(hover:hover)".to_string(),
            selector: None,
            outer: vec![],
            file: None,
        };
        sheet.add_property(
            "atr",
            "color",
            1,
            "blue",
            Some(&at),
            Some(255),
            Some("private.tsx"),
        );

        let global_css = sheet.create_css(None, false);
        assert!(
            global_css.contains("@layer o1"),
            "hoisted order-1 atom must emit @layer o1: {global_css}"
        );

        // Per-route chunk for a.tsx: every one of its atoms was hoisted, so the
        // chunk keeps none of them (exercises the all-hoisted skip).
        let chunk_css = sheet.create_css(Some("a.tsx"), false);
        assert!(
            !chunk_css.contains("@layer o1"),
            "hoisted atoms must not duplicate into the per-route chunk: {chunk_css}"
        );
        assert!(
            !chunk_css.contains("padding:1px"),
            "hoisted padding atom must not be in the chunk: {chunk_css}"
        );
        let chunk_css = sheet.create_css(Some("private.tsx"), false);
        // The responsive at-rule wrapper AND its property must both be emitted
        // (exercises the break-point at-rule path).
        assert!(
            chunk_css.contains("hover:hover"),
            "at-rule wrapper must be emitted: {chunk_css}"
        );
        assert!(
            chunk_css.contains("blue"),
            "at-rule property must be written: {chunk_css}"
        );

        set_atom_hoist(None);
        reset_file_routes();
        css::atom_hoist::restore_atom_plan(None);
    }

    #[test]
    #[serial]
    fn create_css_hoists_layered_global_atom_as_direct_css() {
        use css::atom_hoist::set_atom_hoist;
        use css::file_routes::{get_file_routes, set_file_routes};
        use std::collections::{HashMap, HashSet};
        let _state = css::test_state::TestStateGuard::new();

        let previous_threshold = css::atom_hoist::atom_hoist_threshold();
        let previous_plan = atom_plan();
        css::atom_hoist::restore_atom_plan(None);
        let previous_routes = get_file_routes();
        set_atom_hoist(Some(1));
        set_file_routes(HashMap::from([(
            "test.tsx".to_string(),
            HashSet::from([0u32]),
        )]));

        let mut sheet = StyleSheet::default();
        sheet.add_property_with_layer(
            "hg",
            "border-radius",
            0,
            "9px",
            Some(&StyleSelector::Global(
                "div".to_string(),
                "test.tsx".to_string(),
            )),
            Some(2),
            Some("test.tsx"),
            Some("components"),
        );

        let css = sheet.create_css(None, false);
        set_atom_hoist(previous_threshold);
        set_file_routes(previous_routes);
        css::atom_hoist::restore_atom_plan(previous_plan);

        assert!(
            css.contains("@layer o2{@layer components{div{border-radius:9px}}}"),
            "layered global hoist must keep its layer: {css}"
        );
    }

    #[test]
    #[serial]
    fn rm_file_drops_what_only_the_file_wrote() {
        let _state = css::test_state::TestStateGuard::new();
        let global = |file: &str| Some(StyleSelector::Global("body".to_string(), file.to_string()));
        let mut sheet = StyleSheet::default();
        // Given: a file's own bucket, keyframes and global CSS in both buckets.
        sheet.add_property("a", "color", 0, "red", None, None, Some("a.tsx"));
        sheet.add_property(
            "b",
            "margin",
            0,
            "0",
            global("a.tsx").as_ref(),
            Some(0),
            None,
        );
        sheet.add_property(
            "c",
            "padding",
            0,
            "0",
            global("a.tsx").as_ref(),
            Some(0),
            Some("root.tsx"),
        );
        sheet.add_property("d", "color", 0, "blue", None, None, Some("root.tsx"));
        sheet.add_keyframes("spin", BTreeMap::new(), Some("a.tsx"));
        sheet.add_css("a.tsx", "html { gap: 1px }");

        // When / Then: a file collapsed into `root.tsx` takes only its global CSS.
        assert!(sheet.rm_file("a.tsx", "root.tsx", false));
        let css = sheet.create_css(None, false) + &sheet.create_css(Some("root.tsx"), false);
        assert!(
            !css.contains("margin:0") && !css.contains("padding:0") && !css.contains("gap: 1px"),
            "{css}"
        );
        assert!(css.contains("color:blue"), "{css}");
        assert!(sheet.properties.contains_key("a.tsx"));

        // When / Then: the file's own bucket goes when no other file shares it.
        assert!(sheet.rm_file("a.tsx", "a.tsx", true));
        assert!(!sheet.properties.contains_key("a.tsx"));
        assert!(!sheet.keyframes.contains_key("a.tsx"));
        assert!(!sheet.rm_file("a.tsx", "a.tsx", true));
        assert!(!sheet.rm_file("a.tsx", "a.tsx", false));
    }

    // Under single-importer collapse, a collapsed file's globalCss atoms are
    // bucketed by canonical(file). rm_global_css(raw) must therefore clear them
    // from the CANONICAL bucket (matching the raw owner via f == file), and must
    // NOT touch the bucket-root's own global atoms.
    #[test]
    #[serial]
    fn rm_global_css_clears_collapsed_globals_from_canonical_bucket() {
        use css::file_map::{reset_canonical_map, set_canonical_map};
        let _state = css::test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        reset_canonical_map();
        let mut m = css::file_map::CanonicalMap::default();
        m.insert("child.tsx".to_string(), "parent.tsx".to_string());
        set_canonical_map(m);

        let mut sheet = StyleSheet::default();
        // child's own globalCss: @font-face + a global selector, bucketed by
        // canonical(child) == "parent.tsx".
        sheet.add_font_face(
            "child.tsx",
            &BTreeMap::from([("font-family".to_string(), "D2Coding".to_string())]),
        );
        sheet.add_property(
            "c1",
            "border-radius",
            0,
            "10px",
            Some(&StyleSelector::Global(
                "pre".to_string(),
                "child.tsx".to_string(),
            )),
            Some(0),
            Some("parent.tsx"),
        );
        // parent's own global selector in the SAME canonical bucket.
        sheet.add_property(
            "p1",
            "border-radius",
            0,
            "5px",
            Some(&StyleSelector::Global(
                "div".to_string(),
                "parent.tsx".to_string(),
            )),
            Some(0),
            Some("parent.tsx"),
        );

        // Clearing child's globalCss must remove ONLY child's contributions.
        sheet.rm_global_css("child.tsx", false);
        let css = sheet.create_css(None, false);
        reset_canonical_map();

        assert!(
            !css.contains("D2Coding"),
            "child @font-face not cleared: {css}"
        );
        assert!(
            !css.contains("border-radius:10px"),
            "child global atom not cleared from canonical bucket: {css}"
        );
        assert!(
            css.contains("border-radius:5px"),
            "parent global atom wrongly cleared: {css}"
        );
    }

    // A single source file extracted under multiple passes (e.g. Next server +
    // client compilations) registers the SAME @font-face under multiple file
    // keys. The emitted CSS must contain each distinct @font-face only ONCE.
    #[test]
    #[serial]
    fn font_faces_deduplicated_across_file_keys() {
        let _state = css::test_state::TestStateGuard::new();
        let props = BTreeMap::from([
            ("font-family".to_string(), "Roboto".to_string()),
            ("src".to_string(), "url(/r.woff2)".to_string()),
        ]);
        let mut sheet = StyleSheet::default();
        sheet.add_font_face("a.tsx", &props);
        sheet.add_font_face("b.tsx", &props);
        let css = sheet.create_css(None, false);
        assert_eq!(
            css.matches("@font-face{").count(),
            1,
            "duplicate @font-face must be emitted once: {css}"
        );
    }

    // rm_global_css clears a file's globalCss before it is re-added on the next
    // extraction (HMR). It must also drop the file's @import rules, otherwise an
    // @import removed from source lingers until restart.
    #[test]
    #[serial]
    fn rm_global_css_clears_imports() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        sheet.add_import("a.tsx", "\"https://example.com/stale.css\"");
        assert!(sheet.create_css(None, false).contains("stale.css"));
        sheet.rm_global_css("a.tsx", false);
        let css = sheet.create_css(None, false);
        assert!(
            !css.contains("stale.css"),
            "rm_global_css must clear stale @import: {css}"
        );
    }
    #[test]
    #[serial]
    fn test_create_css_with_selector_sort_test() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "background-color",
            1,
            "red",
            Some(&"hover".into()),
            None,
            None,
        );
        sheet.add_property("test", "background-color", 1, "some", None, None, None);
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        let mut sheet = StyleSheet::default();
        sheet.add_property("test", "background-color", 1, "red", None, None, None);
        sheet.add_property(
            "test",
            "background-color",
            1,
            "some",
            Some(&"hover".into()),
            None,
            None,
        );
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        let mut sheet = StyleSheet::default();
        sheet.add_property("test", "background-color", 1, "red", None, None, None);
        sheet.add_property("test", "background", 1, "some", None, None, None);
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());
    }
    #[test]
    #[serial]
    fn test_create_css_with_basic_sort_test() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        sheet.add_property("test", "background-color", 1, "red", None, Some(0), None);
        sheet.add_property("test", "background", 1, "some", None, None, None);
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        let mut sheet = StyleSheet::default();
        sheet.add_property("test", "border", 0, "1px solid", None, None, None);
        sheet.add_property("test", "border-color", 0, "red", None, Some(0), None);
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        let mut sheet = StyleSheet::default();
        sheet.add_property("test", "display", 0, "flex", None, Some(0), None);
        sheet.add_property("test", "display", 0, "block", None, None, None);
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());
    }

    #[test]
    #[serial]
    fn test_create_css_with_selector_and_basic_sort_test() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "background-color",
            1,
            "red",
            Some(&"hover".into()),
            None,
            None,
        );
        sheet.add_property("test", "background-color", 1, "some", None, Some(0), None);
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        let mut sheet = StyleSheet::default();
        sheet.add_property("test", "display", 0, "flex", None, Some(0), None);
        sheet.add_property("test", "display", 0, "none", None, None, None);
        sheet.add_property("test", "display", 2, "flex", None, None, None);
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());
    }

    #[rstest]
    #[case("border-width", "border-top-width")]
    #[case("place-items", "align-items")]
    #[case("border", "border-top-width")]
    #[case("overflow", "overflow-x")]
    #[case("padding", "padding-top")]
    #[serial]
    fn longhand_rule_follows_its_shorthand(#[case] shorthand: &str, #[case] longhand: &str) {
        let _state = css::test_state::TestStateGuard::new();
        for selector in [None, Some(StyleSelector::from("hover"))] {
            for (first, second) in [(shorthand, longhand), (longhand, shorthand)] {
                let mut sheet = StyleSheet::default();
                sheet.add_property("a", first, 0, "1px", selector.as_ref(), None, None);
                sheet.add_property("b", second, 0, "2px", selector.as_ref(), None, None);
                sheet.add_property("c", first, 1, "1px", selector.as_ref(), Some(1), None);
                sheet.add_property("d", second, 1, "2px", selector.as_ref(), Some(1), None);
                let css = sheet.create_css(None, false);
                let at = |property: &str| css.find(&format!("{{{property}:")).unwrap();
                // Within the default bucket and inside a breakpoint of an order layer.
                let (shorthand_at, longhand_at) = (at(shorthand), at(longhand));
                assert!(shorthand_at < longhand_at, "{css}");
                let (shorthand_at, longhand_at) = (
                    css.rfind(&format!("{{{shorthand}:")).unwrap(),
                    css.rfind(&format!("{{{longhand}:")).unwrap(),
                );
                assert!(shorthand_at < longhand_at, "{css}");
            }
        }
    }

    #[rstest]
    #[case::stylex(
        "import * as stylex from '@stylexjs/stylex';const s=stylex.create({a:{borderTopWidth:2,alignItems:'end'},b:{borderWidth:1,placeItems:'start'}});<div {...stylex.props(s.a,s.b)}/>"
    )]
    #[case::box_props(
        "import {Box} from '@devup-ui/react';<Box alignItems='end' borderTopWidth='2px' borderWidth='1px' placeItems='start'/>"
    )]
    #[serial]
    fn extracted_longhands_win_over_shorthands(#[case] code: &str) {
        let _state = css::test_state::TestStateGuard::new();
        let output = extract(
            "index.tsx",
            code,
            ExtractOption {
                package: "@devup-ui/react".to_string(),
                css_dir: "@devup-ui/react".to_string(),
                single_css: true,
                import_main_css: false,
                import_aliases: std::collections::HashMap::new(),
                ..Default::default()
            },
        )
        .unwrap();
        let mut sheet = StyleSheet::default();
        sheet.update_styles(&output.styles, "index.tsx", true);
        let css = sheet.create_css(None, true);
        let at = |property: &str| css.find(&format!("{{{property}:")).unwrap();
        assert!(at("border-width") < at("border-top-width"), "{css}");
        assert!(at("place-items") < at("align-items"), "{css}");
    }

    #[test]
    #[serial]
    fn test_import_css() {
        let _state = css::test_state::TestStateGuard::new();
        let sheet = StyleSheet::default();
        assert_debug_snapshot!(
            sheet
                .create_css(Some("index.tsx"), true)
                .split("*/")
                .nth(1)
                .unwrap()
        );
    }

    #[test]
    #[serial]
    fn test_create_css() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        sheet.add_property("test", "margin", 1, "40px", None, None, None);
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        let mut sheet = StyleSheet::default();
        sheet.add_css("test.tsx", "div {display:flex;}");
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        let mut sheet = StyleSheet::default();
        sheet.add_property("test", "margin", 2, "40px", None, None, None);
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "background",
            0,
            "red",
            Some(&"hover".into()),
            None,
            None,
        );
        sheet.add_property(
            "test",
            "background",
            0,
            "blue",
            Some(&"active".into()),
            None,
            None,
        );
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "background",
            0,
            "red",
            Some(&StyleSelector::from("group-focus-visible")),
            None,
            None,
        );
        sheet.add_property(
            "test",
            "background",
            0,
            "blue",
            Some(&StyleSelector::from("group-focus-visible")),
            None,
            None,
        );
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "background",
            0,
            "red",
            Some(&StyleSelector::from("group-focus-visible")),
            None,
            None,
        );
        sheet.add_property(
            "test",
            "background",
            0,
            "blue",
            Some(&StyleSelector::from("hover")),
            None,
            None,
        );
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "background",
            0,
            "red",
            Some(&"*:hover &".into()),
            None,
            None,
        );
        sheet.add_property(
            "test",
            "background",
            0,
            "blue",
            Some(&StyleSelector::from("group-focus-visible")),
            None,
            None,
        );
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "background",
            0,
            "red",
            Some(&["theme-dark", "hover"].into()),
            None,
            None,
        );
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "background",
            0,
            "red",
            Some(&["wrong", "hover"].into()),
            None,
            None,
        );
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "background",
            0,
            "red",
            Some(&"*[disabled='true'] &:hover".into()),
            None,
            None,
        );
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "background",
            0,
            "red",
            Some(&"&[disabled='true']".into()),
            None,
            None,
        );
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "background",
            0,
            "red",
            Some(&"&[disabled='true'], &[disabled='true']".into()),
            None,
            None,
        );
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());
    }

    #[test]
    #[serial]
    fn test_reset_global_css() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        sheet.add_css("test.tsx", "div {display:flex;}");
        sheet.add_css("test2.tsx", "div {display:flex;}");
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        sheet.rm_global_css("test.tsx", true);

        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        sheet.rm_global_css("wrong.tsx", true);

        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());
    }

    #[test]
    #[serial]
    fn test_style_order_create_css() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        sheet.add_property("test", "margin-left", 0, "40px", None, Some(1), None);
        sheet.add_property("test", "margin-right", 0, "40px", None, Some(1), None);

        sheet.add_property("test", "margin-left", 1, "40px", None, Some(1), None);
        sheet.add_property("test", "margin-right", 1, "40px", None, Some(1), None);
        sheet.add_property("test", "margin-left", 1, "44px", None, Some(1), None);
        sheet.add_property("test", "margin-right", 1, "44px", None, Some(1), None);
        sheet.add_property("test", "margin-left", 1, "40px", None, Some(1), None);
        sheet.add_property("test", "margin-right", 1, "44px", None, Some(1), None);
        sheet.add_property("test", "margin-left", 1, "44px", None, Some(1), None);
        sheet.add_property("test", "margin-right", 1, "44px", None, Some(1), None);
        sheet.add_property("test", "margin-left", 1, "50px", None, Some(2), None);
        sheet.add_property("test", "margin-right", 1, "50px", None, Some(2), None);
        sheet.add_property("test", "margin-left", 1, "60px", None, None, None);
        sheet.add_property("test", "margin-right", 1, "60px", None, None, None);
        sheet.add_property("test", "margin-left", 0, "70px", None, None, None);
        sheet.add_property("test", "margin-right", 0, "70px", None, None, None);
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        let mut sheet = StyleSheet::default();
        sheet.add_property("test", "background", 0, "red", None, Some(3), None);
        sheet.add_property("test", "background", 0, "blue", None, Some(17), None);
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());
    }

    #[test]
    #[serial]
    fn wrong_breakpoint() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        sheet.add_property("test", "margin-left", 10, "40px", None, None, None);
        sheet.add_property("test", "margin-right", 10, "40px", None, None, None);
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());
    }

    #[test]
    #[serial]
    fn test_selector_with_prefix() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "margin-left",
            1,
            "40px",
            Some(&"group-hover".into()),
            None,
            None,
        );
        sheet.add_property(
            "test",
            "margin-right",
            1,
            "40px",
            Some(&"group-hover".into()),
            None,
            None,
        );
        sheet.add_property(
            "test",
            "margin-left",
            2,
            "50px",
            Some(&"group-hover".into()),
            None,
            None,
        );
        sheet.add_property(
            "test",
            "margin-right",
            2,
            "50px",
            Some(&"group-hover".into()),
            None,
            None,
        );
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());
    }

    #[test]
    #[serial]
    fn test_theme_selector() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "margin-left",
            0,
            "40px",
            Some(&"theme-dark".into()),
            None,
            None,
        );
        sheet.add_property(
            "test",
            "margin-right",
            0,
            "40px",
            Some(&"theme-dark".into()),
            None,
            None,
        );
        sheet.add_property(
            "test",
            "margin-top",
            0,
            "40px",
            Some(&"theme-dark".into()),
            None,
            None,
        );
        sheet.add_property(
            "test",
            "margin-bottom",
            0,
            "40px",
            Some(&"theme-dark".into()),
            None,
            None,
        );
        sheet.add_property(
            "test",
            "margin-left",
            0,
            "50px",
            Some(&"theme-light".into()),
            None,
            None,
        );
        sheet.add_property(
            "test",
            "margin-right",
            0,
            "50px",
            Some(&"theme-light".into()),
            None,
            None,
        );
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "margin-left",
            0,
            "50px",
            Some(&"theme-light".into()),
            None,
            None,
        );
        sheet.add_property(
            "test",
            "margin-right",
            0,
            "50px",
            Some(&"theme-light".into()),
            None,
            None,
        );
        sheet.add_property("test", "margin-left", 0, "41px", None, None, None);
        sheet.add_property("test", "margin-right", 0, "41px", None, None, None);
        sheet.add_property(
            "test",
            "margin-left",
            0,
            "51px",
            Some(&"theme-light".into()),
            None,
            None,
        );
        sheet.add_property(
            "test",
            "margin-right",
            0,
            "51px",
            Some(&"theme-light".into()),
            None,
            None,
        );
        sheet.add_property("test", "margin-left", 0, "42px", None, None, None);
        sheet.add_property("test", "margin-right", 0, "42px", None, None, None);
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "margin-left",
            0,
            "50px",
            Some(&["theme-light", "active"].into()),
            None,
            None,
        );
        sheet.add_property(
            "test",
            "margin-right",
            0,
            "50px",
            Some(&["theme-light", "active"].into()),
            None,
            None,
        );
        sheet.add_property(
            "test",
            "margin-left",
            0,
            "50px",
            Some(&["theme-light", "hover"].into()),
            None,
            None,
        );
        sheet.add_property(
            "test",
            "margin-right",
            0,
            "50px",
            Some(&["theme-light", "hover"].into()),
            None,
            None,
        );
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());
    }

    #[test]
    #[serial]
    fn test_print_selector() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "margin-left",
            0,
            "40px",
            Some(&"print".into()),
            None,
            None,
        );
        sheet.add_property(
            "test",
            "margin-right",
            0,
            "40px",
            Some(&"print".into()),
            None,
            None,
        );
        sheet.add_property(
            "test",
            "margin-top",
            0,
            "40px",
            Some(&"print".into()),
            None,
            None,
        );
        sheet.add_property(
            "test",
            "margin-bottom",
            0,
            "40px",
            Some(&"print".into()),
            None,
            None,
        );

        sheet.add_property(
            "test",
            "margin-left",
            1,
            "40px",
            Some(&"print".into()),
            None,
            None,
        );
        sheet.add_property(
            "test",
            "margin-right",
            1,
            "40px",
            Some(&"print".into()),
            None,
            None,
        );
        sheet.add_property(
            "test",
            "margin-top",
            1,
            "40px",
            Some(&"print".into()),
            None,
            None,
        );
        sheet.add_property(
            "test",
            "margin-bottom",
            1,
            "40px",
            Some(&"print".into()),
            None,
            None,
        );
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "margin-left",
            0,
            "40px",
            Some(&"print".into()),
            None,
            None,
        );
        sheet.add_property(
            "test",
            "margin-right",
            0,
            "40px",
            Some(&"print".into()),
            None,
            None,
        );
        sheet.add_property("test", "margin-top", 0, "40px", None, None, None);
        sheet.add_property("test", "margin-bottom", 0, "40px", None, None, None);

        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());
    }

    #[test]
    #[serial]
    fn test_screen_selector() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "background",
            0,
            "blue",
            Some(&"screen".into()),
            None,
            None,
        );

        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());
    }

    #[test]
    #[serial]
    fn test_motion_reduce_selector() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "display",
            0,
            "none",
            Some(&"motion-reduce".into()),
            None,
            None,
        );

        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());
    }

    #[test]
    #[serial]
    fn test_all_media_selector() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "font-family",
            0,
            "sans-serif",
            Some(&"all".into()),
            None,
            None,
        );

        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());
    }

    #[test]
    #[serial]
    fn test_selector_with_query() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "margin-top",
            0,
            "40px",
            Some(&StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width: 1024px)".to_string(),
                selector: Some("&:hover".to_string()),
                outer: vec![],
                file: None,
            }),
            None,
            None,
        );
        sheet.add_property(
            "test",
            "margin-bottom",
            0,
            "40px",
            Some(&StyleSelector::At {
                kind: AtRuleKind::Media,
                query: "(min-width: 1024px)".to_string(),
                selector: Some("&:hover".to_string()),
                outer: vec![],
                file: None,
            }),
            None,
            None,
        );

        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());
    }

    #[test]
    #[serial]
    fn test_selector_with_supports() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "display",
            0,
            "grid",
            Some(&StyleSelector::At {
                kind: AtRuleKind::Supports,
                query: "(display: grid)".to_string(),
                selector: None,
                outer: vec![],
                file: None,
            }),
            None,
            None,
        );

        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());
    }

    #[test]
    #[serial]
    fn test_selector_with_container() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "padding",
            0,
            "10px",
            Some(&StyleSelector::At {
                kind: AtRuleKind::Container,
                query: "(min-width: 768px)".to_string(),
                selector: None,
                outer: vec![],
                file: None,
            }),
            None,
            None,
        );

        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());
    }

    #[test]
    #[serial]
    fn test_deserialize() {
        {
            let sheet: StyleSheet = serde_json::from_str(
                r##"{
            "properties": {
                "": {
                    "255": {
                        "0": [
                            {
                                "c": "test",
                                "p": "mx",
                                "v": "40px",
                                "s": null,
                                "b": false
                            }
                        ]
                    }
                }
            },
            "css": {},
            "theme": {
                "breakPoints": [
                    640,
                    768,
                    1024,
                    1280
                ],
                "colors": {
                    "black": "#000",
                    "white": "#fff"
                },
                "typography": {}
            }
        }"##,
            )
            .unwrap();
            assert_debug_snapshot!(sheet);
        }

        {
            let sheet: Result<StyleSheet, _> = serde_json::from_str(
                r##"{
            "properties": {
                "wrong": [
                    {
                        "c": "test",
                        "p": "mx",
                        "v": "40px",
                        "s": null,
                        "b": false
                    }
                ]
            },
            "css": [],
            "theme": {
                "breakPoints": [
                    640,
                    768,
                    1024,
                    1280
                ],
                "colors": {
                    "black": "#000",
                    "white": "#fff"
                },
                "typography": {}
            }
        }"##,
            );
            assert!(sheet.is_err());
        }
    }

    #[test]
    #[serial]
    fn test_create_css_with_global_selector() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "background-color",
            0,
            "red",
            Some(&StyleSelector::Global(
                "div".to_string(),
                "test.tsx".to_string(),
            )),
            None,
            None,
        );
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());
        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "background-color",
            1,
            "red",
            Some(&StyleSelector::Global(
                "div".to_string(),
                "test.tsx".to_string(),
            )),
            None,
            None,
        );
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        let mut sheet = StyleSheet::default();

        sheet.add_property(
            "test",
            "background-color",
            2,
            "blue",
            Some(&StyleSelector::Global(
                "div".to_string(),
                "test.tsx".to_string(),
            )),
            None,
            None,
        );
        sheet.add_property(
            "test",
            "background-color",
            1,
            "red",
            Some(&StyleSelector::Global(
                "div".to_string(),
                "test.tsx".to_string(),
            )),
            None,
            None,
        );
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "background-color",
            1,
            "blue",
            Some(&StyleSelector::Global(
                "div".to_string(),
                "test.tsx".to_string(),
            )),
            Some(0),
            None,
        );
        sheet.add_property(
            "test",
            "background-color",
            0,
            "red",
            Some(&StyleSelector::Global(
                "div".to_string(),
                "test.tsx".to_string(),
            )),
            Some(255),
            None,
        );
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        sheet.add_property(
            "test",
            "background-color",
            0,
            "red",
            Some(&StyleSelector::Global(
                "div".to_string(),
                "test2.tsx".to_string(),
            )),
            Some(255),
            None,
        );

        sheet.add_property(
            "test2",
            "background-color",
            0,
            "red",
            Some(&StyleSelector::Selector("&:hover".to_string())),
            Some(255),
            None,
        );

        sheet.rm_global_css("test.tsx", true);
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "background-color",
            1,
            "blue",
            Some(&StyleSelector::Global(
                "div".to_string(),
                "test.tsx".to_string(),
            )),
            Some(0),
            None,
        );
        sheet.add_property(
            "test",
            "color",
            1,
            "blue",
            Some(&StyleSelector::Global(
                "div".to_string(),
                "test.tsx".to_string(),
            )),
            Some(0),
            None,
        );

        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        sheet.rm_global_css("test.tsx", true);
        // Nothing is left, so the sheet is emitted empty, banner included
        assert_eq!(sheet.create_css(None, false), "");
        assert_debug_snapshot!(
            sheet
                .create_css(None, false)
                .split("*/")
                .nth(1)
                .unwrap_or_default()
        );

        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "background-color",
            0,
            "blue",
            Some(&StyleSelector::Global(
                "div".to_string(),
                "test.tsx".to_string(),
            )),
            Some(0),
            None,
        );
        sheet.add_property(
            "test",
            "color",
            0,
            "blue",
            Some(&StyleSelector::Global(
                "div".to_string(),
                "test2.tsx".to_string(),
            )),
            Some(0),
            None,
        );

        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());

        sheet.rm_global_css("test.tsx", true);
        assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());
    }

    #[test]
    #[serial]
    fn test_create_css_with_imports() {
        let _state = css::test_state::TestStateGuard::new();
        {
            let mut sheet = StyleSheet::default();
            sheet.add_import("test.tsx", "@devup-ui/core/css/global.css");
            sheet.add_import("test2.tsx", "@devup-ui/core/css/global2.css");
            sheet.add_import("test3.tsx", "@devup-ui/core/css/global3.css");
            sheet.add_import("test4.tsx", "@devup-ui/core/css/global4.css");
            assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());
        }
        {
            let mut sheet = StyleSheet::default();
            sheet.add_import("test.tsx", "@devup-ui/core/css/global.css");
            sheet.add_import("test.tsx", "@devup-ui/core/css/new-global.css");
            assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());
        }
        {
            let mut sheet = StyleSheet::default();
            sheet.add_import("test.tsx", "@devup-ui/core/css/global.css");
            sheet.add_import("test.tsx", "@devup-ui/core/css/global.css");
            assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());
        }
        {
            let mut sheet = StyleSheet::default();
            sheet.add_import("test.tsx", "\"@devup-ui/core/css/global.css\" layer");
            sheet.add_import("test.tsx", "@devup-ui/core/css/global.css");
            assert_debug_snapshot!(sheet.create_css(None, false).split("*/").nth(1).unwrap());
        }
    }

    #[test]
    #[serial]
    fn test_get_theme_interface() {
        let _state = css::test_state::TestStateGuard::new();
        let sheet = StyleSheet::default();
        assert_eq!(
            sheet.create_interface(
                "package",
                "ColorInterface",
                "TypographyInterface",
                "LengthInterface",
                "ShadowsInterface",
                "ThemeInterface"
            ),
            ""
        );

        let mut sheet = StyleSheet::default();
        let mut theme = Theme::default();
        let mut color_theme = ColorTheme::default();
        color_theme.add_color("primary", "#000");
        theme.add_color_theme("dark", color_theme);
        sheet.set_theme(theme);
        assert_debug_snapshot!(sheet.create_interface(
            "package",
            "ColorInterface",
            "TypographyInterface",
            "LengthInterface",
            "ShadowsInterface",
            "ThemeInterface"
        ));

        // test wrong case (backticks and special characters)
        let mut sheet = StyleSheet::default();
        let mut theme = Theme::default();
        let mut color_theme = ColorTheme::default();
        color_theme.add_color("(primary)", "#000");
        theme.add_color_theme("dark", color_theme);
        theme.add_typography(
            "prim``ary",
            vec![Some(Typography::new(
                Some("Arial".to_string()),
                Some("16px".to_string()),
                Some("400".to_string()),
                Some("1.5".to_string()),
                Some("0.5".to_string()),
            ))],
        );
        sheet.set_theme(theme);
        assert_debug_snapshot!(sheet.create_interface(
            "package",
            "ColorInterface",
            "TypographyInterface",
            "LengthInterface",
            "ShadowsInterface",
            "ThemeInterface"
        ));

        // test nested colors - interface keys should use dots for TypeScript
        let mut sheet = StyleSheet::default();
        let theme: Theme = serde_json::from_str(
            r##"{
                "colors": {
                    "light": {
                        "gray": {
                            "100": "#f5f5f5",
                            "200": "#eee"
                        },
                        "primary": "#000",
                        "secondary.light": "#ccc"
                    }
                }
            }"##,
        )
        .unwrap();
        sheet.set_theme(theme);
        assert_debug_snapshot!(sheet.create_interface(
            "package",
            "ColorInterface",
            "TypographyInterface",
            "LengthInterface",
            "ShadowsInterface",
            "ThemeInterface"
        ));

        // test deep nested colors
        let mut sheet = StyleSheet::default();
        let theme: Theme = serde_json::from_str(
            r##"{
                "colors": {
                    "dark": {
                        "brand": {
                            "primary": {
                                "light": "#f0f",
                                "dark": "#0f0"
                            }
                        }
                    }
                }
            }"##,
        )
        .unwrap();
        sheet.set_theme(theme);
        assert_debug_snapshot!(sheet.create_interface(
            "package",
            "ColorInterface",
            "TypographyInterface",
            "LengthInterface",
            "ShadowsInterface",
            "ThemeInterface"
        ));

        // Multiple typography keys + multiple color themes exercise the
        // `plain_keys` semicolon separator (joins 2+ entries).
        let mut sheet = StyleSheet::default();
        let mut theme = Theme::default();
        let mut light_theme = ColorTheme::default();
        light_theme.add_color("primary", "#000");
        let mut dark_theme = ColorTheme::default();
        dark_theme.add_color("primary", "#fff");
        theme.add_color_theme("default", light_theme);
        theme.add_color_theme("dark", dark_theme);
        let make_typography = || {
            Typography::new(
                Some("Arial".to_string()),
                Some("16px".to_string()),
                Some("400".to_string()),
                Some("1.5".to_string()),
                Some("0.5".to_string()),
            )
        };
        theme.add_typography("heading", vec![Some(make_typography())]);
        theme.add_typography("body", vec![Some(make_typography())]);
        sheet.set_theme(theme);
        assert_debug_snapshot!(sheet.create_interface(
            "package",
            "ColorInterface",
            "TypographyInterface",
            "LengthInterface",
            "ShadowsInterface",
            "ThemeInterface"
        ));
    }

    #[test]
    #[serial]
    fn test_keyframes() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        let mut keyframes: BTreeMap<String, Vec<(String, String)>> = BTreeMap::new();

        keyframes.insert(
            String::from("from"),
            vec![(String::from("opacity"), String::from("0"))],
        );

        keyframes.insert(
            String::from("to"),
            vec![(String::from("opacity"), String::from("1"))],
        );

        sheet.add_keyframes("fadeIn", keyframes, None);
        let past = sheet.create_css(None, false);
        assert_debug_snapshot!(past.split("*/").nth(1).unwrap());

        let mut keyframes: BTreeMap<String, Vec<(String, String)>> = BTreeMap::new();
        keyframes.insert(
            String::from("from"),
            vec![(String::from("opacity"), String::from("0"))],
        );

        keyframes.insert(
            String::from("to"),
            vec![(String::from("opacity"), String::from("1"))],
        );

        sheet.add_keyframes("fadeIn", keyframes, None);

        let now = sheet.create_css(None, false);
        assert_debug_snapshot!(now.split("*/").nth(1).unwrap());
        assert_eq!(past, now);
    }

    #[test]
    #[serial]
    fn test_font_face() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        let mut font_face_props = BTreeMap::new();
        font_face_props.insert("font-family".to_string(), "Roboto".to_string());
        font_face_props.insert(
            "src".to_string(),
            "url('/fonts/Roboto-Regular.ttf')".to_string(),
        );
        font_face_props.insert("font-weight".to_string(), "400".to_string());

        sheet.add_font_face("test.tsx", &font_face_props);

        let css = sheet.create_css(None, false);
        assert!(css.contains("@font-face"));
        assert!(css.contains("font-family:Roboto"));
        assert!(css.contains("src:url('/fonts/Roboto-Regular.ttf')"));
        assert!(css.contains("font-weight:400"));

        assert_debug_snapshot!(css.split("*/").nth(1).unwrap());
    }

    #[test]
    #[serial]
    fn test_update_styles() {
        let _state = css::test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        let mut sheet = StyleSheet::default();
        sheet.update_styles(&FxHashSet::default(), "index.tsx", true);
        assert_debug_snapshot!(
            sheet
                .create_css(Some("index.tsx"), true)
                .split("*/")
                .nth(1)
                .unwrap()
        );

        let mut sheet = StyleSheet::default();
        let output = extract(
            "index.tsx",
            "import {Box,globalCss,keyframes,Flex} from '@devup-ui/core';<Flex/>;keyframes({from:{opacity:0},to:{opacity:1}});<Box w={1} h={variable} />;globalCss`div{color:red}`;globalCss({div:{display:'flex'},imports:['https://test.com/a.css'],fontFaces:[{fontFamily:'Roboto',src:'url(/fonts/Roboto-Regular.ttf)'}]})",
            ExtractOption { package: "@devup-ui/core".to_string(), css_dir: "@devup-ui/core".to_string(), single_css: true, import_main_css: false, import_aliases: std::collections::HashMap::new(), ..Default::default() },
        )
        .unwrap();
        sheet.update_styles(&output.styles, "index.tsx", true);
        assert_debug_snapshot!(sheet.create_css(None, true).split("*/").nth(1).unwrap());
    }

    #[test]
    #[serial]
    fn test_class_names_do_not_depend_on_the_order_styles_are_inserted() {
        use extractor::extract_style::extract_static_style::ExtractStaticStyle;
        use extractor::extract_style::extract_style_value::ExtractStyleValue;

        let values: Vec<ExtractStyleValue> = (0..40)
            .map(|index| {
                ExtractStyleValue::Static(ExtractStaticStyle::new(
                    ["color", "margin", "padding", "width"][index % 4],
                    &format!("{index}px"),
                    0,
                    None,
                ))
            })
            .collect();
        let mut outputs = Vec::new();
        for reverse in [false, true] {
            css::class_map::reset_class_map();
            let mut styles = FxHashSet::default();
            if reverse {
                values.iter().rev().for_each(|value| {
                    styles.insert(value.clone());
                });
            } else {
                values.iter().for_each(|value| {
                    styles.insert(value.clone());
                });
            }
            let mut sheet = StyleSheet::default();
            sheet.update_styles(&styles, "index.tsx", true);
            outputs.push((
                sheet.create_css(None, true),
                css::class_map::get_class_map(),
            ));
        }
        assert_eq!(outputs[0], outputs[1]);
    }
    #[test]
    #[serial]
    fn test_update_styles_with_typography() {
        use extractor::extract_style::extract_style_value::ExtractStyleValue;
        let _state = css::test_state::TestStateGuard::new();

        let mut sheet = StyleSheet::default();
        let mut styles = FxHashSet::default();
        styles.insert(ExtractStyleValue::Typography("$heading".to_string()));
        let (collected, updated) = sheet.update_styles(&styles, "index.tsx", true);
        // Typography doesn't collect or update
        assert!(!collected);
        assert!(!updated);
    }

    #[test]
    fn test_prop_cmp_orders_one_typography_declaration_by_value() {
        let property = |value: &str| StyleSheetProperty {
            class_name: "a".to_string(),
            property: "font-size".to_string(),
            value: value.to_string(),
            selector: None,
            layer: None,
            typography: true,
            hoisted: false,
            order: 0,
        };
        assert_eq!(
            prop_cmp(&property("12px"), &property("14px")),
            std::cmp::Ordering::Less
        );
        assert_eq!(
            prop_cmp(&property("14px"), &property("12px")),
            std::cmp::Ordering::Greater
        );
    }

    #[test]
    #[serial]
    fn test_update_styles_nests_a_layered_typography_preset_under_its_layer() {
        use extractor::extract_style::extract_style_value::ExtractStyleValue;
        let _state = css::test_state::TestStateGuard::new();
        let mut theme = Theme::default();
        theme.add_typography(
            "small",
            vec![Some(Typography::new(
                None,
                Some("12px".to_string()),
                None,
                None,
                None,
            ))],
        );
        let mut sheet = StyleSheet::default();
        sheet.set_theme(theme);
        let mut styles = FxHashSet::default();
        styles.insert(ExtractStyleValue::Static(
            ExtractStaticStyle::new_with_layer(
                "typography",
                "small",
                0,
                Some("&:hover".into()),
                Some("components".to_string()),
            ),
        ));
        let (collected, _) = sheet.update_styles(&styles, "index.tsx", true);
        assert!(collected);
        let css = sheet.create_css(None, false);
        assert!(
            css.ends_with("@layer components.t{.a:hover{font-size:12px}}"),
            "{css}"
        );
    }

    #[test]
    #[serial]
    fn test_global_styles_with_custom_layer() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        // Add global style with layer
        sheet.add_property_with_layer(
            "*",
            "margin",
            0,
            "0",
            Some(&StyleSelector::Global(
                "*".to_string(),
                "reset.css.ts".to_string(),
            )),
            Some(0),
            None,
            Some("reset"),
        );
        sheet.add_property_with_layer(
            "*",
            "padding",
            0,
            "0",
            Some(&StyleSelector::Global(
                "*".to_string(),
                "reset.css.ts".to_string(),
            )),
            Some(0),
            None,
            Some("reset"),
        );
        // Add another layer
        sheet.add_property_with_layer(
            "body",
            "font-family",
            0,
            "sans-serif",
            Some(&StyleSelector::Global(
                "body".to_string(),
                "base.css.ts".to_string(),
            )),
            Some(0),
            None,
            Some("base"),
        );
        let css = sheet.create_css(None, false);
        // Layers are sorted alphabetically
        assert!(css.contains("@layer base,reset"));
        assert!(css.contains("@layer reset{*{margin:0;padding:0}}"));
        assert!(css.contains("@layer base{body{font-family:sans-serif}}"));
        assert_debug_snapshot!(css.split("*/").nth(1).unwrap());
    }

    #[test]
    #[serial]
    fn test_custom_layer_keeps_selector_order() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        for (selector, value) in [("a:active", "blue"), ("a:hover", "red"), ("a", "black")] {
            sheet.add_property_with_layer(
                "a",
                "color",
                0,
                value,
                Some(&StyleSelector::Global(
                    selector.to_string(),
                    "links.css.ts".to_string(),
                )),
                Some(0),
                None,
                Some("ui"),
            );
        }
        let css = sheet.create_css(None, false);
        assert!(
            css.contains("@layer ui{a{color:black}a:hover{color:red}a:active{color:blue}}"),
            "{css}"
        );
    }

    #[test]
    #[serial]
    fn test_at_rules_with_breakpoints() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        // Add @supports with breakpoint (level 1)
        sheet.add_property(
            "a",
            "display",
            1,
            "grid",
            Some(&StyleSelector::At {
                kind: AtRuleKind::Supports,
                query: "(display: grid)".to_string(),
                selector: None,
                outer: vec![],
                file: None,
            }),
            Some(0),
            None,
        );
        let css = sheet.create_css(None, false);
        assert!(css.contains("@media"));
        assert!(css.contains("@supports"));
        assert_debug_snapshot!(css.split("*/").nth(1).unwrap());
    }

    #[test]
    #[serial]
    fn test_container_with_breakpoints() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        // Add @container with breakpoint (level 1)
        sheet.add_property(
            "a",
            "width",
            1,
            "100%",
            Some(&StyleSelector::At {
                kind: AtRuleKind::Container,
                query: "(min-width: 400px)".to_string(),
                selector: None,
                outer: vec![],
                file: None,
            }),
            Some(0),
            None,
        );
        let css = sheet.create_css(None, false);
        assert!(css.contains("@media"));
        assert!(css.contains("@container"));
        assert_debug_snapshot!(css.split("*/").nth(1).unwrap());
    }

    #[test]
    #[serial]
    fn test_theme_layer_in_css() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        let mut theme = Theme::default();
        let mut color_theme = ColorTheme::default();
        color_theme.add_color("primary", "#000");
        theme.add_color_theme("default", color_theme);
        sheet.set_theme(theme);

        // Add some regular styles to trigger layer output
        sheet.add_property("a", "color", 0, "blue", None, Some(0), None);

        let css = sheet.create_css(None, false);
        assert!(css.contains("@layer"));
        assert!(css.contains("@layer t{"));
        assert_debug_snapshot!(css.split("*/").nth(1).unwrap());
    }

    #[test]
    #[serial]
    fn test_layer_with_breakpoints() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        // Add @layer with breakpoint (level 1)
        sheet.add_property(
            "a",
            "display",
            1,
            "flex",
            Some(&StyleSelector::At {
                kind: AtRuleKind::Layer,
                query: "components".to_string(),
                selector: None,
                outer: vec![],
                file: None,
            }),
            Some(0),
            None,
        );
        let css = sheet.create_css(None, false);
        assert!(css.contains("@media"));
        assert!(css.contains("@layer components"));
        assert_debug_snapshot!(css.split("*/").nth(1).unwrap());
    }

    #[test]
    #[serial]
    fn test_stylesheet_css_struct() {
        let css_entry = StyleSheetCss {
            css: "div{display:flex}".to_string(),
        };
        assert_eq!(css_entry.css, "div{display:flex}");

        let empty = StyleSheetCss { css: String::new() };
        assert_eq!(empty.css, "");
    }

    #[test]
    #[serial]
    fn test_stylesheet_property_ord_no_selectors() {
        // Both sides without selectors: branches on property then value.
        let make = |property: &str, value: &str| StyleSheetProperty {
            class_name: "a".to_string(),
            property: property.to_string(),
            value: value.to_string(),
            selector: None,
            layer: None,
            typography: false,
            hoisted: false,
            order: 0,
        };
        assert_eq!(make("color", "red").cmp(&make("color", "red")), Equal);
        assert!(make("color", "red") < make("color", "white"));
        assert!(make("color", "red") < make("display", "block"));
        assert!(make("display", "block") > make("color", "white"));
    }

    #[test]
    #[serial]
    fn test_stylesheet_property_ord_with_selectors() {
        let make =
            |selector: Option<StyleSelector>, property: &str, value: &str| StyleSheetProperty {
                class_name: "a".to_string(),
                property: property.to_string(),
                value: value.to_string(),
                selector,
                layer: None,
                typography: false,
                hoisted: false,
                order: 0,
            };
        let hover = || Some(StyleSelector::Selector("&:hover".to_string()));

        assert!(make(hover(), "color", "red") < make(hover(), "color", "white"));
        assert!(make(hover(), "color", "red") < make(hover(), "display", "block"));
        assert_ne!(
            make(hover(), "color", "red").cmp(&make(
                Some(StyleSelector::Selector("&:focus".to_string())),
                "color",
                "red"
            )),
            Equal
        );
        assert!(make(None, "color", "red") < make(hover(), "color", "red"));
    }

    #[test]
    #[serial]
    fn test_global_selector_group() {
        assert_eq!(global_selector_group("body"), (false, 0));
        assert_eq!(global_selector_group("a:hover"), (true, 0));
        assert_eq!(global_selector_group("a:active"), (true, 3));
        assert_eq!(global_selector_group(":root"), (true, 0));
    }

    #[test]
    #[serial]
    fn test_existing_collection_buckets_are_reused() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        assert!(sheet.add_property("a", "color", 0, "red", None, None, Some("test.tsx")));
        assert!(sheet.add_property("b", "display", 0, "block", None, None, Some("test.tsx")));

        sheet.add_import("test.tsx", "base.css");
        sheet.add_import("test.tsx", "theme.css");

        let first_font = BTreeMap::from([("font-family".to_string(), "First".to_string())]);
        let second_font = BTreeMap::from([("font-family".to_string(), "Second".to_string())]);
        sheet.add_font_face("test.tsx", &first_font);
        sheet.add_font_face("test.tsx", &second_font);

        assert!(sheet.add_css("test.tsx", "html { color:red }"));
        assert!(sheet.add_css("test.tsx", "body { color:blue }"));
        assert!(!sheet.add_css("test.tsx", "html { color:red }"));
        sheet.add_import("test.tsx", "base.css");
        sheet.add_font_face("test.tsx", &first_font);

        assert_eq!(sheet.properties["test.tsx"].len(), 1);
        assert_eq!(sheet.imports["test.tsx"].len(), 2);
        assert_eq!(sheet.font_faces["test.tsx"].len(), 2);
        assert_eq!(sheet.css["test.tsx"].len(), 2);
    }

    #[test]
    #[serial]
    fn base_styles_emit_globally_without_atom_promotion() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        sheet.add_property("base", "color", 0, "red", None, Some(0), Some("test.tsx"));

        assert!(
            sheet
                .create_css(None, false)
                .contains(concat!(".base{", "color:red}"))
        );
        assert!(
            !sheet
                .create_css(Some("test.tsx"), false)
                .contains("color:red")
        );
    }

    #[test]
    #[serial]
    fn test_keyframes_multi_property() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        let mut keyframes: BTreeMap<String, Vec<(String, String)>> = BTreeMap::new();
        // Multiple properties in a single keyframe step to cover the semicolon separator (line 548)
        keyframes.insert(
            String::from("from"),
            vec![
                (String::from("opacity"), String::from("0")),
                (String::from("transform"), String::from("scale(0.5)")),
            ],
        );
        keyframes.insert(
            String::from("to"),
            vec![
                (String::from("opacity"), String::from("1")),
                (String::from("transform"), String::from("scale(1)")),
            ],
        );
        sheet.add_keyframes("slideIn", keyframes, None);
        let css = sheet.create_css(None, false);
        // Verify semicolon separator between multiple properties in a keyframe step
        assert!(css.contains("opacity:0;transform:scale(0.5)"));
        assert!(css.contains("opacity:1;transform:scale(1)"));
        assert_debug_snapshot!(css.split("*/").nth(1).unwrap());
    }

    #[test]
    #[serial]
    fn test_first_value_theme_token_resolution_uses_base_value_only() {
        let _state = css::test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        let mut sheet = StyleSheet::default();
        let theme: Theme = serde_json::from_str(
            r#"{
                "length": {
                    "default": {
                        "containerX": ["1px", null, "2px"]
                    }
                }
            }"#,
        )
        .unwrap();
        sheet.set_theme(theme);

        let mut styles = FxHashSet::default();
        styles.insert(ExtractStyleValue::Static(
            ExtractStaticStyle::new("width", "$containerX", 0, None)
                .with_theme_token_resolution(ThemeTokenResolution::FirstValue),
        ));

        let (collected, _) = sheet.update_styles(&styles, "test.tsx", true);
        assert!(collected);

        let css = sheet.create_css(None, false);
        assert!(css.contains("width:1px"));
        assert!(!css.contains("width:2px"));
    }

    #[test]
    #[serial]
    fn test_first_value_without_dollar_prefix_uses_raw_value() {
        let _state = css::test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        let mut sheet = StyleSheet::default();

        let mut styles = FxHashSet::default();
        // FirstValue resolution but value has no $ prefix — should use the raw value as-is
        styles.insert(ExtractStyleValue::Static(
            ExtractStaticStyle::new("width", "100px", 0, None)
                .with_theme_token_resolution(ThemeTokenResolution::FirstValue),
        ));

        let (collected, _) = sheet.update_styles(&styles, "test.tsx", true);
        assert!(collected);

        let css = sheet.create_css(None, false);
        assert!(css.contains("width:100px"));
    }

    #[test]
    #[serial]
    fn test_first_value_box_shadow_resolves_shadow_token() {
        let _state = css::test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        let mut sheet = StyleSheet::default();
        let theme: Theme = serde_json::from_str(
            r#"{
                "shadow": {
                    "default": {
                        "card": ["0 1px 2px #0003", null, "0 4px 8px #0003"]
                    }
                }
            }"#,
        )
        .unwrap();
        sheet.set_theme(theme);

        let mut styles = FxHashSet::default();
        styles.insert(ExtractStyleValue::Static(
            ExtractStaticStyle::new("box-shadow", "$card", 0, None)
                .with_theme_token_resolution(ThemeTokenResolution::FirstValue),
        ));

        let (collected, _) = sheet.update_styles(&styles, "test.tsx", true);
        assert!(collected);

        let css = sheet.create_css(None, false);
        assert!(css.contains("box-shadow:0 1px 2px #0003"));
    }

    #[test]
    #[serial]
    fn test_important_in_css_via_add_property() {
        let _state = css::test_state::TestStateGuard::new();
        // Verify that !important in the value is preserved in the final CSS output
        let mut sheet = StyleSheet::default();
        sheet.add_property(
            "test",
            "background",
            0,
            "var(--a) !important",
            None,
            None,
            None,
        );
        let css = sheet.create_css(None, false);
        let css_body = css.split("*/").nth(1).unwrap();
        assert!(
            css_body.contains("background:var(--a) !important"),
            "CSS should contain !important. Got: {css_body}",
        );
    }

    fn responsive_token_theme() -> Theme {
        serde_json::from_str(
            r##"{
                "colors": {
                    "default": { "primary": "#f00", "text": "#000" },
                    "dark": { "primary": "#0f0", "text": "#fff" }
                },
                "length": {
                    "default": { "containerX": ["16px", null, "32px"] },
                    "compact": { "containerX": ["8px", null, "12px"] }
                },
                "shadow": {
                    "default": { "card": ["0 1px 2px #0003", null, null, "0 4px 8px #0003"] }
                }
            }"##,
        )
        .unwrap()
    }

    #[rstest]
    #[case::length_first_slot(
        r#"<Box w={["$containerX", "10%"]} />"#,
        &[".c0{width:var(--containerX)}", "@media(min-width:480px){.c1{width:10%}}"],
        "width:16px"
    )]
    #[case::length_later_slot(
        r#"<Box w={["8px", null, "$containerX"]} />"#,
        &[".c0{width:8px}", "@media(min-width:768px){.c1{width:var(--containerX)}}"],
        "width:16px"
    )]
    #[case::length_only_slot(
        r#"<Box w={["$containerX"]} />"#,
        &[".c0{width:var(--containerX)}"],
        "width:16px"
    )]
    #[case::shadow_later_slot(
        r#"<Box boxShadow={["none", null, null, "$card"]} />"#,
        &[".c0{box-shadow:none}", "@media(min-width:992px){.c1{box-shadow:var(--card)}}"],
        "box-shadow:0 1px 2px"
    )]
    #[case::color_slots(
        r#"<Box bg={["$primary", null, "$text"]} />"#,
        &[".c0{background:var(--primary)}", "@media(min-width:768px){.c1{background:var(--text)}}"],
        "background:#"
    )]
    #[serial]
    fn responsive_array_slots_read_theme_token_variables(
        #[case] source: &str,
        #[case] expected: &[&str],
        #[case] literal: &str,
    ) {
        let css = pipeline_css(responsive_token_theme(), source);
        // The theme redefines each variable per breakpoint and per theme variant
        assert!(
            css.contains("@media(min-width:768px){:root{--containerX:32px}}"),
            "{css}"
        );
        assert!(
            css.contains(":root[data-theme=compact]{--containerX:8px}"),
            "{css}"
        );
        assert!(
            css.contains("@media(min-width:992px){:root{--card:0 4px 8px #0003}}"),
            "{css}"
        );
        for rule in expected {
            assert!(css.contains(rule), "{rule} missing from {css}");
        }
        assert!(!css.contains(literal), "{literal} inlined in {css}");
    }

    fn pipeline_css(theme: Theme, source: &str) -> String {
        pipeline_css_in_mode(theme, source, true)
    }

    fn pipeline_css_in_mode(theme: Theme, source: &str, single_css: bool) -> String {
        let _state = extractor::test_state::TestStateGuard::new();
        css::debug::set_debug(false);
        css::set_prefix(None);
        css::atom_hoist::set_atom_hoist(None);
        reset_class_map();
        reset_file_map();
        let mut sheet = StyleSheet::default();
        sheet.set_theme(theme);
        let output = extract(
            "test.tsx",
            &format!("import {{Box,css,styled,globalCss}} from '@devup-ui/core';\n{source}"),
            ExtractOption {
                package: "@devup-ui/core".to_string(),
                css_dir: "@devup-ui/core".to_string(),
                single_css,
                import_main_css: false,
                import_aliases: std::collections::HashMap::new(),
                ..Default::default()
            },
        )
        .unwrap();
        sheet.update_styles(&output.styles, "test.tsx", single_css);
        let filename = if single_css { None } else { Some("test.tsx") };
        let css = sheet.create_css(filename, false);
        if !single_css {
            assert_eq!(sheet.create_css(None, false), "");
            assert_eq!(sheet.create_css(Some("other.tsx"), false), "");
        }
        // Class names come from a process-wide counter; number them by first
        // appearance so the expected CSS only pins down structure and order.
        let mut names: Vec<String> = vec![];
        compile_regex(r"\.([A-Za-z_][\w-]*)")
            .replace_all(
                css.split("*/").nth(1).unwrap(),
                |caps: &regex_lite::Captures| {
                    let index = names.iter().position(|n| *n == caps[1]).unwrap_or_else(|| {
                        names.push(caps[1].to_string());
                        names.len() - 1
                    });
                    format!(".c{index}")
                },
            )
            .into_owned()
    }

    #[rstest]
    #[case(
        "hover:bg-red-500 active:bg-blue-500",
        "@media(hover:hover){.c0:hover{background-color:oklch(63.7% .237 25.331)}}.c1:active{background-color:oklch(62.3% .214 259.815)}"
    )]
    #[case(
        "md:hover:bg-red-500 active:bg-blue-500",
        ".c0:active{background-color:oklch(62.3% .214 259.815)}@media(min-width:768px)and (hover:hover){.c1:hover{background-color:oklch(63.7% .237 25.331)}}"
    )]
    #[case(
        "hover:bg-red-500 focus:bg-green-500 active:bg-blue-500",
        "@media(hover:hover){.c0:hover{background-color:oklch(63.7% .237 25.331)}}.c1:focus{background-color:oklch(72.3% .219 149.579)}.c2:active{background-color:oklch(62.3% .214 259.815)}"
    )]
    #[case(
        "hover:bg-red-500 disabled:bg-gray-500",
        "@media(hover:hover){.c0:hover{background-color:oklch(63.7% .237 25.331)}}.c1:disabled{background-color:oklch(55.1% .027 264.364)}"
    )]
    #[case(
        "dark:hover:bg-red-500 active:bg-blue-500",
        "@media(hover:hover){:root[data-theme=dark] .c0:hover{background-color:oklch(63.7% .237 25.331)}}.c1:active{background-color:oklch(62.3% .214 259.815)}"
    )]
    #[serial]
    fn tailwind_states_keep_css_order_when_hover_is_guarded(
        #[case] classes: &str,
        #[case] expected: &str,
        #[values(true, false)] single_css: bool,
    ) {
        // Given the same utilities in either authored token order and CSS mode.
        for tokens in [
            classes.to_string(),
            classes
                .split_whitespace()
                .rev()
                .collect::<Vec<_>>()
                .join(" "),
        ] {
            let source = format!("<Box className=\"{tokens}\" />");
            // When extraction and sheet emission run together.
            let css = pipeline_css_in_mode(Theme::default(), &source, single_css);
            // Then the exact cascade order retains each original guard and selector.
            assert_eq!(css, expected, "{source}, single_css={single_css}");
        }
    }

    #[rstest]
    #[case(
        r"<Box _media={{ '(hover: hover)': { _hover: { bg: 'red' } } }} _active={{ bg: 'blue' }} />",
        "@media(hover:hover){.c0:hover{background:red}}.c1:active{background:blue}"
    )]
    #[case(
        r"<Box _hover={{ bg: 'red' }} _focus={{ bg: 'green' }} _active={{ bg: 'blue' }} _disabled={{ bg: 'gray' }} />",
        ".c0:hover{background:red}.c1:focus{background:green}.c2:active{background:blue}.c3:disabled{background:gray}"
    )]
    #[case(
        r"<Box bg={['white', 'black']} _hover={{ bg: ['red', null, 'orange'] }} _focus={{ bg: 'green' }} _active={{ bg: 'blue' }} _disabled={{ bg: 'gray' }} />",
        ".c0{background:white}@media(min-width:480px){.c1{background:black}}.c2:hover{background:red}@media(min-width:768px){.c3:hover{background:orange}}.c4:focus{background:green}.c5:active{background:blue}.c6:disabled{background:gray}"
    )]
    #[case(
        r"<Box _hover={{ bg: ['red', null, 'blue'] }} _active={{ bg: 'green' }} />",
        ".c0:hover{background:red}@media(min-width:768px){.c1:hover{background:blue}}.c2:active{background:green}"
    )]
    #[serial]
    #[allow(clippy::literal_string_with_formatting_args)]
    fn devup_states_keep_css_order_when_guard_exception_is_applied(
        #[case] source: &str,
        #[case] expected: &str,
        #[values(true, false)] single_css: bool,
    ) {
        // Given literal Devup state props, including the explicitly authored guard.
        // When extraction emits the selected CSS mode.
        let css = pipeline_css_in_mode(Theme::default(), source, single_css);
        // Then only the standalone level-0 guard adopts ordinary state ordering.
        assert_eq!(css, expected, "{source}, single_css={single_css}");
    }

    #[rstest]
    #[case(
        (2, StyleSelector::nest_at_rule(Some(&"hover".into()), AtRuleKind::Media, "(hover:hover)").unwrap()),
        ".active:active{color:blue}@media(min-width:768px)and (hover:hover){.guard:hover{color:red}}"
    )]
    #[case(
        (0, StyleSelector::nest_at_rule(Some(&"hover".into()), AtRuleKind::Media, "(hover:none)").unwrap()),
        ".active:active{color:blue}@media(hover:none){.guard:hover{color:red}}"
    )]
    #[case(
        (0, StyleSelector::nest_at_rule(Some(&"hover".into()), AtRuleKind::Media, "(prefers-reduced-motion:reduce)").unwrap()),
        ".active:active{color:blue}@media(prefers-reduced-motion:reduce){.guard:hover{color:red}}"
    )]
    #[case(
        (0, StyleSelector::nest_at_rule(Some(&"hover".into()), AtRuleKind::Media, "(hover:hover)and (min-width:900px)").unwrap()),
        ".active:active{color:blue}@media(hover:hover)and (min-width:900px){.guard:hover{color:red}}"
    )]
    #[case(
        (0, StyleSelector::nest_at_rule(Some(&"hover".into()), AtRuleKind::Supports, "(hover:hover)").unwrap()),
        ".active:active{color:blue}@supports(hover:hover){.guard:hover{color:red}}"
    )]
    #[case(
        (0, StyleSelector::nest_at_rule(Some(&"hover".into()), AtRuleKind::Container, "(hover:hover)").unwrap()),
        ".active:active{color:blue}@container(hover:hover){.guard:hover{color:red}}"
    )]
    #[case(
        (0, StyleSelector::At {
            kind: AtRuleKind::Media,
            query: "(hover:hover)".to_string(),
            selector: Some("&:hover".to_string()),
            outer: vec![AtRule { kind: AtRuleKind::Supports, query: "(display:grid)".to_string() }],
            file: None,
        }),
        ".active:active{color:blue}@supports(display:grid){@media(hover:hover){.guard:hover{color:red}}}"
    )]
    #[case(
        (0, StyleSelector::At {
            kind: AtRuleKind::Media,
            query: "(hover:hover)".to_string(),
            selector: Some("body:hover".to_string()),
            outer: vec![],
            file: Some("global.tsx".to_string()),
        }),
        ".active:active{color:blue}@media(hover:hover){body:hover{color:red}}"
    )]
    #[case(
        (0, StyleSelector::nest_at_rule(None, AtRuleKind::Media, "(hover:hover)").unwrap()),
        ".active:active{color:blue}@media(hover:hover){.guard{color:red}}"
    )]
    #[serial]
    #[allow(clippy::literal_string_with_formatting_args)]
    fn conditions_keep_css_order_when_guard_has_other_constraints(
        #[case] condition: (u8, StyleSelector),
        #[case] expected: &str,
        #[values(true, false)] single_css: bool,
    ) {
        // Given an ordinary active state and one excluded conditional shape.
        let mut sheet = StyleSheet::default();
        let filename = if single_css { None } else { Some("test.tsx") };
        sheet.add_property(
            "active",
            "color",
            0,
            "blue",
            Some(&"active".into()),
            None,
            filename,
        );
        sheet.add_property(
            "guard",
            "color",
            condition.0,
            "red",
            Some(&condition.1),
            None,
            filename,
        );
        // When the sheet emits its original condition-ordered tail.
        let css = sheet.create_css(filename, false);
        // Then the exact wrapper and its position after active remain unchanged.
        assert_eq!(css.split("*/").nth(1).unwrap(), expected);
    }

    #[rstest]
    #[serial]
    fn guarded_rules_merge_when_wrappers_and_selectors_match(
        #[values(None, Some("ui"))] layer: Option<&str>,
        #[values(true, false)] single_css: bool,
    ) {
        // Given multiple declarations, guarded classes, and wrapper transitions in o2.
        let mut sheet = StyleSheet::default();
        let filename = if single_css { None } else { Some("test.tsx") };
        let guard =
            StyleSelector::nest_at_rule(Some(&"hover".into()), AtRuleKind::Media, "(hover:hover)")
                .unwrap();
        let motion =
            StyleSelector::nest_at_rule(None, AtRuleKind::Media, "(prefers-reduced-motion:reduce)")
                .unwrap();
        let focus = StyleSelector::from("focus");
        let active = StyleSelector::from("active");
        for (name, property, value, selector) in [
            ("base", "color", "black", None),
            ("guard", "background", "red", Some(&guard)),
            ("guard", "color", "white", Some(&guard)),
            ("other", "color", "yellow", Some(&guard)),
            ("focus", "color", "green", Some(&focus)),
            ("active", "color", "blue", Some(&active)),
            ("motion", "color", "gray", Some(&motion)),
        ] {
            sheet.add_property_with_layer(
                name,
                property,
                0,
                value,
                selector,
                Some(2),
                filename,
                layer,
            );
        }
        // When emission crosses base, guard, state, and conditional wrappers.
        let css = sheet.create_css(filename, false);
        // Then declarations merge only within a matching rule and layer.
        #[allow(clippy::literal_string_with_formatting_args)]
        let body = ".base{color:black}@media(hover:hover){.guard:hover{background:red;color:white}.other:hover{color:yellow}}.focus:focus{color:green}.active:active{color:blue}@media(prefers-reduced-motion:reduce){.motion{color:gray}}";
        let expected = match layer {
            Some(layer) => format!("@layer o2{{@layer {layer}{{{body}}}}}"),
            None => format!("@layer o2{{{body}}}"),
        };
        let declaration = if single_css { "@layer o2;" } else { "" };
        assert_eq!(
            css.split("*/").nth(1).unwrap(),
            format!("{declaration}{expected}")
        );
    }

    #[rstest]
    #[case(
        "red",
        ".same:hover{color:red}@media(hover:hover){.same:hover{color:red}}"
    )]
    #[case(
        "blue",
        "@media(hover:hover){.same:hover{color:blue}}.same:hover{color:red}"
    )]
    #[case(
        "white",
        ".same:hover{color:red}@media(hover:hover){.same:hover{color:white}}"
    )]
    #[serial]
    #[allow(clippy::literal_string_with_formatting_args)]
    fn guarded_and_ordinary_rules_stay_distinct_when_order_keys_tie(
        #[case] guarded_value: &str,
        #[case] expected: &str,
        #[values(true, false)] reverse: bool,
    ) {
        // Given equal order keys, with either tied or distinct declaration values.
        let mut sheet = StyleSheet::default();
        let guard =
            StyleSelector::nest_at_rule(Some(&"hover".into()), AtRuleKind::Media, "(hover:hover)")
                .unwrap();
        let ordinary = StyleSelector::from("hover");
        let mut rules = [(&guard, guarded_value), (&ordinary, "red")];
        if reverse {
            rules.reverse();
        }
        for (selector, value) in rules {
            sheet.add_property("same", "color", 0, value, Some(selector), None, None);
        }
        // When sorting must resolve an otherwise identical rule key.
        let css = sheet.create_css(None, false);
        // Then the selector tie is deterministic without dropping either wrapper.
        assert_eq!(css.split("*/").nth(1).unwrap(), expected);
    }

    #[test]
    #[serial]
    fn authored_rules_when_unknown_spreads_follow_keep_important_and_responsive_values() {
        let css = pipeline_css(
            Theme::default(),
            "export const a = (rest) => <Box bg={['red', null, '$primary']} color=\"blue !important\" {...rest} />;",
        );

        let control = pipeline_css(
            Theme::default(),
            "export const a = (rest) => <Box bg={['red', null, '$primary']} color=\"blue !important\" />;",
        );
        assert_eq!(css, control);
        assert!(css.contains("background:red"), "{css}");
        assert!(css.contains("color:blue !important"), "{css}");
        assert!(css.contains("@media(min-width:768px)"), "{css}");
        assert!(css.contains("var(--primary)"), "{css}");
    }

    #[test]
    #[serial]
    #[allow(clippy::literal_string_with_formatting_args)]
    fn test_at_rule_pipeline() {
        for (source, expected) in [
            // Conditions (at-rules) win over breakpoint values; pseudo states keep
            // `SELECTOR_ORDER` across breakpoints.
            (
                "<Box bg={['red', null, 'blue']} _hover={{ bg: 'green' }} />",
                ".c0{background:red}@media(min-width:768px){.c1{background:blue}}.c2:hover{background:green}",
            ),
            (
                "<Box _hover={{ bg: ['red', null, 'blue'] }} _active={{ bg: 'green' }} />",
                ".c0:hover{background:red}@media(min-width:768px){.c1:hover{background:blue}}.c2:active{background:green}",
            ),
            (
                "<Box transition={['opacity .2s', null, 'all .3s']} _motionReduce={{ transition: 'none' }} />",
                ".c0{transition:opacity .2s}@media(min-width:768px){.c1{transition:all .3s}}@media(prefers-reduced-motion:reduce){.c2{transition:none}}",
            ),
            (
                "<Box bg={['red', null, 'blue']} _supports={{ '(display: grid)': { bg: 'green' } }} />",
                ".c0{background:red}@media(min-width:768px){.c1{background:blue}}@supports(display:grid){.c2{background:green}}",
            ),
            (
                "<Box _media={{ '(min-width: 1000px)': { p: 2 }, '(min-width: 500px)': { p: 1 }, '(max-width: 300px)': { p: 3 }, '(max-width: 900px)': { p: 4 } }} />",
                "@media(min-width:500px){.c0{padding:4px}}@media(min-width:1000px){.c1{padding:8px}}@media(max-width:900px){.c2{padding:16px}}@media(max-width:300px){.c3{padding:12px}}",
            ),
            (
                "<Box _active={{ _motionReduce: { bg: 'a' } }} _hover={{ _motionReduce: { bg: 'b' } }} />",
                "@media(prefers-reduced-motion:reduce){.c0:hover{background:b}.c1:active{background:a}}",
            ),
            // Nesting in either direction keeps both the condition and the selector.
            (
                "<Box _hover={{ _print: { bg: 'red' } }} _print={{ _focus: { color: 'red' } }} />",
                "@media print{.c0:hover{background:red}.c1:focus{color:red}}",
            ),
            (
                "<Box _motionSafe={{ _hover: { transform: 'scale(1.05)' }, _themeDark: { color: 'red' }, _groupHover: { color: 'blue' } }} />",
                "@media(prefers-reduced-motion:no-preference){.c0:hover{transform:scale(1.05)}:is([role=group],[data-group]):hover .c1{color:blue}:root[data-theme=dark] .c2{color:red}}",
            ),
            (
                "<Box _media={{ '(prefers-reduced-motion: reduce)': { selectors: { '&:hover': { bg: 'red' } }, _before: { content: '\"\"' } } }} />",
                "@media(prefers-reduced-motion:reduce){.c0:hover{background:red}.c1::before{content:\"\"}}",
            ),
            (
                "<Box _hover={{ _themeDark: { bg: 'red' } }} />",
                ":root[data-theme=dark] .c0:hover{background:red}",
            ),
            // Nested at-rules fold into one query or nest; exclusive ones are dropped.
            (
                "<Box _print={{ _motionReduce: { bg: 'red' }, _screen: { bg: 'blue' } }} />",
                "@media print and (prefers-reduced-motion:reduce){.c0{background:red}}",
            ),
            (
                "<Box _media={{ '(prefers-reduced-motion: reduce)': { _supports: { '(display: grid)': { bg: 'red' } } } }} />",
                "@media(prefers-reduced-motion:reduce){@supports(display:grid){.c0{background:red}}}",
            ),
            // Breakpoints combine with the query: media type first, lists distribute,
            // `not print` becomes `screen`, anything else nests.
            (
                "<Box _print={{ bg: ['red', null, 'blue'] }} />",
                "@media print{.c0{background:red}}@media print and (min-width:768px){.c1{background:blue}}",
            ),
            (
                "<Box _media={{ '(orientation: portrait), (hover: none)': { bg: [null, null, 'blue'] }, 'not print': { color: [null, null, 'red'] } }} />",
                "@media screen and (min-width:768px){.c0{color:red}}@media(min-width:768px)and (orientation:portrait),(min-width:768px)and (hover:none){.c1{background:blue}}",
            ),
            (
                "<Box _media={{ 'not print and (color)': { bg: [null, null, 'blue'] }, 'not all': { color: [null, null, 'red'] } }} />",
                "@media(min-width:768px){@media not print and (color){.c0{background:blue}}}",
            ),
            (
                "<Box _supports={{ 'not (display: grid)': { bg: [null, null, 'blue'] } }} />",
                "@media(min-width:768px){@supports not (display:grid){.c0{background:blue}}}",
            ),
            // Emotion-style object keys and template literals.
            (
                "<div className={css({ '@media print': { color: 'blue', '&:hover': { color: 'green' } }, ':focus': { color: 'red' } })} />",
                ".c0:focus{color:red}@media print{.c1{color:blue}.c2:hover{color:green}}",
            ),
            (
                "<div className={css`transition: all .3s; @media (prefers-reduced-motion: reduce) { transition: none; } &:hover { @media print { color: red; } span { color: blue; } }`} />",
                ".c0{transition:all .3s}.c1:hover span{color:blue}@media print{.c2:hover{color:red}}@media(prefers-reduced-motion:reduce){.c3{transition:none}}",
            ),
            (
                "<Box className=\"print:motion-reduce:hidden print:screen:flex\" />",
                "@media print and (prefers-reduced-motion:reduce){.c0{display:none}}",
            ),
            (
                "globalCss({ '@media (prefers-reduced-motion: reduce)': { '*': { transition: 'none' } }, _print: { body: { bg: 'white', _hover: { color: 'red' } } }, _media: { '(min-width: 768px)': { body: { m: 2 } } }, _screen: { _print: { body: { color: 'red' } } } })",
                "@layer b;@layer b{@media(min-width:768px){body{margin:8px}}@media print{body{background:white}body:hover{color:red}}@media(prefers-reduced-motion:reduce){*{transition:none}}}",
            ),
            (
                "<Box selectors={{ _print: { bg: 'red' }, '@media (hover: none)': { color: 'red' }, '&:hover, &:focus': { m: 1 } }} />",
                ".c0:hover{margin:4px}.c1:focus{margin:4px}@media print{.c2{background:red}}@media(hover:none){.c3{color:red}}",
            ),
            // Global pseudo rules keep `SELECTOR_ORDER` across breakpoints.
            (
                "globalCss({ a: { _hover: { color: 'red' }, _active: { color: 'blue' }, _focus: { color: 'green' } } })",
                "@layer b;@layer b{a:hover{color:red}a:focus{color:green}a:active{color:blue}}",
            ),
            (
                "globalCss({ a: { color: 'black', _hover: { color: [null, null, 'red'] }, _active: { color: 'blue' } } })",
                "@layer b;@layer b{a{color:black}@media(min-width:768px){a:hover{color:red}}a:active{color:blue}}",
            ),
            (
                "globalCss({ a: { color: ['red', null, 'blue'] } })",
                "@layer b;@layer b{a{color:red}@media(min-width:768px){a{color:blue}}}",
            ),
        ] {
            assert_eq!(pipeline_css(Theme::default(), source), expected, "{source}");
        }
    }

    #[test]
    #[serial]
    #[allow(clippy::literal_string_with_formatting_args)]
    fn test_layer_pipeline() {
        for (source, expected) in [
            // A layer keeps breakpoints, selectors and at-rules of its declarations.
            (
                "globalCss({ '*': { '@layer': 'reset', margin: [0, null, 4], _hover: { color: ['red', null, 'blue'] }, _print: { color: 'black' } }, body: { color: 'white' } })",
                "@layer b;@layer b{body{color:white}}@layer reset;@layer reset{*{margin:0}@media(min-width:768px){*{margin:16px}}*:hover{color:red}@media(min-width:768px){*:hover{color:blue}}@media print{*{color:black}}}",
            ),
            (
                "<div className={css({ color: 'red', '@layer': { base: { color: 'blue', p: [1, null, 2], _hover: { color: 'green' }, '@layer': { inner: { m: 1 } } } } })} />",
                "@layer base,base.c0;.c1{color:red}@layer base{.c2{color:blue}.c3{padding:4px}@media(min-width:768px){.c4{padding:8px}}.c5:hover{color:green}}@layer base.c0{.c6{margin:4px}}",
            ),
            // Layers are declared in the order the file first uses them.
            (
                "<div className={css({ '@layer': { reset: { color: 'red' }, base: { color: 'blue' }, alpha: { m: 1 } } })} />",
                "@layer reset,base,alpha;@layer alpha{.c0{margin:4px}}@layer base{.c1{color:blue}}@layer reset{.c2{color:red}}",
            ),
            // Layered and unlayered declarations keep apart, dynamic ones included.
            (
                "const A = styled.div({ color: 'red', width: w, '@layer': { base: { color: 'red', width: v } } })",
                "@layer base;.c0{color:red}.c1{width:var(--c)}@layer base{.c2{color:red}.c3{width:var(--f)}}",
            ),
        ] {
            assert_eq!(pipeline_css(Theme::default(), source), expected, "{source}");
        }
    }

    #[test]
    #[serial]
    #[allow(clippy::literal_string_with_formatting_args)]
    fn test_nested_selector_pipeline() {
        for (source, expected) in [
            // Without `&`, a nested rule selects descendants; a pseudo-class or
            // pseudo-element selects the component itself.
            (
                "const X = styled.div`.child { color: red; } > p { color: blue; &:hover { color: green; } } :hover { color: black; } ::before { content: 'x'; } html.test & { display: none; } & + & { margin: 0; }`",
                ".c0 + .c0{margin:0}.c1:hover{color:black}.c2 .c3{color:red}.c4 > p{color:blue}.c5 > p:hover{color:green}.c6::before{content:'x'}html.c7 .c8{display:none}",
            ),
            // Each selector of a list is relative on its own, and a rule nested
            // in a list applies under every selector of it.
            (
                "const X = styled.div`h1, &:after { color: red; } h2, h3 { span { color: blue; } }`",
                ".c0 h1,.c0:after{color:red}.c1 h2 span,.c1 h3 span{color:blue}",
            ),
            // `content` keeps its strings as written.
            (
                r#"const X = styled.div`&::before { content: 'hello world'; } &::after { content: "x"; } &.empty::after { content: ""; } &.escaped::after { content: "a\"b"; } &.attr::after { content: attr(data-x); }`"#,
                r#".c0.c1::after{content:attr(data-x)}.c2.c3::after{content:""}.c4.c5::after{content:"a\"b"}.c6::after{content:"x"}.c7::before{content:'hello world'}"#,
            ),
            // `params` go on the pseudo-class that takes them, wherever nesting
            // put it.
            (
                "<Box _groupNthChild={{ params: ['2n'], color: 'red' }} _hover={{ _groupNthChild: { params: ['3n'], color: 'blue' } }} _not={{ params: ['.x'], _nthChild: { params: ['2n'], color: 'green' } }} />",
                ":is([role=group],[data-group]):nth-child(3n) .c0:hover{color:blue}.c1:not(.c2):nth-child(2n){color:green}:is([role=group],[data-group]):nth-child(2n) .c3{color:red}",
            ),
            // A bare `selectors` key is a pseudo-class name, an attribute of the
            // element, or a selector of its descendants, under a parent too.
            (
                "<Box selectors={{ hover: { color: 'red' }, groupHover: { color: 'blue' }, '.child': { m: 1 }, '[aria-busy]': { p: 1 }, '> p': { m: 2 }, _focus: { selectors: { focusVisible: { color: 'green' }, '[data-x]': { color: 'black' }, 'b i': { color: 'white' } } } }} _hover=\"color: pink\" _active={false} _focusWithin={[false, null, true]} />",
                ".c0:hover{color:pink}.c1:hover{color:red}:is([role=group],[data-group]):hover .c2{color:blue}.c3 .c4{margin:4px}.c5 > p{margin:8px}.c6:focus b i{color:white}.c7:focus:focus-visible{color:green}.c8:focus[data-x]{color:black}.c9[aria-busy]{padding:4px}",
            ),
        ] {
            assert_eq!(pipeline_css(Theme::default(), source), expected, "{source}");
        }
    }

    #[test]
    #[serial]
    #[allow(clippy::literal_string_with_formatting_args)]
    fn test_conditional_typography_pipeline() {
        for (source, expected) in [
            (
                "<Box _hover={{ typography: 'small' }} />",
                "@layer t;@layer t{.c2:hover{font-size:12px;line-height:1.2}}",
            ),
            (
                "<Box _motionReduce={{ typography: 'title' }} />",
                "@layer t;@layer t{@media(prefers-reduced-motion:reduce){.c2{font-family:var(--heading);font-size:20px;font-weight:700}}@media(min-width:768px)and (prefers-reduced-motion:reduce){.c2{font-size:32px}}}",
            ),
            (
                "<Box _hover={[null, null, { typography: 'title' }]} />",
                "@layer t;@layer t{@media(min-width:768px){.c2:hover{font-family:var(--heading);font-size:32px;font-weight:700}}}",
            ),
            (
                "<Box _hover={{ typography: size }} />",
                "@layer t;@layer t{.c2:hover{font-size:12px;line-height:1.2}.c3:hover{font-family:var(--heading);font-size:20px;font-weight:700}@media(min-width:768px){.c3:hover{font-size:32px}}}",
            ),
            (
                "<Box _hover={{ typography: `${size}` }} />",
                "@layer t;@layer t{.c2:hover{font-size:12px;line-height:1.2}.c3:hover{font-family:var(--heading);font-size:20px;font-weight:700}@media(min-width:768px){.c3:hover{font-size:32px}}}",
            ),
            ("<Box _hover={{ typography: 'missing' }} />", "@layer t;"),
            // A declaration written next to the preset wins over the preset's, at
            // every breakpoint from the one it starts at.
            (
                "<Box _hover={{ typography: 'small', fontSize: '11px' }} />",
                "@layer t;.c2:hover{font-size:11px}@layer t{.c3:hover{line-height:1.2}}",
            ),
            (
                "<Box _hover={{ typography: 'title', fontSize: '11px' }} />",
                "@layer t;.c2:hover{font-size:11px}@layer t{.c3:hover{font-family:var(--heading);font-weight:700}}",
            ),
            (
                "<Box _hover={{ typography: 'title', fontSize: [null, null, null, '11px'] }} />",
                "@layer t;@media(min-width:992px){.c2:hover{font-size:11px}}@layer t{.c3:hover{font-family:var(--heading);font-size:20px;font-weight:700}@media(min-width:768px){.c3:hover{font-size:32px}}}",
            ),
            (
                "<Box typography={['small', null, 'title']} fontSize=\"11px\" />",
                "@layer t;.c2{font-size:11px}@layer t{@media(min-width:768px){.c3{font-family:var(--heading);font-weight:700}}}",
            ),
            (
                "<Box _hover={{ typography: 'title', fontSize: size }} />",
                "@layer t;.c2:hover{font-size:var(--c)}@layer t{.c3:hover{font-family:var(--heading);font-weight:700}}",
            ),
            (
                "<Box _hover={{ typography: 'title', fontSize: cond ? '11px' : [null, null, '12px'] }} />",
                "@layer t;.c2:hover{font-size:11px}@media(min-width:768px){.c3:hover{font-size:12px}}@layer t{.c4:hover{font-family:var(--heading);font-size:20px;font-weight:700}}",
            ),
            (
                "<Box _hover={{ typography: 'title', fontSize: cond ? '11px' : undefined, lineHeight: { a: '1', b: '2' }[key] }} />",
                "@layer t;.c2:hover{font-size:11px}.c3:hover{line-height:1}.c4:hover{line-height:2}@layer t{.c5:hover{font-family:var(--heading);font-size:20px;font-weight:700}@media(min-width:768px){.c5:hover{font-size:32px}}}",
            ),
            (
                "<Box _hover={{ typography: cond ? 'small' : { a: 'title' }[key], fontSize: '11px' }} typography={size} positioning={pos} />",
                "@layer t;.c2{bottom:0}.c3{left:0}.c4{right:0}.c5{top:0}.c6:hover{font-size:11px}@layer t{.c7:hover{line-height:1.2}.c8:hover{font-family:var(--heading);font-weight:700}}",
            ),
            (
                "<Box _hover={{ typography: size, fontSize: '11px' }} />",
                "@layer t;.c2:hover{font-size:11px}@layer t{.c3:hover{line-height:1.2}.c4:hover{font-family:var(--heading);font-weight:700}}",
            ),
            (
                "globalCss({ body: { typography: 'small' } })",
                "@layer b,t;@layer b{@layer t{body{font-size:12px;line-height:1.2}}}",
            ),
            (
                "globalCss({ h1: { typography: 'title', fontSize: '13px' } })",
                "@layer b,t;@layer b{h1{font-size:13px}@layer t{h1{font-family:var(--heading);font-weight:700}}}",
            ),
        ] {
            let mut theme = Theme::default();
            theme.add_typography(
                "small",
                vec![Some(Typography::new(
                    None,
                    Some("12px".to_string()),
                    None,
                    Some("1.2".to_string()),
                    None,
                ))],
            );
            theme.add_typography(
                "title",
                vec![
                    Some(Typography::new(
                        Some("$heading".to_string()),
                        Some("20px".to_string()),
                        Some("700".to_string()),
                        None,
                        Some(" ".to_string()),
                    )),
                    None,
                    Some(Typography::new(
                        None,
                        Some("32px".to_string()),
                        None,
                        None,
                        None,
                    )),
                ],
            );
            let css = pipeline_css(theme, &format!("let size = 'small';\n{source}"));
            // Drop the theme's own `.typo-*` layer; only the conditional atoms matter here.
            let start = css.find("@layer t{").unwrap();
            let mut depth = 0;
            let end = css[start..]
                .char_indices()
                .find_map(|(index, c)| {
                    match c {
                        '{' => depth += 1,
                        '}' => depth -= 1,
                        _ => {}
                    }
                    (c == '}' && depth == 0).then_some(start + index + 1)
                })
                .unwrap();
            assert_eq!(format!("{}{}", &css[..start], &css[end..]), expected);
        }
    }

    #[test]
    #[serial]
    fn test_set_theme_reads_the_tailwind_css() {
        let theme: Theme =
            serde_json::from_str(r#"{"tailwindCss": "@theme { --color-brand: #0af; }"}"#).unwrap();
        let mut sheet = StyleSheet::default();

        sheet.set_theme(theme);
        assert_eq!(
            css::tailwind_definitions::theme_value("color", "brand").as_deref(),
            Some("#0af")
        );

        sheet.set_theme(Theme::default());
        assert_eq!(
            css::tailwind_definitions::theme_value("color", "brand"),
            None
        );
    }
    #[test]
    #[serial]
    fn test_global_css_reads_theme_tokens() {
        let mut sheet = StyleSheet::default();
        let output = extract(
            "global.tsx",
            "import {globalCss} from '@devup-ui/core';globalCss({ body: { color: '$text', border: '1px solid $line.100' } })",
            ExtractOption { package: "@devup-ui/core".to_string(), css_dir: "@devup-ui/core".to_string(), single_css: true, import_main_css: false, import_aliases: std::collections::HashMap::new(), ..Default::default() },
        )
        .unwrap();
        sheet.update_styles(&output.styles, "global.tsx", true);
        let css = sheet.create_css(None, false);
        assert!(
            css.contains("body{color:var(--text);border:1px solid var(--line-100)}"),
            "{css}"
        );
    }

    #[test]
    #[serial]
    fn test_global_rules_keep_written_order() {
        for (source, expected) in [
            (
                "globalCss({ imports: ['z.css', 'a.css', 'z.css'] })\nglobalCss`body{color:red}`\nglobalCss`body{color:blue}`\nglobalCss`body{color:red}`\nglobalCss({ fontFaces: [{ fontFamily: 'B', src: 'b.woff2' }, { fontFamily: 'A', src: 'a.woff2' }, { fontFamily: 'B', src: 'b.woff2' }] })",
                "@import \"a.c0\";@import \"z.c0\";@font-face{font-family:A;src:url(a.c1)}@font-face{font-family:B;src:url(b.c1)}body{color:red}body{color:blue}body{color:red}",
            ),
            (
                "globalCss({ body: { color: 'red' } })\nglobalCss({ body: { color: 'blue' } })\nglobalCss({ '.z': { color: 'red' }, '.a': { color: 'blue' } })",
                "@layer b;@layer b{body{color:red;color:blue}.c0{color:red}.c1{color:blue}}",
            ),
            (
                "globalCss({ '@layer zz': { p: { m: 0 } }, '@layer aa': { p: { m: 1 } } })",
                "@layer b;@layer zz,aa;@layer aa{p{margin:4px}}@layer zz{p{margin:0}}",
            ),
        ] {
            assert_eq!(pipeline_css(Theme::default(), source), expected, "{source}");
        }
    }

    #[test]
    #[serial]
    fn test_global_rules_and_layers_update_per_file() {
        reset_class_map();
        reset_file_map();
        let option = ExtractOption {
            package: "@devup-ui/core".to_string(),
            css_dir: "@devup-ui/core".to_string(),
            single_css: true,
            import_main_css: false,
            import_aliases: std::collections::HashMap::new(),
            ..Default::default()
        };
        let mut sheet = StyleSheet::default();
        let b = extract(
            "b.tsx",
            "import {globalCss} from '@devup-ui/core';globalCss({ '@layer base': { p: { m: 0 } } });globalCss`@import \"b.css\";`;globalCss({ imports: ['b.css'], fontFaces: [{ fontFamily: 'B', src: 'b.woff2' }] })",
            option.clone(),
        )
        .unwrap();
        let a = extract(
            "a.tsx",
            "import {globalCss} from '@devup-ui/core';globalCss({ '@layer reset': { p: { m: 0 } }, '@layer base': { p: { m: 1 } } })",
            option,
        )
        .unwrap();
        assert!(sheet.update_styles(&b.styles, "b.tsx", true).1);
        assert!(sheet.update_styles(&a.styles, "a.tsx", true).1);
        assert!(!sheet.update_styles(&b.styles, "b.tsx", true).1);
        assert!(!sheet.update_styles(&a.styles, "a.tsx", true).1);
        assert_eq!(sheet.layer_orders["a.tsx"], ["reset", "base"]);
        let css = sheet.create_css(None, false);
        assert!(css.contains("@layer reset,base;"), "{css}");

        assert!(sheet.rm_global_css("a.tsx", true));
        assert!(!sheet.layer_orders.contains_key("a.tsx"));
        let css = sheet.create_css(None, false);
        assert!(css.contains("@layer base;"), "{css}");
    }

    #[test]
    #[serial]
    fn test_rm_global_css_drops_global_at_rules() {
        let _state = css::test_state::TestStateGuard::new();
        let mut sheet = StyleSheet::default();
        let output = extract(
            "global.tsx",
            "import {globalCss} from '@devup-ui/core';globalCss({ body: { color: 'red', _motionReduce: { transition: 'none' } } })",
            ExtractOption { package: "@devup-ui/core".to_string(), css_dir: "@devup-ui/core".to_string(), single_css: true, import_main_css: false, import_aliases: std::collections::HashMap::new(), ..Default::default() },
        )
        .unwrap();
        sheet.update_styles(&output.styles, "global.tsx", true);
        assert!(sheet.create_css(None, false).contains("transition:none"));

        assert!(sheet.rm_global_css("global.tsx", true));
        let css = sheet.create_css(None, false);
        assert!(!css.contains("transition:none"), "{css}");
        assert!(!css.contains("color:red"), "{css}");
    }

    #[test]
    #[serial]
    fn test_tailwind_classes_css() {
        reset_class_map();
        reset_file_map();
        let mut sheet = StyleSheet::default();
        for (file, code) in [
            (
                "a.tsx",
                "import {Box} from '@devup-ui/core'\n<Box className=\"translate-x-4 hover:focus:mt-4 card\" />",
            ),
            (
                "b.tsx",
                "import {Box} from '@devup-ui/core'\n<Box className=\"translate-y-2 before:inline-block text-sm\" />",
            ),
        ] {
            let output = extract(
                file,
                code,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: std::collections::HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap();
            sheet.update_styles(&output.styles, file, true);
        }
        let css = sheet.create_css(None, false);
        // The registrations are written once however many files use them
        assert_eq!(
            css.matches("@property --tw-translate-x{").count(),
            1,
            "{css}"
        );
        assert!(
            css.contains("@property --tw-content{syntax:\"*\";inherits:false;initial-value:\"\"}"),
            "{css}"
        );
        for rule in [
            ".a{--tw-translate-x:1rem}",
            ".d{--tw-translate-y:.5rem}",
            ".b{translate:var(--tw-translate-x) var(--tw-translate-y)}",
            ".g{font-size:.875rem}",
            ".h{line-height:var(--tw-leading,calc(1.25 / .875))}",
            ".e::before{content:var(--tw-content)}",
            ".f::before{display:inline-block}",
            "@media(hover:hover){.c:hover:focus{margin-top:1rem}}",
        ] {
            assert!(css.contains(rule), "{rule} in {css}");
        }
    }

    #[test]
    #[serial]
    fn test_dynamic_base_style_updates_base_sheet() {
        let _state = css::test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        let mut sheet = StyleSheet::default();
        let mut output = extract(
            "test.tsx",
            "import {Box} from '@devup-ui/core'\n<Box bg={color} />",
            ExtractOption {
                package: "@devup-ui/core".to_string(),
                css_dir: "@devup-ui/core".to_string(),
                single_css: true,
                import_main_css: false,
                import_aliases: std::collections::HashMap::new(),
                ..Default::default()
            },
        )
        .unwrap();
        output.styles = output
            .styles
            .into_iter()
            .map(|mut style| {
                style.set_style_order(0);
                style
            })
            .collect();
        assert_eq!(
            sheet.update_styles(&output.styles, "test.tsx", true),
            (true, true)
        );
    }

    #[test]
    #[serial]
    fn test_dynamic_style_important_full_pipeline() {
        // Full pipeline: extract JSX with `${color} !important` → sheet → CSS
        // Verifies !important ends up on the CSS property, not in the style attribute
        reset_class_map();
        reset_file_map();
        let mut sheet = StyleSheet::default();

        let output = extract(
            "test.tsx",
            r#"import {Box} from '@devup-ui/core'
let color = "red";
<Box bg={`${color} !important`} />
"#,
            ExtractOption {
                package: "@devup-ui/core".to_string(),
                css_dir: "@devup-ui/core".to_string(),
                single_css: true,
                import_main_css: false,
                import_aliases: std::collections::HashMap::new(),
                ..Default::default()
            },
        )
        .unwrap();

        let (collected, _) = sheet.update_styles(&output.styles, "test.tsx", true);
        assert!(collected);

        let css = sheet.create_css(None, false);
        let css_body = css.split("*/").nth(1).unwrap();
        assert!(
            css_body.contains("!important"),
            "CSS output should contain !important for dynamic styles. Got: {css_body}",
        );
        // Verify the code has clean style value (no !important in the variable)
        assert!(
            !output.code.contains("!important"),
            "Generated code should NOT contain !important in style vars. Got: {}",
            output.code,
        );
    }
}
