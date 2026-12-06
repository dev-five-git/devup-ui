mod boundary;
mod panic;
pub use panic::panic_message;
mod reservation;
pub use reservation::{
    ReservationInput, get_unreserved_class_slot_count, reserve_class_slots_internal,
};

use binding_core::SourceMapMode;
#[cfg(test)]
use binding_core::{
    GLOBAL_STYLE_SHEET, import_class_map_internal as set_class_map,
    import_file_map_internal as set_file_map, with_style_sheet, with_style_sheet_mut,
};
#[cfg(test)]
use css::file_map::canonical;
use devup_ui_binding_core as binding_core;
#[cfg(test)]
use extractor::extract;
#[cfg(test)]
use extractor::extract_style::extract_style_value::ExtractStyleValue;
use extractor::{ExtractOption, ImportAlias, ModuleResolver, ResolvedModule};
#[cfg(test)]
use rustc_hash::FxHashSet;
use sheet::StyleSheet;
use std::cell::RefCell;
use std::collections::{BTreeMap, HashMap};
use std::fmt::Display;
use wasm_bindgen::prelude::*;
mod resolver_state;
use resolver_state::ResolverState;

mod state;
#[cfg(test)]
use state::TestStateGuard;
pub use state::{reset_state_for_testing, reset_state_internal};
#[cfg(test)]
mod css_output_edge_tests;
#[cfg(test)]
mod dynamic_as_sibling_props_tests;

thread_local! {
    /// The resolver `setModuleResolver` set in each engine session
    static MODULE_RESOLVER: RefCell<binding_core::PerSession<js_sys::Function>> =
        const { RefCell::new(binding_core::PerSession::new()) };
}

#[cfg(not(tarpaulin_include))]
fn js_error(message: impl Display) -> JsValue {
    js_sys::Error::new(&message.to_string()).into()
}

#[wasm_bindgen]
pub struct Output {
    code: String,
    map: Option<String>,
    css_file: Option<String>,
    updated_base_style: bool,
    css: Option<binding_core::LazyCss>,
    dependencies: Vec<String>,
    component_markers: extractor::ComponentMarkers,
}

impl From<binding_core::Output> for Output {
    fn from(output: binding_core::Output) -> Self {
        Self {
            code: output.code,
            map: output.map,
            css_file: output.css_file,
            updated_base_style: output.updated_base_style,
            css: output.css,
            dependencies: output.dependencies,
            component_markers: output.component_markers,
        }
    }
}

#[wasm_bindgen]
impl Output {
    #[cfg(test)]
    #[allow(clippy::too_many_arguments)]
    fn new(
        code: String,
        styles: FxHashSet<ExtractStyleValue>,
        map: Option<String>,
        single_css: bool,
        filename: String,
        css_file: Option<String>,
        import_main_css: bool,
        dependencies: Vec<String>,
    ) -> Self {
        binding_core::Output::new(
            extractor::ExtractOutput {
                code,
                styles,
                map,
                css_file,
                dependencies,
                component_markers: extractor::ComponentMarkers::default(),
            },
            filename,
            binding_core::CssOptions {
                single_css,
                import_main_css,
            },
        )
        .into()
    }

    /// Get the code
    #[wasm_bindgen(getter, js_name = "code")]
    #[must_use]
    pub fn code(&self) -> String {
        self.code.clone()
    }

    #[wasm_bindgen(getter, js_name = "cssFile")]
    #[must_use]
    pub fn css_file(&self) -> Option<String> {
        self.css_file.clone()
    }

    #[wasm_bindgen(getter, js_name = "map")]
    #[must_use]
    pub fn map(&self) -> Option<String> {
        self.map.clone()
    }

    #[wasm_bindgen(getter, js_name = "updatedBaseStyle")]
    #[must_use]
    #[allow(clippy::missing_const_for_fn)]
    pub fn updated_base_style(&self) -> bool {
        self.updated_base_style
    }

    /// Get the css
    #[wasm_bindgen(getter, js_name = "css")]
    #[must_use]
    pub fn css(&self) -> Option<String> {
        self.css.as_ref().map(binding_core::LazyCss::get)
    }

    /// Whether the transform changed the CSS, without serializing it
    #[wasm_bindgen(getter, js_name = "hasCss")]
    #[must_use]
    #[allow(clippy::missing_const_for_fn)]
    pub fn has_css(&self) -> bool {
        self.css.is_some()
    }

    /// Files read through the module resolver, for the bundler to watch
    #[wasm_bindgen(getter, js_name = "dependencies")]
    #[must_use]
    pub fn dependencies(&self) -> Vec<String> {
        self.dependencies.clone()
    }

    /// Marker classes the source's components render with, for selectors
    #[wasm_bindgen(getter, js_name = "givenMarkers")]
    #[must_use]
    pub fn given_markers(&self) -> Vec<String> {
        self.component_markers.given.clone()
    }

    /// Marker classes the source's styles select components by
    #[wasm_bindgen(getter, js_name = "selectedMarkers")]
    #[must_use]
    pub fn selected_markers(&self) -> Vec<String> {
        self.component_markers.selected.clone()
    }
}

#[wasm_bindgen(js_name = "setDebug")]
pub fn set_debug(debug: bool) {
    binding_core::set_debug(debug);
}

#[wasm_bindgen(js_name = "isDebug")]
#[must_use]
pub fn is_debug() -> bool {
    binding_core::is_debug()
}

#[wasm_bindgen(js_name = "setLicenseBanner")]
pub fn set_license_banner(enabled: bool) {
    binding_core::set_license_banner(enabled);
}

#[wasm_bindgen(js_name = "isLicenseBanner")]
#[must_use]
pub fn is_license_banner() -> bool {
    binding_core::is_license_banner()
}

/// Set the CSS class name prefix
///
/// # Example (Vite Config)
/// ```javascript
/// import init, { setPrefix, codeExtract } from 'devup-ui-wasm';
///
/// export default {
///   plugins: [
///     {
///       name: 'devup-ui',
///       apply: 'pre',
///       async configResolved() {
///         await init();
///         setPrefix('du-'); // Set prefix to 'du-'
///       },
///       // ... other plugin code
///     }
///   ]
/// }
/// ```
///
/// # Example (Next.js Plugin)
/// ```typescript
/// import init, { setPrefix } from 'devup-ui-wasm';
///
/// const withDevupUI = (nextConfig) => {
///   return {
///     ...nextConfig,
///     webpack: (config, options) => {
///       if (!options.isServer && !global.devupUIInitialized) {
///         init().then(() => {
///           setPrefix('du-');
///           global.devupUIInitialized = true;
///         });
///       }
///       return config;
///     }
///   };
/// };
/// ```
#[wasm_bindgen(js_name = "setPrefix")]
pub fn set_prefix(prefix: Option<String>) {
    binding_core::set_prefix(prefix);
}

/// Install the named `StyleX` `styleResolution` (testable without `JsValue`)
pub fn set_stylex_style_resolution_internal(value: Option<&str>) -> Result<(), String> {
    binding_core::set_stylex_style_resolution(value)
}

/// Read `stylex.create()` under the `StyleX` `styleResolution` `resolution` names,
/// the default when nullish; an unknown name fails
#[wasm_bindgen(js_name = "setStylexStyleResolution")]
#[cfg(not(tarpaulin_include))]
pub fn set_stylex_style_resolution(resolution: Option<String>) -> Result<(), JsValue> {
    set_stylex_style_resolution_internal(resolution.as_deref()).map_err(js_error)
}

#[wasm_bindgen(js_name = "getPrefix")]
#[must_use]
pub fn get_prefix() -> Option<String> {
    binding_core::get_prefix()
}

/// Internal function to import a `StyleSheet` (testable without `JsValue`)
pub fn import_sheet_internal(sheet: StyleSheet) {
    binding_core::import_sheet_internal(sheet);
}

#[wasm_bindgen(js_name = "importSheet")]
#[cfg(not(tarpaulin_include))]
pub fn import_sheet(sheet_object: JsValue) -> Result<(), JsValue> {
    let sheet: StyleSheet = const { boundary::wasm() }.decode(sheet_object, 0)?;
    import_sheet_internal(sheet);
    Ok(())
}

/// Internal function to export `StyleSheet` as JSON string (testable without `JsValue`)
pub fn export_sheet_internal() -> Result<String, String> {
    binding_core::export_sheet_internal()
}

#[wasm_bindgen(js_name = "exportSheet")]
#[cfg(not(tarpaulin_include))]
pub fn export_sheet() -> Result<String, JsValue> {
    export_sheet_internal().map_err(js_error)
}

/// Internal function to export class map as JSON string (testable without `JsValue`)
pub fn export_class_map_internal() -> Result<String, String> {
    binding_core::export_class_map_internal()
}

#[wasm_bindgen(js_name = "importClassMap")]
#[cfg(not(tarpaulin_include))]
pub fn import_class_map(sheet_object: JsValue) -> Result<(), JsValue> {
    binding_core::import_class_map_internal(const { boundary::wasm() }.decode(sheet_object, 0)?);
    Ok(())
}

#[wasm_bindgen(js_name = "exportClassMap")]
#[cfg(not(tarpaulin_include))]
pub fn export_class_map() -> Result<String, JsValue> {
    export_class_map_internal().map_err(js_error)
}

/// Internal function to export file map as JSON string (testable without `JsValue`)
pub fn export_file_map_internal() -> Result<String, String> {
    binding_core::export_file_map_internal()
}

#[wasm_bindgen(js_name = "importFileMap")]
#[cfg(not(tarpaulin_include))]
pub fn import_file_map(sheet_object: JsValue) -> Result<(), JsValue> {
    let boundary::FileMap(map) = const { boundary::wasm() }.decode(sheet_object, 0)?;
    binding_core::import_file_map_internal(map);
    Ok(())
}

#[wasm_bindgen(js_name = "exportFileMap")]
#[cfg(not(tarpaulin_include))]
pub fn export_file_map() -> Result<String, JsValue> {
    export_file_map_internal().map_err(js_error)
}

/// Internal function to import the canonical (bucket) map (testable without `JsValue`)
pub fn import_canonical_map_internal(map: css::file_map::CanonicalMap) {
    binding_core::import_canonical_map_internal(map);
}

/// Internal function to export the canonical map as JSON string (testable without `JsValue`)
pub fn export_canonical_map_internal() -> Result<String, String> {
    binding_core::export_canonical_map_internal()
}

#[wasm_bindgen(js_name = "importCanonicalMap")]
#[cfg(not(tarpaulin_include))]
pub fn import_canonical_map(map_object: JsValue) -> Result<(), JsValue> {
    import_canonical_map_internal(const { boundary::wasm() }.decode(map_object, 0)?);
    Ok(())
}

#[wasm_bindgen(js_name = "exportCanonicalMap")]
#[cfg(not(tarpaulin_include))]
pub fn export_canonical_map() -> Result<String, JsValue> {
    export_canonical_map_internal().map_err(js_error)
}

/// Number every file in `files` now, in path order, keeping numbers files
/// already hold, so class prefixes depend on the paths and not on the order
/// workers reach files in.
#[wasm_bindgen(js_name = "seedFileMap")]
pub fn seed_file_map(files: Vec<String>) {
    binding_core::seed_file_map(&files);
}

/// Create an engine session with a clean state and return its id.
///
/// Two apps in one process each keep their own session: select it before
/// every call so the call reads and changes only that app's state. Session 0
/// is live until another is selected.
#[wasm_bindgen(js_name = "createSession")]
#[must_use]
pub fn create_session() -> u32 {
    binding_core::create_session()
}

/// Make session `id` live: every later call works on its state until
/// another session is selected.
#[wasm_bindgen(js_name = "selectSession")]
#[cfg(not(tarpaulin_include))]
pub fn select_session(id: u32) -> Result<(), JsValue> {
    binding_core::select_session(id).map(drop).map_err(js_error)
}

/// Drop session `id` with its state and resolver (testable without `JsValue`)
pub fn drop_session_internal(id: u32) -> Result<bool, String> {
    let dropped = binding_core::drop_session(id)?;
    MODULE_RESOLVER.with_borrow_mut(|resolvers| resolvers.remove(id));
    Ok(dropped)
}

/// Drop session `id` with its state and module resolver, returning whether
/// it existed. Dropping the live session makes session 0 live.
#[wasm_bindgen(js_name = "dropSession")]
#[cfg(not(tarpaulin_include))]
pub fn drop_session(id: u32) -> Result<bool, JsValue> {
    drop_session_internal(id).map_err(js_error)
}

/// Forget a source file that was deleted or renamed away.
///
/// Its global CSS, its own bucket and the class names handed out in it go,
/// and it no longer collapses into another bucket. Returns whether the sheet
/// changed, so the caller knows to serve its CSS again.
#[wasm_bindgen(js_name = "removeFile")]
pub fn remove_file(filename: &str) -> bool {
    binding_core::remove_file_internal(filename)
}

/// Forget everything one build left in the engine.
///
/// That is names, numbers, styles, buckets, routes, the prefix, atom hoisting
/// and the module resolver, so the next build starts from its own options
/// alone. Theme, shorthands and debug mode are set by every build, and stay.
pub fn reset_build_state_internal() {
    binding_core::reset_build_state_internal();
    MODULE_RESOLVER.with_borrow_mut(|current| current.set_live(None));
}

#[wasm_bindgen(js_name = "resetBuildState")]
pub fn reset_build_state() {
    reset_build_state_internal();
}
/// Set the atom-level hoist threshold.
///
/// When set to `Some(n)`, buckets with predeclared reach of `>= n` routes emit
/// their atoms into shared CSS. Eligibility freezes before the first source;
/// unknown or late reach stays local until `resetBuildState`.
/// `None` (the default) preserves ordinary per-file naming and placement.
///
/// Set this before `codeExtract` so extraction and emission share one plan.
/// Pair with `importFileRoutes` to provide the file -> routes mapping.
#[wasm_bindgen(js_name = "setAtomHoist")]
pub fn set_atom_hoist(threshold: Option<usize>) {
    binding_core::set_atom_hoist(threshold);
}

/// Internal function to import the file -> routes map (testable without `JsValue`)
pub fn import_file_routes_internal(map: HashMap<String, std::collections::HashSet<u32>>) {
    binding_core::import_file_routes_internal(map);
}

/// Import the file -> set-of-route-ids mapping used to decide atom hoisting.
///
/// Accepts a JS object like `{ "src/page.tsx": [0, 3], "src/card.tsx": [0] }`
/// where each value is the set of leaf-route ids whose render closure includes
/// that file. Populated by the build-time pre-pass.
#[wasm_bindgen(js_name = "importFileRoutes")]
#[cfg(not(tarpaulin_include))]
pub fn import_file_routes(map_object: JsValue) -> Result<(), JsValue> {
    import_file_routes_internal(const { boundary::wasm() }.decode(map_object, 0)?);
    Ok(())
}

/// Internal function to extract code (testable without `JsValue`)
#[allow(clippy::too_many_arguments)]
pub fn code_extract_internal(
    filename: &str,
    code: &str,
    package: &str,
    css_dir: String,
    single_css: bool,
    import_main_css_in_code: bool,
    import_main_css_in_css: bool,
    import_aliases: HashMap<String, ImportAlias>,
) -> Result<Output, String> {
    code_extract_internal_impl(
        filename,
        code,
        package,
        css_dir,
        single_css,
        import_main_css_in_code,
        import_main_css_in_css,
        import_aliases,
        SourceMapMode::Generate,
        None,
        None,
    )
}

#[allow(clippy::too_many_arguments)]
pub fn code_extract_without_source_map_internal(
    filename: &str,
    code: &str,
    package: &str,
    css_dir: String,
    single_css: bool,
    import_main_css_in_code: bool,
    import_main_css_in_css: bool,
    import_aliases: HashMap<String, ImportAlias>,
) -> Result<Output, String> {
    code_extract_internal_impl(
        filename,
        code,
        package,
        css_dir,
        single_css,
        import_main_css_in_code,
        import_main_css_in_css,
        import_aliases,
        SourceMapMode::Skip,
        None,
        None,
    )
}

/// [`code_extract_internal`] reading the modules a file imports through
/// `resolver`
#[allow(clippy::too_many_arguments)]
pub fn code_extract_with_modules_internal(
    filename: &str,
    code: &str,
    package: &str,
    css_dir: String,
    single_css: bool,
    import_main_css_in_code: bool,
    import_main_css_in_css: bool,
    import_aliases: HashMap<String, ImportAlias>,
    resolver: &ModuleResolver,
) -> Result<Output, String> {
    code_extract_internal_impl(
        filename,
        code,
        package,
        css_dir,
        single_css,
        import_main_css_in_code,
        import_main_css_in_css,
        import_aliases,
        SourceMapMode::Generate,
        Some(resolver),
        None,
    )
}

#[allow(clippy::too_many_arguments)]
fn code_extract_internal_impl(
    filename: &str,
    code: &str,
    package: &str,
    css_dir: String,
    single_css: bool,
    import_main_css_in_code: bool,
    import_main_css_in_css: bool,
    import_aliases: HashMap<String, ImportAlias>,
    source_map: SourceMapMode,
    resolver: Option<&ModuleResolver>,
    resolver_state: Option<&RefCell<ResolverState>>,
) -> Result<Output, String> {
    let option = ExtractOption {
        package: package.to_string(),
        css_dir,
        single_css,
        import_main_css: import_main_css_in_code,
        import_aliases,
        ..Default::default()
    };
    let check = || resolver_state.map_or(Ok(()), |state| state.borrow().check());
    binding_core::code_extract(
        (filename, code),
        option,
        binding_core::ExtractionMode {
            source_map,
            resolver,
            resolver_check: Some(&check),
            import_main_css_in_css,
        },
    )
    .map(Output::from)
}

/// Set how the imports of the files being extracted are resolved.
///
/// `(specifier, importer) => ({ path, code })`, or nothing when they cannot be.
/// Imported stylesheets are then evaluated, and imported constants inlined.
#[wasm_bindgen(js_name = "setModuleResolver")]
#[cfg(not(tarpaulin_include))]
pub fn set_module_resolver(resolver: Option<js_sys::Function>) {
    MODULE_RESOLVER.with_borrow_mut(|current| current.set_live(resolver));
}

#[cfg(not(tarpaulin_include))]
fn call_module_resolver(
    resolver: &js_sys::Function,
    request: resolver_state::ResolverRequest,
    state: &RefCell<ResolverState>,
) -> Option<ResolvedModule> {
    let reused = state.borrow_mut().reuse(&request);
    if let Some(reused) = reused {
        return reused;
    }
    let specifier = request.specifier();
    let importer = request.importer();
    let message = |error: JsValue| {
        if let Some(message) = error.as_string() {
            return message;
        }
        match js_sys::Reflect::get(&error, &"message".into()) {
            Ok(value) => value.as_string().unwrap_or_else(|| format!("{error:?}")),
            Err(_) => format!("{error:?}"),
        }
    };
    let resolved = (|| -> Result<Option<ResolvedModule>, String> {
        let module = resolver
            .call2(&JsValue::NULL, &specifier.into(), &importer.into())
            .map_err(message)?;
        if module.is_null() || module.is_undefined() {
            return Ok(None);
        }
        if !module.is_object() || js_sys::Array::is_array(&module) {
            return Err("malformed module resolver result: expected an object {path:string,code:string} or null/undefined".to_string());
        }
        let field = |name: &str| -> Result<String, String> {
            js_sys::Reflect::get(&module, &name.into())
                .map_err(message)?
                .as_string()
                .ok_or_else(|| {
                    format!("malformed module resolver result: `{name}` must be a string")
                })
        };
        let path = field("path")?;
        binding_core::check_resolved_path(&path)?;
        Ok(Some(ResolvedModule {
            path,
            code: field("code")?,
        }))
    })();
    match resolved {
        Ok(Some(module)) => {
            state.borrow_mut().cache(&module, &request);
            Some(module)
        }
        Ok(None) => state.borrow_mut().unresolved(&request),
        Err(cause) => {
            state.borrow_mut().record(&request, &cause);
            None
        }
    }
}

/// The resolver set by `setModuleResolver`, if any
#[cfg(not(tarpaulin_include))]
fn resolver_from_js(state: std::rc::Rc<RefCell<ResolverState>>) -> Option<Box<ModuleResolver>> {
    let resolver = MODULE_RESOLVER.with_borrow(binding_core::PerSession::live)?;
    Some(Box::new(move |specifier: &str, importer: &str| {
        let request = state.borrow().request(specifier, importer)?;
        call_module_resolver(&resolver, request, &state)
    }))
}

/// Extract with the resolver set by `setModuleResolver`, if any
#[cfg(not(tarpaulin_include))]
#[allow(clippy::too_many_arguments)]
fn code_extract_js(
    filename: &str,
    code: &str,
    package: &str,
    css_dir: String,
    single_css: bool,
    import_main_css_in_code: bool,
    import_main_css_in_css: bool,
    import_aliases: JsValue,
    source_map: SourceMapMode,
) -> Result<Output, JsValue> {
    let import_aliases = import_aliases_from_js(import_aliases, 7)?;
    let state = std::rc::Rc::new(RefCell::new(ResolverState::new(filename, code)));
    let resolver = resolver_from_js(std::rc::Rc::clone(&state));
    code_extract_internal_impl(
        filename,
        code,
        package,
        css_dir,
        single_css,
        import_main_css_in_code,
        import_main_css_in_css,
        import_aliases,
        source_map,
        resolver.as_deref(),
        Some(&state),
    )
    .map_err(js_error)
}

#[cfg(not(tarpaulin_include))]
fn import_aliases_from_js(
    import_aliases: JsValue,
    slot: u32,
) -> Result<HashMap<String, ImportAlias>, JsValue> {
    let aliases: HashMap<String, Option<String>> =
        const { boundary::wasm() }.decode(import_aliases, slot)?;
    Ok(aliases
        .into_iter()
        .map(|(key, value)| {
            let alias = match value {
                Some(name) => ImportAlias::DefaultToNamed(name),
                None => ImportAlias::NamedToNamed,
            };
            (key, alias)
        })
        .collect())
}

#[cfg(not(tarpaulin_include))]
#[wasm_bindgen(js_name = "codeExtract")]
#[allow(clippy::too_many_arguments)]
pub fn code_extract(
    filename: &str,
    code: &str,
    package: &str,
    css_dir: String,
    single_css: bool,
    import_main_css_in_code: bool,
    import_main_css_in_css: bool,
    import_aliases: JsValue,
) -> Result<Output, JsValue> {
    code_extract_js(
        filename,
        code,
        package,
        css_dir,
        single_css,
        import_main_css_in_code,
        import_main_css_in_css,
        import_aliases,
        SourceMapMode::Generate,
    )
}

#[cfg(not(tarpaulin_include))]
#[wasm_bindgen(js_name = "codeExtractWithoutSourceMap")]
#[allow(clippy::too_many_arguments)]
pub fn code_extract_without_source_map(
    filename: &str,
    code: &str,
    package: &str,
    css_dir: String,
    single_css: bool,
    import_main_css_in_code: bool,
    import_main_css_in_css: bool,
    import_aliases: JsValue,
) -> Result<Output, JsValue> {
    code_extract_js(
        filename,
        code,
        package,
        css_dir,
        single_css,
        import_main_css_in_code,
        import_main_css_in_css,
        import_aliases,
        SourceMapMode::Skip,
    )
}

/// Extract many sources one by one in order, as `codeExtract` would each.
///
/// The native engine runs this on worker threads; here it stays sequential.
/// Each result is an output without CSS or the error its source failed with.
#[cfg(not(tarpaulin_include))]
#[wasm_bindgen(js_name = "extractBatch")]
#[allow(clippy::too_many_arguments, clippy::fn_params_excessive_bools)]
pub fn extract_batch(
    rows: JsValue,
    package: &str,
    single_css: bool,
    import_main_css_in_code: bool,
    import_main_css_in_css: bool,
    import_aliases: JsValue,
    source_map: bool,
    threads: Option<f64>,
) -> Result<js_sys::Array, JsValue> {
    // One thread runs WASM: the rows go one by one whatever count the caller
    // asks for, read as a number like the native engine reads it
    let _ = threads;
    let rows: Vec<Vec<String>> = const { boundary::wasm() }.decode(rows, 0)?;
    let inputs = reservation::rows::parse_rows(rows).map_err(|_| boundary::fail(0))?;
    let import_aliases = import_aliases_from_js(import_aliases, 5)?;
    let source_map = if source_map {
        SourceMapMode::Generate
    } else {
        SourceMapMode::Skip
    };
    Ok(inputs
        .into_iter()
        .map(|input| {
            let state = std::rc::Rc::new(RefCell::new(ResolverState::new(
                &input.filename,
                &input.code,
            )));
            let resolver = resolver_from_js(std::rc::Rc::clone(&state));
            code_extract_internal_impl(
                &input.filename,
                &input.code,
                package,
                input.css_dir,
                single_css,
                import_main_css_in_code,
                import_main_css_in_css,
                import_aliases.clone(),
                source_map,
                resolver.as_deref(),
                Some(&state),
            )
            .map_or_else(js_error, |output| {
                Output {
                    css: None,
                    ..output
                }
                .into()
            })
        })
        .collect())
}

/// Internal function to compile a source for React Native (testable without
/// `JsValue`)
pub fn code_extract_native_internal(
    filename: &str,
    code: &str,
    package: &str,
    platform: &str,
    (runtime, reanimated): (bool, bool),
) -> Result<Output, String> {
    binding_core::code_extract_native((filename, code), package, platform, (runtime, reanimated))
        .map(Output::from)
}

/// Compile a source for React Native on `platform` (`ios`, `android` or `web`).
///
/// Devup UI elements become React Native components whose styles are hoisted
/// into one `StyleSheet.create`; the output has the code and its source map
/// but no CSS. `runtime: false` makes what needs the React Native runtime a
/// build error, and `reanimated: false`, telling the app lacks
/// react-native-reanimated, makes animations and transitions one.
#[cfg(not(tarpaulin_include))]
#[wasm_bindgen(js_name = "codeExtractNative")]
pub fn code_extract_native(
    filename: &str,
    code: &str,
    package: &str,
    platform: &str,
    runtime: bool,
    reanimated: bool,
) -> Result<Output, JsValue> {
    code_extract_native_internal(filename, code, package, platform, (runtime, reanimated))
        .map_err(js_error)
}

/// Internal function to register theme (testable without `JsValue`)
pub fn register_theme_internal(theme: sheet::theme::Theme) {
    binding_core::register_theme_internal(theme);
}

#[wasm_bindgen(js_name = "registerTheme")]
#[cfg(not(tarpaulin_include))]
pub fn register_theme(theme_object: JsValue) -> Result<(), JsValue> {
    let theme: sheet::theme::Theme = const { boundary::wasm() }.decode(theme_object, 0)?;
    register_theme_internal(theme);
    Ok(())
}

/// Internal function to register custom style-property shorthands.
pub fn register_shorthands_internal(
    shorthands: BTreeMap<String, Vec<String>>,
) -> Result<(), css::shorthand::InvalidShorthandTarget> {
    binding_core::register_shorthands_internal(shorthands)
}

#[wasm_bindgen(js_name = "registerShorthands")]
#[cfg(not(tarpaulin_include))]
pub fn register_shorthands(shorthands: JsValue) -> Result<(), JsValue> {
    let shorthands = const { boundary::wasm() }.decode(shorthands, 0)?;
    register_shorthands_internal(shorthands).map_err(js_error)
}

#[wasm_bindgen(js_name = "getDefaultTheme")]
#[cfg(not(tarpaulin_include))]
pub fn get_default_theme() -> Result<Option<String>, JsValue> {
    Ok(binding_core::get_default_theme())
}

#[wasm_bindgen(js_name = "getCss")]
#[cfg(not(tarpaulin_include))]
pub fn get_css(file_num: Option<usize>, import_main_css: bool) -> Result<String, JsValue> {
    Ok(binding_core::get_css(file_num, import_main_css))
}

#[wasm_bindgen(js_name = "getThemeInterface")]
#[cfg(not(tarpaulin_include))]
pub fn get_theme_interface(
    package_name: &str,
    color_interface_name: &str,
    typography_interface_name: &str,
    length_interface_name: &str,
    shadows_interface_name: &str,
    theme_interface_name: &str,
) -> String {
    binding_core::get_theme_interface(
        package_name,
        [
            color_interface_name,
            typography_interface_name,
            length_interface_name,
            shadows_interface_name,
            theme_interface_name,
        ],
    )
}

#[wasm_bindgen(js_name = "hasDevupUI")]
#[cfg(not(tarpaulin_include))]
pub fn has_devup_ui_wasm(
    filename: &str,
    code: &str,
    package: &str,
    import_aliases: JsValue,
) -> Result<bool, JsValue> {
    let aliases = import_aliases_from_js(import_aliases, 3).unwrap_or_default();
    let state = std::rc::Rc::new(RefCell::new(ResolverState::new(filename, code)));
    let resolver = resolver_from_js(std::rc::Rc::clone(&state));
    let result =
        binding_core::has_devup_ui_with(filename, code, package, &aliases, resolver.as_deref());
    state.borrow().check().map_err(js_error)?;
    Ok(result)
}

#[cfg(test)]
mod atom_tests;

#[cfg(test)]
mod cache_protocol_tests;

#[cfg(test)]
mod atom_hoist_measurement;

#[cfg(test)]
#[allow(clippy::expect_used, clippy::unwrap_used)]
mod tests {
    use super::*;
    use insta::assert_debug_snapshot;
    use rstest::rstest;
    use serial_test::serial;
    use sheet::theme::{ColorTheme, Theme, Typography};

    mod state_tests {
        include!("state/tests.rs");
    }

    fn make_named_color_theme(name: &str, value: &str) -> ColorTheme {
        let mut ct = ColorTheme::default();
        ct.add_color(name, value);
        ct
    }

    #[test]
    #[serial]
    fn atom_hoist_splits_global_and_private() {
        use css::atom_hoist::set_atom_hoist;
        use css::class_map::reset_class_map;
        use css::file_map::reset_file_map;
        use css::file_routes::{reset_file_routes, set_file_routes};
        use std::collections::{HashMap, HashSet};
        let _state = TestStateGuard::new();

        {
            let mut s = GLOBAL_STYLE_SHEET.lock().unwrap();
            *s = StyleSheet::default();
        }
        reset_class_map();
        reset_file_map();
        reset_file_routes();
        register_theme_internal(sheet::theme::Theme::default());

        css::atom_hoist::restore_atom_plan(None);
        let mut fr = HashMap::new();
        fr.insert("a.tsx".to_string(), HashSet::from([0u32]));
        fr.insert("b.tsx".to_string(), HashSet::from([1u32]));
        fr.insert("shared-a.tsx".to_string(), HashSet::from([0u32, 1]));
        fr.insert("shared-b.tsx".to_string(), HashSet::from([0u32, 1]));
        set_file_routes(fr);
        set_atom_hoist(Some(2));

        for file in ["shared-a.tsx", "shared-b.tsx"] {
            code_extract_internal(
                file,
                r#"import { Box } from "@devup-ui/react"; const x = <Box bg="red" />;"#,
                "@devup-ui/react",
                "df".to_string(),
                false,
                false,
                false,
                HashMap::new(),
            )
            .unwrap();
        }
        let srca = r#"import { Box } from "@devup-ui/react"; const x = <Box w="11px" />;"#;
        let srcb = r#"import { Box } from "@devup-ui/react"; const x = <Box w="22px" />;"#;
        code_extract_internal(
            "a.tsx",
            srca,
            "@devup-ui/react",
            "df".to_string(),
            false,
            false,
            false,
            HashMap::new(),
        )
        .unwrap();
        code_extract_internal(
            "b.tsx",
            srcb,
            "@devup-ui/react",
            "df".to_string(),
            false,
            false,
            false,
            HashMap::new(),
        )
        .unwrap();

        let global = with_style_sheet(|s| s.create_css(None, false));
        let chunk_a = with_style_sheet(|s| s.create_css(Some("a.tsx"), false));
        let chunk_b = with_style_sheet(|s| s.create_css(Some("b.tsx"), false));

        // hoisted shared atom in the global file, ONCE; not the private ones
        assert!(
            global.contains("background:red"),
            "global must have hoisted bg:red"
        );
        assert_eq!(
            global.matches("background:red").count(),
            1,
            "bg:red deduped once in global"
        );
        assert!(
            !global.contains("width:11px") && !global.contains("width:22px"),
            "private atoms not in global"
        );

        // private atoms in their route chunk; hoisted atom NOT duplicated there
        assert!(
            chunk_a.contains("width:11px") && !chunk_a.contains("background:red"),
            "chunk a: private only"
        );
        assert!(
            chunk_b.contains("width:22px") && !chunk_b.contains("background:red"),
            "chunk b: private only"
        );

        set_atom_hoist(None);
        reset_file_routes();
        css::atom_hoist::restore_atom_plan(None);
    }

    /// Export real before/after sheets and code for external gzip measurement.
    /// `DEVUP_EMIT_MEASURE=1` enables structured stdout without shared temp files.
    #[test]
    #[serial]
    fn emit_split_measurement_artifacts() {
        let _state = TestStateGuard::new();
        if std::env::var_os("DEVUP_EMIT_MEASURE").is_some() {
            let artifacts =
                super::atom_hoist_measurement::build_predeclared_measurement_artifacts()
                    .unwrap_or_else(|error| panic!("{error}"));
            println!("{artifacts}");
        }
    }

    /// Compare usable sheets with predeclared shared-module reach and count
    /// deployment invalidations after changing a common upstream declaration.
    #[test]
    #[serial]
    fn atom_b_beats_per_file_on_session_and_invalidation() {
        let _state = TestStateGuard::new();
        super::atom_hoist_measurement::assert_predeclared_shared_savings().unwrap();
    }

    #[test]
    #[serial]
    fn test_atom_hoist_and_file_routes_bindings() {
        use css::atom_hoist::atom_hoist_threshold;
        use css::file_routes::{get_file_routes, reset_file_routes};
        use std::collections::{HashMap, HashSet};
        let _state = TestStateGuard::new();

        // setAtomHoist binding controls the global threshold.
        set_atom_hoist(None);
        assert_eq!(atom_hoist_threshold(), None);
        set_atom_hoist(Some(4));
        assert_eq!(atom_hoist_threshold(), Some(4));
        set_atom_hoist(None);
        assert_eq!(atom_hoist_threshold(), None);

        // importFileRoutes binding populates the file->routes map.
        reset_file_routes();
        let mut m = HashMap::new();
        m.insert("a.tsx".to_string(), HashSet::from([0u32, 1]));
        m.insert("b.tsx".to_string(), HashSet::from([2u32]));
        import_file_routes_internal(m.clone());
        assert_eq!(get_file_routes(), m);
        reset_file_routes();
    }

    #[test]
    #[serial]
    fn test_canonical_map_import_export_roundtrip() {
        use css::file_map::{get_canonical_map, reset_canonical_map};
        let _state = TestStateGuard::new();
        reset_canonical_map();
        let mut m = css::file_map::CanonicalMap::default();
        m.insert("src/child.tsx".to_string(), "src/parent.tsx".to_string());
        import_canonical_map_internal(m.clone());
        assert_eq!(get_canonical_map(), m);
        let json = export_canonical_map_internal().expect("export canonical map");
        assert!(json.contains("src/child.tsx"));
        assert!(json.contains("src/parent.tsx"));
        // canonical() resolves via the imported map; unmapped is identity.
        assert_eq!(canonical("src/child.tsx"), "src/parent.tsx");
        assert_eq!(canonical("src/other.tsx"), "src/other.tsx");
        reset_canonical_map();
    }

    #[test]
    #[serial]
    fn test_code_extract() {
        let _state = TestStateGuard::new();
        {
            let mut sheet = GLOBAL_STYLE_SHEET.lock().unwrap();
            *sheet = StyleSheet::default();
        }
        // An empty sheet is emitted empty, without even the banner
        assert_eq!(get_css(None, false).unwrap(), "");

        {
            let mut sheet = GLOBAL_STYLE_SHEET.lock().unwrap();
            let mut theme = Theme::default();
            let mut color_theme = ColorTheme::default();
            color_theme.add_color("primary", "#000");
            theme.add_color_theme("dark", color_theme);

            let mut color_theme = ColorTheme::default();
            color_theme.add_color("primary", "#FFF");
            theme.add_color_theme("default", color_theme);
            sheet.set_theme(theme);
        }

        assert_debug_snapshot!(get_css(None, false).unwrap().split("*/").nth(1).unwrap());
    }

    #[test]
    #[serial]
    fn test_code_extract_native() {
        let _state = TestStateGuard::new();
        let output = code_extract_native_internal(
            "view.tsx",
            "import { Text } from '@devup-ui/react'\n<Text color=\"red\">Hi</Text>\n",
            "@devup-ui/react",
            "ios",
            (true, true),
        )
        .unwrap();
        assert!(
            output
                .code()
                .contains("import { Text } from \"react-native\"")
        );
        assert!(output.code().contains("color: \"red\""));
        assert!(output.map().is_some());
        assert_eq!(output.css(), None);
        assert!(!output.has_css());
        assert_eq!(output.css_file(), None);
        assert!(!output.updated_base_style());
        // The sheet is not touched
        assert_eq!(get_css(None, false).unwrap(), "");
        assert!(
            code_extract_native_internal("view.tsx", "", "@devup-ui/react", "tv", (true, true))
                .is_err()
        );
    }

    #[rstest]
    #[case::single(true)]
    #[case::per_file(false)]
    #[serial]
    fn has_css_tells_whether_the_transform_changed_the_css(#[case] single_css: bool) {
        // Given
        let _state = TestStateGuard::new();
        let source = r#"import { Box } from "@devup-ui/react"; const x = <Box bg="teal" />;"#;
        let extract = |filename: &str| {
            code_extract_internal(
                filename,
                source,
                "@devup-ui/react",
                "df".to_string(),
                single_css,
                false,
                false,
                HashMap::new(),
            )
            .unwrap()
        };
        // When: a source adds a style, then the same source again adds none
        let changed = extract("a.tsx");
        let unchanged = extract("a.tsx");
        // Then: the getter agrees with the CSS it leaves unserialized
        assert!(changed.has_css());
        assert!(changed.css().is_some());
        assert!(!unchanged.has_css());
        assert_eq!(unchanged.css(), None);
    }

    #[test]
    #[serial]
    fn test_code_extract_with_modules() {
        let _state = TestStateGuard::new();
        {
            let mut sheet = GLOBAL_STYLE_SHEET.lock().unwrap();
            *sheet = StyleSheet::default();
        }
        let resolver = |specifier: &str, _: &str| {
            (specifier == "./tokens").then(|| ResolvedModule {
                path: "/src/tokens.ts".to_string(),
                code: "export const PRIMARY = 'red'".to_string(),
            })
        };
        {
            let output = code_extract_with_modules_internal(
                "/src/App.tsx",
                "import { Box } from '@devup-ui/react';\nimport { PRIMARY } from './tokens';\nexport const a = <Box color={PRIMARY} />;",
                "@devup-ui/react",
                "@devup-ui/react".to_string(),
                true,
                false,
                false,
                HashMap::new(),
                &resolver,
            )
            .unwrap();
            assert_eq!(output.dependencies(), ["/src/tokens.ts"]);
            assert!(!output.code().contains("--"), "{}", output.code());
        }
    }

    #[test]
    #[serial]
    fn deserialize_theme() {
        let _state = TestStateGuard::new();
        {
            let theme: Theme = serde_json::from_str(
                r##"{
            "colors": {
                "default": {
                    "primary": "#000"
                },
                "dark": {
                    "primary": "#fff"
                }
            },
            "typography": {
                "default": [
                    {
                        "fontFamily": "Arial",
                        "fontSize": "16px",
                        "fontWeight": 400,
                        "lineHeight": "1.5",
                        "letterSpacing": "0.5em"
                    },
                    {
                        "fontFamily": "Arial",
                        "fontSize": "24px",
                        "fontWeight": "400",
                        "lineHeight": "1.5",
                        "letterSpacing": "0.5em"
                    },
                    {
                        "fontFamily": "Arial",
                        "fontSize": "24px",
                        "lineHeight": "1.5",
                        "letterSpacing": "0.5em"
                    }
                ]
            }
        }"##,
            )
            .unwrap();
            assert_eq!(theme.breakpoints, vec![0, 480, 768, 992, 1280, 1600]);
            assert_debug_snapshot!(theme.to_css());
        }
        {
            let theme: Theme = serde_json::from_str(
                r##"{
            "colors": {
                "default": {
                    "primary": "#000"
                },
                "dark": {
                    "primary": "#fff"
                }
            },
            "typography": {
                "default":
                    {
                        "fontFamily": "Arial",
                        "fontSize": "16px",
                        "fontWeight": "400",
                        "lineHeight": "1.5",
                        "letterSpacing": "0.5em"
                    }
            }
        }"##,
            )
            .unwrap();
            assert_debug_snapshot!(theme);
        }

        {
            let theme: Theme = serde_json::from_str(
                r#"{
"typography":{"noticeButton":{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":500,"fontSize":"16px","lineHeight":1.2,"letterSpacing":"-0.02em"},"button":[{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":500,"fontSize":"16px","lineHeight":1.2,"letterSpacing":"-0.02em"},null,null,null,{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":500,"fontSize":"18px","lineHeight":1.2,"letterSpacing":"-0.02em"}],"title":[{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":700,"fontSize":"16px","lineHeight":1.2,"letterSpacing":"-0.01em"},null,null,null,{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":700,"fontSize":"20px","lineHeight":1.2,"letterSpacing":"-0.01em"}],"text":[{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":400,"fontSize":"15px","lineHeight":1.2,"letterSpacing":"-0.01em"},null,null,null,{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":400,"fontSize":"16px","lineHeight":1.2,"letterSpacing":"-0.01em"}],"caption":[{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":600,"fontSize":"12px","lineHeight":1.2,"letterSpacing":"-0.01em"},null,null,null,{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":600,"fontSize":"14px","lineHeight":1.2,"letterSpacing":"-0.01em"}],"noticeTitle":[{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":600,"fontSize":"15px","lineHeight":1.2,"letterSpacing":"-0.02em"},null,null,null,{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":600,"fontSize":"18px","lineHeight":1.2,"letterSpacing":"-0.02em"}],"noticeText":[{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":400,"fontSize":"14px","lineHeight":1.5,"letterSpacing":"-0.02em"},null,null,null,{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":400,"fontSize":"16px","lineHeight":1.5,"letterSpacing":"-0.02em"}],"h3":[{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":600,"fontSize":"18px","lineHeight":1.2,"letterSpacing":"-0.02em"},null,null,null,{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":600,"fontSize":"24px","lineHeight":1.2,"letterSpacing":"-0.02em"}],"h1":[{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":700,"fontSize":"28px","lineHeight":1.2,"letterSpacing":"-0.02em"},null,null,null,{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":700,"fontSize":"36px","lineHeight":1.2,"letterSpacing":"-0.02em"}],"body":[{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":400,"fontSize":"16px","lineHeight":1.2,"letterSpacing":"-0.02em"},null,null,null,{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":400,"fontSize":"20px","lineHeight":1.2,"letterSpacing":"-0.02em"}],"noticeBold":[{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":700,"fontSize":"14px","lineHeight":1.2,"letterSpacing":"-0.01em"},null,null,null,{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":700,"fontSize":"18px","lineHeight":1.2,"letterSpacing":"-0.01em"}],"notice":[{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":400,"fontSize":"13px","lineHeight":1.2,"letterSpacing":"-0.02em"},null,null,null,{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":400,"fontSize":"18px","lineHeight":1.2,"letterSpacing":"-0.02em"}],"h2":[{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":700,"fontSize":"20px","lineHeight":1.2,"letterSpacing":"-0.01em"},null,null,null,{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":700,"fontSize":"28px","lineHeight":1.2,"letterSpacing":"-0.01em"}],"result":[{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":700,"fontSize":"24px","lineHeight":1.2,"letterSpacing":"-0.02em"},null,null,null,{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":700,"fontSize":"32px","lineHeight":1.2,"letterSpacing":"-0.02em"}],"resultPoint":[{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":800,"fontSize":"24px","lineHeight":1.4,"letterSpacing":"-0.01em"},null,null,null,{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":800,"fontSize":"28px","lineHeight":1.4,"letterSpacing":"-0.01em"}],"resultText":[{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":600,"fontSize":"18px","lineHeight":1.4,"letterSpacing":"-0.01em"},null,null,null,{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":600,"fontSize":"22px","lineHeight":1.4,"letterSpacing":"-0.01em"}],"resultList":[{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":500,"fontSize":"16px","lineHeight":1.4,"letterSpacing":"-0.01em"},null,null,null,{"fontFamily":"Pretendard","fontStyle":"normal","fontWeight":500,"fontSize":"20px","lineHeight":1.4,"letterSpacing":"-0.01em"}]}
        }"#,
            )
            .unwrap();
            assert_debug_snapshot!(theme);
        }
    }

    #[test]
    #[serial]
    fn to_css_from_theme() {
        let _state = TestStateGuard::new();
        let mut theme = Theme::default();
        let mut color_theme = ColorTheme::default();
        color_theme.add_color("primary", "#000");

        assert_eq!(color_theme.css_entries().count(), 1);

        theme.add_color_theme("default", color_theme);
        let mut color_theme = ColorTheme::default();
        color_theme.add_color("primary", "#fff");
        theme.add_color_theme("dark", color_theme);
        theme.add_typography(
            "default",
            vec![
                Some(Typography::new(
                    Some("Arial".to_string()),
                    Some("16px".to_string()),
                    Some("400".to_string()),
                    Some("1.5".to_string()),
                    Some("0.5".to_string()),
                )),
                Some(Typography::new(
                    Some("Arial".to_string()),
                    Some("24px".to_string()),
                    Some("400".to_string()),
                    Some("1.5".to_string()),
                    Some("0.5".to_string()),
                )),
            ],
        );

        theme.add_typography(
            "default1",
            vec![
                None,
                Some(Typography::new(
                    Some("Arial".to_string()),
                    Some("24px".to_string()),
                    Some("400".to_string()),
                    Some("1.5".to_string()),
                    Some("0.5".to_string()),
                )),
            ],
        );
        let css = theme.to_css();
        assert_debug_snapshot!(css);

        assert_eq!(Theme::default().to_css(), "");
        let mut theme = Theme::default();
        theme.add_typography(
            "default",
            vec![Some(Typography::new(None, None, None, None, None))],
        );
        assert_eq!(theme.to_css(), "");

        let mut theme = Theme::default();
        theme.add_color_theme("default", make_named_color_theme("primary", "#000"));
        theme.add_color_theme("dark", make_named_color_theme("primary", "#000"));
        assert_debug_snapshot!(theme.to_css());

        let mut theme = Theme::default();
        theme.add_color_theme("light", make_named_color_theme("primary", "#000"));
        theme.add_color_theme("dark", make_named_color_theme("primary", "#000"));
        assert_debug_snapshot!(theme.to_css());

        let mut theme = Theme::default();
        theme.add_color_theme("a", make_named_color_theme("primary", "#000"));
        theme.add_color_theme("b", make_named_color_theme("primary", "#000"));
        assert_debug_snapshot!(theme.to_css());

        let mut theme = Theme::default();
        theme.add_color_theme("light", make_named_color_theme("primary", "#000"));
        theme.add_color_theme("b", make_named_color_theme("primary", "#000"));
        theme.add_color_theme("a", make_named_color_theme("primary", "#000"));
        theme.add_color_theme("c", make_named_color_theme("primary", "#000"));
        assert_debug_snapshot!(theme.to_css());

        let mut theme = Theme::default();
        theme.add_color_theme("light", make_named_color_theme("primary", "#000"));
        assert_debug_snapshot!(theme.to_css());

        let mut theme = Theme::default();
        theme.add_color_theme("light", make_named_color_theme("primary", "#000"));
        theme.add_color_theme("b", make_named_color_theme("primary", "#001"));
        theme.add_color_theme("a", make_named_color_theme("primary", "#002"));
        theme.add_color_theme("c", make_named_color_theme("primary", "#000"));
        assert_debug_snapshot!(theme.to_css());
    }

    #[rstest]
    #[case(
        vec![0, 480, 768, 992, 1280],
        vec![0, 480, 768, 992, 1280, 1600]
    )]
    #[case(
        vec![0, 480, 768, 992, 1280, 1600],
        vec![0, 480, 768, 992, 1280, 1600]
    )]
    #[case(
        vec![0, 480, 768, 992, 1280, 1600, 1920],
        vec![0, 480, 768, 992, 1280, 1600, 1920]
    )]
    fn update_breakpoints(#[case] input: Vec<u16>, #[case] expected: Vec<u16>) {
        let mut theme = Theme::default();
        theme.update_breakpoints(input);
        assert_eq!(theme.breakpoints, expected);
    }

    #[test]
    #[serial]
    fn test_get_theme_interface() {
        let _state = TestStateGuard::new();
        assert_eq!(register_shorthands_internal(BTreeMap::new()), Ok(()));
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

        let mut theme = Theme::default();
        let mut color_theme = ColorTheme::default();
        color_theme.add_color("primary", "#000");
        theme.add_color_theme("dark", color_theme);
        GLOBAL_STYLE_SHEET.lock().unwrap().set_theme(theme);
        register_shorthands_internal(BTreeMap::from([(
            "insetX".to_string(),
            vec!["left".to_string(), "right".to_string()],
        )]))
        .unwrap();
        assert_eq!(
            get_theme_interface(
                "package",
                "ColorInterface",
                "TypographyInterface",
                "LengthInterface",
                "ShadowsInterface",
                "ThemeInterface"
            ),
            "import \"package\";import type{DevupProps}from\"package\";declare module \"package\"{interface ColorInterface{$primary:null}interface TypographyInterface{}interface LengthInterface{}interface ShadowsInterface{}interface DevupCustomShorthands{insetX?:DevupProps[\"w\"]}interface ThemeInterface{dark:null}}"
        );

        // test wrong case
        register_shorthands_internal(BTreeMap::new()).unwrap();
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
        *GLOBAL_STYLE_SHEET.lock().unwrap() = sheet;
        assert_eq!(
            get_theme_interface(
                "package",
                "ColorInterface",
                "TypographyInterface",
                "LengthInterface",
                "ShadowsInterface",
                "ThemeInterface"
            ),
            "import \"package\";declare module \"package\"{interface ColorInterface{[`$(primary)`]:null}interface TypographyInterface{[`prim\\`\\`ary`]:null}interface LengthInterface{}interface ShadowsInterface{}interface ThemeInterface{dark:null}}"
        );
    }

    #[test]
    #[serial]
    fn test_debug() {
        let _state = TestStateGuard::new();
        assert!(!is_debug());
        set_debug(true);
        assert!(is_debug());
        set_debug(false);
        assert!(!is_debug());
    }

    #[test]
    #[serial]
    fn test_license_banner() {
        let _state = TestStateGuard::new();
        assert!(is_license_banner());
        set_license_banner(false);
        assert!(!is_license_banner());
        set_license_banner(true);
        assert!(is_license_banner());
    }

    #[test]
    #[serial]
    fn test_prefix() {
        let _state = TestStateGuard::new();
        assert_eq!(get_prefix(), None);
        set_prefix(Some("du-".to_string()));
        assert_eq!(get_prefix(), Some("du-".to_string()));
        set_prefix(None);
        assert_eq!(get_prefix(), None);
    }

    #[test]
    #[serial]
    fn test_default_theme() {
        let _state = TestStateGuard::new();
        let mut theme = Theme::default();
        theme.add_color_theme("light", ColorTheme::default());
        theme.add_color_theme("dark", ColorTheme::default());
        let mut sheet = StyleSheet::default();
        sheet.set_theme(theme);
        *GLOBAL_STYLE_SHEET.lock().unwrap() = sheet;
        assert_eq!(get_default_theme().unwrap(), Some("light".to_string()));

        let mut theme = Theme::default();
        theme.add_color_theme("default", ColorTheme::default());
        theme.add_color_theme("dark", ColorTheme::default());

        let mut sheet = StyleSheet::default();
        sheet.set_theme(theme);
        *GLOBAL_STYLE_SHEET.lock().unwrap() = sheet;
        assert_eq!(get_default_theme().unwrap(), Some("default".to_string()));

        let mut theme = Theme::default();
        theme.add_color_theme("dark", ColorTheme::default());

        let mut sheet = StyleSheet::default();
        sheet.set_theme(theme);
        *GLOBAL_STYLE_SHEET.lock().unwrap() = sheet;
        assert_eq!(get_default_theme().unwrap(), Some("dark".to_string()));
    }

    #[test]
    #[serial]
    fn test_output_new_and_getters() {
        let _state = TestStateGuard::new();
        // Reset global state
        *GLOBAL_STYLE_SHEET.lock().unwrap() = StyleSheet::default();
        css::class_map::reset_class_map();

        // Use extract to get real styles
        let result = extract(
            "test.tsx",
            r#"import {Box} from '@devup-ui/core'
<Box bg="red" />"#,
            ExtractOption {
                package: "@devup-ui/core".to_string(),
                css_dir: "@devup-ui/core".to_string(),
                single_css: false,
                import_main_css: false,
                import_aliases: HashMap::new(),
                ..Default::default()
            },
        )
        .unwrap();

        let output = Output::new(
            result.code.clone(),
            result.styles,
            Some("//# sourceMappingURL=test".to_string()),
            false,
            "test.tsx".to_string(),
            Some("devup-ui-0.css".to_string()),
            false,
            Vec::new(),
        );

        // Test getters
        assert_ne!(output.code(), "");
        assert_eq!(output.css_file(), Some("devup-ui-0.css".to_string()));
        assert_eq!(output.map(), Some("//# sourceMappingURL=test".to_string()));
        assert!(output.css().is_some());
    }

    #[test]
    #[serial]
    fn test_output_updated_base_style() {
        let _state = TestStateGuard::new();
        // Reset global state
        *GLOBAL_STYLE_SHEET.lock().unwrap() = StyleSheet::default();
        css::class_map::reset_class_map();

        // Create output with empty styles
        let styles = FxHashSet::default();
        let output = Output::new(
            "code".to_string(),
            styles,
            None,
            true,
            "test.tsx".to_string(),
            None,
            false,
            Vec::new(),
        );

        // Test updated_base_style getter
        let _ = output.updated_base_style();
        assert!(output.css().is_none()); // No styles = no CSS
    }

    #[test]
    fn has_devup_ui_covers_what_extraction_changes() {
        let resolver = |specifier: &str, _: &str| {
            (specifier == "./ui").then(|| ResolvedModule {
                path: "/src/ui.ts".to_string(),
                code: "export { Box } from '@devup-ui/react'".to_string(),
            })
        };
        let aliases = HashMap::from([("@emotion/styled".to_string(), ImportAlias::NamedToNamed)]);
        let check = |filename: &str, code: &str, resolver: Option<&ModuleResolver>| {
            binding_core::has_devup_ui_with(filename, code, "@devup-ui/react", &aliases, resolver)
        };
        assert!(check(
            "a.tsx",
            "import { Box } from '@devup-ui/react';",
            None
        ));
        assert!(!check("a.tsx", "const x = 1;", None));
        assert!(!check(
            "a.invalid",
            "import { Box } from '@devup-ui/react';",
            None
        ));
        assert!(check(
            "a.tsx",
            "import { Box } from './ui';",
            Some(&resolver)
        ));
        assert!(!check("a.tsx", "import { Box } from './ui';", None));
        assert!(check(
            "a.tsx",
            "import styled from '@emotion/styled';",
            None
        ));
    }
    #[test]
    #[serial]
    fn test_output_single_css_mode() {
        let _state = TestStateGuard::new();
        // Reset global state
        *GLOBAL_STYLE_SHEET.lock().unwrap() = StyleSheet::default();
        css::class_map::reset_class_map();

        // Use extract to get real styles in single_css mode
        let result = extract(
            "test.tsx",
            r#"import {Box} from '@devup-ui/core'
<Box color="blue" />"#,
            ExtractOption {
                package: "@devup-ui/core".to_string(),
                css_dir: "@devup-ui/core".to_string(),
                single_css: true,
                import_main_css: true,
                import_aliases: HashMap::new(),
                ..Default::default()
            },
        )
        .unwrap();

        let output = Output::new(
            result.code,
            result.styles,
            None,
            true, // single_css = true
            "test.tsx".to_string(),
            Some("devup-ui.css".to_string()),
            true, // import_main_css = true
            Vec::new(),
        );

        assert!(output.css().is_some());
    }

    #[test]
    #[serial]
    fn test_output_with_global_css_removal() {
        let _state = TestStateGuard::new();
        // Reset global state
        let mut sheet = StyleSheet::default();

        // Add some global CSS first
        sheet.add_property(
            "test.tsx",
            "margin",
            0,
            "0",
            Some(&css::style_selector::StyleSelector::Global(
                "body".to_string(),
                "test.tsx".to_string(),
            )),
            Some(0),
            None,
        );

        *GLOBAL_STYLE_SHEET.lock().unwrap() = sheet;
        css::class_map::reset_class_map();

        // Now create output which should trigger rm_global_css
        let styles = FxHashSet::default();
        let output = Output::new(
            "new code".to_string(),
            styles,
            None,
            false,
            "test.tsx".to_string(),
            None,
            false,
            Vec::new(),
        );

        // The updated_base_style should be true because global CSS was removed
        assert!(output.updated_base_style());
    }

    // Regression: single-importer collapse must NOT wipe a bucket-root file's
    // globalCss (@font-face / global selectors). When child.tsx collapses into
    // parent.tsx, extracting child must not delete parent's globalCss.
    fn collapse_setup() {
        reset_state_internal();
    }

    fn extract_for_collapse(filename: &str, code: &str) {
        code_extract_internal(
            filename,
            code,
            "@devup-ui/react",
            "df".to_string(),
            false,
            false,
            false,
            HashMap::new(),
        )
        .unwrap();
    }

    const LAYOUT_GLOBAL: &str = r#"import { globalCss } from "@devup-ui/react"; globalCss({ pre: { borderRadius: "10px" }, fontFaces: [{ fontFamily: "Pretendard", src: "url(/p.woff2)", fontWeight: 800 }] });"#;
    const MEMBER_BOX: &str =
        r#"import { Box } from "@devup-ui/react"; const x = <Box bg="red" />;"#;

    #[test]
    #[serial]
    fn collapse_member_after_root_keeps_global_css() {
        let _state = TestStateGuard::new();
        collapse_setup();
        let mut m = css::file_map::CanonicalMap::default();
        m.insert("footer.tsx".to_string(), "layout.tsx".to_string());
        import_canonical_map_internal(m);

        extract_for_collapse("layout.tsx", LAYOUT_GLOBAL);
        // member collapses into layout.tsx, extracted AFTER the root -> must NOT
        // wipe layout's @font-face / pre{} globalCss.
        extract_for_collapse("footer.tsx", MEMBER_BOX);

        let css = with_style_sheet(|s| s.create_css(None, false));
        css::file_map::reset_canonical_map();
        assert!(
            css.contains("@font-face"),
            "collapse wiped @font-face. css=\n{css}"
        );
        assert!(
            css.contains("Pretendard"),
            "collapse wiped Pretendard font-family. css=\n{css}"
        );
        assert!(
            css.contains("border-radius:10px"),
            "collapse wiped pre{{}} global selector. css=\n{css}"
        );
    }

    #[test]
    #[serial]
    fn collapse_member_before_root_keeps_global_css() {
        let _state = TestStateGuard::new();
        collapse_setup();
        let mut m = css::file_map::CanonicalMap::default();
        m.insert("footer.tsx".to_string(), "layout.tsx".to_string());
        import_canonical_map_internal(m);

        // member first, then root -> root still re-adds its globalCss.
        extract_for_collapse("footer.tsx", MEMBER_BOX);
        extract_for_collapse("layout.tsx", LAYOUT_GLOBAL);

        let css = with_style_sheet(|s| s.create_css(None, false));
        css::file_map::reset_canonical_map();
        assert!(
            css.contains("@font-face"),
            "missing @font-face. css=\n{css}"
        );
        assert!(
            css.contains("Pretendard"),
            "missing Pretendard. css=\n{css}"
        );
    }

    #[test]
    #[serial]
    fn collapse_member_with_own_global_css_preserves_both() {
        let _state = TestStateGuard::new();
        collapse_setup();
        let mut m = css::file_map::CanonicalMap::default();
        m.insert("footer.tsx".to_string(), "layout.tsx".to_string());
        import_canonical_map_internal(m);

        extract_for_collapse("layout.tsx", LAYOUT_GLOBAL);
        // member has its OWN globalCss with a distinct font family.
        extract_for_collapse(
            "footer.tsx",
            r#"import { globalCss } from "@devup-ui/react"; globalCss({ fontFaces: [{ fontFamily: "D2Coding", src: "url(/d.woff2)" }] });"#,
        );

        let css = with_style_sheet(|s| s.create_css(None, false));
        css::file_map::reset_canonical_map();
        assert!(
            css.contains("Pretendard"),
            "collapse wiped root's Pretendard. css=\n{css}"
        );
        assert!(
            css.contains("D2Coding"),
            "member's own font-family missing. css=\n{css}"
        );
    }

    #[test]
    #[serial]
    fn collapse_multiple_members_keep_root_global_css() {
        let _state = TestStateGuard::new();
        collapse_setup();
        let mut m = css::file_map::CanonicalMap::default();
        m.insert("footer.tsx".to_string(), "layout.tsx".to_string());
        m.insert("header.tsx".to_string(), "layout.tsx".to_string());
        import_canonical_map_internal(m);

        extract_for_collapse("layout.tsx", LAYOUT_GLOBAL);
        // multiple members collapse into the same root; none may wipe its globalCss.
        extract_for_collapse("footer.tsx", MEMBER_BOX);
        extract_for_collapse("header.tsx", MEMBER_BOX);

        let css = with_style_sheet(|s| s.create_css(None, false));
        css::file_map::reset_canonical_map();
        assert!(
            css.contains("Pretendard") && css.contains("border-radius:10px"),
            "multiple collapsed members wiped root globalCss. css=\n{css}"
        );
    }

    #[test]
    #[serial]
    fn collapse_member_reextract_clears_only_its_own_global_css() {
        let _state = TestStateGuard::new();
        collapse_setup();
        let mut m = css::file_map::CanonicalMap::default();
        m.insert("footer.tsx".to_string(), "layout.tsx".to_string());
        import_canonical_map_internal(m);

        extract_for_collapse("layout.tsx", LAYOUT_GLOBAL);
        // member's OWN globalCss v1: a global selector + a distinct font.
        extract_for_collapse(
            "footer.tsx",
            r#"import { globalCss } from "@devup-ui/react"; globalCss({ code: { color: "red" }, fontFaces: [{ fontFamily: "D2Coding", src: "url(/d.woff2)" }] });"#,
        );
        // member re-extracted (HMR) with DIFFERENT globalCss.
        extract_for_collapse(
            "footer.tsx",
            r#"import { globalCss } from "@devup-ui/react"; globalCss({ samp: { color: "blue" } });"#,
        );

        let css = with_style_sheet(|s| s.create_css(None, false));
        css::file_map::reset_canonical_map();
        // member's NEW globalCss present; its STALE globalCss cleared from the
        // canonical bucket (selector) and raw maps (font); root untouched.
        assert!(
            css.contains("color:blue"),
            "member new globalCss missing. css=\n{css}"
        );
        assert!(
            !css.contains("color:red"),
            "stale member global selector not cleared from canonical bucket. css=\n{css}"
        );
        assert!(
            !css.contains("D2Coding"),
            "stale member @font-face not cleared. css=\n{css}"
        );
        assert!(
            css.contains("Pretendard"),
            "root globalCss wiped by member re-extract. css=\n{css}"
        );
    }

    #[test]
    #[serial]
    fn test_import_sheet_internal() {
        let _state = TestStateGuard::new();
        // Reset global state
        *GLOBAL_STYLE_SHEET.lock().unwrap() = StyleSheet::default();
        css::class_map::reset_class_map();

        // Create a custom sheet with a property
        let mut custom_sheet = StyleSheet::default();
        custom_sheet.add_property("custom.tsx", "color", 0, "red", None, Some(0), None);

        // Import the custom sheet
        import_sheet_internal(custom_sheet);

        // Verify the sheet was imported by exporting it
        let result = export_sheet_internal();
        assert!(result.is_ok());
        // The exported JSON should contain the property we added
        let json = result.unwrap();
        assert!(json.contains("color") || json.contains("red"));
    }

    #[test]
    #[serial]
    fn test_export_sheet_internal() {
        let _state = TestStateGuard::new();
        // Reset global state
        *GLOBAL_STYLE_SHEET.lock().unwrap() = StyleSheet::default();

        // Export the sheet
        let result = export_sheet_internal();
        assert!(result.is_ok());

        // The result should be valid JSON
        let json_str = result.unwrap();
        assert!(json_str.starts_with('{'));
        assert!(json_str.ends_with('}'));
    }

    #[test]
    #[serial]
    fn test_export_class_map_internal() {
        let _state = TestStateGuard::new();
        // Reset class map
        css::class_map::reset_class_map();

        // Export the class map
        let result = export_class_map_internal();
        assert!(result.is_ok());

        // The result should be valid JSON (empty map)
        let json_str = result.unwrap();
        assert_eq!(json_str, "{}");
    }

    #[test]
    #[serial]
    fn test_export_file_map_internal() {
        let _state = TestStateGuard::new();
        // Reset file map
        css::file_map::reset_file_map();

        // Export the file map
        let result = export_file_map_internal();
        assert!(result.is_ok());

        // The result should be valid JSON (empty map)
        let json_str = result.unwrap();
        assert!(json_str.starts_with('{') || json_str.starts_with("[]"));
    }

    #[test]
    #[serial]
    fn sessions_keep_their_own_prefix_until_dropped() {
        let _state = TestStateGuard::new();
        // Given: a second session with its own prefix
        let session = create_session();
        assert_eq!(binding_core::select_session(session), Ok(0));
        set_prefix(Some("app-".into()));
        // When / Then: session 0 keeps its own, and the dropped session goes
        assert_eq!(binding_core::select_session(0), Ok(session));
        assert_eq!(get_prefix(), None);
        assert_eq!(
            drop_session_internal(0),
            Err("engine session 0 cannot be dropped".to_string())
        );
        assert_eq!(drop_session_internal(session), Ok(true));
        assert_eq!(drop_session_internal(session), Ok(false));
    }

    #[test]
    #[serial]
    fn remove_file_reports_whether_the_sheet_changed() {
        let _state = TestStateGuard::new();
        // Given: a file with its own bucket.
        let output = code_extract_internal(
            "removed.tsx",
            "import { Box } from '@devup-ui/react'; export const view = <Box bg=\"red\" />;",
            "@devup-ui/react",
            "df".to_string(),
            false,
            false,
            false,
            HashMap::new(),
        )
        .unwrap();
        assert!(output.css.is_some());
        // When / Then: the first removal drops it, a second finds nothing.
        assert!(remove_file("removed.tsx"));
        assert!(!remove_file("removed.tsx"));
    }

    #[test]
    #[serial]
    fn test_exported_maps_are_canonical_json() {
        css::class_map::reset_class_map();
        css::file_map::reset_file_map();
        css::file_map::reset_canonical_map();
        css::class_map::set_class_map(
            [
                (
                    "b.tsx".to_string(),
                    [("z".to_string(), 1), ("a".to_string(), 0)]
                        .into_iter()
                        .collect(),
                ),
                (
                    "a.tsx".to_string(),
                    std::iter::once(("k".to_string(), 0)).collect(),
                ),
            ]
            .into_iter()
            .collect(),
        );
        assert_eq!(
            export_class_map_internal().unwrap(),
            r#"{"a.tsx":{"k":0},"b.tsx":{"a":0,"z":1}}"#
        );
        seed_file_map(vec!["b.tsx".to_string(), "a.tsx".to_string()]);
        assert_eq!(
            export_file_map_internal().unwrap(),
            r#"{"a.tsx":0,"b.tsx":1}"#
        );
        import_canonical_map_internal(
            [
                ("y".to_string(), "b".to_string()),
                ("x".to_string(), "a".to_string()),
            ]
            .into_iter()
            .collect(),
        );
        assert_eq!(
            export_canonical_map_internal().unwrap(),
            r#"{"x":"a","y":"b"}"#
        );
        reset_build_state();
        assert_eq!(export_class_map_internal().unwrap(), "{}");
        assert_eq!(export_file_map_internal().unwrap(), "{}");
        assert_eq!(export_canonical_map_internal().unwrap(), "{}");
        assert_eq!(get_prefix(), None);
    }

    #[test]
    #[serial]
    fn test_maps_exported_by_previous_builds_import_unchanged() {
        // Given: JSON exactly as earlier builds exported it, before the maps
        // moved to the Fx hasher (the hasher never reaches the JSON format).
        let classes = r#"{"":{"color-0-red--255":0},"a.tsx":{"k":0,"z":1}}"#;
        let files = r#"{"a.tsx":0,"b.tsx":1}"#;
        let canonical = r#"{"x.tsx":"a.tsx"}"#;
        reset_build_state();
        // When
        set_class_map(serde_json::from_str(classes).unwrap());
        set_file_map(serde_json::from_str(files).unwrap());
        import_canonical_map_internal(serde_json::from_str(canonical).unwrap());
        // Then: it round-trips byte for byte and numbering resumes after it.
        assert_eq!(export_class_map_internal().unwrap(), classes);
        assert_eq!(export_file_map_internal().unwrap(), files);
        assert_eq!(export_canonical_map_internal().unwrap(), canonical);
        assert_eq!(
            css::sheet_to_classname("color", 0, Some("red"), None, None, None),
            "a"
        );
        assert_eq!(
            css::sheet_to_classname("color", 0, Some("blue"), None, None, None),
            "b"
        );
        assert_eq!(css::file_map::get_file_num_by_filename("b.tsx"), 1);
        assert_eq!(css::file_map::get_file_num_by_filename("c.tsx"), 2);
        reset_build_state();
    }

    #[test]
    #[serial]
    fn test_numbers_do_not_depend_on_the_order_files_are_seen() {
        let files = ["src/b.tsx", "src/a.tsx", "src/c.tsx"];
        let mut maps = Vec::new();
        for order in [[0, 1, 2], [2, 1, 0], [1, 2, 0]] {
            reset_build_state_internal();
            seed_file_map(files.iter().map(ToString::to_string).collect());
            for index in order {
                let _ = css::file_map::get_file_num_by_filename(files[index]);
            }
            maps.push(export_file_map_internal().unwrap());
        }
        assert_eq!(maps[0], r#"{"src/a.tsx":0,"src/b.tsx":1,"src/c.tsx":2}"#);
        assert_eq!(maps[0], maps[1]);
        assert_eq!(maps[0], maps[2]);
    }
    #[test]
    #[serial]
    fn test_code_extract_internal_success() {
        let _state = TestStateGuard::new();
        // Reset global state
        *GLOBAL_STYLE_SHEET.lock().unwrap() = StyleSheet::default();
        css::class_map::reset_class_map();

        // Test successful extraction
        let result = code_extract_internal(
            "test.tsx",
            r#"import {Box} from '@devup-ui/react'
<Box color="red" />"#,
            "@devup-ui/react",
            "@devup-ui/react".to_string(),
            false,
            false,
            false,
            HashMap::new(),
        );

        assert!(result.is_ok());
        let output = result.unwrap();
        assert_ne!(output.code(), "");
        assert!(output.map().is_some());
    }

    #[test]
    #[serial]
    fn test_code_extract_without_source_map_internal() {
        let _state = TestStateGuard::new();
        *GLOBAL_STYLE_SHEET.lock().unwrap() = StyleSheet::default();
        css::class_map::reset_class_map();

        let result = code_extract_without_source_map_internal(
            "test.tsx",
            r#"import {Box} from '@devup-ui/react'
<Box color="red" />"#,
            "@devup-ui/react",
            "@devup-ui/react".to_string(),
            false,
            false,
            false,
            HashMap::new(),
        );

        assert!(result.is_ok());
        let output = result.unwrap();
        assert_ne!(output.code(), "");
        assert!(output.map().is_none());
    }

    #[test]
    #[serial]
    fn test_code_extract_internal_error() {
        let _state = TestStateGuard::new();
        // Reset global state
        *GLOBAL_STYLE_SHEET.lock().unwrap() = StyleSheet::default();
        css::class_map::reset_class_map();

        // Test extraction with invalid file extension (should fail)
        let result = code_extract_internal(
            "test.invalid_extension", // Invalid extension will cause SourceType::from_path to fail
            "import { Box } from '@devup-ui/react'; <Box />",
            "@devup-ui/react",
            "@devup-ui/react".to_string(),
            false,
            false,
            false,
            HashMap::new(),
        );

        assert!(result.is_err());
        if let Err(error) = result {
            assert_ne!(error, "");
        }
    }

    #[test]
    #[serial]
    fn test_register_theme_internal() {
        let _state = TestStateGuard::new();
        // Reset global state
        *GLOBAL_STYLE_SHEET.lock().unwrap() = StyleSheet::default();

        // Create and register a theme
        let mut theme = sheet::theme::Theme::default();
        let mut color_theme = sheet::theme::ColorTheme::default();
        color_theme.add_color("primary", "#ff0000");
        theme.add_color_theme("default", color_theme);
        let shorthands = BTreeMap::from([(
            "insetX".to_string(),
            vec!["left".to_string(), "right".to_string()],
        )]);

        register_theme_internal(theme);
        register_shorthands_internal(shorthands).unwrap();

        // Verify the theme was registered
        let default_theme = GLOBAL_STYLE_SHEET.lock().unwrap().theme.get_default_theme();
        assert_eq!(default_theme, Some("default".to_string()));
        assert_eq!(
            css::disassemble_property("insetX").collect::<Vec<_>>(),
            ["left", "right"]
        );
        register_shorthands_internal(BTreeMap::new()).unwrap();
    }

    #[test]
    #[serial]
    fn test_register_shorthands_internal_rejects_targets_atomically() {
        register_shorthands_internal(BTreeMap::from([("old".into(), vec!["py".into()])])).unwrap();
        let error = register_shorthands_internal(BTreeMap::from([
            ("aValid".into(), vec!["width".into()]),
            ("bad".into(), vec!["height".into(), "widht".into()]),
        ]))
        .unwrap_err();
        assert_eq!(error.alias, "bad");
        assert_eq!(error.target, "widht");
        assert_eq!(error.index, 1);
        assert_eq!(css::get_custom_shorthand_names(), ["old"]);
        assert_eq!(
            css::disassemble_property("old").collect::<Vec<_>>(),
            ["padding-top", "padding-bottom"]
        );
        register_shorthands_internal(BTreeMap::new()).unwrap();
    }

    #[test]
    #[serial]
    fn test_register_shorthands_internal_normalizes_vendor_targets() {
        register_shorthands_internal(BTreeMap::from([(
            "maskAlias".into(),
            vec![
                "WebkitMaskImage".into(),
                "-webkit-mask-image".into(),
                "--Mask".into(),
            ],
        )]))
        .unwrap();
        assert_eq!(
            css::disassemble_property("maskAlias").collect::<Vec<_>>(),
            ["-webkit-mask-image", "-webkit-mask-image", "--Mask"]
        );
        register_shorthands_internal(BTreeMap::new()).unwrap();
    }

    #[test]
    #[serial]
    fn test_set_stylex_style_resolution_internal() {
        use css::style_resolution::{StyleResolution, style_resolution};
        let _state = TestStateGuard::new();
        assert_eq!(
            set_stylex_style_resolution_internal(Some("application-order")),
            Ok(())
        );
        assert_eq!(style_resolution(), StyleResolution::ApplicationOrder);
        assert!(
            set_stylex_style_resolution_internal(Some("nope"))
                .unwrap_err()
                .contains("stylex.styleResolution")
        );
        assert_eq!(style_resolution(), StyleResolution::ApplicationOrder);
        assert_eq!(set_stylex_style_resolution_internal(None), Ok(()));
        assert_eq!(style_resolution(), StyleResolution::PropertySpecificity);
    }
}
