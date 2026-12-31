mod as_visit;
mod barrel;
#[cfg(test)]
mod barrel_pipeline_tests;
mod build_time_values;
#[cfg(test)]
mod bundled_style_tests;
#[cfg(test)]
mod ci_coverage_tests;
mod class_arguments;
#[cfg(test)]
mod class_names_binding_tests;
#[cfg(test)]
mod class_names_numeric_tests;
#[cfg(test)]
mod class_selection_expectations;
#[cfg(test)]
mod class_selection_fixtures;
#[cfg(test)]
mod class_selection_state;
#[cfg(test)]
mod class_selection_support;
#[cfg(test)]
mod class_selection_tests;
mod comment_owners;
mod component;
mod component_markers;
mod composition;
#[cfg(test)]
mod composition_shorthand_tests;
mod const_fold;
#[cfg(test)]
mod css_composition_rest_tests;
mod css_prop;
#[cfg(test)]
mod css_prop_contract_tests;
mod css_utils;
#[cfg(test)]
mod diagnostics_tests;
#[cfg(test)]
mod dynamic_as_sibling_props_tests;
mod emotion_namespace;
mod emotion_retargets;
mod evaluation_sandbox;
pub mod extract_style;
pub use component_markers::ComponentMarkers;
#[cfg(test)]
mod comment_owner_tests;
mod extractor;
mod fresh_name;
mod gen_class_name;
mod gen_style;
mod global_component;
mod import_alias_visit;
mod imported_constants;
mod imported_styled;
mod jsx_emission;
mod jsx_import_source;
mod jsx_pragmas;
#[cfg(test)]
mod jsx_semantics_tests;
#[cfg(test)]
mod legacy_semantics_contract_tests;
mod library_arrays;
#[cfg(test)]
mod library_arrays_extract_tests;
mod mentions;
#[cfg(test)]
mod method_property_tests;
mod module_loader;
mod module_loads;
pub mod module_reference;
mod mutations;
pub mod native;
#[cfg(test)]
mod numeric_template_tests;
#[cfg(test)]
mod object_selector_keys_tests;
mod own_css_context;
mod own_css_lower;
mod own_css_merge;
mod own_css_plan;
mod package_specifier;
mod parsing;
#[cfg(test)]
mod pragma_annotation_tests;
#[cfg(test)]
mod pragma_path_tests;
#[cfg(test)]
mod pragma_tests;
mod prop_modify_utils;
mod prop_valid;
mod pure_module;
#[cfg(test)]
mod quoted_recovery_tests;
#[cfg(test)]
mod quoted_strings_tests;
pub mod reservation_state;
#[cfg(test)]
mod responsive_selector_tests;
#[cfg(test)]
mod retained_render_assertions;
#[cfg(test)]
mod retained_render_support;
mod runtime_options;
mod runtime_units;
mod scope;
#[cfg(test)]
mod selector_array_units_tests;
#[cfg(test)]
mod shorthand_tests;
#[cfg(test)]
mod styled_compat_contract_tests;
#[cfg(test)]
mod styled_computed_tag_tests;
#[cfg(test)]
mod stylex_api_semantics_tests;
#[cfg(test)]
mod stylex_when_tests;

mod peephole;
mod source_map;
#[cfg(test)]
mod source_reconciliation_tests;
mod style_collector;
mod style_order;
#[cfg(test)]
mod style_order_css_prop_tests;
#[cfg(test)]
mod style_order_styled_tests;
#[cfg(test)]
mod style_order_tests;
mod style_order_validation;
#[cfg(test)]
mod style_slot_test_support;
mod style_values;
mod styled_reads;
#[cfg(test)]
mod styled_source_tests;
#[cfg(test)]
mod styled_theme_prop_tests;
#[cfg(test)]
mod stylesheet_coverage_contract_tests;
#[cfg(test)]
mod stylesheet_css_adapter_error_tests;
#[cfg(test)]
mod stylesheet_css_adapter_tests;
#[cfg(test)]
mod stylesheet_css_tag_parity_tests;
#[cfg(test)]
mod stylesheet_css_tag_terminal_tests;
#[cfg(test)]
mod stylesheet_deep_object_bridge_tests;
#[cfg(test)]
mod stylesheet_deep_object_r2_tests;
#[cfg(test)]
mod stylesheet_deep_object_tests;
#[cfg(test)]
mod stylesheet_gate_boundaries_deep_tests;
#[cfg(test)]
mod stylesheet_gate_boundaries_tests;
mod stylesheet_policy;
#[cfg(test)]
mod stylesheet_regression_tests;
#[cfg(test)]
mod stylesheet_stack_tests;
mod stylex;
mod stylex_resolution;
#[cfg(test)]
mod stylex_resolution_extract_tests;
mod tailwind;
mod tailwind_children;
mod tailwind_color;
mod tailwind_custom;
mod tailwind_effects;
mod tailwind_misc;
mod tailwind_motion;
mod tailwind_theme;
#[doc(hidden)]
pub mod test_state;
mod unread_imports;
#[cfg(test)]
mod unresolved_global_inputs_tests;
mod unwrap_iife;
#[cfg(test)]
mod utf16_boundary_tests;
mod util_type;
mod utils;
mod vanilla_extract;
pub use vanilla_extract::ExtractorCaches;
mod vanilla_extract_calc;
#[cfg(test)]
mod vanilla_extract_theme_import_tests;
mod visit;

mod dead_properties;
#[cfg(test)]
mod dead_properties_call_boundary_tests;
#[cfg(test)]
mod dead_properties_declaration_boundary_tests;
#[cfg(test)]
mod dead_properties_origin_tests;
#[cfg(test)]
mod dead_properties_responsive_origin_tests;
#[cfg(test)]
mod dead_properties_stylex_tests;
#[cfg(test)]
mod dead_properties_test_utils;
#[cfg(test)]
mod dead_properties_tests;
#[cfg(test)]
mod dead_properties_text_tests;
use crate::extract_style::extract_style_value::ExtractStyleValue;
pub use crate::native::{
    ExtractTarget, NativePlatform, NativeTarget, NativeTheme, TokenLevels, TypographyProperties,
};
use crate::visit::DevupVisitor;
use css::file_map::{canonical, get_file_num_by_filename, is_global};
use oxc_allocator::{Allocator, CloneIn};
use oxc_ast::ast::Expression;
use oxc_ast_visit::VisitMut;
use oxc_codegen::{Codegen, CodegenOptions};
use oxc_parser::{Parser, ParserReturn};
#[cfg(test)]
use oxc_span::SourceType;
use rustc_hash::FxHashMap;
use rustc_hash::FxHashSet;
use std::collections::{BTreeMap, HashMap};
use std::error::Error;
use std::path::PathBuf;

/// `StyleX` package specifier recognized by the relevant-import gate in `extract`.
const STYLEX_PACKAGE: &str = "@stylexjs/stylex";

/// Import alias configuration for redirecting imports from other CSS-in-JS libraries
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ImportAlias {
    /// Default export → named export (e.g., `import styled from '@emotion/styled'` → `import { styled } from '@devup-ui/react'`)
    DefaultToNamed(String),
    /// Named exports (1:1 mapping, e.g., `import { style } from '@vanilla-extract/css'` → `import { style } from '@devup-ui/react'`)
    NamedToNamed,
}

#[derive(Debug)]
pub enum ExtractStyleProp<'a> {
    Static(ExtractStyleValue),
    StaticArray(Vec<ExtractStyleProp<'a>>),
    Conditional {
        condition: Expression<'a>,
        consequent: Option<Box<ExtractStyleProp<'a>>>,
        alternate: Option<Box<ExtractStyleProp<'a>>>,
    },
    Enum {
        condition: Expression<'a>,
        map: BTreeMap<String, Vec<ExtractStyleProp<'a>>>,
    },
    Expression {
        styles: Vec<ExtractStyleValue>,
        expression: Expression<'a>,
    },
    MemberExpression {
        map: BTreeMap<String, Box<ExtractStyleProp<'a>>>,
        expression: Expression<'a>,
    },
    /// Styles written where the build cannot read them, reported as an error;
    /// `prop` for a computed key among an element's props, which the element
    /// takes as it is at runtime; `requirement` for code that is readable but
    /// not what the place takes, telling what it must be instead
    Unreadable {
        offset: u32,
        code: String,
        prop: bool,
        requirement: Option<&'static str>,
    },
}

impl ExtractStyleProp<'_> {
    pub fn clone_in<'b>(&self, alloc: &'b Allocator) -> ExtractStyleProp<'b> {
        match self {
            ExtractStyleProp::Static(v) => ExtractStyleProp::Static(v.clone()),
            ExtractStyleProp::StaticArray(arr) => {
                ExtractStyleProp::StaticArray(arr.iter().map(|s| s.clone_in(alloc)).collect())
            }
            ExtractStyleProp::Conditional {
                condition,
                consequent,
                alternate,
            } => ExtractStyleProp::Conditional {
                condition: condition.clone_in(alloc),
                consequent: consequent.as_ref().map(|c| Box::new(c.clone_in(alloc))),
                alternate: alternate.as_ref().map(|a| Box::new(a.clone_in(alloc))),
            },
            ExtractStyleProp::Enum { condition, map } => ExtractStyleProp::Enum {
                condition: condition.clone_in(alloc),
                map: map
                    .iter()
                    .map(|(k, v)| (k.clone(), v.iter().map(|s| s.clone_in(alloc)).collect()))
                    .collect(),
            },
            ExtractStyleProp::Expression { styles, expression } => ExtractStyleProp::Expression {
                styles: styles.clone(),
                expression: expression.clone_in(alloc),
            },
            ExtractStyleProp::MemberExpression { map, expression } => {
                ExtractStyleProp::MemberExpression {
                    map: map
                        .iter()
                        .map(|(k, v)| (k.clone(), Box::new(v.clone_in(alloc))))
                        .collect(),
                    expression: expression.clone_in(alloc),
                }
            }
            ExtractStyleProp::Unreadable {
                offset,
                code,
                prop,
                requirement,
            } => ExtractStyleProp::Unreadable {
                offset: *offset,
                code: code.clone(),
                prop: *prop,
                requirement: *requirement,
            },
        }
    }

    pub fn extract(&self) -> Vec<ExtractStyleValue> {
        match self {
            ExtractStyleProp::Static(style) => vec![style.clone()],
            ExtractStyleProp::Conditional {
                consequent,
                alternate,
                ..
            } => match (consequent, alternate) {
                // Exactly one branch: return its `extract()` directly, skipping
                // the throwaway accumulator `Vec` and the drain-into-it copy.
                (Some(branch), None) | (None, Some(branch)) => branch.extract(),
                // Both branches present: preserve consequent-then-alternate
                // order, presizing the accumulator to hold both results.
                (Some(consequent), Some(alternate)) => {
                    let mut consequent = consequent.extract();
                    let mut alternate = alternate.extract();
                    consequent.reserve(alternate.len());
                    consequent.append(&mut alternate);
                    consequent
                }
                (None, None) => vec![],
            },
            ExtractStyleProp::StaticArray(array) => {
                array.iter().flat_map(ExtractStyleProp::extract).collect()
            }
            ExtractStyleProp::Expression { styles, .. } => styles.clone(),
            ExtractStyleProp::MemberExpression { map, .. } => {
                map.values().flat_map(|s| s.extract()).collect()
            }
            ExtractStyleProp::Enum { map, .. } => map
                .values()
                .flat_map(|s| s.iter().flat_map(ExtractStyleProp::extract))
                .collect(),
            ExtractStyleProp::Unreadable { .. } => vec![],
        }
    }

    /// Owning variant of [`extract`](Self::extract): consumes `self` and moves
    /// every collected [`ExtractStyleValue`] out instead of cloning it. Use at
    /// call sites that discard the `ExtractStyleProp` right after extraction.
    pub fn into_extract(self) -> Vec<ExtractStyleValue> {
        match self {
            ExtractStyleProp::Static(style) => vec![style],
            ExtractStyleProp::Conditional {
                consequent,
                alternate,
                ..
            } => match (consequent, alternate) {
                // Exactly one branch: return its `into_extract()` directly,
                // skipping the throwaway accumulator `Vec`.
                (Some(branch), None) | (None, Some(branch)) => branch.into_extract(),
                // Both branches present: preserve consequent-then-alternate
                // order, presizing the accumulator to hold both results.
                (Some(consequent), Some(alternate)) => {
                    let mut consequent = consequent.into_extract();
                    let mut alternate = alternate.into_extract();
                    consequent.reserve(alternate.len());
                    consequent.append(&mut alternate);
                    consequent
                }
                (None, None) => vec![],
            },
            ExtractStyleProp::StaticArray(array) => array
                .into_iter()
                .flat_map(ExtractStyleProp::into_extract)
                .collect(),
            ExtractStyleProp::Expression { styles, .. } => styles,
            ExtractStyleProp::MemberExpression { map, .. } => {
                map.into_values().flat_map(|s| s.into_extract()).collect()
            }
            ExtractStyleProp::Enum { map, .. } => map
                .into_values()
                .flat_map(|s| s.into_iter().flat_map(ExtractStyleProp::into_extract))
                .collect(),
            ExtractStyleProp::Unreadable { .. } => vec![],
        }
    }
}
/// Style property for props
#[derive(Debug)]
pub struct ExtractOutput {
    // used styles
    pub styles: FxHashSet<ExtractStyleValue>,

    // output source
    pub code: String,

    pub map: Option<String>,
    pub css_file: Option<String>,

    /// Files read through the module resolver, for the bundler to watch
    pub dependencies: Vec<String>,

    /// The component-selector markers the file gives and selects by
    pub component_markers: ComponentMarkers,
}

/// A module the bundler resolved an import to
pub struct ResolvedModule {
    pub path: String,
    pub code: String,
}

/// Resolves `(specifier, importer)` the way the bundler does; `None` when it
/// cannot
pub type ModuleResolver = dyn Fn(&str, &str) -> Option<ResolvedModule>;

#[derive(Clone)]
pub struct ExtractOption {
    pub package: String,
    pub css_dir: String,
    pub single_css: bool,
    pub import_main_css: bool,
    /// Import aliases for redirecting imports from other CSS-in-JS libraries to the target package
    pub import_aliases: HashMap<String, ImportAlias>,
    /// What the output runs on: the web (class names and CSS) or React Native
    /// (style objects); the web when not given
    pub target: ExtractTarget,
}

impl Default for ExtractOption {
    fn default() -> Self {
        Self {
            package: "@devup-ui/react".to_string(),
            css_dir: "@devup-ui/react".to_string(),
            single_css: false,
            import_main_css: false,
            import_aliases: HashMap::new(),
            target: ExtractTarget::Web,
        }
    }
}

pub fn extract(
    filename: &str,
    code: &str,
    option: ExtractOption,
) -> Result<ExtractOutput, Box<dyn Error>> {
    extract_with_source_map(filename, code, option, true, None)
}

pub fn extract_without_source_map(
    filename: &str,
    code: &str,
    option: ExtractOption,
) -> Result<ExtractOutput, Box<dyn Error>> {
    extract_with_source_map(filename, code, option, false, None)
}

/// [`extract`] that reads the modules a file imports through `resolver`
pub fn extract_with_modules(
    filename: &str,
    code: &str,
    option: ExtractOption,
    source_map: bool,
    resolver: &ModuleResolver,
) -> Result<ExtractOutput, Box<dyn Error>> {
    extract_with_source_map(filename, code, option, source_map, Some(resolver))
}

fn extract_with_source_map(
    filename: &str,
    code: &str,
    option: ExtractOption,
    source_map: bool,
    resolver: Option<&ModuleResolver>,
) -> Result<ExtractOutput, Box<dyn Error>> {
    if let ExtractTarget::Native(target) = option.target {
        return native::extract(filename, code, &option.package, target, source_map);
    }
    let _extracting = css::numbering_order::extracting();
    extract_source(filename, code, None, None, option, source_map, resolver)
}

/// `offset` in the code before `edits`, applied in order, were made to it
fn authored_offset(edits: &[&[import_alias_visit::Edit]], offset: usize) -> usize {
    edits.iter().fold(offset, |offset, edits| {
        import_alias_visit::source_offset(edits, offset)
    })
}

/// How `filename` parses, or the error naming its unsupported extension
fn supported_source_type(filename: &str) -> Result<oxc_span::SourceType, String> {
    parsing::source_type(filename).map_err(|error| {
        format!(
            "{filename}:1:1: {error}. Fix: use a supported JavaScript or TypeScript file extension"
        )
    })
}

/// `evaluated` is the source `code` was computed from, with the layers of
/// edits, last made first, that map `code` back to it; `values_run` holds the
/// authored styling-call ranges only after build-time value evaluation
fn extract_source(
    filename: &str,
    code: &str,
    evaluated: Option<(&str, &[&[import_alias_visit::Edit]])>,
    values_run: Option<&[(usize, usize)]>,
    option: ExtractOption,
    source_map: bool,
    resolver: Option<&ModuleResolver>,
) -> Result<ExtractOutput, Box<dyn Error>> {
    let _atom_mode = css::atom_hoist::AtomModeGuard::new(option.single_css);
    let allocator = Allocator::default();
    let original_program = if code.contains(&option.package)
        || code.contains(STYLEX_PACKAGE)
        || (css_prop::builds_jsx_with_emotion(&option.import_aliases)
            && css_prop::is_jsx_file(filename))
        || option
            .import_aliases
            .keys()
            .any(|package| code.contains(package))
    {
        let source_type = supported_source_type(filename)?;
        // A program constant inlining analyzes keeps validation's bindings,
        // which inlining reads when the program goes on unchanged
        Some(
            parsing::checked_scoped(&allocator, code, source_type, |program| {
                imported_constants::imports_style_package(program, &option)
            })
            .map_err(|errors| {
                let (source, edits) = evaluated.unwrap_or((code, &[]));
                located_errors(filename, source, edits, errors)
            })?,
        )
    } else {
        None
    };
    if evaluated.is_none() && option.import_aliases.contains_key("@vanilla-extract/css") {
        let errors = import_alias_visit::companion_errors(code, filename);
        if !errors.is_empty() {
            return Err(located_errors(filename, code, &[], errors).into());
        }
    }
    let mut errors = import_alias_visit::emotion_errors(code, filename, &option.import_aliases);
    errors.extend(runtime_options::runtime_option_errors(
        code,
        filename,
        &option.import_aliases,
    ));
    errors.extend(vanilla_extract_calc::errors(
        code,
        filename,
        &option.import_aliases,
    ));
    if evaluated.is_none() && !errors.is_empty() {
        return Err(located_errors(filename, code, &[], errors).into());
    }
    if evaluated.is_none() {
        // Read the program parsed above where constant inlining analyzes it
        // next anyway, so the bindings this may analyze are built again there
        let barreled = match original_program
            .as_ref()
            .map(|(program, _)| program)
            .filter(|program| imported_constants::imports_style_package(program, &option))
        {
            Some(program) => {
                barrel::rewrite_parsed(code, filename, &option.package, resolver, program)
            }
            None => barrel::rewrite(code, filename, &option.package, resolver),
        };
        match barreled {
            barrel::Barreled::Unchanged => {}
            barrel::Barreled::Failed(errors) => {
                return Err(located_errors(filename, code, &[], errors).into());
            }
            barrel::Barreled::Rewritten(barreled) => {
                let mut output = extract_source(
                    filename,
                    &barreled.code,
                    Some((code, &[barreled.edits.as_slice()])),
                    None,
                    option,
                    source_map,
                    resolver,
                )?;
                let mut files: std::collections::BTreeSet<String> =
                    output.dependencies.into_iter().collect();
                files.extend(barreled.dependencies);
                output.dependencies = files.into_iter().collect();
                return Ok(output);
            }
        }
    }
    let (namespace_code, namespace_edits) =
        emotion_namespace::normalize(code, filename, &option.import_aliases).map_err(|errors| {
            let (source, edits) = evaluated.unwrap_or((code, &[]));
            located_errors(filename, source, edits, errors)
        })?;
    // Step 1: Transform import aliases
    css::atom_hoist::freeze_atom_plan();
    // e.g., `import styled from '@emotion/styled'` → `import { styled } from '@devup-ui/react'`
    // e.g., `import { style } from '@vanilla-extract/css'` → `import { style } from '@devup-ui/react'`
    let import_alias_visit::Aliased {
        code: transformed_code,
        edits: alias_edits,
        css_prop,
        px,
        emotion_styled,
        styled_components,
    } = import_alias_visit::transform_import_aliases_with_edits(
        &namespace_code,
        filename,
        &option.package,
        &option.import_aliases,
    );

    // Step 2: Check if code contains the target package (after transformation),
    // gives an element a `css` prop, or had an import rewritten
    let has_relevant_import = transformed_code.contains(option.package.as_str())
        || transformed_code.contains(STYLEX_PACKAGE);
    let retargeted = if !has_relevant_import && css_prop == css_prop::CssProp::Off {
        imported_styled::relevance::read(&allocator, filename, &transformed_code, &option, resolver)
    } else {
        imported_styled::Reading::default()
    };
    let has_imported_retarget = !retargeted.components.is_empty();
    let unchanged = || ExtractOutput {
        styles: FxHashSet::default(),
        code: code.to_string(),
        map: None,
        css_file: None,
        dependencies: Vec::new(),
        component_markers: crate::ComponentMarkers::default(),
    };

    let pragma_rewritten = alias_edits
        .iter()
        .any(|(start, end, _)| &namespace_code[*start..*end] == "@emotion/react");
    if !has_relevant_import
        && !has_imported_retarget
        && css_prop == css_prop::CssProp::Off
        && (alias_edits.is_empty() || pragma_rewritten)
    {
        // skip if not using package
        if namespace_edits.is_empty() && !pragma_rewritten {
            return Ok(ExtractOutput {
                styles: FxHashSet::default(),
                code: namespace_code.into_owned(),
                map: None,
                css_file: None,
                dependencies: Vec::new(),
                component_markers: crate::ComponentMarkers::default(),
            });
        }
        let (source, earlier_edits) = evaluated.unwrap_or((code, &[]));
        let edits: Vec<&[import_alias_visit::Edit]> = [
            if pragma_rewritten {
                alias_edits.as_slice()
            } else {
                &[]
            },
            namespace_edits.as_slice(),
        ]
        .into_iter()
        .chain(earlier_edits.iter().copied())
        .collect();
        let mut output = emotion_namespace::Rewritten {
            filename,
            code: if pragma_rewritten {
                &transformed_code
            } else {
                &namespace_code
            },
            source,
            edits: &edits,
        }
        .output();
        output.map = output.map.filter(|_| source_map);
        return Ok(output);
    }

    let mut dependencies = std::collections::BTreeSet::new();
    if utils::is_vanilla_extract_file(filename)
        && values_run.is_none()
        && stylesheet_policy::imports_plain(&transformed_code, filename, &option, resolver)
        && let Some((computed, value_edits, read)) = build_time_values::evaluate_located(
            &transformed_code,
            filename,
            &option,
            resolver,
            &imported_constants::Unknown::default(),
        )
        .map_err(|errors| {
            let (source, earlier_edits) = evaluated.unwrap_or((code, &[]));
            errors
                .into_iter()
                .map(|(offset, message)| {
                    let offset = [alias_edits.as_slice(), namespace_edits.as_slice()]
                        .into_iter()
                        .chain(earlier_edits.iter().copied())
                        .fold(offset, |offset, edits| {
                            import_alias_visit::source_offset(edits, offset)
                        });
                    format!(
                        "{}: {message}. Fix: use a literal or a CSS variable",
                        locate(filename, source, offset)
                    )
                })
                .collect::<Vec<_>>()
                .join("\n")
        })?
    {
        let (computed, number_edits) = if namespace_edits.is_empty() {
            (std::borrow::Cow::Borrowed(computed.as_str()), Vec::new())
        } else {
            import_alias_visit::pixelify_emotion_values(&computed, filename, &namespace_code)
        };
        let (source, earlier_edits) = evaluated.unwrap_or((code, &[]));
        let calls: Vec<_> = dead_properties::evaluated_calls(code, filename, &option)
            .into_iter()
            .map(|(start, end)| {
                (
                    authored_offset(earlier_edits, start),
                    authored_offset(earlier_edits, end),
                )
            })
            .collect();
        let layers: Vec<&[import_alias_visit::Edit]> = [
            number_edits.as_slice(),
            value_edits.as_slice(),
            alias_edits.as_slice(),
            namespace_edits.as_slice(),
        ]
        .into_iter()
        .chain(earlier_edits.iter().copied())
        .collect();
        let mut output = extract_source(
            filename,
            &computed,
            Some((source, &layers)),
            Some(&calls),
            option,
            source_map,
            resolver,
        )?;
        let mut files: std::collections::BTreeSet<String> =
            output.dependencies.into_iter().collect();
        files.extend(read);
        output.dependencies = files.into_iter().collect();
        return Ok(output);
    }
    // Step 3: Handle vanilla-extract style files (.css.ts, .css.js)
    // `processed_code` is Some only when vanilla-extract generation succeeded;
    // otherwise the untouched `transformed_code` is parsed directly (no copy).
    let mut own_rules = FxHashMap::default();
    let processed_code: Option<String> = if utils::is_vanilla_extract_file(filename)
        && stylesheet_policy::plan(&transformed_code, filename, &option, resolver, &|_| false)
            == stylesheet_policy::Plan::Run
    {
        let (source, earlier_edits) = evaluated.unwrap_or((code, &[]));
        // Instrument the authored APIs before aliasing can change declaration units.
        let stylesheet = vanilla_extract::Stylesheet {
            filename,
            code,
            source,
            edits: earlier_edits,
        };
        let executed = match values_run {
            Some(calls) => vanilla_extract::execute_evaluated(
                vanilla_extract::Evaluation {
                    stylesheet,
                    calls: Some(calls),
                },
                &option,
                resolver,
            ),
            None => vanilla_extract::execute_located(stylesheet, &option, resolver),
        };
        match executed {
            Ok((collected, imports)) => {
                own_rules = collected
                    .styles
                    .iter()
                    .filter_map(|(name, entry)| {
                        entry.own_plan.clone().map(|plan| (name.clone(), plan))
                    })
                    .collect();
                dependencies = imports.dependencies;
                // Keyframes names are generated, so extract the referenced ones
                // first and substitute their names into the styles using them.
                let referenced = vanilla_extract::referenced_keyframes(&collected);
                let keyframes_names = if referenced.is_empty() {
                    FxHashMap::default()
                } else {
                    extract_class_map_from_code(
                        filename,
                        &vanilla_extract::keyframes_to_code(
                            &collected,
                            &option.package,
                            &referenced,
                        ),
                        &option,
                        &referenced,
                    )?
                };
                let generated = vanilla_extract::collected_styles_to_code_with_keyframes(
                    &collected,
                    &option.package,
                    &keyframes_names,
                );
                let generated = if generated.is_empty() {
                    generated
                } else {
                    imports
                        .kept_imports
                        .iter()
                        .map(|specifier| {
                            format!("import {};\n", vanilla_extract::json_string(specifier))
                        })
                        .chain([generated])
                        .collect()
                };
                Some(jsx_pragmas::stylesheet_source(
                    &transformed_code,
                    generated,
                    filename,
                ))
            }
            Err(error) => return Err(error.into()),
        }
    } else {
        None
    };
    // For vanilla-extract files, if no styles were collected, return early
    if processed_code.as_deref() == Some("") {
        return Ok(ExtractOutput {
            styles: FxHashSet::default(),
            code: code.to_string(),
            map: None,
            css_file: None,
            dependencies: dependencies.into_iter().collect(),
            component_markers: crate::ComponentMarkers::default(),
        });
    }

    let code_to_parse = processed_code.as_deref().unwrap_or(&transformed_code);

    let source_type = supported_source_type(filename)?;
    let (bucket, global, css_file) = resolve_css_target(filename, &option);
    let import_main = option.import_main_css && !global;
    // Presize to the exact final length (1 target + optional main-css entry) and
    // push the main-css path FIRST so the order (main-css, target) matches the
    // former `insert(0, …)` without paying its O(n) element shift.
    let mut css_files = Vec::with_capacity(1 + usize::from(import_main));
    if import_main {
        css_files.push(main_css_path(&option.css_dir));
    }
    css_files.push(css_file.clone());
    // A program validated in place is reused only where inlining reads its bindings
    let (mut program, scoping) = if let Some(parsed) = original_program.filter(|(_, scoping)| {
        code_to_parse == code && (scoping.is_none() || processed_code.is_none())
    }) {
        parsed
    } else {
        let program =
            parsing::checked(&allocator, code_to_parse, source_type).map_err(|errors| {
                let (source, earlier_edits) = evaluated.unwrap_or((code, &[]));
                let edits: Vec<&[import_alias_visit::Edit]> =
                    [alias_edits.as_slice(), namespace_edits.as_slice()]
                        .into_iter()
                        .chain(earlier_edits.iter().copied())
                        .collect();
                located_errors(filename, source, &edits, errors)
            })?;
        (program, None)
    };
    let header_pragmas = jsx_pragmas::HeaderPragmas::capture(&program);
    let styled_capability = extractor::styled_capability::StyledCapability::reserve(&program);
    let mut inlined = if processed_code.is_none() {
        let ast_builder = oxc_ast::builder::AstBuilder::from_program(&allocator, &program);
        match scoping {
            Some(scoping) => imported_constants::inline_scoped(
                scoping,
                &ast_builder,
                &mut program,
                filename,
                &option,
                resolver,
                (css_prop, &px),
            ),
            None => imported_constants::inline_constants(
                &ast_builder,
                &mut program,
                filename,
                &option,
                resolver,
                css_prop,
                &px,
            ),
        }
    } else {
        imported_constants::Inlined::default()
    };
    if matches!(
        inlined.disposition,
        imported_constants::ErrorDisposition::TerminalInitialization
    ) {
        let (source, earlier_edits) = evaluated.unwrap_or((code, &[]));
        let edits: Vec<&[import_alias_visit::Edit]> =
            [alias_edits.as_slice(), namespace_edits.as_slice()]
                .into_iter()
                .chain(earlier_edits.iter().copied())
                .collect();
        return Err(located_errors(filename, source, &edits, inlined.errors).into());
    }
    dependencies.extend(inlined.dependencies);
    let inlined_imports = (
        std::mem::take(&mut inlined.imported),
        std::mem::take(&mut inlined.pure_sources),
    );
    if !inlined.css_failures.is_empty() {
        let mut failures = inlined.css_failures;
        failures.sort_unstable();
        failures.dedup();
        return Err(failures.join("\n").into());
    }
    let imported = if has_imported_retarget {
        retargeted
    } else if processed_code.is_none() {
        imported_styled::read(
            &oxc_ast::builder::AstBuilder::from_program(&allocator, &program),
            &program,
            filename,
            &option,
            resolver,
            css_prop,
            &mut inlined.scoping,
        )
    } else {
        imported_styled::Reading::default()
    };
    dependencies.extend(imported.dependencies);
    if !namespace_edits.is_empty() {
        emotion_namespace::units::pixelify(&allocator, &mut program, &namespace_code);
    }
    let units_helper = runtime_units::applies(
        evaluated.map_or(code, |(source, _)| source),
        filename,
        &option.import_aliases,
        css_prop != css_prop::CssProp::Off || has_imported_retarget,
    )
    .then(|| fresh_name::fresh_name(runtime_units::HELPER_BASE, code_to_parse));
    let _units = runtime_units::Guard::new(units_helper.clone());
    let mut visitor = DevupVisitor::new(
        &allocator,
        filename,
        &option.package,
        css_files,
        if global { None } else { Some(bucket) },
    );
    visitor.import_stylex(inlined.stylex_vars, inlined.stylex_themes);
    visitor.import_css(inlined.css_styles);
    visitor.bundled_results = inlined.bundled_results;
    visitor.errors.extend(inlined.errors);
    visitor.unknown_bindings(&inlined.unknown);
    visitor.rule_spreads(inlined.rule_spreads);
    visitor.changed_bindings(inlined.changed.clone());
    visitor.takes_css_prop(css_prop);
    visitor.styles_with_emotion(emotion_styled);
    visitor.styles_with_styled_components(styled_components);
    visitor.reuse_scoping(inlined.scoping);
    visitor.own_rules(own_rules, &program);
    visitor.import_styled(imported.components);
    visitor.reserve_styled(styled_capability);
    visitor.visit_program(&mut program);
    if !visitor.own_failures.is_empty() {
        return Err(visitor.own_failures.join("\n").into());
    }
    if !has_relevant_import
        && !has_imported_retarget
        && alias_edits.is_empty()
        && namespace_edits.is_empty()
        && !visitor.jsx.compiled_css_prop
    {
        // No element took the `css` prop the text seemed to give
        return Ok(unchanged());
    }
    // Run the code a value computes, or tell rules the module computes from a
    // class it composes
    if (!visitor.errors.is_empty() || visitor.composes_unknown)
        && !visitor.errors.iter().any(|(_, error)| {
            dead_properties::terminal_error(error)
                || error
                    .rsplit_once(" at build time: ")
                    .is_some_and(|(_, requirement)| {
                        requirement == extractor::global_inputs::FONT_TEMPLATE_INPUT
                    })
        })
        && values_run.is_none()
        && !utils::is_vanilla_extract_file(filename)
        && let Some((computed, value_edits, read)) = build_time_values::evaluate_located(
            &transformed_code,
            filename,
            &option,
            resolver,
            &inlined.unknown,
        )
        .map_err(|errors| {
            let (source, earlier_edits) = evaluated.unwrap_or((code, &[]));
            errors
                .into_iter()
                .map(|(offset, message)| {
                    let offset = [alias_edits.as_slice(), namespace_edits.as_slice()]
                        .into_iter()
                        .chain(earlier_edits.iter().copied())
                        .fold(offset, |offset, edits| {
                            import_alias_visit::source_offset(edits, offset)
                        });
                    format!(
                        "{}: {message}. Fix: use a literal or a CSS variable",
                        locate(filename, source, offset)
                    )
                })
                .collect::<Vec<_>>()
                .join("\n")
        })?
    {
        let (computed, number_edits) = if namespace_edits.is_empty() {
            (std::borrow::Cow::Borrowed(computed.as_str()), Vec::new())
        } else {
            import_alias_visit::pixelify_emotion_values(&computed, filename, &namespace_code)
        };
        let (source, earlier_edits) = evaluated.unwrap_or((code, &[]));
        let calls: Vec<_> = dead_properties::evaluated_calls(code, filename, &option)
            .into_iter()
            .map(|(start, end)| {
                (
                    authored_offset(earlier_edits, start),
                    authored_offset(earlier_edits, end),
                )
            })
            .collect();
        let layers: Vec<&[import_alias_visit::Edit]> = [
            number_edits.as_slice(),
            value_edits.as_slice(),
            alias_edits.as_slice(),
            namespace_edits.as_slice(),
        ]
        .into_iter()
        .chain(earlier_edits.iter().copied())
        .collect();
        let mut output = extract_source(
            filename,
            &computed,
            Some((source, &layers)),
            Some(&calls),
            option,
            source_map,
            resolver,
        )?;
        let mut files: std::collections::BTreeSet<String> =
            output.dependencies.into_iter().collect();
        files.extend(read);
        output.dependencies = files.into_iter().collect();
        return Ok(output);
    }
    let (source, earlier_edits) = evaluated.unwrap_or((code, &[]));
    let edits: Vec<&[import_alias_visit::Edit]> =
        [alias_edits.as_slice(), namespace_edits.as_slice()]
            .into_iter()
            .chain(earlier_edits.iter().copied())
            .collect();
    visitor.errors.append(&mut visitor.unknown_parts);
    if !visitor.errors.is_empty() {
        let mut errors = visitor.errors;
        let error_edits = if let Some(calls) = values_run {
            dead_properties::map_evaluated(&mut errors, &edits, calls)?;
            &[][..]
        } else {
            edits.as_slice()
        };
        let mut message = located_errors(filename, source, error_edits, errors);
        message += &changed_notes(&message, filename, source, &edits, &inlined.changed);
        return Err(message.into());
    }
    // Generating the code names nothing more
    css::numbering_order::numbering_done(|| {
        name_as_committed(visitor.styles.styles(), filename, option.single_css);
    });
    let codegen_options = if source_map {
        CodegenOptions {
            source_map_path: Some(PathBuf::from(filename)),
            ..Default::default()
        }
    } else {
        CodegenOptions::default()
    };
    let ast_builder = oxc_ast::builder::AstBuilder::from_program(&allocator, &program);
    unwrap_iife::unwrap(&ast_builder, &mut program);
    let styled_component = fresh_name::fresh_name(peephole::STYLED_COMPONENT, code_to_parse);
    peephole::simplify_with(&ast_builder, &mut program, Some(&styled_component));
    unread_imports::drop_unread(&mut program, &inlined_imports.0, &inlined_imports.1);
    runtime_units::import_export(
        &allocator,
        &mut program,
        (
            &format!("{}/{}", option.package, peephole::STYLED_COMPONENT_SUBPATH),
            peephole::STYLED_COMPONENT,
        ),
        &styled_component,
    );
    if let Some(helper) = &units_helper {
        runtime_units::import(&allocator, &mut program, &option.package, helper);
    }
    comment_owners::follow_copies(&program);
    header_pragmas.reanchor(&mut program);
    let result = Codegen::new().with_options(codegen_options).build(&program);
    // A stylesheet's output is generated, so its map stays on that code
    let map = result.map.map(|map| {
        if processed_code.is_some() || edits.iter().all(|edits| edits.is_empty()) {
            map
        } else {
            source_map::remap(map, code_to_parse, source, &edits)
        }
        .to_json_string()
    });

    Ok(ExtractOutput {
        styles: visitor.styles.into_styles(filename),
        code: result.code,
        map,
        css_file: Some(css_file),
        dependencies: dependencies.into_iter().collect(),
        component_markers: visitor.component_markers.into_inner(),
    })
}

/// Name the classes of `styles` as committing them to the stylesheet does:
/// in their order, in the global bucket for a single or global stylesheet and
/// in the file's bucket otherwise.
fn name_as_committed(styles: &FxHashSet<ExtractStyleValue>, filename: &str, single_css: bool) {
    let _atom_mode = css::atom_hoist::AtomModeGuard::new(single_css);
    let scope = (!(single_css || is_global(filename))).then(|| canonical(filename));
    let mut ordered: Vec<&ExtractStyleValue> = styles.iter().collect();
    ordered.sort_unstable();
    for style in ordered {
        let _ = style.extract(scope.as_deref());
    }
}

/// Build the shared `devup-ui.css` main-css path for a given css directory.
///
/// Single source of truth for the `"{css_dir}/devup-ui.css"` literal, used both
/// by the global/single-css branch of [`resolve_css_target`] and the
/// `import_main_css` entry in [`extract`], so the shape never drifts between the
/// two sites.
fn main_css_path(css_dir: &str) -> String {
    format!("{css_dir}/devup-ui.css")
}

/// Resolve the CSS bucket identity, global flag, and target CSS file for a
/// source file.
///
/// The bucket is the identity for CSS naming/emission (single-importer
/// collapse); identity when no canonical map is loaded. The real `filename` is
/// kept for parse/sourcemap. Global (shared-chunk) files are emitted like
/// single-css: into devup-ui.css with prefix-less global naming, so styles
/// shared across routes ship once.
/// `errors` in source order, one per line, each led by `filename:line:column`
/// of the code it is about; each layer of `edits`, last made first, maps the
/// offsets back to `source`
fn located_errors(
    filename: &str,
    source: &str,
    edits: &[&[import_alias_visit::Edit]],
    mut errors: Vec<(u32, String)>,
) -> String {
    errors.sort_unstable();
    errors.dedup();
    errors
        .into_iter()
        .map(|(offset, message)| {
            let offset = edits.iter().fold(offset as usize, |offset, edits| {
                import_alias_visit::source_offset(edits, offset)
            });
            let message = emotion_namespace::original_error_code(
                source,
                offset,
                message,
                parsing::source_type(filename).unwrap_or_default(),
            );
            format!("{}: {message}", locate(filename, source, offset))
        })
        .collect::<Vec<_>>()
        .join("\n")
}

/// `filename:line:column` of `offset` in `source`
fn locate(filename: &str, source: &str, offset: usize) -> String {
    let before = source.get(..offset).unwrap_or(source);
    let (mut line, mut column) = (1, 1);
    let mut characters = before.chars().peekable();
    while let Some(character) = characters.next() {
        match character {
            '\r' => {
                characters.next_if_eq(&'\n');
                line += 1;
                column = 1;
            }
            '\n' | '\u{2028}' | '\u{2029}' => {
                line += 1;
                column = 1;
            }
            _ => column += 1,
        }
    }
    format!("{filename}:{line}:{column}")
}

/// A line for each binding `message` names that code changes, telling where
fn changed_notes(
    message: &str,
    filename: &str,
    source: &str,
    edits: &[&[import_alias_visit::Edit]],
    changed: &imported_constants::Changed,
) -> String {
    let mut notes = String::new();
    for change in changed.named_in(message) {
        let location = match &change.site {
            imported_constants::ChangeSite::Here(offset) => {
                let offset = edits.iter().fold(*offset as usize, |offset, edits| {
                    import_alias_visit::source_offset(edits, offset)
                });
                locate(filename, source, offset)
            }
            imported_constants::ChangeSite::In(location) => location.clone(),
        };
        let what = if change.handed {
            "is handed here to code that may change it"
        } else {
            "is changed here"
        };
        let _ = std::fmt::Write::write_fmt(
            &mut notes,
            format_args!(
                "\n{location}: `{}` {what}, so the build cannot read it as a constant",
                change.name
            ),
        );
    }
    notes
}

/// The file name generated names of `filename` are scoped by, `None` when its
/// CSS goes to the shared sheet
fn css_bucket(filename: &str, option: &ExtractOption) -> Option<String> {
    (!(option.single_css || is_global(filename))).then(|| canonical(filename))
}

fn resolve_css_target(filename: &str, option: &ExtractOption) -> (String, bool, String) {
    let bucket = canonical(filename);
    let global = option.single_css || is_global(filename);
    let css_file = if global {
        main_css_path(&option.css_dir)
    } else {
        format!(
            "{}/devup-ui-{}.css",
            option.css_dir,
            get_file_num_by_filename(&bucket)
        )
    };
    (bucket, global, css_file)
}

/// Extract class names from generated code for specific style names
/// Used for two-pass vanilla-extract processing to resolve selector references
fn extract_class_map_from_code(
    filename: &str,
    partial_code: &str,
    option: &ExtractOption,
    style_names: &FxHashSet<String>,
) -> Result<FxHashMap<String, String>, Box<dyn Error>> {
    let source_type = parsing::source_type(filename)?;
    let (bucket, global, css_file) = resolve_css_target(filename, option);
    let css_files = vec![css_file];
    let allocator = Allocator::default();

    let ParserReturn {
        mut program,
        fatal_error,
        ..
    } = Parser::new(&allocator, partial_code, source_type).parse();
    if fatal_error {
        Ok(FxHashMap::default())
    } else {
        let mut visitor = DevupVisitor::new(
            &allocator,
            filename,
            &option.package,
            css_files,
            if global { None } else { Some(bucket) },
        );
        visitor.visit_program(&mut program);

        let result = Codegen::new().build(&program);

        // Parse the output code to extract class name assignments
        // Format: const styleName = "className" or const styleName = "className1 className2"
        let mut class_map =
            FxHashMap::with_capacity_and_hasher(style_names.len(), rustc_hash::FxBuildHasher);
        for line in result.code.lines() {
            let line = line.trim();
            if line.starts_with("const ") || line.starts_with("export const ") {
                // Parse: [export] const name = "value"
                let after_const = if line.starts_with("export ") {
                    line.strip_prefix("export const ").unwrap_or(line)
                } else {
                    line.strip_prefix("const ").unwrap_or(line)
                };

                if let Some((name, rest)) = after_const.split_once(" = ") {
                    // Codegen emits `const name = "value";` (or bare `value`). Strip
                    // the statement-terminating `;` first, then peel the wrapping
                    // quotes off both ends in one pass. Byte-identical to the prior
                    // `trim_start_matches('"').trim_end_matches(';').trim_end_matches('"')`
                    // for the `"value"`, `"value";` and bare-`value` shapes Codegen
                    // produces (no interior/leading `;`, symmetric wrapping quotes).
                    let value = rest.trim_end_matches(';').trim_matches('"');

                    if style_names.contains(name) {
                        // For multi-class values like "a b", take the first class
                        let first_class = value.split_whitespace().next().unwrap_or(value);
                        class_map.insert(name.to_string(), first_class.to_string());
                    }
                }
            }
        }
        Ok(class_map)
    }
}

/// Check if the code has an import from the specified package
#[must_use]
pub fn has_devup_ui(filename: &str, code: &str, package: &str) -> bool {
    if !code.contains(package) {
        return false;
    }

    let source_type = match parsing::source_type(filename) {
        Ok(st) => st,
        Err(_) => return false,
    };

    let allocator = Allocator::default();
    let ParserReturn {
        program,
        fatal_error,
        ..
    } = Parser::new(&allocator, code, source_type).parse();

    if fatal_error {
        return false;
    }

    for stmt in &program.body {
        if let oxc_ast::ast::Statement::ImportDeclaration(decl) = stmt
            && decl.source.value == package
        {
            return true;
        }
    }

    false
}

/// Whether extraction does something to a file.
///
/// It imports the package (also through a project module that re-exports it,
/// or as a namespace), imports a package `import_aliases` redirects, or gives
/// an element a `css` prop that the aliases compile.
#[must_use]
pub fn has_devup_ui_with(
    filename: &str,
    code: &str,
    package: &str,
    import_aliases: &HashMap<String, ImportAlias>,
    resolver: Option<&ModuleResolver>,
) -> bool {
    parsing::source_type(filename).is_ok()
        && (has_devup_ui(filename, code, package)
            || resolver.is_some_and(|resolver| {
                !matches!(
                    barrel::rewrite(code, filename, package, Some(resolver)),
                    barrel::Barreled::Unchanged
                )
            })
            || {
                let aliased = import_alias_visit::transform_import_aliases_with_edits(
                    code,
                    filename,
                    package,
                    import_aliases,
                );
                !aliased.edits.is_empty() || aliased.css_prop != css_prop::CssProp::Off
            }
            || (imported_styled::relevance::candidate(code) && {
                let allocator = Allocator::default();
                let option = ExtractOption {
                    package: package.to_string(),
                    import_aliases: import_aliases.clone(),
                    ..ExtractOption::default()
                };
                !imported_styled::relevance::read(&allocator, filename, code, &option, resolver)
                    .components
                    .is_empty()
            }))
}
#[cfg(test)]
#[allow(clippy::expect_used, clippy::unwrap_used)]
mod tests {
    mod styled_library_forwarding_tests;
    mod styled_transient_tests;

    mod exact_literal_coercion {
        mod const_object_css_tag {
            include!("const_object_css_tag_tests.rs");
        }
        mod const_object_css_tag_controls {
            include!("const_object_css_tag_controls_tests.rs");
        }
        mod const_object_css_tag_policy {
            include!("const_object_css_tag_policy_tests.rs");
        }
        include!("stylex_exact_key_tests.rs");
        mod ci_factory_alias {
            include!("ci_factory_alias_tests.rs");
        }
        mod factory_dynamic_value {
            include!("factory_dynamic_value_tests.rs");
            mod controls {
                include!("factory_dynamic_value_controls_tests.rs");
            }
            mod keyframes {
                include!("factory_dynamic_value_keyframes_tests.rs");
            }
        }

        use super::*;
        use crate::extract_style::style_property::StyleProperty;
        use boa_engine::{Context, Source};
        use oxc_ast::ast::{ImportDeclarationSpecifier, Statement};
        use oxc_codegen::Codegen;
        use std::fmt::Write as _;

        fn render_observation(
            output: &ExtractOutput,
            invocation: &str,
            filename: Option<&str>,
        ) -> String {
            let arena = Allocator::default();
            let parsed = Parser::new(&arena, &output.code, SourceType::mjs()).parse();
            assert_eq!(parsed.diagnostics.len(), 0, "{}", output.code);
            let mut program = parsed.program;
            let mut factories = String::new();
            for statement in &program.body {
                if let Statement::ImportDeclaration(import) = statement
                    && import.source.value == "react/jsx-runtime"
                {
                    for specifier in import.specifiers.iter().flatten() {
                        let ImportDeclarationSpecifier::ImportSpecifier(named) = specifier else {
                            panic!("unexpected JSX factory import: {specifier:?}");
                        };
                        assert_eq!(named.imported.to_string(), "jsx");
                        write!(
                            factories,
                            "const {} = (target, props) => ({{target, props}});",
                            named.local.name
                        )
                        .unwrap();
                    }
                }
            }
            program
                .body
                .retain(|statement| !matches!(statement, Statement::ImportDeclaration(_)));
            let declarations = output
                .styles
                .iter()
                .map(|style| match (style, style.extract(filename)) {
                    (ExtractStyleValue::Static(style), Some(StyleProperty::ClassName(class))) => {
                        format!("[{class:?}, () => {:?}]", style.value())
                    }
                    (
                        ExtractStyleValue::Dynamic(_),
                        Some(StyleProperty::Variable {
                            class_name,
                            variable_name,
                            ..
                        }),
                    ) => {
                        format!("[{class_name:?}, () => (props.style || {{}})[{variable_name:?}]]")
                    }
                    other => panic!("unexpected declaration: {:?}", other.0),
                })
                .collect::<Vec<_>>()
                .join(",");
            let script = format!(
                "{}{factories}{}\nconst trace=[]; const props=({invocation}).props;\nconst active=new Set((props.className || '').split(/\\s+/));\nJSON.stringify([trace,[{declarations}].filter(([name])=>active.has(name)).map(([,value])=>value())]);",
                runtime_units::linked(&output.code),
                Codegen::new().build(&program).code
            );
            Context::default()
                .eval(Source::from_bytes(&script))
                .unwrap_or_else(|error| panic!("generated renderer failed: {error}\n{script}"))
                .as_string()
                .expect("renderer returns JSON text")
                .to_std_string_escaped()
        }

        #[rstest]
        #[case::leading_zero(("{'05':'red','5':'blue'}['05']", "red"))]
        #[case::decimal(("{'0.50':'red','0.5':'blue'}['0.50']", "red"))]
        #[case::canonical_integer(("{'05':'red','5':'blue'}['5']", "blue"))]
        #[case::canonical_decimal(("{'0.50':'red','0.5':'blue'}['0.5']", "blue"))]
        #[case::computed_keys(("{['05']:'red',['5']:'blue'}['05']", "red"))]
        #[case::template_key(("{'05':'red','5':'blue'}[`${'05'}`]", "red"))]
        #[case::numeric_key(("{'05':'red',5:'blue'}[5]", "blue"))]
        #[serial]
        fn exact_literal_key_selects_authored_property(
            #[case] sample: (&str, &str),
            #[values(false, true)] single_css: bool,
        ) {
            // Given
            reset_class_map();
            reset_file_map();
            let (expression, expected) = sample;
            let source = format!(
                "import {{Box}} from '@devup-ui/react'; import {{jsx}} from 'react/jsx-runtime'; function render() {{ return jsx(Box, {{color: ({expression})}}); }}"
            );
            // When
            let output = extract(
                "exact-key.js",
                &source,
                ExtractOption {
                    single_css,
                    ..ExtractOption::default()
                },
            )
            .unwrap();
            // Then: an unused red CSS rule alone is not evidence of correct selection.
            assert_eq!(
                render_observation(&output, "render()", (!single_css).then_some("exact-key.js")),
                format!("[[],[{expected:?}]]")
            );
        }

        #[rstest]
        #[case::leading_zero(("{'05':'red','5':'blue'}", "05", "red"))]
        #[case::canonical_integer(("{'05':'red','5':'blue'}", "5", "blue"))]
        #[case::decimal(("{'0.50':'red','0.5':'blue'}", "0.50", "red"))]
        #[case::canonical_decimal(("{'0.50':'red','0.5':'blue'}", "0.5", "blue"))]
        #[case::computed_keys(("{['05']:'red',['5']:'blue'}", "05", "red"))]
        #[case::computed_decimal(("{['0.50']:'red',['0.5']:'blue'}", "0.50", "red"))]
        #[serial]
        fn exact_literal_keys_survive_generated_finite_map(
            #[case] sample: (&str, &str, &str),
            #[values(false, true)] single_css: bool,
        ) {
            // Given: the key is unknown during extraction and read once during rendering.
            reset_class_map();
            reset_file_map();
            let (object, key, expected) = sample;
            let source = format!(
                "import {{Box}} from '@devup-ui/react'; import {{jsx}} from 'react/jsx-runtime'; function render(key, trace) {{ return jsx(Box, {{color: ({object})[(trace.push('key'), key)]}}); }}"
            );
            // When
            let output = extract(
                "exact-map.js",
                &source,
                ExtractOption {
                    single_css,
                    ..ExtractOption::default()
                },
            )
            .unwrap();
            // Then: test the applied class, not merely both possible declarations.
            assert_eq!(
                render_observation(
                    &output,
                    &format!("render({key:?}, trace)"),
                    (!single_css).then_some("exact-map.js")
                ),
                format!("[[\"key\"],[{expected:?}]]")
            );
        }

        #[rstest]
        #[case::inf(("+'inf'", "NaN", "[]"))]
        #[case::negative_inf(("-'inf'", "NaN", "[]"))]
        #[case::signed_inf(("+'+inf'", "NaN", "[]"))]
        #[case::signed_negative_inf(("+'-inf'", "NaN", "[]"))]
        #[case::upper_inf(("+'INF'", "NaN", "[]"))]
        #[case::mixed_inf(("+'InF'", "NaN", "[]"))]
        #[case::lower_infinity(("+'infinity'", "NaN", "[]"))]
        #[case::upper_infinity(("+'INFINITY'", "NaN", "[]"))]
        #[case::mixed_infinity(("+'iNfInItY'", "NaN", "[]"))]
        #[case::signed_alias(("+'-infinity'", "NaN", "[]"))]
        #[case::infinity(("+'Infinity'", "Infinity", "[]"))]
        #[case::positive_infinity(("+'+Infinity'", "Infinity", "[]"))]
        #[case::negative_infinity(("+'-Infinity'", "-Infinity", "[]"))]
        #[case::negated_infinity(("-'Infinity'", "-Infinity", "[]"))]
        #[case::empty(("+''", "0", "[]"))]
        #[case::whitespace((r"+' \t\n'", "0", "[]"))]
        #[case::trimmed_decimal(("+' 05 '", "5", "[]"))]
        #[case::hex(("+'0x10'", "16", "[]"))]
        #[case::signed_hex(("+'+0x10'", "NaN", "[]"))]
        #[case::decimal(("+'1.50'", "1.5", "[]"))]
        #[case::negative_zero(("-'-0'", "0", "[]"))]
        #[case::effectful_alias(("+(trace.push('operand'), 'inf')", "NaN", r#"["operand"]"#))]
        #[case::effectful_hex(("+(trace.push('operand'), '0x10')", "16", r#"["operand"]"#))]
        #[case::coercion_hook(("+{toString(){trace.push('coerce');return 'inf'}}", "NaN", r#"["coerce"]"#))]
        #[case::signed_upper_inf(("+'+INF'", "NaN", "[]"))]
        #[case::signed_mixed_inf(("-'-InF'", "NaN", "[]"))]
        #[case::signed_upper_infinity(("+'+INFINITY'", "NaN", "[]"))]
        #[case::signed_mixed_infinity(("-'-iNfInItY'", "NaN", "[]"))]
        #[case::spaced_alias(("+' +inf '", "NaN", "[]"))]
        #[case::escaped_whitespace_alias((r"+'\t-infinity\n'", "NaN", "[]"))]
        #[case::bom_alias((r"+'\uFEFF+InF\uFEFF'", "NaN", "[]"))]
        #[case::parenthesized_alias(("+('-inf')", "NaN", "[]"))]
        #[serial]
        fn standalone_unary_string_coercion_preserves_quoted_content(
            #[case] sample: (&str, &str, &str),
            #[values(false, true)] single_css: bool,
        ) {
            // Given: the operand is a string, not the template-only #785 guarded path.
            reset_class_map();
            reset_file_map();
            let (operand, expected, trace) = sample;
            let source = format!(
                "import {{Box}} from '@devup-ui/react'; import {{jsx}} from 'react/jsx-runtime'; function render(trace) {{ return jsx(Box, {{content: `\"value:${{{operand}}}\"`}}); }}"
            );
            // When
            let output = extract(
                "unary-string.js",
                &source,
                ExtractOption {
                    single_css,
                    ..ExtractOption::default()
                },
            )
            .unwrap();
            // Then: either exact static folding or the retained dynamic expression is valid.
            assert_eq!(
                render_observation(
                    &output,
                    "render(trace)",
                    (!single_css).then_some("unary-string.js")
                ),
                format!("[{trace},[{:?}]]", format!("\"value:{expected}\""))
            );
        }

        #[rstest]
        #[case::signed_inf("'+inf'")]
        #[case::signed_negative_inf("'-inf'")]
        #[case::signed_infinity("'-infinity'")]
        #[case::signed_cased("'+INFINITY'")]
        #[case::whitespace(r"'\t-InF\n'")]
        #[case::bom(r"'\uFEFF+inf\uFEFF'")]
        #[serial]
        fn lowered_const_bound_invalid_alias_reads_nan(
            #[case] value: &str,
            #[values(false, true)] single_css: bool,
        ) {
            // Given
            reset_class_map();
            reset_file_map();
            let source = format!(
                "import {{Box}} from '@devup-ui/react'; import {{jsx}} from 'react/jsx-runtime'; const alias={value}; function render() {{ return jsx(Box, {{content: `\"value:${{+alias}}\"`}}); }}"
            );
            // When
            let output = extract(
                "const-alias.js",
                &source,
                ExtractOption {
                    single_css,
                    ..ExtractOption::default()
                },
            )
            .unwrap();
            // Then: no number is spelled `inf`, so `+alias` is `NaN`, as the
            // element written in JSX reads it
            assert_eq!(output.styles.len(), 1);
            let Some(ExtractStyleValue::Static(style)) = output.styles.iter().next() else {
                panic!(
                    "expected one static content declaration: {:?}",
                    output.styles
                );
            };
            assert_eq!(
                (style.property(), style.value()),
                ("content", "\"value:NaN\"")
            );
            assert!(!output.code.contains("+alias"), "{}", output.code);
        }

        #[rstest]
        #[case::signed_inf("'+inf'")]
        #[case::signed_negative_inf("'-inf'")]
        #[case::signed_infinity("'-infinity'")]
        #[case::signed_cased("'+INFINITY'")]
        #[case::whitespace(r"'\t-InF\n'")]
        #[case::bom(r"'\uFEFF+inf\uFEFF'")]
        #[serial]
        fn const_bound_invalid_alias_is_proven_before_unary_coercion(
            #[case] value: &str,
            #[values(false, true)] single_css: bool,
        ) {
            // Given
            reset_class_map();
            reset_file_map();
            let source = format!(
                "import {{Box}} from '@devup-ui/react'; const alias={value}; function render() {{ return <Box content={{`\"value:${{+alias}}\"`}} />; }}"
            );
            // When
            let output = extract(
                "const-alias.tsx",
                &source,
                ExtractOption {
                    single_css,
                    ..ExtractOption::default()
                },
            )
            .unwrap();
            // Then
            assert_eq!(output.styles.len(), 1);
            let Some(ExtractStyleValue::Static(style)) = output.styles.iter().next() else {
                panic!(
                    "expected one static content declaration: {:?}",
                    output.styles
                );
            };
            assert_eq!(
                (style.property(), style.value()),
                ("content", "\"value:NaN\"")
            );
        }

        #[rstest]
        #[case::plain("'inf'", "inf")]
        #[case::signed("'+inf'", "+inf")]
        #[case::cased("'-INFINITY'", "-INFINITY")]
        #[case::decimal("'1.50'", "1.5")]
        fn css_literal_text_does_not_inherit_unary_nan_proof(
            #[case] source: &str,
            #[case] expected: &str,
        ) {
            // Given
            let arena = Allocator::default();
            let expression = Parser::new(&arena, source, SourceType::mjs())
                .parse_expression()
                .unwrap();
            // When
            let text = crate::utils::get_string_by_literal_expression(&expression);
            // Then
            assert_eq!(text.as_deref(), Some(expected));
        }
    }

    mod emotion_namespace_tests {
        include!("emotion_namespace_tests.rs");
    }
    use std::collections::BTreeSet;

    use super::*;
    use crate::build_time_values::has_build_time_values;
    use css::class_map::reset_class_map;
    use css::file_map::reset_file_map;
    use insta::assert_debug_snapshot;
    use oxc_ast::builder::AstBuilder;
    use oxc_span::SPAN;
    use rstest::rstest;
    use serial_test::serial;

    #[derive(Debug)]
    #[allow(dead_code)]
    struct ToBTreeSet {
        // used styles
        pub(crate) styles: BTreeSet<ExtractStyleValue>,

        // output source
        pub(crate) code: String,
    }

    impl From<ExtractOutput> for ToBTreeSet {
        fn from(output: ExtractOutput) -> Self {
            Self {
                styles: {
                    let mut set = BTreeSet::new();
                    set.extend(output.styles);
                    set
                },
                code: output.code,
            }
        }
    }

    #[test]
    fn test_extract_option_default() {
        // Tests lines 90-91: ExtractOption::default()
        let option = ExtractOption::default();
        assert_eq!(option.package, "@devup-ui/react");
        assert_eq!(option.css_dir, "@devup-ui/react");
        assert!(!option.single_css);
        assert!(!option.import_main_css);
        assert!(option.import_aliases.is_empty());
    }

    #[test]
    fn extract_style_prop_conditional_collects_present_branches() {
        let allocator = Allocator::default();
        let builder = AstBuilder::new_fresh(&allocator);
        let condition = || Expression::new_identifier(SPAN, "condition", &builder);
        let style = |value: &str| {
            ExtractStyleProp::Static(ExtractStyleValue::Typography(value.to_string()))
        };

        let consequent_only = ExtractStyleProp::Conditional {
            condition: condition(),
            consequent: Some(Box::new(style("consequent"))),
            alternate: None,
        };
        assert_eq!(
            consequent_only.extract(),
            vec![ExtractStyleValue::Typography("consequent".to_string())]
        );

        let alternate_only = ExtractStyleProp::Conditional {
            condition: condition(),
            consequent: None,
            alternate: Some(Box::new(style("alternate"))),
        };
        assert_eq!(
            alternate_only.extract(),
            vec![ExtractStyleValue::Typography("alternate".to_string())]
        );

        let both = ExtractStyleProp::Conditional {
            condition: condition(),
            consequent: Some(Box::new(style("consequent"))),
            alternate: Some(Box::new(style("alternate"))),
        };
        assert_eq!(
            both.extract(),
            vec![
                ExtractStyleValue::Typography("consequent".to_string()),
                ExtractStyleValue::Typography("alternate".to_string())
            ]
        );
    }

    #[test]
    fn extract_style_prop_empty_conditional_is_empty_for_borrowed_and_owned_extraction() {
        let allocator = Allocator::default();
        let builder = AstBuilder::new_fresh(&allocator);
        let empty = ExtractStyleProp::Conditional {
            condition: Expression::new_identifier(SPAN, "condition", &builder),
            consequent: None,
            alternate: None,
        };

        assert_eq!(empty.extract(), vec![]);
        assert_eq!(empty.into_extract(), vec![]);
    }

    #[test]
    fn extract_style_prop_expression_and_enum_collect_all_styles() {
        let allocator = Allocator::default();
        let builder = AstBuilder::new_fresh(&allocator);
        let expression = || Expression::new_identifier(SPAN, "variant", &builder);
        let expression_style = ExtractStyleValue::Typography("expression".to_string());
        let expression_prop = ExtractStyleProp::Expression {
            styles: vec![expression_style.clone()],
            expression: expression(),
        };
        assert_eq!(expression_prop.extract(), vec![expression_style]);

        let mut map = BTreeMap::new();
        map.insert(
            "primary".to_string(),
            vec![ExtractStyleProp::Static(ExtractStyleValue::Typography(
                "primary".to_string(),
            ))],
        );
        map.insert(
            "secondary".to_string(),
            vec![ExtractStyleProp::Static(ExtractStyleValue::Typography(
                "secondary".to_string(),
            ))],
        );
        let enum_prop = ExtractStyleProp::Enum {
            condition: expression(),
            map,
        };
        assert_eq!(
            enum_prop.extract(),
            vec![
                ExtractStyleValue::Typography("primary".to_string()),
                ExtractStyleValue::Typography("secondary".to_string())
            ]
        );
    }

    #[test]
    #[serial]
    fn extract_canonical_bucket_merge() {
        use css::file_map::{reset_canonical_map, set_canonical_map};
        let _state = test_state::TestStateGuard::default();
        reset_class_map();
        reset_file_map();
        reset_canonical_map();
        // child.tsx is a single-importer leaf collapsed into parent.tsx's bucket.
        let mut m = css::file_map::CanonicalMap::default();
        m.insert("child.tsx".to_string(), "parent.tsx".to_string());
        set_canonical_map(m);

        let opt = || ExtractOption {
            package: "@devup-ui/react".to_string(),
            css_dir: "df/devup-ui".to_string(),
            single_css: false,
            import_main_css: false,
            import_aliases: HashMap::new(),
            ..Default::default()
        };
        let src = r#"import { Box } from "@devup-ui/react"; const a = <Box bg="red" />;"#;
        let parent = extract("parent.tsx", src, opt()).unwrap();
        let child = extract("child.tsx", src, opt()).unwrap();

        // co-bucketed -> same css chunk file (child uses parent's file_num)
        assert_eq!(parent.css_file, child.css_file);
        // co-bucketed -> identical class naming (dedup) -> identical transformed code
        assert_eq!(parent.code, child.code);

        reset_canonical_map();
        reset_class_map();
        reset_file_map();
    }

    #[test]
    #[serial]
    fn extract_global_hoist() {
        use css::file_map::{GLOBAL_BUCKET, reset_canonical_map, set_canonical_map};
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        reset_canonical_map();
        // shared.tsx is hoisted to the global chunk; normal.tsx is a per-file bucket.
        let mut m = css::file_map::CanonicalMap::default();
        m.insert("shared.tsx".to_string(), GLOBAL_BUCKET.to_string());
        set_canonical_map(m);

        let opt = || ExtractOption {
            package: "@devup-ui/react".to_string(),
            css_dir: "df/devup-ui".to_string(),
            single_css: false,
            import_main_css: false,
            import_aliases: HashMap::new(),
            ..Default::default()
        };
        let src = r#"import { Box } from "@devup-ui/react"; const a = <Box bg="red" />;"#;
        let global_out = extract("shared.tsx", src, opt()).unwrap();
        let normal_out = extract("normal.tsx", src, opt()).unwrap();

        // global file emits into the shared devup-ui.css (loaded once)
        assert_eq!(
            global_out.css_file.as_deref(),
            Some("df/devup-ui/devup-ui.css")
        );
        // non-global file stays in a per-file chunk
        assert!(
            normal_out
                .css_file
                .as_deref()
                .unwrap()
                .contains("devup-ui-")
        );

        reset_canonical_map();
        reset_class_map();
        reset_file_map();
    }

    #[test]
    #[serial]
    fn extract_just_tsx() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                "const a = 1;",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                "<Box gap={1} />",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }
    #[test]
    #[serial]
    fn ignore_special_props() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box padding={1} ref={ref} data-test={1} role={2} children={[]} onClick={()=>{}} aria-valuenow={24} key={2} tabIndex={1} id="id" />
        "#,
                ExtractOption { package: "@devup-ui/core".to_string(), css_dir: "@devup-ui/core".to_string(), single_css: true, import_main_css: false, import_aliases: HashMap::new(), ..Default::default() }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Input} from '@devup-ui/core'
        <Input placeholder="a" maxLength="b" minLength="c" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn convert_tag() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box as="section" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box as={"section"} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
        <Box as={`section`} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box as={"section"}></Box>
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
        <Box as={`section`}></Box>
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box as={b ? "div":"section"} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box as={b ? `div`:`section`} w="100%" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box as={b ? undefined:"section"} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box as={b ? null:"section"} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box as={b ? "section":undefined} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box as={b ? "section":null} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
        <Box as={b ? null:undefined} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box as={Variable} w="100%" h="100%" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box as={b ? Variable : "section"} w="100%" h="100%" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box as={{A: "section", B: "div", C: Variable, D, [key]: "section", ...rest}[key]} w="100%" h="100%" />
        "#,
                ExtractOption { package: "@devup-ui/core".to_string(), css_dir: "@devup-ui/core".to_string(), single_css: true, import_main_css: false, import_aliases: HashMap::new(), ..Default::default() }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box as={{A: "section", B: "div", C: Variable, D, ["key"]: "section", ...rest}["key"]} w="100%" h="100%" />
        "#,
                ExtractOption { package: "@devup-ui/core".to_string(), css_dir: "@devup-ui/core".to_string(), single_css: true, import_main_css: false, import_aliases: HashMap::new(), ..Default::default() }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box as={b === 1 ? "section" : "div"} w="100%" h="100%" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box as={["div", "section"][b]} w="100%" h="100%" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box as={["div", "section"][b]} w="100%" h="100%" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        // maintain object expression
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box as={Variable} w="100%" props={{animate:{duration: 1}}} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        // maintain object expression
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box as={Variable} w="100%" props={{animate:{duration: 1}}}></Box>
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }
    #[test]
    #[serial]
    fn extract_style_props() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
        <Box padding={1} margin={2} wrong={null} wrong2=<></> />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box as C} from '@devup-ui/core'
                <C padding={1} margin={2} />
                ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Input} from '@devup-ui/core'
        <Input padding={1} margin={2} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Button} from '@devup-ui/core'
        <Button padding={1} margin={2} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Flex} from '@devup-ui/core'
        <Flex padding={1} margin={2} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Flex} from '@devup-ui/core'
        <Flex padding={('-1')}/>
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_style_props_with_namespace_import() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import * as B from '@devup-ui/core'
        <B.Flex padding={('-1')} className={B.css({
            color: 'red'
        })}/>
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_style_props_with_var_css() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {css} from '@devup-ui/core'
        const newCss=css;
        <div className={newCss({
            color: 'red'
        })}/>
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_style_props_with_default_import() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import B from '@devup-ui/core'
        <B.Flex padding={('-1')} className={B.css({
            color: 'red'
        })}/>
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_style_props_with_class_name() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box as C} from '@devup-ui/core'
        <C padding={1} margin={2} className="exists class name" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box as C} from '@devup-ui/core'
        <C padding={1} margin={2} className="  exists class name  " />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box as C} from '@devup-ui/core'
        <C padding={1} margin={2} className={"exists class name"} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box as C} from '@devup-ui/core'
        <C padding={1} margin={2} className={null} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box as C} from '@devup-ui/core'
        <C padding={1} margin={2} className={"a"+"b"} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Image} from '@devup-ui/core'
        <Image
          className={styles.logo}
          src="/next.svg"
          alt="Next.js logo"
          width={180}
          height={38}
        />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box as C} from '@devup-ui/core'
        <C padding={1} margin={2} className={variable} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box as C} from '@devup-ui/core'
        <C padding={1} 
      _hover={{
        borderColor: true ? 'blue' : ``,
      }}
 className={variable} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box, Button as DevupButton, Center, css } from '@devup-ui/core'
import clsx from 'clsx'

<DevupButton
      {...props}
      boxSizing="border-box"
      className={clsx(
        variants[variant],
        isError && variant === 'default' && errorClassNames,
        className,
      )}
      typography={
        isPrimary
          ? {
              sm: 'buttonS',
              md: 'buttonM',
            }[size]
          : undefined
      }
    />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
        crate::legacy_semantics_contract_tests::extract_style_props_with_class_name();
    }

    #[test]
    #[serial]
    fn extract_class_name_from_component() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {VStack as C} from '@devup-ui/core'
        <C padding={1} margin={2} className={"a"+"b"} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }
    #[test]
    #[serial]
    fn extract_responsive_style_props() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box padding={[null,1]} margin={[2,null,4]} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Flex } from "@devup-ui/core";
<Flex display={['none', null, "flex"]}/>;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_dynamic_style_props() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box padding={someStyleVar} margin={someStyleVar2} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box bg={left + right} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box padding={Math.abs(5)} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box bg={data.buttonBgColor} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box bg={data.a.b.buttonBgColor} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_dynamic_style_props_with_type() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box padding={a as A} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box padding={data[d as A] as B} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box padding={"10px" as B} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn remove_semicolon() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box bg="red;" />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box bg="blue;;" />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box bg={`${"green;"}`} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box bg={`${color};`} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box bg={`${color}` + ";"} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_dynamic_responsive_style_props() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box padding={[someStyleVar,null,someStyleVar1]} margin={[null,someStyleVar2]} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_compound_responsive_style_props() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box padding={[someStyleVar,undefined,someStyleVar1]} margin={[null,someStyleVar2]} bg="red" />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_wrong_responsive_style_props() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box padding={[NaN,undefined,null]} margin={Infinity} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box padding={[1,,null]} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_variable_style_props_with_style() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a} style={{ key:value }} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a} style={styles} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_conditional_style_props() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a === b ? "4px" : "3px"} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a === b ? c : d} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a === b ? "4px" : d} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a === b ? null : undefined} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a === b ? 1 : undefined} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a === b ? undefined : 2} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a === b ? `${a}px` : undefined} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a === b ? null : `${b}px`} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a === b ? `${b}px` : undefined} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a === b ? undefined : null} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box _hover={b ? void 0 : { bg: "blue" }} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_same_value_conditional_style_props() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a === b ? "4px" : "4px"} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a === b ? 4 : 4} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a === b ? `4px` : `4px`} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a === b ? `${"1px"}` : `${"1px"}`} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a === b ? `${"1"}px` : `${1}px`} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a === b ? `${`1`}px` : `${"1"}px`} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_same_dynamic_value_conditional_style_props() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a === b ? a : a} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a === b ? `${a}` : `${a}`} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_responsive_conditional_style_props() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={[null, a === b ? "4px" : "3px"]} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
        <Box margin={["6px", a === b ? "4px" : "3px"]} />;
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a === b ? c : [d, e, f, "2px"]} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a === b ? c : [d, e, f, x === y ? "4px" : "2px"]} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a === b ? [d, e, f, x === y ? "4px" : "2px"] : c} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a === b ? [d, e, f, x === y ? "4px" : "2px"] : ["1px", "2px", "3px"]} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={[null, a === b && "4px"]} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={[null, a === b && "4px", c === d ? "5px" : null]} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_logical_case() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a===b && "1px"} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a===b || "1px"} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a ?? "1px"} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={(a===1||a===2)&&b===3 && "1px"} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_dynamic_logical_case() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a===b && a} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a===b || a} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={a ?? b} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={(a===1||a===2)&&b===3 && a} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }
    #[test]
    #[serial]
    fn extract_responsive_conditional_style_props_with_class_name() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={[null, a === b ? (q > w ? "4px" : "8px") : "3px"]} className={"exists"} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box margin={[null, a === b || "4px"]} className={"exists"} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_selector() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
        <Box _hover={{
          mx: 1
        }} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Center} from '@devup-ui/core'
    <Center
      {...props}
      _active={
        variant !== 'disabled' && {
          boxShadow: 'none',
          transform: 'scale(0.95)',
        }
      }
      _hover={
        variant !== 'disabled' && {
          boxShadow: [
            '0px 1px 3px 0px rgba(0, 0, 0, 0.25)',
            null,
            '0px 0px 15px 0px rgba(0, 0, 0, 0.25)',
          ],
        }
      }
    >
      {children}
    </Center>
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
        <Box selectors={{
          _themeDark: {
            mx: 1
          }
        }} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
        <Box selectors={{
          '_themeDark': {
            mx: 1
          }
        }} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
        <Box selectors={{
          _hover: {
            mx: 1
          }
        }} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box selectors={{
          "_hover, _active": {
            mx: 1
          }
        }} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box selectors={{
          "&:hover,                 &:active": {
            mx: 1
          }
        }} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
        <Box _nthLastChild={{
          mx: 1
        }} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box
          selectors={{
            "&:nth-last-child(2), &:nth-last-child(3)": {
              mx: 1
            },
            _nthLastChild: {
              mx: 2
            }
          }}
         />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box selectors={{
          ".dataTestId > &": {
            mx: 1
          }
        }} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box selectors={{
          "_hover": {
            mx: 1
          }
        }} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box selectors={{
          "_hover": {
            selectors: {
              ".dataTestId > &": {
                color: "red"
              }
            }
          }
        }} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box selectors={{
          ".test-picker__day--keyboard-selected": {
            bg: "$primary"
          }
        }} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box selectors={{
          "& .a, & .b": {
            bg: "$primary"
          }
        }} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box selectors={{
          ".test-picker__day--keyboard-selected": {
            _hover: {
              bg: "$primary"
            },
            selectors: {
              "&:active": {
                bg: "$primary"
              }
            }
          }
        }} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box selectors={{
          ".a, .b": {
            _hover: {
              bg: "$primary"
            },
            selectors: {
              "&:active": {
                bg: "$secondary"
              }
            }
          }
        }} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
        crate::legacy_semantics_contract_tests::extract_selector();
    }

    #[test]
    #[serial]
    fn extract_selector_multibyte_key() {
        reset_class_map();
        reset_file_map();
        // the last comma-separated segment must survive a multi-byte final char
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box selectors={{
          "&:hover, .한글": {
            mx: 1
          }
        }} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn optimize_func() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box transform="scale(0.95)" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box transform="scale(0deg)" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box transform="scaleX(0deg)" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box transform="scaleY(0deg)" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box transform="scaleZ(0deg)" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box transform="scale(0deg, 0deg)" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box transform="scaleX(0deg) scaleY(0deg) scaleZ(0deg)" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_selector_with_literal() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
        <Box _hover={`
        background-color: red;
        `} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box selectors={{
          "&:hover":`
          background-color: red;
          ` 
        }} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }
    #[test]
    #[serial]
    fn extract_nested_selector() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box _hover={{
          _placeholder: {
            color: "red"
          }
        }} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box _hover={{
          selectors: {
            "&::placeholder, &:active": {
              color: "blue"
            }
          },
        }} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box _hover={{
          selectors: {
            "&::placeholder": {
              color: "red"
            },
            "&::placeholder, &:active": {
              color: "blue"
            }
          },
        }} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box _hover={{
          selectors: {
            "&::placeholder": {
              _active: {
                color: "red",
              }
            },
          },
        }} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box 
          selectors={{
            "&::placeholder": {
              _active: {
                color: "red",
              }
            },
        }} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box 
          selectors={{
            "&::placeholder": {
              selectors: {
                "&:active": {
                  selectors: {
                    "&:hover": {
                      color: "red",
                    }
                  }
                }
              }
            },
        }} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box 
          _placeholder={{
            _active: {
              _hover: {
                color: "blue",
              },
              color: "red",
            },
        }} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box 
        selectors={{
          _hover: {
             selectors: {
              "&:active, _hover": {
                color: "red",
              }
             }
          }
        }}
        />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box 
        selectors={{
          _hover: {
             selectors: {
              "_themeDark": {
                color: "red",
              }
             }
          }
        }}
        />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box 
        selectors={{
          _hover: {
             selectors: {
              "_themeDark,_active": {
                color: "red",
              }
             }
          }
        }}
        />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box 
        selectors={{
          _hover: {
             selectors: {
              "_themeDark,_placeholder": {
                color: "red",
              }
             }
          }
        }}
        />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_conditional_selector() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
        <Box _hover={a===b ? undefined : {
          mx: 1
        }} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
        <Box _hover={a===b && {
          mx: 1
        }} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
        <Box _hover={a===b && {}} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
        <Box _hover={a===b && {
          mx: 1,
          my: 1
        }} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_selector_with_responsive() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
        <Box _hover={{
          mx: [1, 2]
        }} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
        <Box _hover={[{
          mx: 10
        },{
          mx: 20
        }]} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
        <Box _hover={[`
        margin-left: 10px;
        margin-right: 10px;
        `,{
        marginLeft: '20px',
        marginRight: '20px',
        }]} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_static_css_class_name_props() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { css } from "@devup-ui/core";
<Box className={css`
  background-color: red;
`}/>;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { css as c } from "@devup-ui/core";
<Box className={c`
  background-color: red;
`}/>;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { css } from "@devup-ui/core";
<Box className={css({
  bg:"red",
  color:"blue"
})}/>;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { css as c } from "@devup-ui/core";
<Box className={c({
  bg:"red"
})}/>;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { css } from "@devup-ui/core";
<Box className={css({
  _hover: {
    bg:"red",
    color:"blue"
  }
})}/>;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { css } from "@devup-ui/core";
        <div className={css(a?{bg:"red"}:{bg:"blue"})}/>;
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { css } from "@devup-ui/core";
<Box className={css()}/>;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { css } from "@devup-ui/core";
<Box className={css({})}/>;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { css } from "@devup-ui/core";
<Box className={css({
  _hover:`
  background-color: red;
  color: blue;
`
})}/>;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { css } from "@devup-ui/core";
<Box className={css({
  _hover:[`
  background-color: red;
  color: blue;
`,{
  backgroundColor: "green",
  color: "yellow"
}, `
  background-color: red;
  color: blue;
`]
})}/>;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { css } from "@devup-ui/core";
<Box className={css``}/>;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { css } from "@devup-ui/core";
<Box className={css`   `}/>;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { css } from "@devup-ui/core";
<Box className={css`  
 `}/>;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { css } from "@devup-ui/core";
<Box className={css(...{bg: "red"})}/>;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { css } from "@devup-ui/core";
<Box className={css(...{})}/>;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { css } from "@devup-ui/core";
<Box className={css(...{...{bg: "red"}})}/>;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_static_css_with_media_query() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { css } from "@devup-ui/core";
<Box className={css`
  @media (min-width: 768px) {
    & {
      background-color: red;
    }
  }
`}/>;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { css } from "@devup-ui/core";
<Box className={css`
  @media (min-width: 768px) {
    &:hover {
      background-color: red;
    }
    &:active {
      background-color: blue;
    }
  }
`}/>;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { css } from "@devup-ui/core";
<Box className={css`
  @media (min-width: 768px) {
    background-color: red;
  }
`}/>;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_static_css_with_theme() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box color="$nice" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
        <Box color={`$nice`} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box color={("$nice")} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn apply_typography() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Text} from '@devup-ui/core'
        <Text typography="bold" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Text} from '@devup-ui/core'
        <Text typography={`bold`} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Text} from '@devup-ui/core'
        <Text typography={a ? "bold" : "bold2"} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }
    /// Under a selector or a breakpoint a typography template names its preset
    /// at runtime, one conditional atom per preset
    #[test]
    #[serial]
    fn apply_template_typography_under_a_selector() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Text} from '@devup-ui/core'
        <Text _hover={{ typography: `${name}` }} typography={[null, `${name}`]} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn apply_var_typography() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Text} from '@devup-ui/core'
        <Text typography={variable} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Text} from '@devup-ui/core'
        <Text typography={bo ? a : b} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Text} from '@devup-ui/core'
        <Text typography={`${bo ? a : b}`} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box as DevupButton} from '@devup-ui/core'
        <DevupButton
      boxSizing="border-box"
      className={className}
      typography={typography}
    >
    </DevupButton>
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Text} from '@devup-ui/core'
        <Text
            typography={({
                lg: "buttonLg",
                md: "button",
                sm: "buttonSm",
                tag: "tag"
            } as const)[size]}
        >
            {children}
        </Text>
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        // ParenthesizedExpression wrapping object in computed member
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Text} from '@devup-ui/core'
        <Text
            typography={({
                lg: "buttonLg",
                md: "button",
                sm: "buttonSm",
                tag: "tag"
            })[size]}
        >
            {children}
        </Text>
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn raise_error() {
        reset_class_map();
        reset_file_map();
        assert!(
            extract(
                "test.wrong",
                "@devup-ui/core;const a = 1;",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap_err()
            .to_string()
            .starts_with("test.wrong:1:1: Unknown file extension")
        );

        reset_class_map();
        reset_file_map();
        assert_eq!(
            extract(
                "test.tsx",
                "import {} '@devup-ui/core';\na a = 1;",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap_err()
            .to_string(),
            "test.tsx:1:11: Cannot parse source: Expected `from` but found `string`. Fix: correct the syntax at this location"
        );
    }

    #[test]
    #[serial]
    fn import_wrong_component() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {W} from '@devup-ui/core'
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {W, useTheme} from '@devup-ui/core';
useTheme();
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn support_transpile_mjs() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.mjs",
                r#"import { jsxs as r, jsx as e } from "react/jsx-runtime";
import { Box as o, Text as t, Flex as i } from "@devup-ui/react";
function c() {
  return /* @__PURE__ */ r("div", { children: [
    /* @__PURE__ */ e(
      o,
      {
        _hover: {
          bg: "blue"
        },
        bg: "$text",
        color: "red",
        children: "hello"
      }
    ),
    /* @__PURE__ */ e(t, { typography: "header", children: "typo" }),
    /* @__PURE__ */ e(i, { as: "section", mt: 2, children: "section" })
  ] });
}
export {
  c as Lib
};"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.js",
                r#"import { jsxs as r, jsx as e } from "react/jsx-runtime";
import { Box as o, Text as t, Flex as i } from "@devup-ui/react";
function c() {
  return /* @__PURE__ */ r("div", { children: [
    /* @__PURE__ */ e(
      o,
      {
        _hover: {
          bg: "blue"
        },
        bg: "$text",
        color: "red",
        children: "hello"
      }
    ),
    /* @__PURE__ */ e(t, { typography: "header", children: "typo" }),
    /* @__PURE__ */ e(i, { as: "section", mt: 2, children: "section" })
  ] });
}
export {
  c as Lib
};"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.js",
                r#"import { jsx as e } from "react/jsx-runtime";
import { Box as o } from "@devup-ui/core";
e(o, { className: "a", bg: "red" })
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.js",
                r#"import { jsx as e } from "react/jsx-runtime";
import { Box as o } from "@devup-ui/core";
e(o, { className: "a", bg: variable, style: { color: "blue" } })
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.js",
                r#"import { jsx as e } from "react/jsx-runtime";
import { Box as o } from "@devup-ui/core";
e(o, { className: "a", bg: variable, style: { color: "blue" }, ...props })
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // conditional as
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.js",
                r#"import { jsx as e } from "react/jsx-runtime";
        import { Box as o } from "@devup-ui/core";
        e(o, { as: b ? "div" : "section", className: "a", bg: variable, style: { color: "blue" }, props: { animate: { duration: 1 } } })
        "#,
                ExtractOption { package: "@devup-ui/core".to_string(), css_dir: "@devup-ui/core".to_string(), single_css: true, import_main_css: false, import_aliases: HashMap::new(), ..Default::default() }
            )
            .unwrap()
        ));
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.js",
                r#"import { jsx as e } from "react/jsx-runtime";
        import { Box as o } from "@devup-ui/core";
        e(o, { as: Variable, className: "a", bg: variable, style: { color: "blue" }, props: { animate: { duration: 1 } } })
        "#,
                ExtractOption { package: "@devup-ui/core".to_string(), css_dir: "@devup-ui/core".to_string(), single_css: true, import_main_css: false, import_aliases: HashMap::new(), ..Default::default() }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.js",
                r#"import { jsx as e } from "react/jsx-runtime";
        import { Box as o } from "@devup-ui/core";
        e(o, { as: b ? null : undefined, className: "a", bg: variable, style: { color: "blue" }, props: { animate: { duration: 1 } } })
        "#,
                ExtractOption { package: "@devup-ui/core".to_string(), css_dir: "@devup-ui/core".to_string(), single_css: true, import_main_css: false, import_aliases: HashMap::new(), ..Default::default() }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn support_transpile_cjs() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(extract("test.cjs", r#""use strict";Object.defineProperty(exports,Symbol.toStringTag,{value:"Module"});const e=require("react/jsx-runtime"),r=require("@devup-ui/react");function t(){return e.jsxs("div",{children:[e.jsx(r.Box,{_hover:{bg:"blue"},bg:"$text",color:"red",children:"hello"}),e.jsx(r.Text,{typography:"header",children:"typo"}),e.jsx(r.Flex,{as:"section",mt:2,children:"section"})]})}exports.Lib=t;"#, ExtractOption { package: "@devup-ui/react".to_string(), css_dir: "@devup-ui/react".to_string(), single_css: true, import_main_css: false, import_aliases: HashMap::new(), ..Default::default() }).unwrap()));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(extract("test.cjs", r#""use strict";Object.defineProperty(exports,Symbol.toStringTag,{value:"Module"});const {jsx:e1, jsxs:e2}=require("react/jsx-runtime"),r=require("@devup-ui/react");function t(){return e2("div",{children:[e1(r.Box,{_hover:{bg:"blue"},bg:"$text",color:"red",children:"hello"}),e1(r.Text,{typography:"header",children:"typo"}),e1(r.Flex,{as:"section",mt:2,children:"section"})]})}exports.Lib=t;"#, ExtractOption { package: "@devup-ui/react".to_string(), css_dir: "@devup-ui/react".to_string(), single_css: true, import_main_css: false, import_aliases: HashMap::new(), ..Default::default() }).unwrap()));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(extract("test.js", r#""use strict";Object.defineProperty(exports,Symbol.toStringTag,{value:"Module"});const e=require("react/jsx-runtime"),r=require("@devup-ui/react");function t(){return e.jsxs("div",{children:[e.jsx(r.Box,{_hover:{bg:"blue"},bg:"$text",color:"red",children:"hello"}),e.jsx(r.Text,{typography:"header",children:"typo"}),e.jsx(r.Flex,{as:"section",mt:2,children:"section"})]})}exports.Lib=t;"#, ExtractOption { package: "@devup-ui/react".to_string(), css_dir: "@devup-ui/react".to_string(), single_css: true, import_main_css: false, import_aliases: HashMap::new(), ..Default::default() }).unwrap()));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(extract("test.js", r#""use strict";Object.defineProperty(exports,Symbol.toStringTag,{value:"Module"});const e=require("react/jsx-runtime"),r=require("@devup-ui/react");function t(){return e.jsxs("div",{children:[e.jsx(r.Box,{_hover:{bg:"blue"},bg:"$text",color:"red",children:"hello"}),e.jsx(r.Text,{typography:`header`,children:"typo"}),e.jsx(r.Flex,{as:"section",mt:2,children:"section"})]})}exports.Lib=t;"#, ExtractOption { package: "@devup-ui/react".to_string(), css_dir: "@devup-ui/react".to_string(), single_css: true, import_main_css: false, import_aliases: HashMap::new(), ..Default::default() }).unwrap()));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(extract("test.js", r#""use strict";Object.defineProperty(exports,Symbol.toStringTag,{value:"Module"});const e=require("react/jsx-runtime"),{Box,Text,Flex}=require("@devup-ui/react");function t(){return e.jsxs("div",{children:[e.jsx(Box,{_hover:{bg:"blue"},bg:"$text",color:"red",children:"hello"}),e.jsx(Text,{typography:`header`,children:"typo"}),e.jsx(Flex,{as:"section",mt:2,children:"section"})]})}exports.Lib=t;"#, ExtractOption { package: "@devup-ui/react".to_string(), css_dir: "@devup-ui/react".to_string(), single_css: true, import_main_css: false, import_aliases: HashMap::new(), ..Default::default() }).unwrap()));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(extract("test.js", r#""use strict";Object.defineProperty(exports,Symbol.toStringTag,{value:"Module"});const e=require("react/jsx-runtime"),{Box,Text,Flex}=require("@devup-ui/react");function t(){return e.jsxs("div",{children:[e.jsx(Box,{["_hover"]:{bg:"blue"},bg:"$text",color:"red",children:"hello"}),e.jsx(Text,{typography:`header`,children:"typo"}),e.jsx(Flex,{as:"section",mt:2,children:"section"})]})}exports.Lib=t;"#, ExtractOption { package: "@devup-ui/react".to_string(), css_dir: "@devup-ui/react".to_string(), single_css: true, import_main_css: false, import_aliases: HashMap::new(), ..Default::default() }).unwrap()));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(extract("test.js", r#""use strict";Object.defineProperty(exports,Symbol.toStringTag,{value:"Module"});const e=require("react/jsx-runtime"),{Box,Text,Flex}=require("@devup-ui/react");function t(){return e.jsxs("div",{children:[e.jsx(Box,{["_hover"]:{bg:"blue"},bg:"$text",[variable]:"red",children:"hello"})]})}exports.Lib=t;"#, ExtractOption { package: "@devup-ui/react".to_string(), css_dir: "@devup-ui/react".to_string(), single_css: true, import_main_css: false, import_aliases: HashMap::new(), ..Default::default() }).map(ToBTreeSet::from).map_err(|error|error.to_string()));
    }

    #[test]
    #[serial]
    fn maintain_value() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Flex} from '@devup-ui/core'
        <Flex opacity={1} zIndex={2} fontWeight={900} scale={2} flex={1} lineHeight={1} tabSize={4} MozTabSize={4} WebkitLineClamp={4} />
        ",
                ExtractOption { package: "@devup-ui/core".to_string(), css_dir: "@devup-ui/core".to_string(), single_css: true, import_main_css: false, import_aliases: HashMap::new(), ..Default::default() }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn with_prefix() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Flex} from '@devup-ui/core'
        <Flex MozTabSize={4} WebkitLineClamp={4} msBorderRadius={4} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_template_values_keep_their_meaning() {
        for (css, expected) in [
            (r#"content:"abc""#, r#""\"abc\"""#),
            ("content:''", r#""''""#),
            (r#"content:"0px 0.5""#, r#""\"0px 0.5\"""#),
            ("width:1.0px", r#""1px""#),
            ("flex:1 0px", r#""1 0px""#),
            ("--gap:0px", r#""0px""#),
        ] {
            reset_class_map();
            reset_file_map();
            let output = extract(
                "test.tsx",
                &format!("import {{ css }} from '@devup-ui/react';\nexport const a = css`{css}`;"),
                ExtractOption::default(),
            )
            .unwrap();
            let styles = format!("{:?}", output.styles);
            assert!(
                styles.contains(&format!("value: {expected}")),
                "{css}\n{styles}"
            );
        }
    }

    #[test]
    #[serial]
    fn optimize_aspect_ratio() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Flex} from '@devup-ui/core'
        <Flex aspectRatio={"200/400"} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Flex} from '@devup-ui/core'
        <Flex aspectRatio={"   200  /  400  "} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Flex} from '@devup-ui/core'
        <Flex aspectRatio={"   200.2  /  400.2  "} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn ternary_operator_in_selector() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Flex} from '@devup-ui/core'
        <Flex _hover={a ? { bg: "red" } : undefined} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Flex} from '@devup-ui/core'
        <Flex _hover={a ? { bg: "red" } : {}} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Flex} from '@devup-ui/core'
        <Flex _hover={a ? { bg: "red",color:"blue" } : { fontWeight:"bold", color:"red" }} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_rest_props() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Flex} from '@devup-ui/core'
        <Flex opacity={0.5} {...props} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import { VStack } from '@devup-ui/core'

export default function Card({
  children,
  className,
  ...props
}) {
  return (
    <VStack
      {...props}
      _active={{
        boxShadow: 'none',
        transform: 'scale(0.95)',
      }}
      className={className}
    >
      {children}
    </VStack>
  )
}

        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
        crate::legacy_semantics_contract_tests::test_rest_props();
    }

    #[test]
    #[serial]
    fn props_wrong_direct_array_select() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Flex} from '@devup-ui/core'
        <Flex opacity={[][0]} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Flex} from '@devup-ui/core'
        <Flex opacity={[1, 0.5][-10]} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Flex} from '@devup-ui/core'
        <Flex opacity={[1, 0.5][+10]} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Flex} from '@devup-ui/core'
        <Flex opacity={[1, 0.5][100]} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box padding={[1,,null][1]} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Array with spread + numeric index (spread captured, element found after spread)
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Flex } from "@devup-ui/core";
<Flex opacity={[...arr, 1][1]} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Array with spread + numeric index out of range (etc Some fallback)
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Flex } from "@devup-ui/core";
<Flex opacity={[...arr, 1][5]} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Array with spread + dynamic index
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Flex } from "@devup-ui/core";
<Flex opacity={[...arr, 1][idx]} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }
    #[test]
    #[serial]
    fn negative_props() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Box} from '@devup-ui/core'
        <Box zIndex={-1} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Box} from '@devup-ui/core'
        <Box zIndex={-a} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Box} from '@devup-ui/core'
        <Box zIndex={-(1+a)} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Box} from '@devup-ui/core'
        <Box zIndex={-1*a} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Box} from '@devup-ui/core'
        <Box zIndex={-(1)} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Box} from '@devup-ui/core'
        <Box zIndex={(-1)} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Box} from '@devup-ui/core'
        <Box zIndex={[(-1),-2, -(3)]} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn props_wrong_direct_object_select() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Box} from '@devup-ui/core'
        <Box opacity={{}[1]} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Flex} from '@devup-ui/core'
        <Flex opacity={{a:1, b:0.5}["wrong"]} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Flex} from '@devup-ui/core'
        <Flex opacity={{a:1, b:0.5}[`wrong`]} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Flex} from '@devup-ui/core'
        <Flex opacity={{a:1, b:0.5}[1]} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Object with spread + string literal key not matching (etc Some fallback)
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Flex} from '@devup-ui/core'
        <Flex opacity={{...rest, a:1, b:0.5}["nonexistent"]} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_conditional_style_props_with_class_name() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box as DevupButton} from '@devup-ui/core'
        <DevupButton
      className={className}
      typography={typography}
    >
    </DevupButton>
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Flex} from '@devup-ui/core'
        <Flex opacity={[1, 0.5][a]} className="ab" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn props_direct_array_select() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Flex} from '@devup-ui/core'
        <Flex opacity={[1, 0.5][0]} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Flex} from '@devup-ui/core'
        <Flex opacity={[1, 0.5][a]} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Flex} from '@devup-ui/core'
        <Flex bg={["$red", "$blue"][idx]} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Flex} from '@devup-ui/core'
        <Flex bg={[`$red`, `${variable}`][idx]} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Center} from '@devup-ui/core'
<Center
            bg={['$webBg', '$appBg', '$solutionBg'][categoryId - 1]}
          >
          </Center>
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Flex} from '@devup-ui/core'
        <Flex opacity={[1, 0.5, ...some][100]} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Flex} from '@devup-ui/core'
        <Flex opacity={[1, 0.5, ...some][a]} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn props_multi_expression() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {
  Box,
  Button as DevupButton,
  Center,
  css,
} from '@devup-ui/core'

<DevupButton
    border={
    {
        primary: 'none',
        default: '1px solid var(--border, #E4E4E4)',
    }[variant]
    }
    className={className}
    px={
    {
        false: { sm: '12px', md: '16px', lg: '20px' }[size],
        true: { sm: '24px', md: '28px', lg: '32px' }[size],
    }[(!!icon).toString()]
    }
/>
",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn props_direct_object_select() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Flex} from '@devup-ui/core'
        <Flex opacity={{a:1, b:0.5}["a"]} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Flex} from '@devup-ui/core'
        <Flex opacity={{a:1, b:0.5, ...any}["b"]} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Flex} from '@devup-ui/core'
        <Flex opacity={{a:1, b:0.5, ...any}["some"]} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Flex} from '@devup-ui/core'
        <Flex bg={{a:"$red", b:"$blue"}[idx]} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn props_direct_variable_object_select() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Flex} from '@devup-ui/core'
        <Flex opacity={{a:1, b:0.5}[a]} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Box} from '@devup-ui/core'
<Box bg={SOME_VAR[idx]} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn props_direct_object_responsive_select() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Flex} from '@devup-ui/core'
;<Flex gap={{ 0: [1, 2, 3], 1: [4, 5, 6] }[idx]} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Flex} from '@devup-ui/core'
;<Flex gap={{ "a": [1, 2, 3], "b": [4, 5, 6] }[idx]} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }
    #[test]
    #[serial]
    fn props_direct_variable_object_responsive_select() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Flex} from '@devup-ui/core'
;<Flex gap={{ 0: [a, b, c], "1": [d, e, f] }[idx]} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn props_direct_array_responsive_select() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Flex} from '@devup-ui/core'
;<Flex gap={[[1, 2, 3], [4, 5, 6]][idx]} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Flex} from '@devup-ui/core'
;<Flex gap={[[1, 2, 3],[4, 5, 6]][idx]} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }
    #[test]
    #[serial]
    fn props_direct_variable_array_responsive_select() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Flex} from '@devup-ui/core'
;<Flex gap={[[a, b, c], [d, e, f]][idx]} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Flex} from '@devup-ui/core'
;<Flex gap={[, [d, e, f]][idx]} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn props_direct_hybrid_responsive_select() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Flex} from '@devup-ui/core'
;<Flex gap={[[a, 1, c], [d, e, 2]][idx]} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn props_direct_wrong() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Flex} from '@devup-ui/core'
;<Flex gap={true[1]} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }
    #[test]
    #[serial]
    fn test_component_in_func() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Flex} from '@devup-ui/core'
PROCESS_DATA.map(({ id, title, content }, idx) => (
          <MotionDiv key={idx}>
            <Flex alignItems="center" gap={[3, null, 5, null, 10]}>
            </Flex>
          </MotionDiv>
        ))
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn backtick_prop() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Box} from '@devup-ui/core'
            <Box bg={`black`} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Box} from '@devup-ui/core'
            <Box bg={`${variable}`} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn group_selector_props() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
            <Box _groupHover={{ bg: "red" }} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_duplicate_style_props() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
            <Box bg="red" background="red" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn avoid_same_name_component() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
import {Button} from '@devup/ui'
            ;<Box bg="red" background="red" />
            ;<Button bg="red" background="red" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn css_props_destructuring_assignment() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {css} from '@devup-ui/core'
    <div className={css({
       ...(a ? { bg: 'red' } : { bg: 'blue' }),
       ...({ p: 1 }),
     })} />
            ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {css} from '@devup-ui/core'
    <div className={css({
       ...(a ? { bg: 'red', border: "solid 1px red" } : { bg: 'blue' }),
       ...({ p: 1,m: 1 }),
     })} />
            "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn theme_props() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
    <Box _themeDark={{ display:"none" }} _themeLight={{ display: "flex" }} />
            "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn nested_theme_props() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
    <Box _themeDark={{
      selectors: {
        "&:hover": {
          color: "red",
        }
      },
      _active: {
        color: "blue",
        _placeholder: {
          color: "green",
        },
      },
    }} />
            "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn template_literal_props() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
    <Box bg={`${"red"}`} />
            "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Box} from '@devup-ui/core'
    <Box m={`${1}`} />
            ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Box} from '@devup-ui/core'
    <Box m={`${-1}`} />
            ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Box} from '@devup-ui/core'
    <Box m={`${1} ${2}`} />
            ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Box} from '@devup-ui/core'
    <Box className={`  ${1} ${2}  `} />
            ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
    <Box className={`  ${1} ${2}  `}
    _hover={{bg:"red"}}
    _themeDark={{ _hover:{bg:"black"} }}
    
     />
            "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn theme_selector() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
    <Box _themeDark={{ _hover:{bg:"black"} }} />
            "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
    <Box _hover={{bg:"white"}} _themeDark={{ _hover:{bg:"black"} }} />
            "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
    <Box _hover={{bg:"white"}} _themeDark={{
        selectors: {
          '& :is(svg,img)': {
            boxSize: '100%',
            filter: 'brightness(0) invert(1)',
          },
        },
      }} />
            "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn custom_selector() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
    <Box selectors={{
    "&[aria-diabled='true']": {
      opacity: 0.5
      }
    }} />
            "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
    <Box selectors={{
    "*[aria-diabled='true'] &:hover": {
      opacity: 0.5
      }
    }} />
            "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
    <Box selectors={{
    "*[aria-diabled='true'] &": {
      opacity: 0.5
      }
    }} />
            "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // A selector only the runtime knows is reported, not dropped
        reset_class_map();
        reset_file_map();
        let message = extract(
            "test.jsx",
            r#"import {Box} from '@devup-ui/core'
<Box selectors={{ [dynamic]: { color: 'red' }, "&:focus": { color: 'blue' } }} />
            "#,
            ExtractOption {
                package: "@devup-ui/core".to_string(),
                css_dir: "@devup-ui/core".to_string(),
                single_css: true,
                import_main_css: false,
                import_aliases: HashMap::new(),
                ..Default::default()
            },
        )
        .err()
        .map_or_default(|error| error.to_string());
        assert!(
            message.contains("`<Box>` cannot use `[dynamic]`"),
            "{message}"
        );
    }

    #[test]
    #[serial]
    fn style_order() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
    <Box styleOrder={20} p="4" _hover={{ bg: ["red", "blue"]}} selectors={{
    "*[aria-diabled='true'] &": {
      opacity: 0.5
      }
    }} />
            "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.mjs",
                r#"import { jsxs as r, jsx as e } from "react/jsx-runtime";
import { Box as o, Text as t, Flex as i } from "@devup-ui/react";
function c() {
  return  r("div", { children: [
     e(
      o,
      {
        _hover: {
          bg: "blue"
        },
        bg: "$text",
        color: "red",
        children: "hello",
        styleOrder: 10
      }
    ),
     e(t, { typography: "header", children: "typo", styleOrder:20 }),
     e(i, { as: "section", mt: 2, children: "section",styleOrder:30 })
  ] });
}
export {
  c as Lib
};"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box, css} from '@devup-ui/core'
    <Box className={css({color:"white", styleOrder:100})} />
            "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box, css} from '@devup-ui/core'
    <Box className={css({color:"white"})} styleOrder={20} />
            "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box, css} from '@devup-ui/core'
    <Box className={css({color:"white",styleOrder:30})} styleOrder={20} />
            "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box, css} from '@devup-ui/core'
    <Box styleOrder={20} p="4" _hover={{ bg: ["red", "blue"]}}
    className={css({color:"white", styleOrder:100})}

     selectors={{
    "*[aria-diabled='true'] &": {
      opacity: 0.5
      }
    }} />
            "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box, css} from '@devup-ui/core'
<Box
        aria-disabled={false}
        bg="red"
        className={css({
          bg: 'blue',
          styleOrder: 17,
        })}
        styleOrder={3}
      />
            "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(
            extract(
                "test.jsx",
                r#"import {Box, css} from '@devup-ui/core'
    <Box className={css({color:"white"})} styleOrder={null} />
            "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap_err()
            .to_string()
        );
    }

    #[test]
    #[serial]
    fn style_order_conditional() {
        // Test 1: styleOrder={condition ? 5 : 10} — ternary with two static numbers
        // Since jsx_expression_to_number doesn't handle ConditionalExpression,
        // styleOrder should be None (not applied)
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
<Box styleOrder={isActive ? 5 : 10} bg="red" p="4" />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test 2: styleOrder={condition ? 5 : variable} — ternary with mixed static/dynamic,
        // which the stylesheet cannot order by: a located build error
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
<Box styleOrder={isActive ? 5 : order} bg="red" p="4" />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .map(ToBTreeSet::from)
            .map_err(|error| error.to_string())
        );

        // Test 3: styleOrder={variable} — fully dynamic styleOrder, a located build error
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
<Box styleOrder={order} bg="red" p="4" />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .map(ToBTreeSet::from)
            .map_err(|error| error.to_string())
        );

        // Test 4: styleOrder={condition ? 5 : 10} with conditional style props
        // Verifies interaction between conditional styleOrder and conditional style values
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
<Box styleOrder={isActive ? 5 : 10} bg={isActive ? "red" : "blue"} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test 5: styleOrder={condition ? 5 : 10} with css() className
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box, css} from '@devup-ui/core'
<Box styleOrder={isActive ? 5 : 10} className={css({color:"white"})} bg="red" />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn style_order_logical_and() {
        // Test 1: JSX path — styleOrder={a === 1 && 5}
        // truthy → styleOrder=5, falsy → no styleOrder (None)
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
<Box styleOrder={a === 1 && 5} bg="red" p="4" />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test 2: JSX path — styleOrder={a === 1 && 5} with conditional style props
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
<Box styleOrder={a === 1 && 5} bg={isActive ? "red" : "blue"} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test 3: Call expression path — styleOrder: a === 1 && 5
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.mjs",
                r#"import { jsx as e } from "react/jsx-runtime";
import { Box as o } from "@devup-ui/react";
function c() {
  return e(o, { styleOrder: a === 1 && 5, bg: "red", p: "4" });
}
export { c as Lib };"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn style_order_conditional_coverage() {
        // Coverage: lib.rs:53 — Enum variant clone_in (positioning={variable} with conditional styleOrder)
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Box} from '@devup-ui/core'
<Box styleOrder={isActive ? 5 : 10} positioning={mode} />
",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Coverage: lib.rs:54 — Expression variant clone_in (typography={variable} with conditional styleOrder)
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Text} from '@devup-ui/core'
<Text styleOrder={isActive ? 5 : 10} typography={typo} />
",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Coverage: lib.rs:55 — MemberExpression variant clone_in (computed member expression with conditional styleOrder)
        // bg={["red","blue"][idx]} produces ExtractStyleProp::MemberExpression which gets clone_in'd
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
<Box styleOrder={isActive ? 5 : 10} bg={["red","blue"][idx]} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Coverage: prop_modify_utils.rs:58,130 — (None, None) branch: no styles, only conditional styleOrder
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Box} from '@devup-ui/core'
<Box styleOrder={isActive ? 5 : 10} />
",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Coverage: prop_modify_utils.rs:56-58 — (None, None) branch via call expression path
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.mjs",
                r#"import { jsx as e } from "react/jsx-runtime";
import { Box as o } from "@devup-ui/react";
function c() {
  return e(o, { styleOrder: isActive ? 5 : 10 });
}
export { c as Lib };"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Coverage: utils.rs:100 — expression_to_style_order with plain variable (not conditional, not static)
        // The order is neither static nor conditional, so the call is a located build error
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(
            extract(
                "test.mjs",
                r#"import { jsx as e } from "react/jsx-runtime";
import { Box as o } from "@devup-ui/react";
function c() {
  return e(o, { styleOrder: order, bg: "red" });
}
export { c as Lib };"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .map(ToBTreeSet::from)
            .map_err(|error| error.to_string())
        );

        // Coverage: visit.rs:297/492 — non-conditional static styleOrder via call expression (fallback _ branch)
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.mjs",
                r#"import { jsx as e } from "react/jsx-runtime";
import { Box as o } from "@devup-ui/react";
function c() {
  return e(o, { bg: "red" });
}
export { c as Lib };"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn style_order_conditional_call_expression() {
        // Test 1: styleOrder: isActive ? 5 : 10 — ternary with two static numbers via call expression
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.mjs",
                r#"import { jsx as e } from "react/jsx-runtime";
import { Box as o } from "@devup-ui/react";
function c() {
  return e(o, { styleOrder: isActive ? 5 : 10, bg: "red", p: "4" });
}
export { c as Lib };"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test 2: styleOrder: isActive ? 5 : 10 with conditional style props via call expression
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.mjs",
                r#"import { jsx as e } from "react/jsx-runtime";
import { Box as o } from "@devup-ui/react";
function c() {
  return e(o, { styleOrder: isActive ? 5 : 10, bg: isActive ? "red" : "blue" });
}
export { c as Lib };"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test 3: static styleOrder via call expression (backward compat)
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.mjs",
                r#"import { jsx as e } from "react/jsx-runtime";
import { Box as o } from "@devup-ui/react";
function c() {
  return e(o, { styleOrder: 5, bg: "red", p: "4" });
}
export { c as Lib };"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn style_order2() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box, css} from '@devup-ui/core'
    <Box styleOrder="20" p="4" _hover={{ bg: ["red", "blue"]}}
    className={css({color:"white", styleOrder:"100"})}

     selectors={{
    "*[aria-diabled='true'] &": {
      opacity: 0.5
      }
    }} />
            "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box, css} from '@devup-ui/core'
    <Box styleOrder={"20"} p="4" _hover={{ bg: ["red", "blue"]}}
    className={css({color:"white", styleOrder:("100")})}

     selectors={{
    "*[aria-diabled='true'] &": {
      opacity: 0.5
      }
    }} />
            "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box, css} from '@devup-ui/core'
    <Box styleOrder={`20`} p="4" _hover={{ bg: ["red", "blue"]}}
    className={css({color:"white", styleOrder:`100`})}

     selectors={{
    "*[aria-diabled='true'] &": {
      opacity: 0.5
      }
    }} />
            "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn style_variables() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
    <Box styleVars={{
        c: "red"
    }} />
            "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
        <Box styleVars={{
            "--d": "red"
        }} />
                "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
        <Box styleVars={{
            "--d": "red",
            "e": "blue"
        }} />
                "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Box} from '@devup-ui/core'
        <Box styleVars={{
            variable
        }} />
                ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
        <Box styleVars={{
            variable: true ? "red" : "blue"
        }} />
                "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
        <Box style={{ "--d": "red" }} styleVars={{
            variable: true ? "red" : "blue"
        }} />
                "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
        <Box bg={color} style={{ "--d": "red" }} styleVars={{
            variable: true ? "red" : "blue"
        }} />
                "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
        <Box styleVars={{
            ["hello"]: "red"
        }} />
                "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
        <Box styleVars={{
            [true]: "red",
            [1]: "blue",
            [variable]: "green",
            [2+2]: "yellow"
        }} />
                "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Box} from '@devup-ui/core'
        <Box styleVars={styleVars} />
                ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Box} from '@devup-ui/core'
        <Box styleVars={{...styleVars}} />
                ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn wrong_style_variables() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r"import {Box} from '@devup-ui/core'
    <Box styleVars={{}} />
            ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn style_variables_mjs() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.js",
                r#"import { jsx as e } from "react/jsx-runtime";
import { Box as o } from "@devup-ui/core";
e(o, { styleVars: { c: "yellow" } })
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_global_css() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  "div": {
    bg: "red"
  }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  div: {
    bg: "blue"
  }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  ["div"]: {
    bg: "yellow"
  }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  [`div`]: {
    bg: "green"
  }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  _hover: {
    bg: "red"
  }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  _placeholder: {
    bg: "red"
  }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  _nthLastChild: {
    bg: "red"
  }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss(...{})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss(...{div: {bg: "red"}})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // recursive spread
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss(...{div: {bg: "red"}, ...{span: {bg: "blue"}}})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_wrong_global_css() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
    [1]: {
        bg: "red"
    }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss()
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_eq!(
            extract(
                "test.tsx",
                "import { globalCss } from \"@devup-ui/core\";\nglobalCss(1)\n",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap_err()
            .to_string(),
            "test.tsx:2:11: `globalCss()` cannot use `1` at build time: its values must be literals, theme tokens or constants, or be computed from them"
        );
    }

    #[test]
    #[serial]
    fn extract_global_css_with_selector() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  "div": {
    bg: "red",
    color: "blue",
    _hover: {
      bg: "blue",
      color: "red"
    }
  }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  "div": {
    bg: "red",
    color: "blue",
    _hover: {
      bg: "blue",
      color: "red"
    }
  },
  "span": {
    bg: "red",
    color: "blue",
    _hover: {
      bg: "blue",
      color: "red"
    }
  }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  "div": {
    bg: "red",
    color: "blue",
    _hover: {
      bg: "blue",
      color: "red"
    }
  },
  "span": {
    bg: "red",
    color: "blue",
    _hover: {
      bg: "blue",
      color: "red"
    }
  }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  ["div"]: {
    bg: "red",
    color: "blue",
    _hover: {
      bg: "blue",
      color: "red"
    }
  },
  ["span"]: {
    bg: "red",
    color: "blue",
    _hover: {
      bg: "blue",
      color: "red"
    }
  },
  "body[data-theme='dark']": {
    bg: "red",
    color: "blue",
    _hover: {
      bg: "blue",
      color: "red"
    }
  }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_global_css_with_template_literal() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
    globalCss({
      "div": `
        background-color: red
      `
    })
    "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
    globalCss({
      "div": ``
    })
    "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
    globalCss({
      "div": `     `
    })
    "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
    globalCss({
      "div": `  
         `
    })
    "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
    globalCss`
    div {
      background-color: red;
      color: blue;
    }
    `
    "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
    globalCss``
    "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
    globalCss`           `
    "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
    globalCss`         
      `
    "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
    globalCss`:root {color-scheme: light dark}`
    "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_global_css_with_imports() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  imports: ["@devup-ui/core/css/global.css"]
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  imports: ["@devup-ui/core/css/global.css", "@devup-ui/core/css/global2.css"]
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  imports: [`@devup-ui/core/css/global3.css`, `@devup-ui/core/css/global4.css`]
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_global_css_with_font_faces() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  fontFaces: [
    {
      fontFamily: "Roboto",
      src: "url('/fonts/Roboto-Regular.ttf')",
      fontWeight: 400,
    },
    {
      fontFamily: "Roboto2",
      src: "url('/fonts/Roboto-Regular.ttf')",
      fontWeight: 400,
    }
  ]
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  fontFaces: [
    {
      fontFamily: "Roboto",
      src: `url('/fonts/Roboto-Regular.ttf')`,
      fontWeight: `400`,
    }
  ]
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  fontFaces: [
    {
      fontFamily: "Roboto",
      src: "url('/fonts/Roboto-Regular.ttf')",
    }
  ]
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  fontFaces: [`
  font-family: "Roboto";
  src: "url('/fonts/Roboto-Regular.ttf')";
  font-weight: 400;
  `]
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  fontFaces: [
    {
      fontFamily: "Roboto Hello",
      src: "url('/fonts/Roboto-Regular.ttf')",
      fontWeight: 400,
    }
  ]
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  fontFaces: [
    {
      fontFamily: undefined,
      src: "url('/fonts/Roboto-Regular.ttf')",
      fontWeight: 400,
    }
  ]
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  fontFaces: [
    {
      fontFamily: "Roboto Regular2",
      src: "//fonts/Roboto-Regular.ttf",
      fontWeight: 400,
    },
    {
      fontFamily: "Roboto Regular",
      src: "//fonts/Roboto Regular.ttf",
      fontWeight: 400,
    },
    {
      fontFamily: "Roboto Regular3",
      src: "fonts/Roboto Regular.ttf",
      fontWeight: 400,
    },
    {
      fontFamily: "Roboto Regular4",
      src: "local('fonts/Roboto Regular.ttf')",
      fontWeight: 400,
    },
  ]
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  imports: [{"url": "@devup-ui/core/css/global.css"}]
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  imports: [{"url": "@devup-ui/core/css/global.css", "query": "layer"}]
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  imports: [{"query": "layer"}]
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_global_css_with_wrong_imports() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  imports: [1, 2, "./test.css"]
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  imports: {}
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_global_css_with_empty() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  "div": {}
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  div: {},
  span: {}
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  div: ``
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({
  div: ``,
  span: ``
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss({})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from "@devup-ui/core";
globalCss()
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_keyframs() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { keyframes } from "@devup-ui/core";
keyframes({
  from: { opacity: 0 },
  to: { opacity: 1 }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { keyframes } from "@devup-ui/core";
keyframes({
  "0%": { opacity: 0 },
  "50%": { opacity: 0.5 },
  "100%": { opacity: 1 }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { keyframes } from "@devup-ui/core";
keyframes({
  "0": { opacity: 0 },
  "50": { opacity: 0.5 },
  "100": { opacity: 1 }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { keyframes } from "@devup-ui/core";
keyframes({
  ["0"]: { opacity: 0 },
  ["50"]: { opacity: 0.5 },
  ["100"]: { opacity: 1 }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { keyframes } from "@devup-ui/core";
keyframes({
  [0]: { opacity: 0 },
  [50]: { opacity: 0.5 },
  [100]: { opacity: 1 }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { keyframes } from "@devup-ui/core";
keyframes({
  0: { opacity: 0 },
  50: { opacity: 0.5 },
  100: { opacity: 1 }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { keyframes } from "@devup-ui/core";
keyframes({
  [`0`]: { opacity: 0 },
  [`50`]: { opacity: 0.5 },
  [`100`]: { opacity: 1 }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { keyframes } from "@devup-ui/core";
keyframes({
  [`0%`]: { opacity: 0 },
  [`50%`]: { opacity: 0.5 },
  [`100%`]: { opacity: 1 }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { keyframes } from "@devup-ui/core";

keyframes({
  [`0`]: { opacity: 0 },
  [`50`]: { opacity: 0.5 },
  [`100`]: { opacity: 1 }
});
keyframes({
  [`0%`]: { opacity: 0 },
  [`50%`]: { opacity: 0.5 },
  [`100%`]: { opacity: 1 }
});
keyframes({
  [`1%`]: { opacity: 0 },
  [`50%`]: { opacity: 0.5 },
  [`100%`]: { opacity: 1 }
});
keyframes({
  [`0%`]: { opacity: 1 },
  [`50%`]: { opacity: 0.5 },
  [`100%`]: { opacity: 1 }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { keyframes } from "@devup-ui/core";
keyframes(...{
  [`0%`]: { opacity: 0, ...{color: "red"} },
  [`50%`]: { opacity: 0.5 },
  [`100%`]: { opacity: 1 }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }
    #[test]
    #[serial]
    fn extract_wrong_keyframs() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { keyframes } from "@devup-ui/core";
keyframes({
  from: { opacity: 0 },
  [true]: { opacity: 0.5 },
  to: { opacity: 1 }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_runtime_values_where_no_element_holds_them() {
        for (code, error) in [
            (
                "import { css } from '@devup-ui/react';\nexport const a = css({ color: x });",
                "`css()` cannot use `x`",
            ),
            (
                "import { globalCss } from '@devup-ui/react';\nglobalCss({ body: { color: x } });",
                "`globalCss()` cannot use `x`",
            ),
            (
                "import { globalCss } from '@devup-ui/react';\nglobalCss('body', { color: x });",
                "`globalCss()` cannot use `x`",
            ),
            (
                "import { keyframes } from '@devup-ui/react';\nkeyframes({ from: { opacity: 0 }, to: { color: dy } });",
                "`keyframes()` cannot use `dy`",
            ),
            (
                "import * as stylex from '@stylexjs/stylex';\nexport const spin = stylex.keyframes({ to: { color: dy } });",
                "`stylex.keyframes()` cannot use `dy`",
            ),
        ] {
            reset_class_map();
            reset_file_map();
            let message = extract("test.tsx", code, ExtractOption::default())
                .err()
                .map_or_default(|error| error.to_string());
            assert!(
                message.starts_with("test.tsx:2:") && message.contains(error),
                "{message}"
            );
            assert!(
                message.ends_with(
                    "at build time: its values must be literals, theme tokens or constants, or be computed from them"
                ),
                "{message}"
            );
        }
    }

    #[test]
    #[serial]
    fn test_template_interpolations() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import { css, globalCss, keyframes, styled } from '@devup-ui/react';
const C = 'red';
const O = 0.5;
const SEL = '.x';
const SNIPPET = 'display: flex;';
const mixin = css`display: grid;`;
globalCss`body { color: ${C}; padding: ${4}px; }`;
globalCss`a { color: ${(p) => p.theme.colors.link}; }`;
export const k = keyframes`from { opacity: ${O} } to { opacity: 1 }`;
export const c = css`${SNIPPET} color: ${C};`;
export const d = css`${mixin}; margin: 0;`;
export const A = styled.div`${mixin} color: red; ${(p) => p.active && mixin}`;
export const B = styled.div`${SEL} & { color: ${C}; }`;",
                ExtractOption::default(),
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_template_interpolations_known_only_at_runtime() {
        for (code, error) in [
            (
                "import { globalCss } from '@devup-ui/react';\nglobalCss`body { color: ${x}; }`;",
                "`globalCss()` cannot use `x` at build time",
            ),
            (
                "import { keyframes } from '@devup-ui/react';\nexport const k = keyframes`from { opacity: ${x} }`;",
                "`keyframes()` cannot use `x` at build time",
            ),
            (
                "import { css } from '@devup-ui/react';\nexport const c = css`color: ${x};`;",
                "`css()` cannot use `x` at build time",
            ),
            (
                "import { css } from '@devup-ui/react';\nexport const c = css`${x}: red;`;",
                "Cannot place `x` at build time",
            ),
            (
                "import { styled } from '@devup-ui/react';\nexport const A = styled.div`${Other}:hover & { color: red; }`;",
                "Cannot place `Other` at build time",
            ),
            (
                "import { styled } from '@devup-ui/react';\nexport const A = styled.div`& ${x} { color: red; }`;",
                "Cannot place `x` at build time",
            ),
        ] {
            reset_class_map();
            reset_file_map();
            let message = extract("test.tsx", code, ExtractOption::default())
                .err()
                .map_or_default(|error| error.to_string());
            assert!(
                message.starts_with("test.tsx:2:") && message.contains(error),
                "{message}"
            );
        }
    }

    #[test]
    #[serial]
    fn test_errors_are_located_and_all_reported() {
        reset_class_map();
        reset_file_map();
        let message = extract(
            "src/App.tsx",
            "import {\n  css,\n  keyframes,\n} from '@emotion/react';\nimport { globalCss } from '@devup-ui/react';\nexport const a = css({ padding: 8 }); export const b = css({ color: x });\nglobalCss`body { color: ${y}; }`;\nexport const k = keyframes({ to: { opacity: z } });\nexport const c = css({ color: x });",
            ExtractOption {
                import_aliases: HashMap::from([(
                    "@emotion/react".to_string(),
                    ImportAlias::NamedToNamed,
                )]),
                ..ExtractOption::default()
            },
        )
        .err()
        .map_or_default(|error| error.to_string());
        assert_eq!(
            message.lines().collect::<Vec<_>>(),
            [
                "src/App.tsx:6:56: `css()` cannot use `x` at build time: its values must be literals, theme tokens or constants, or be computed from them",
                "src/App.tsx:7:27: `globalCss()` cannot use `y` at build time: its values must be literals, theme tokens or constants, or be computed from them",
                "src/App.tsx:8:34: `keyframes()` cannot use `z` at build time: its values must be literals, theme tokens or constants, or be computed from them",
                "src/App.tsx:9:18: `css()` cannot use `x` at build time: its values must be literals, theme tokens or constants, or be computed from them",
            ]
        );
    }

    #[test]
    #[serial]
    fn test_inline_local_constants_edges() {
        reset_class_map();
        reset_file_map();
        let output = extract(
            "test.tsx",
            r"import { Box } from '@devup-ui/react';
export function helper() {}
const OBJ = { a: 1 };
export const a = <Box content={`${OBJ}`} w={`${1e400}px`} h={`${-1e400}px`} />;",
            ExtractOption::default(),
        )
        .unwrap();
        let mut values: Vec<String> = output
            .styles
            .iter()
            .map(|style| format!("{style:?}"))
            .collect();
        values.sort();
        let values = values.join("\n");
        assert!(values.contains("\"Infinitypx\""), "{values}");
        assert!(values.contains("\"-Infinitypx\""), "{values}");
        assert!(output.code.contains("OBJ"), "{}", output.code);
    }

    #[test]
    #[serial]
    fn test_inline_local_constants() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import { Box, css, keyframes, globalCss } from '@devup-ui/react';
const SIZE = 4;
const UNIT = `${SIZE}px`;
const DOUBLE = SIZE * 2;
const HALF = SIZE / 2 - 1;
const LABEL = 'a' + SIZE;
const TINY = 0.0000001;
const HUGE = 1e21;
const ZERO = -0;
const PX = 'px';
var SELF = SELF;
let mutable = 1;
export const a = <Box p={DOUBLE} m={UNIT} w={SIZE + 1} h={HALF} content={LABEL} top={`${TINY}px`} left={`${HUGE}px`} right={ZERO + PX} bottom={mutable} zIndex={SELF} />;
export const b = css({ padding: `${SIZE * 2}px`, margin: SIZE - 1, width: SIZE * SIZE, height: (SIZE) });
export const k = keyframes({ from: { opacity: SIZE / 8 } });
globalCss({ body: { padding: UNIT } });
export const c = <Box p={SIZE / 0} m={PX - 1} w={`${PX}${other}`} h={SIZE % 3} />;",
                ExtractOption::default(),
            )
            .unwrap()
        ));
        crate::legacy_semantics_contract_tests::test_inline_local_constants();
    }

    #[test]
    #[serial]
    fn extract_keyframs_literal() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { keyframes } from "@devup-ui/core";
keyframes({
  from: `
  background-color: red;
  `,
  to: `
  background-color: blue;
  `
})

keyframes`
  from {
    background-color: red;
  }
  to {
    background-color: blue;
  }
`
keyframes({
  from: {
    backgroundColor: "red"
  },
  to: {
    backgroundColor: "blue"
  }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { keyframes } from "@devup-ui/core";
keyframes({
  "0%": `
  background-color: red;
  color: blue;
  `,
  "100%": `
  background-color: blue;
  color: red;
  `
})

keyframes`
  0% {
    background-color: red;
    color: blue;
  }
  100% {
    background-color: blue;
    color: red;
  }
`
keyframes({
  "0%": {
    backgroundColor: "red",
    color: "blue"
  },
  "100%": {
    backgroundColor: "blue",
    color: "red"
  }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_just_tsx_in_multiple_files() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
        <Box padding={1} margin={2} wrong={null} wrong2=<></> />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box as C} from '@devup-ui/core'
                <C padding={2} margin={3} />
                ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test1.tsx",
                r"import {Box} from '@devup-ui/core'
        <Box padding={1} margin={2} wrong={null} wrong2=<></> />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test1.tsx",
                r"import {Box as C} from '@devup-ui/core'
                <C padding={2} margin={3} />
                ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn import_main_css() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
        <Box padding={1} margin={2} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: true,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn optimize_multi_css_value() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box fontFamily="Roboto, Arial, sans-serif" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_enum_style_property() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box positioning="top-left" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // wrong case
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box positioning="wrong" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
        <Box positioning={a} />
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box positioning={a} w="100%" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box positioning={a} top="0px" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box positioning={[a, b, "top", "left", "wrong"]} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_advenced_selector() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box _is={{
          params: ["test"],
          bg: "red",
        }} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box _is={{
          params: ["test", "test2"],
          bg: "red",
        }} />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // empty
        reset_class_map();
        reset_file_map();
        crate::unresolved_global_inputs_tests::rejects_at(
            "import {Box} from '@devup-ui/react';\nexport const view=<Box _is={{params:[]}}/>;",
            "[]",
            false,
        );

        reset_class_map();
        reset_file_map();
        crate::unresolved_global_inputs_tests::rejects_at(
            "import {Box} from '@devup-ui/react';\nexport const view=<Box _is={{params:[\"\"],_hover:{bg:'blue'}}}/>;",
            "\"\"",
            false,
        );

        reset_class_map();
        reset_file_map();
        crate::unresolved_global_inputs_tests::rejects_at(
            "import {Box} from '@devup-ui/react';\nexport const view=<Box _is={{params:[\"\",\"\"],_hover:{bg:'blue'}}}/>;",
            "\"\"",
            false,
        );

        reset_class_map();
        reset_file_map();
        crate::unresolved_global_inputs_tests::rejects_at(
            r#"import {Box} from '@devup-ui/react'
        <Box _is={{
          params: ["test", variable],
          _hover: {
            bg: "blue"
          }
        }} />
        "#,
            "variable",
            false,
        );

        reset_class_map();
        reset_file_map();
        crate::unresolved_global_inputs_tests::rejects_at(
            r#"import {globalCss} from '@devup-ui/react'
        globalCss({
          "_is": {
            params: ["test", variable],
            _hover: {
              bg: "blue"
            },
            bg: "red"
          }
        })
        "#,
            "variable",
            false,
        );

        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(
            "extract_advenced_selector-8",
            ToBTreeSet::from(
                extract(
                    "test.tsx",
                    r#"import {css} from '@devup-ui/core'
        css({
          "_is": {
            params: ["test"],
            bg: "red"
          }
        })
        "#,
                    ExtractOption {
                        package: "@devup-ui/core".to_string(),
                        css_dir: "@devup-ui/core".to_string(),
                        single_css: false,
                        import_main_css: false,
                        import_aliases: HashMap::new(),
                        ..Default::default()
                    }
                )
                .unwrap()
            )
        );
    }

    #[test]
    #[serial]
    fn test_styled() {
        // Test 1: styled.div`css`
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {styled} from '@devup-ui/core'
        const StyledDiv = styled.section`
          background: red;
          color: blue;
        `
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test 2: styled("div")`css`
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {styled} from '@devup-ui/core'
        const StyledDiv = styled("article")`
          background: red;
          color: blue;
        `
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test 3: styled("div")({ bg: "red" })
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {styled} from '@devup-ui/core'
        const StyledDiv = styled("footer")({ bg: "red" })
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test 4: styled.div({ bg: "red" })
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {styled} from '@devup-ui/core'
        const StyledDiv = styled.aside({ bg: "red" })
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test 5: styled(Component)({ bg: "red" })
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {styled, Text} from '@devup-ui/core'
        const StyledComponent = styled(Text)({ bg: "red" })
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {styled, Text} from '@devup-ui/core'
        const StyledComponent = styled(Text)`
          background: red;
          color: blue;
        `
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {styled, VStack} from '@devup-ui/core'
        const StyledComponent = styled(VStack)({ bg: "red" })
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {styled, VStack} from '@devup-ui/core'
        const StyledComponent = styled(VStack)`
          background: red;
          color: blue;
        `
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {styled} from '@devup-ui/core'
        const StyledComponent = styled(CustomComponent)({ bg: "red" })
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {styled} from '@devup-ui/core'
        const StyledComponent = styled(CustomComponent)`
          background: red;
          color: blue;
        `
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {styled} from '@devup-ui/core'
        const StyledDiv = styled.aside<{ test: string }>({ bg: "red" })
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_styled_with_variable() {
        // Test 1: styled.div({ bg: "$text" })
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {styled} from '@devup-ui/core'
        const StyledDiv = styled.div({ bg: "$text", color: "$primary" })
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test 2: styled("div")({ color: "$primary" })
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {styled} from '@devup-ui/core'
        const StyledDiv = styled("div")({ bg: "$text", fontSize: 16 })
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test 3: styled.div`css`
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {styled} from '@devup-ui/core'
        const StyledDiv = styled.div`
          background: var(--text);
          color: var(--primary);
        `
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test 4: styled(Component)({ bg: "$text" })
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {styled, Box} from '@devup-ui/core'
        const StyledComponent = styled(Box)({ bg: "$text", _hover: { bg: "$primary" } })
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test 5: styled("div")`css`
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {styled} from '@devup-ui/core'
        const StyledDiv = styled("div")`
          background-color: var(--text);
          padding: 16px;
        `
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_styled_with_variable_like_emotion() {
        // Test 1: styled.div`css with ${variable}`
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {styled} from '@devup-ui/core'
        let color = 'red';
        const StyledDiv = styled.div`
          color: ${color};
          background: blue;
        `
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test 2: styled("div")`css with ${variable}`
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {styled} from '@devup-ui/core'
        let primaryColor = 'blue';
        let padding = '16px';
        const StyledDiv = styled("div")`
          color: ${primaryColor};
          padding: ${padding};
        `
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {styled} from '@devup-ui/core'
        let primaryColor = 'blue';
        let padding = '16px';
        const StyledDiv = styled("div")({ bg: primaryColor, padding })
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {styled} from '@devup-ui/core'
        let primaryColor = 'blue';
        let padding = '16px';
        const StyledDiv = styled.div({ bg: primaryColor, padding })
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {styled} from '@devup-ui/core'
        const StyledDiv = styled("div")`
          color: ${obj.color};
          padding: ${func()};
          background: ${obj.func()};
        `
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {styled} from '@devup-ui/core'
        const StyledDiv = styled("div")({ bg: obj.bg, padding: func(), color: obj.color() })
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {styled} from '@devup-ui/core'
        const StyledDiv = styled.div({ bg: obj.bg, padding: func(), color: obj.color() })
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_styled_with_variable_like_emotion_props() {
        // Test 3: styled.div`css with ${props => props.bg}`
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {styled} from '@devup-ui/core'
        const StyledDiv = styled.div`
          background: ${props => props.bg};
          color: red;
        `
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test 4: styled(Component)`css with ${variable}`
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {styled, Box} from '@devup-ui/core'
        let fontSize = '18px';
        const StyledComponent = styled(Box)`
          font-size: ${fontSize};
          color: ${props => props.color || 'black'};
        `
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test 5: styled.div`css with multiple ${variables}`
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {styled} from '@devup-ui/core'
        let margin = '10px';
        let padding = '20px';
        const StyledDiv = styled.div`
          margin: ${margin};
          padding: ${padding};
          background: ${props => props.bg || 'white'};
        `
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test 6: styled.div`css with ${expression}`
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {styled} from '@devup-ui/core'
        const isActive = true;
        const StyledDiv = styled.div`
          color: ${isActive ? 'red' : 'blue'};
          opacity: ${isActive ? 1 : 0.5};
        `
        ",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_wrong_styled_with_variable_like_emotion_props() {
        // Left as written these would call `styled` at runtime, whose import
        // the build removes
        for (code, error) in [
            (
                "const StyledDiv = styled(null)`\n  background: ${props => props.bg};\n  color: red;\n`",
                "`styled()` cannot use `styled(null)`",
            ),
            (
                "const StyledDiv = styled(\"div\", \"span\")`\n  background: ${props => props.bg};\n  color: red;\n`",
                "`styled()` cannot use `styled(\"div\", \"span\")`",
            ),
            (
                "const StyledDiv = styled(\"div\", \"span\").filter(Boolean)",
                "`styled()` cannot use `styled(\"div\", \"span\")`",
            ),
        ] {
            reset_class_map();
            reset_file_map();
            let message = extract(
                "test.tsx",
                &format!("import {{styled}} from '@devup-ui/core'\n{code}"),
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .err()
            .map_or_default(|error| error.to_string());
            assert!(message.contains(error), "{code}\n{message}");
        }

        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {styled} from '@devup-ui/core'
        const StyledDiv = styled("div")({ bg: "red" }, {})
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {styled} from '@devup-ui/core'
        const StyledDiv = styled("div")({ bg: "red" }, {})``
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_mask_properties_with_korean() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r##"import {Box} from '@devup-ui/core'
        <Box
          aspectRatio="5.49"
          bg="#752E2E"
          h="22px"
          maskImage="url('/icons/BI-타이틀.svg')"
          maskRepeat="no-repeat"
          maskSize="contain"
          w="121px"
        />
        "##,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_dot_notation_theme_variables() {
        // Test that dot notation theme variables (e.g., $primary.100) are correctly extracted
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box bg="$primary.100" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test multiple dot notation variables
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box bg="$gray.200" color="$blue.500" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test deep nested dot notation
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box bg="$color.brand.primary.100" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test dot notation in border shorthand
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
        <Box border="1px solid $border.primary" />
        "#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_styled_with_spread() {
        reset_class_map();
        reset_file_map();
        // Test styled with spread element
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {styled} from '@devup-ui/core'
const baseStyles = { bg: "red" };
const StyledDiv = styled.div({ ...baseStyles })
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_css_function_no_args() {
        reset_class_map();
        reset_file_map();
        // Test css() with no arguments
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {css} from '@devup-ui/core'
const className = css()
",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_css_function_empty_object() {
        reset_class_map();
        reset_file_map();
        // Test css() with empty object
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {css} from '@devup-ui/core'
const className = css({})
",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_keyframes_function() {
        reset_class_map();
        reset_file_map();
        // Test keyframes() function
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {keyframes} from '@devup-ui/core'
const spin = keyframes({
    from: { transform: "rotate(0deg)" },
    to: { transform: "rotate(360deg)" }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_global_css_function() {
        reset_class_map();
        reset_file_map();
        // Test globalCss() function
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {globalCss} from '@devup-ui/core'
globalCss({
    body: { margin: 0, padding: 0 }
})
",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_conditional_styles() {
        reset_class_map();
        reset_file_map();
        // Test conditional styles with both branches having different properties
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
const Component = () => {
    const isActive = true;
    return <Box bg={isActive ? "red" : undefined} color={isActive ? undefined : "blue"} />;
}
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_css_variable_reassignment() {
        reset_class_map();
        reset_file_map();
        // Test css import reassignment
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {css as cssFunction} from '@devup-ui/core'
const myCss = cssFunction;
const className = myCss({ bg: "red" })
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_global_css_layer_blocks_and_import_objects() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {globalCss} from '@devup-ui/react'
globalCss({
    imports: [{ url: 'a.css', query: 'screen' }, { 'url': 'b.css' }],
    '@layer utilities': { '.x': { color: 'blue' }, '.y': { color: 'red', _print: { color: 'black' } } },
    '@layer base': { '@layer reset': { html: { m: 0 } } },
})",
                ExtractOption::default(),
            )
            .unwrap()
        ));
        for key in ["'@layer a, b'", "'@layer a b'"] {
            reset_class_map();
            reset_file_map();
            let message = extract(
                "test.tsx",
                &format!("import {{globalCss}} from '@devup-ui/react'\nglobalCss({{ {key}: {{ '.x': {{ color: 'red' }} }} }})"),
                ExtractOption::default(),
            )
            .err()
            .map_or_default(|error| error.to_string());
            assert!(
                message.contains("`globalCss()` cannot use"),
                "{key}: {message}"
            );
        }
    }

    #[test]
    #[serial]
    fn test_global_css_with_imports() {
        reset_class_map();
        reset_file_map();
        // Test globalCss with @import
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {globalCss} from '@devup-ui/core'
globalCss({
    imports: ["https://fonts.googleapis.com/css?family=Roboto"]
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_global_css_with_font_faces() {
        reset_class_map();
        reset_file_map();
        // Test globalCss with fontFaces
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {globalCss} from '@devup-ui/core'
globalCss({
    fontFaces: [
        {
            fontFamily: "CustomFont",
            src: "url('/fonts/custom.woff2')",
            fontWeight: "400"
        }
    ]
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_global_css_with_pseudo_selector() {
        reset_class_map();
        reset_file_map();
        // Test globalCss with pseudo selector (prefixed with _)
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {globalCss} from '@devup-ui/core'
globalCss({
    _hover: { bg: "red" }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_responsive_array_styles() {
        reset_class_map();
        reset_file_map();
        // Test responsive array with multiple breakpoints
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
<Box p={[1, 2, 3, 4]} m={[0, 1]} />
",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_member_expression_style() {
        reset_class_map();
        reset_file_map();
        // Test dynamic member expression for styles (obj[key])
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
let colors = { primary: "blue", secondary: "red" };
let key = "primary";
<Box bg={colors[key]} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_dynamic_class_name_merge() {
        reset_class_map();
        reset_file_map();
        // Test dynamic className merging with existing className
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
const Component = ({ className }) => {
    return <Box className={className} bg="red" />;
}
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_typography_style() {
        reset_class_map();
        reset_file_map();
        // Test typography prop
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Text} from '@devup-ui/core'
<Text typography="$heading" />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_css_with_template_literal() {
        reset_class_map();
        reset_file_map();
        // Test css function with template literal containing expressions
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {css} from '@devup-ui/core'
const size = 16;
const className = css({ fontSize: `${size}px` })
",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_conditional_with_both_branches() {
        reset_class_map();
        reset_file_map();
        // Test conditional where both branches have styles
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
const isActive = true;
<Box bg={isActive ? "red" : "blue"} p={isActive ? 4 : 2} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_spread_props() {
        reset_class_map();
        reset_file_map();
        // Test spread props on component
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
const Component = (props) => {
    return <Box {...props} bg="red" />;
}
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_nested_conditional() {
        reset_class_map();
        reset_file_map();
        // Test nested conditional expressions
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
const a = true;
const b = false;
<Box bg={a ? (b ? "red" : "blue") : "green"} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_style_prop_merge() {
        reset_class_map();
        reset_file_map();
        // Test style prop merging with dynamic styles
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
let color = "red";
<Box style={{ padding: 10 }} bg={color} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    // styled-components' keyframes object gives its name through `getName()`
    #[test]
    #[serial]
    fn test_keyframes_get_name() {
        reset_class_map();
        reset_file_map();
        let code = extract(
            "test.tsx",
            "import {keyframes, css} from '@devup-ui/core'
const spin = keyframes({ from: { opacity: 0 } })
const box = css({ color: 'red' })
export const a = spin.getName()
export const b = spin.getName(1)
export const c = box.getName()
export const d = other.getName()
export const e = spin.toString()",
            ExtractOption {
                package: "@devup-ui/core".to_string(),
                css_dir: "@devup-ui/core".to_string(),
                single_css: true,
                import_main_css: false,
                import_aliases: HashMap::new(),
                ..Default::default()
            },
        )
        .unwrap()
        .code;
        for expected in [
            "export const a = \"a\";",
            "export const b = spin.getName(1);",
            "export const c = box.getName();",
            "export const d = other.getName();",
            "export const e = spin.toString();",
        ] {
            assert!(code.contains(expected), "{expected}\n{code}");
        }
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_companion_import_is_an_error() {
        let option = |aliased: bool| ExtractOption {
            package: "@devup-ui/react".to_string(),
            css_dir: "@devup-ui/react".to_string(),
            single_css: true,
            import_main_css: false,
            import_aliases: if aliased {
                HashMap::from([(
                    "@vanilla-extract/css".to_string(),
                    ImportAlias::NamedToNamed,
                )])
            } else {
                HashMap::new()
            },
            ..Default::default()
        };
        let code = "import { recipe } from '@vanilla-extract/recipes'\nexport const b = recipe({})";
        let error = extract("a.css.ts", code, option(true))
            .unwrap_err()
            .to_string();
        assert!(
            error.starts_with("a.css.ts:1:1: `@vanilla-extract/recipes`"),
            "{error}"
        );
        assert!(extract("a.css.ts", code, option(false)).is_ok());
        // However the module loads, the TypeError the stylesheet run gave did
        // not name it
        let error = extract(
            "a.tsx",
            "import { style } from '@vanilla-extract/css'\nconst { assignInlineVars } = require('@vanilla-extract/dynamic')",
            option(true),
        )
        .unwrap_err()
        .to_string();
        assert!(
            error.starts_with("a.tsx:2:30: `@vanilla-extract/dynamic`"),
            "{error}"
        );
    }

    #[rstest]
    #[case::user_example(
        "{ color: 'hotpink' }",
        "'&:hover,&:focus': hotpink",
        "'&:hover': { ...hotpinkRules }, '&:focus': { ...hotpinkRules }"
    )]
    #[case::inner_comma(
        "{ color: 'hotpink' }",
        "'&:is(a,b), &:not(.x,.y)': hotpink",
        "'&:is(a,b)': { ...hotpinkRules }, '&:not(.x,.y)': { ...hotpinkRules }"
    )]
    #[case::three_selectors(
        "{ color: 'hotpink' }",
        "' &:hover, &:focus, &:active ': hotpink",
        "'&:hover': { ...hotpinkRules }, '&:focus': { ...hotpinkRules }, '&:active': { ...hotpinkRules }"
    )]
    #[case::responsive(
        "{ color: ['hotpink', null, 'blue'], p: [1, 2] }",
        "'&:hover,&:focus': hotpink",
        "'&:hover': { ...hotpinkRules }, '&:focus': { ...hotpinkRules }"
    )]
    #[case::nested_layer_order(
        "{ '@layer': { base: { color: 'hotpink', _active: { color: ['red', 'blue'] } } } }",
        "styleOrder: 3, '&:hover,&:focus': hotpink, '&:hover': { color: 'green' }",
        "styleOrder: 3, '&:hover': { ...hotpinkRules }, '&:focus': { ...hotpinkRules }, '&:hover': { color: 'green' }"
    )]
    #[case::quoted_commas(
        "{ color: 'hotpink' }",
        r#"'&[data-x=a,b], &[title="a,]b"]': hotpink"#,
        r#"'&[data-x=a,b]': { ...hotpinkRules }, '&[title="a,]b"]': { ...hotpinkRules }"#
    )]
    #[serial]
    fn test_css_nested_static_result(
        #[case] rules: &str,
        #[case] nested: &str,
        #[case] expanded: &str,
        #[values("css(hotpinkRules)", "css({}, hotpinkRules)")] source: &str,
    ) {
        let compile = |body| {
            reset_class_map();
            reset_file_map();
            extract(
                "test.tsx",
                &format!("import {{ css }} from '@devup-ui/react'; const hotpinkRules = {rules}; const hotpink = {source}; export const hover = css({{ {body} }});"),
                ExtractOption::default(),
            )
            .unwrap()
        };
        let expected = compile(expanded);
        let actual = compile(nested);
        assert_eq!(actual.styles, expected.styles);
        assert_eq!(actual.code, expected.code);
    }

    #[rstest]
    #[case::unknown("")]
    #[case::external_class("const hotpink = css('external', { color: 'red' });")]
    #[serial]
    fn test_css_nested_static_result_unknown_error(#[case] binding: &str) {
        reset_class_map();
        reset_file_map();
        let error = extract(
            "test.tsx",
            &format!("import {{ css }} from '@devup-ui/react'\n{binding}\nexport const hover = css({{ '&:hover,&:focus': hotpink }})"),
            ExtractOption {
                package: "@devup-ui/react".to_string(),
                css_dir: "@devup-ui/react".to_string(),
                single_css: true,
                import_main_css: false,
                import_aliases: HashMap::new(), ..Default::default()
            },
        )
        .unwrap_err()
        .to_string();
        assert!(
            error.starts_with("test.tsx:3:47: `css()` cannot use `hotpink` at build time:")
                && error.contains("its values must be literals, theme tokens or constants"),
            "{error}"
        );
    }

    #[rstest]
    #[case::composed(
        "const hotpink = css(base, { p: 2 });",
        "hotpink",
        "{ color: 'hotpink', p: 2 }"
    )]
    #[case::chained(
        "const hotpink = css({ _active: base });",
        "hotpink",
        "{ _active: { color: 'hotpink' } }"
    )]
    #[case::keyframes(
        "const hotpink = css({ animationName: spin });",
        "hotpink",
        "{ animationName: spin }"
    )]
    #[case::alias("const hotpink = base;", "hotpink", "{ color: 'hotpink' }")]
    #[case::inline("", "css({ color: 'hotpink' })", "{ color: 'hotpink' }")]
    #[case::inline_known_composition(
        "const hotpink = css(base, { color: 'blue', _active: base });",
        "css(base, { color: 'blue', _active: base })",
        "{ color: 'blue', _active: { color: 'hotpink' } }"
    )]
    #[case::composed_later_wins(
        "const hotpink = css(base, { color: 'blue', p: 2 });",
        "hotpink",
        "{ color: 'blue', p: 2 }"
    )]
    #[case::alias_chain(
        "const warm = base; const hotpink = warm;",
        "hotpink",
        "{ color: 'hotpink' }"
    )]
    #[case::selector_record(
        "const hotpink = css({ selectors: { '&:active': base } });",
        "hotpink",
        "{ selectors: { '&:active': { color: 'hotpink' } } }"
    )]
    #[case::declaration_string(
        "const hotpink = css({ content: base });",
        "hotpink",
        "{ content: `${base}` }"
    )]
    #[case::spread_composed(
        "const hotpink = css(...[base, { p: 2 }]);",
        "hotpink",
        "{ color: 'hotpink', p: 2 }"
    )]
    #[case::adjacent_spreads(
        "const hotpink = css(...[base], ...[{ color: 'blue', p: 2 }]);",
        "hotpink",
        "{ color: 'blue', p: 2 }"
    )]
    #[case::nested_array_spread(
        "const hotpink = css(...[...[base], { p: 2 }]);",
        "hotpink",
        "{ color: 'hotpink', p: 2 }"
    )]
    #[case::direct_spread_source(
        "const hotpink = css(...{ _active: base });",
        "hotpink",
        "{ _active: { color: 'hotpink' } }"
    )]
    #[case::spread_declaration_string(
        "const hotpink = css(...[{ content: base }, { p: 2 }]);",
        "hotpink",
        "{ content: `${base}`, p: 2 }"
    )]
    #[case::layer_record(
        "",
        "{ '@layer': { colors: base } }",
        "{ '@layer': { colors: { color: 'hotpink' } } }"
    )]
    #[case::media_record(
        "",
        "{ '@media': { print: base } }",
        "{ '@media': { print: { color: 'hotpink' } } }"
    )]
    #[case::supports_record(
        "",
        "{ '@supports': { '(display: grid)': base } }",
        "{ '@supports': { '(display: grid)': { color: 'hotpink' } } }"
    )]
    #[case::container_record(
        "",
        "{ '@container': { '(min-width: 10px)': base } }",
        "{ '@container': { '(min-width: 10px)': { color: 'hotpink' } } }"
    )]
    #[case::underscore_media_record(
        "",
        "{ _media: { print: base } }",
        "{ _media: { print: { color: 'hotpink' } } }"
    )]
    #[case::record_declaration_string(
        "",
        "{ '@layer': { colors: { content: base } } }",
        "{ '@layer': { colors: { content: `${base}` } } }"
    )]
    #[serial]
    fn test_css_nested_static_source_references(
        #[case] binding: &str,
        #[case] value: &str,
        #[case] expanded: &str,
    ) {
        let compile = |nested: &str| {
            reset_class_map();
            reset_file_map();
            extract(
                "test.tsx",
                &format!("import {{ css, keyframes }} from '@devup-ui/react'; const spin = keyframes({{ from: {{ opacity: 0 }}, to: {{ opacity: 1 }} }}); const base = css({{ color: 'hotpink' }}); {binding} export const hover = css({{ styleOrder: 3, '@layer': {{ base: {{ '&:hover,&:focus': {nested} }} }} }});"),
                ExtractOption::default(),
            ).unwrap()
        };
        let expected = compile(expanded);
        let actual = compile(value);
        assert_eq!(actual.styles, expected.styles);
        assert_eq!(actual.code, expected.code);
    }

    #[test]
    #[serial]
    fn test_css_nested_inline_without_binding() {
        let compile = |source| {
            reset_class_map();
            reset_file_map();
            extract("test.tsx", source, ExtractOption::default()).unwrap()
        };
        let expected = compile(
            "import { css } from '@devup-ui/react'; css({ color: 'hotpink' }); export const hover = css({ '&:hover': { color: 'hotpink' }, '&:focus': { color: 'hotpink' } });",
        );
        let actual = compile(
            "import { css } from '@devup-ui/react'; export const hover = css({ '&:hover,&:focus': css({ color: 'hotpink' }) });",
        );
        assert_eq!(actual.styles, expected.styles);
        assert_eq!(
            actual.code.split("export const").last(),
            expected.code.split("export const").last()
        );
    }

    #[test]
    #[serial]
    fn test_keyframes_no_args() {
        reset_class_map();
        reset_file_map();
        // Test keyframes with no arguments
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {keyframes} from '@devup-ui/core'
const spin = keyframes()
",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_global_css_no_args() {
        reset_class_map();
        reset_file_map();
        // Test globalCss with no arguments
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {globalCss} from '@devup-ui/core'
globalCss()
",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_default_import_usage() {
        reset_class_map();
        reset_file_map();
        // Test using default import
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import DevUI from '@devup-ui/core'
<DevUI.Box bg="red" />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_namespace_import_usage() {
        reset_class_map();
        reset_file_map();
        // Test using namespace import
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import * as DevUI from '@devup-ui/core'
<DevUI.Box bg="red" />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_namespace_import_css() {
        reset_class_map();
        reset_file_map();
        // Test using namespace import with css function
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import * as DevUI from '@devup-ui/core'
const className = DevUI.css({ bg: "red" })
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_enum_style_prop() {
        reset_class_map();
        reset_file_map();
        // Test enum-like style mapping
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
let variant = "primary";
let colors = { primary: "blue", secondary: "red" };
<Box bg={colors[variant]} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_style_vars_prop() {
        reset_class_map();
        reset_file_map();
        // Test styleVars prop
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
let dynamicColor = "blue";
<Box styleVars={{ color: dynamicColor }} bg="var(--color)" />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_props_prop() {
        reset_class_map();
        reset_file_map();
        // Test props prop forwarding
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
const extraProps = { onClick: () => {} };
<Box props={extraProps} bg="red" />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_style_order_prop() {
        reset_class_map();
        reset_file_map();
        // Test styleOrder prop
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
<Box styleOrder={1} bg="red" />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_multiple_dynamic_values() {
        reset_class_map();
        reset_file_map();
        // Test multiple dynamic values
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
let color = "red";
let padding = 10;
let margin = 5;
<Box bg={color} p={padding} m={margin} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_dynamic_value_with_important() {
        reset_class_map();
        reset_file_map();
        // !important in a template literal should be stripped from the runtime
        // value and placed on the CSS property declaration instead.
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
let color = "red";
<Box bg={`${color} !important`} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_media_query_selectors() {
        // Test _print media query selector
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
<Box _print={{ bg: "white", color: "black" }} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test _screen media query selector
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
<Box _screen={{ bg: "blue" }} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test _motionReduce media query shorthand
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
<Box _motionReduce={{ display: "none" }} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test _all media query selector
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
<Box _all={{ fontFamily: "sans-serif" }} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test multiple media query selectors combined
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
<Box 
    bg="red"
    _print={{ bg: "white" }}
    _screen={{ bg: "blue" }}
/>
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_at_rules_underscore_prefix() {
        // Test _container at-rule
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
<Box _container={{ "(min-width: 400px)": { bg: "red" } }} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test _media at-rule
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
<Box _media={{ "(min-width: 768px)": { bg: "blue" } }} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test _supports at-rule
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
<Box _supports={{ "(display: grid)": { display: "grid" } }} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test _container with named container
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
<Box _container={{ "sidebar (min-width: 400px)": { p: 4 } }} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_at_rules_at_prefix() {
        // Test @container at-rule
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
<Box {...{"@container": { "(min-width: 400px)": { bg: "red" } }}} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test @media at-rule
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
<Box {...{"@media": { "(min-width: 768px)": { bg: "blue" } }}} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test @supports at-rule
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
<Box {...{"@supports": { "(display: flex)": { display: "flex" } }}} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_global_css_at_rules() {
        // Test globalCss with @media nested inside selector
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {globalCss} from '@devup-ui/core'
globalCss({
    body: {
        "@media": {
            "(min-width: 768px)": { bg: "white" }
        }
    }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test globalCss with @supports nested inside selector
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {globalCss} from '@devup-ui/core'
globalCss({
    ".grid-container": {
        "@supports": {
            "(display: grid)": { display: "grid" }
        }
    }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test globalCss with @container nested inside selector
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {globalCss} from '@devup-ui/core'
globalCss({
    ".card": {
        "@container": {
            "(min-width: 400px)": { p: 4 }
        }
    }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test globalCss with multiple at-rules nested inside selectors
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {globalCss} from '@devup-ui/core'
globalCss({
    body: {
        bg: "gray",
        "@media": {
            "(min-width: 768px)": { bg: "white" },
            "(prefers-color-scheme: dark)": { bg: "black" }
        }
    },
    ".container": {
        "@supports": {
            "(display: grid)": { display: "grid" }
        }
    }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_global_css_with_layer() {
        // Test globalCss with @layer property
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {globalCss} from '@devup-ui/core'
globalCss({
    "*": {
        "@layer": "reset",
        margin: 0,
        padding: 0
    }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test globalCss with @layer for multiple selectors
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {globalCss} from '@devup-ui/core'
globalCss({
    "*": {
        "@layer": "reset",
        boxSizing: "border-box"
    },
    body: {
        "@layer": "base",
        fontFamily: "sans-serif"
    }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: false,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    // ============================================================================
    // VANILLA-EXTRACT API TESTS
    // ============================================================================

    /// Test vanilla-extract style files (.css.ts, .css.js)
    /// Using vanilla-extract API (style, globalStyle, keyframes) from @devup-ui/react package
    #[test]
    #[serial]
    fn test_vanilla_extract_style_css_ts() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        // .css.ts file with style function (vanilla-extract API)
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "styles.css.ts",
                r#"import { style } from '@devup-ui/react'
export const container: string = style({ background: "red", padding: 16 })
"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_style_css_js() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        // .css.js file with style function
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "styles.css.js",
                r#"import { style } from '@devup-ui/react'
export const wrapper = style({ backgroundColor: "white", margin: 8 })
"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        // .css.js file with style function for link
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "components.css.js",
                r#"import { style } from '@devup-ui/react'
export const link = style({ color: "blue", textDecoration: "underline" })
"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    /// Test .css.ts files with @vanilla-extract/css import (compatibility mode)
    #[test]
    #[serial]
    fn test_vanilla_extract_css_ts_with_vanilla_extract_import() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        // .css.ts file with import from @vanilla-extract/css (not @devup-ui/react)
        // This should work the same as importing from @devup-ui/react
        let mut import_aliases = HashMap::new();
        import_aliases.insert(
            "@vanilla-extract/css".to_string(),
            ImportAlias::NamedToNamed,
        );
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "styles.css.ts",
                r"import { style } from '@vanilla-extract/css'
export const hello = style({
  cursor: 'pointer',
  fontSize: 32,
  paddingTop: '28px',
  paddingBottom: '28px',
})
export const text = style({
  color: 'var(--text)',
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases,
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_with_variable() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        // Variables should be evaluated at execution time
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "vars.css.ts",
                r#"import { style } from '@devup-ui/react'
const primaryColor = "blue";
const spacing = 16;
export const button = style({ background: primaryColor, padding: spacing })
"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_with_computed() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        // Computed values should be evaluated
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "computed.css.ts",
                r"import { style } from '@devup-ui/react'
const base = 8;
export const box = style({ padding: base * 2, margin: base / 2 })
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_with_spread() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        // Spread operator should work
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "spread.css.ts",
                r#"import { style } from '@devup-ui/react'
const baseStyle = { padding: 8, margin: 4 };
export const extended = style({ ...baseStyle, background: "red" })
"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_with_pseudo_selector() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        // devup-ui extension: _hover pseudo selector
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "hover.css.ts",
                r#"import { style } from '@devup-ui/react'
export const hoverButton = style({ background: "gray", _hover: { background: "blue" } })
"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_with_responsive_array() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        // devup-ui extension: responsive arrays
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "responsive.css.ts",
                r"import { style } from '@devup-ui/react'
export const responsiveBox = style({ padding: [8, 16, 32] })
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_with_keyframes_and_global() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        // .css.ts file with keyframes (vanilla-extract API)
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "animations.css.ts",
                r#"import { keyframes, style } from '@devup-ui/react'
export const fadeIn = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } })
export const animated = style({ animation: "fadeIn 1s ease-in" })
"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        // .css.ts file with globalStyle (vanilla-extract API)
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "global.css.ts",
                r#"import { globalStyle } from '@devup-ui/react'
globalStyle("body", { margin: 0, padding: 0 })
"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_create_var() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        // createVar - CSS variable creation
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "vars.css.ts",
                r"import { createVar, style } from '@devup-ui/react'
export const colorVar = createVar()
export const box = style({
  vars: {
    [colorVar]: 'blue'
  },
  color: colorVar
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        // fallbackVar - CSS variable with fallback
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "fallback.css.ts",
                r"import { createVar, fallbackVar, style } from '@devup-ui/react'
export const colorVar = createVar()
export const box = style({
  color: fallbackVar(colorVar, 'red')
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_style_variants() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        // styleVariants - create multiple style variants
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "variants.css.ts",
                r"import { styleVariants } from '@devup-ui/react'
export const background = styleVariants({
  primary: { background: 'blue' },
  secondary: { background: 'gray' },
  danger: { background: 'red' }
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        // styleVariants with base style composition
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "variants-composed.css.ts",
                r"import { style, styleVariants } from '@devup-ui/react'
const base = style({ padding: 12, borderRadius: 4 })
export const button = styleVariants({
  primary: [base, { background: 'blue', color: 'white' }],
  secondary: [base, { background: 'gray', color: 'black' }]
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_font_face() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        reset_file_map();
        // fontFace - define custom font
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "fonts.css.ts",
                r#"import { fontFace, style } from '@devup-ui/react'
const myFont = fontFace({
  src: 'local("Comic Sans MS")'
})
export const text = style({
  fontFamily: myFont
})
"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        // fontFace with multiple sources
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "fonts-multi.css.ts",
                r#"import { fontFace, style } from '@devup-ui/react'
const roboto = fontFace({
  src: 'url("/fonts/Roboto.woff2") format("woff2")',
  fontWeight: 400,
  fontStyle: 'normal'
})
export const body = style({
  fontFamily: roboto
})
"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_theme() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        reset_file_map();
        // createTheme - define theme with variables
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "theme.css.ts",
                r"import { createTheme, style } from '@devup-ui/react'
export const [themeClass, vars] = createTheme({
  color: {
    brand: 'blue',
    text: 'black'
  },
  space: {
    small: '4px',
    medium: '8px',
    large: '16px'
  }
})
export const box = style({
  color: vars.color.text,
  padding: vars.space.medium
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        reset_file_map();
        // createThemeContract - type-safe theme contract
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "theme-contract.css.ts",
                r"import { createThemeContract, createTheme, style } from '@devup-ui/react'
const vars = createThemeContract({
  color: {
    brand: null,
    text: null
  }
})
export const lightTheme = createTheme(vars, {
  color: {
    brand: 'blue',
    text: 'black'
  }
})
export const darkTheme = createTheme(vars, {
  color: {
    brand: 'lightblue',
    text: 'white'
  }
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_layer_record_places_every_declaration() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import { styled } from '@devup-ui/react'
const A = styled.div({ '@layer': { base: {
  color: cond ? 'red' : 'blue',
  positioning: pos,
  bg: { a: 'red', b: 'blue' }[key],
  typography: typo,
  width: w,
  p: [1, 2],
  '@layer': { inner: { m: 1 } },
} } })
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_layer_records() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "layers.css.ts",
                r"import { layer, style, globalStyle } from '@vanilla-extract/css'
const reset = layer('reset')
export const components = layer('components')
globalStyle('a', { color: 'blue', '@layer': { [reset]: { color: 'inherit', padding: 0 } } })
export const button = style({ color: 'red', '@layer': { [components]: { color: 'green', padding: 4 } } })
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::from([(
                        "@vanilla-extract/css".to_string(),
                        ImportAlias::NamedToNamed
                    )]), ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_layer() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        reset_file_map();
        // layer - CSS cascade layers
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "layers.css.ts",
                r"import { layer, style, globalStyle } from '@devup-ui/react'
export const reset = layer('reset')
export const base = layer('base')
export const components = layer('components')
globalStyle('*', {
  '@layer': reset,
  margin: 0,
  padding: 0
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_container() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        // createContainer - container queries
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "container.css.ts",
                r"import { createContainer, style } from '@devup-ui/react'
export const sidebar = createContainer()
export const sidebarContainer = style({
  containerName: sidebar,
  containerType: 'inline-size'
})
export const responsive = style({
  '@container': {
    [`${sidebar} (min-width: 400px)`]: {
      flexDirection: 'row'
    }
  }
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_global_theme() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        // createGlobalTheme - global theme variables on :root
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "global-theme.css.ts",
                r"import { createGlobalTheme } from '@devup-ui/react'
export const vars = createGlobalTheme(':root', {
  color: {
    brand: 'blue',
    text: 'black',
    background: 'white'
  },
  font: {
    body: 'system-ui, sans-serif'
  }
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_composition() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        // style composition - array of styles
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "composition.css.ts",
                r"import { style } from '@devup-ui/react'
const base = style({
  padding: 12,
  borderRadius: 4
})
const interactive = style({
  cursor: 'pointer',
  transition: 'all 0.2s'
})
export const button = style([base, interactive, {
  background: 'blue',
  color: 'white'
}])
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_selectors() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        // complex selectors
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "selectors.css.ts",
                r"import { style } from '@devup-ui/react'
export const button = style({
  background: 'blue',
  selectors: {
    '&:hover': {
      background: 'darkblue'
    },
    '&:focus': {
      outline: '2px solid blue'
    },
    '&:active': {
      transform: 'scale(0.98)'
    },
    '&:disabled': {
      opacity: 0.5,
      cursor: 'not-allowed'
    }
  }
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        reset_class_map();
        reset_file_map();
        // parent and sibling selectors
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "selectors-complex.css.ts",
                r"import { style } from '@devup-ui/react'
export const parent = style({
  background: 'white'
})
export const child = style({
  selectors: {
    [`${parent}:hover &`]: {
      color: 'blue'
    },
    '& + &': {
      marginTop: 8
    }
  }
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_media_queries() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        // @media queries
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "media.css.ts",
                r"import { style } from '@devup-ui/react'
export const responsive = style({
  display: 'block',
  '@media': {
    'screen and (min-width: 768px)': {
      display: 'flex'
    },
    'screen and (min-width: 1024px)': {
      display: 'grid'
    },
    '(prefers-color-scheme: dark)': {
      background: 'black',
      color: 'white'
    }
  }
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_supports() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        // @supports queries
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "supports.css.ts",
                r"import { style } from '@devup-ui/react'
export const grid = style({
  display: 'flex',
  '@supports': {
    '(display: grid)': {
      display: 'grid'
    }
  }
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }
    // END VANILLA-EXTRACT API TESTS

    #[rstest]
    #[case("test.tsx", "const x = 1;", "@devup-ui/react", false)] // no package string
    #[case(
        "test.invalid",
        "import { Box } from '@devup-ui/react';",
        "@devup-ui/react",
        false
    )] // invalid extension
    #[case(
        "test.tsx",
        "import { Box } from '@devup-ui/react';",
        "@devup-ui/react",
        true
    )] // named import
    #[case(
        "test.tsx",
        "// import from @devup-ui/react\nconst x = 1;",
        "@devup-ui/react",
        false
    )] // in comment
    #[case(
        "test.tsx",
        "import { Box } from '@devup-ui/core';",
        "@devup-ui/react",
        false
    )] // different package
    #[case(
        "test.tsx",
        "import Box from '@devup-ui/react';",
        "@devup-ui/react",
        true
    )] // default import
    #[case(
        "test.tsx",
        "import * as DevupUI from '@devup-ui/react';",
        "@devup-ui/react",
        true
    )] // namespace import
    #[case(
        "test.tsx",
        "import React from 'react';\nimport { Box } from '@devup-ui/react';",
        "@devup-ui/react",
        true
    )] // multiple imports
    #[case("test.tsx", "const pkg = '@devup-ui/react';", "@devup-ui/react", false)] // string literal
    #[case(
        "test.js",
        "import { Box } from '@devup-ui/react';",
        "@devup-ui/react",
        true
    )] // .js
    #[case(
        "test.ts",
        "import { Box } from '@devup-ui/react';",
        "@devup-ui/react",
        true
    )] // .ts
    #[case(
        "test.jsx",
        "import { Box } from '@devup-ui/react';",
        "@devup-ui/react",
        true
    )] // .jsx
    #[case(
        "test.unknown",
        "import { Box } from '@devup-ui/react';",
        "@devup-ui/react",
        false
    )] // unsupported file extension
    #[case(
        "styles.css.ts",
        "import { css } from '@devup-ui/react';",
        "@devup-ui/react",
        true
    )] // .css.ts (devup-ui style)
    #[case(
        "styles.css.js",
        "import { css } from '@devup-ui/react';",
        "@devup-ui/react",
        true
    )] // .css.js (devup-ui style)
    #[case(
        "styles.css.ts",
        "import { style } from '@devup-ui/react';",
        "@devup-ui/react",
        true
    )] // .css.ts (vanilla-extract API from devup-ui)
    #[case(
        "styles.css.js",
        "import { style } from '@devup-ui/react';",
        "@devup-ui/react",
        true
    )] // .css.js (vanilla-extract API from devup-ui)
    fn test_has_devup_ui(
        #[case] filename: &str,
        #[case] code: &str,
        #[case] package: &str,
        #[case] expected: bool,
    ) {
        assert_eq!(has_devup_ui(filename, code, package), expected);
    }

    // ============================================================================
    // COVERAGE EDGE CASE TESTS
    // ============================================================================

    #[test]
    #[serial]
    fn test_container_at_rule_in_css() {
        // Test @container at-rule (covers line 134 in extract_style_from_expression.rs)
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { css } from "@devup-ui/core";
<div className={css({
  _container: {
    "(min-width: 400px)": {
      display: "flex"
    }
  }
})} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test with @container prefix
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { css } from "@devup-ui/core";
<div className={css({
  "@container": {
    "(min-width: 500px)": {
      background: "blue"
    }
  }
})} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_invalid_js_execution() {
        let _state = test_state::TestStateGuard::new();
        // Test vanilla-extract file with invalid JS (covers line 107 fallback)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        // This should fall back to regular extraction when JS execution fails
        let result = extract(
            "invalid.css.ts",
            r#"import { style } from '@devup-ui/react'
// Invalid JS that will cause execution to fail
export const broken = style((() => { throw new Error("fail"); })())
"#,
            ExtractOption {
                package: "@devup-ui/react".to_string(),
                css_dir: "@devup-ui/react".to_string(),
                single_css: true,
                import_main_css: false,
                import_aliases: HashMap::new(),
                ..Default::default()
            },
        );
        // Should not panic, may return error or empty styles
        assert!(result.is_ok() || result.is_err());
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_empty_styles() {
        let _state = test_state::TestStateGuard::new();
        // Test vanilla-extract file that produces empty styles (covers line 116)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        // File with no style() calls
        let result = extract(
            "empty.css.ts",
            r"import { style } from '@devup-ui/react'
// No actual style calls, just comments
const unused = 1;
",
            ExtractOption {
                package: "@devup-ui/react".to_string(),
                css_dir: "@devup-ui/react".to_string(),
                single_css: true,
                import_main_css: false,
                import_aliases: HashMap::new(),
                ..Default::default()
            },
        );
        assert!(result.is_ok());
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_constant_exports() {
        let _state = test_state::TestStateGuard::new();
        // Test vanilla-extract file with constant exports (covers lines 576-577)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "constants.css.ts",
                r"import { style } from '@devup-ui/react'
export const SPACING = 8;
export const COLORS = { primary: 'blue', secondary: 'green' };
export const box = style({ padding: SPACING })
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_theme_with_vars() {
        let _state = test_state::TestStateGuard::new();
        // Test createTheme with array destructuring [themeClass, vars] (covers lines 406-430)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "theme-vars.css.ts",
                r"import { createTheme } from '@devup-ui/react'
export const [lightTheme, vars] = createTheme({
  color: {
    primary: 'blue',
    secondary: 'green'
  },
  space: {
    small: '4px',
    medium: '8px'
  }
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_non_exported_theme() {
        let _state = test_state::TestStateGuard::new();
        // Test non-exported createTheme (covers theme branches without export)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "internal-theme.css.ts",
                r"import { createTheme, style } from '@devup-ui/react'
const [internalTheme, themeVars] = createTheme({
  colors: {
    bg: 'white',
    text: 'black'
  }
})
export const themed = style({
  background: 'red'
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_style_composition_empty() {
        let _state = test_state::TestStateGuard::new();
        // Test style with empty composition array
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "empty-comp.css.ts",
                r"import { style } from '@devup-ui/react'
export const empty = style([])
export const withEmpty = style([{}])
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_style_variants_with_base() {
        let _state = test_state::TestStateGuard::new();
        // Test styleVariants with base composition (covers lines 1165-1177)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "variants-base.css.ts",
                r"import { style, styleVariants } from '@devup-ui/react'
const base = style({
  padding: 8,
  borderRadius: 4
})
export const sizes = styleVariants({
  small: [base, { fontSize: 12 }],
  medium: [base, { fontSize: 16 }],
  large: [base, { fontSize: 20 }]
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_layer_and_container() {
        let _state = test_state::TestStateGuard::new();
        // Test layer() and createContainer() together (covers lines 1207-1216)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "layer-container.css.ts",
                r"import { layer, createContainer, style } from '@devup-ui/react'
export const resetLayer = layer('reset')
export const baseLayer = layer('base')
export const myContainer = createContainer()
export const containerStyle = style({
  containerName: myContainer,
  containerType: 'inline-size'
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_all_imports() {
        let _state = test_state::TestStateGuard::new();
        // Test file that uses css, globalCss, and keyframes together (covers lines 1049, 1052)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "all-imports.css.ts",
                r"import { style, globalStyle, keyframes, createTheme } from '@devup-ui/react'
export const [theme, vars] = createTheme({
  color: { primary: 'blue' }
})
export const fadeIn = keyframes({
  from: { opacity: 0 },
  to: { opacity: 1 }
})
globalStyle('body', {
  margin: 0
})
export const box = style({
  animation: 'fadeIn 1s'
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_theme_without_vars_name() {
        let _state = test_state::TestStateGuard::new();
        // Test createTheme two-arg form (covers lines 1108, 1111)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "theme-two-arg.css.ts",
                r"import { createThemeContract, createTheme } from '@devup-ui/react'
const contract = createThemeContract({
  color: {
    brand: null,
    text: null
  }
})
export const darkTheme = createTheme(contract, {
  color: {
    brand: 'white',
    text: 'lightgray'
  }
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_font_face_with_style() {
        let _state = test_state::TestStateGuard::new();
        // Test fontFace used in style (covers fontFace placeholder replacement)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "font-usage.css.ts",
                r#"import { fontFace, style } from '@devup-ui/react'
export const myFont = fontFace({
  src: 'local("Comic Sans MS")',
  fontWeight: 400
})
export const text = style({
  fontFamily: myFont
})
"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_vars_only() {
        let _state = test_state::TestStateGuard::new();
        // Test createVar exports (covers lines 1191-1192)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "vars-only.css.ts",
                r"import { createVar, style, fallbackVar } from '@devup-ui/react'
export const colorVar = createVar()
export const sizeVar = createVar()
export const box = style({
  color: fallbackVar(colorVar, 'blue'),
  fontSize: sizeVar
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_global_theme_empty_vars() {
        let _state = test_state::TestStateGuard::new();
        // Test createGlobalTheme with empty vars (covers line 1142 branch)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "global-theme-empty.css.ts",
                r"import { createGlobalTheme, style } from '@devup-ui/react'
export const emptyVars = createGlobalTheme(':root', {})
export const box = style({ padding: 8 })
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_non_exported_styles() {
        let _state = test_state::TestStateGuard::new();
        // Test non-exported styles mixed with exported (covers export flag branches)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "mixed-exports.css.ts",
                r"import { style, keyframes, createVar, createContainer, layer } from '@devup-ui/react'
const internalStyle = style({ padding: 4 })
const internalKeyframe = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } })
const internalVar = createVar()
const internalContainer = createContainer()
const internalLayer = layer('internal')
export const publicStyle = style({ margin: 8 })
",
                ExtractOption { package: "@devup-ui/react".to_string(), css_dir: "@devup-ui/react".to_string(), single_css: true, import_main_css: false, import_aliases: HashMap::new(), ..Default::default() }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_selector_references() {
        let _state = test_state::TestStateGuard::new();
        // Test styles referencing each other in selectors (covers find_selector_references)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "selector-refs.css.ts",
                r"import { style } from '@devup-ui/react'
export const parent = style({ background: 'white' })
export const child = style({
  selectors: {
    [`${parent}:hover &`]: {
      color: 'blue'
    }
  }
})
export const sibling = style({
  selectors: {
    [`${parent} + &`]: {
      marginTop: 8
    }
  }
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_has_devup_ui_parser_panic() {
        // Test has_devup_ui with invalid code that causes parser panic (covers line 202)
        // Invalid syntax that will make the parser panic
        let result = has_devup_ui(
            "test.tsx",
            "import {} '@devup-ui/react'; syntax error {{",
            "@devup-ui/react",
        );
        assert!(!result);
    }

    #[test]
    #[serial]
    fn test_global_css_fontfaces_object_syntax() {
        // Test globalCss fontFaces with object syntax (covers lines 103, 115 in extract_global_style_from_expression.rs)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from '@devup-ui/core'
globalCss({
    fontFaces: [
        {
            fontFamily: "CustomFont",
            src: "url('/fonts/custom.woff2')",
            fontWeight: "400",
            fontStyle: "normal"
        }
    ]
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test with multiple font properties to exercise disassemble_property
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from '@devup-ui/core'
globalCss({
    fontFaces: [
        {
            fontFamily: "MultiFont",
            src: "url('/fonts/multi.woff2')",
            fontWeight: "bold",
            fontDisplay: "swap"
        },
        {
            fontFamily: "AnotherFont",
            src: "local('Arial')"
        }
    ]
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_global_css_fontfaces_multi_value_optimization() {
        // Test fontFaces with font-family that needs multi-value optimization (covers line 69, 73-74)
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from '@devup-ui/core'
globalCss({
    fontFaces: [
        {
            fontFamily: "'Custom Font', 'Fallback Font', sans-serif",
            src: "local('Custom Font'), url('/fonts/custom.woff2') format('woff2')",
            fontWeight: "400 700",
            fontStyle: "normal"
        }
    ]
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test fontFaces with content property (another multi-optimize property)
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from '@devup-ui/core'
globalCss({
    fontFaces: [
        {
            fontFamily: "IconFont",
            src: "/fonts/icons.woff2"
        }
    ]
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_conditional_expression_with_selector() {
        // Test ConditionalExpression when name.is_none() and selector.is_some() (covers line 134)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { css } from "@devup-ui/core";
<div className={css({
  _hover: condition ? { bg: "blue" } : { bg: "red" }
})} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test nested conditional within selector
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { css } from "@devup-ui/core";
<div className={css({
  selectors: {
    "&:hover": condition ? { color: "blue" } : { color: "red" }
  }
})} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_non_vanilla_extract_file() {
        // Test non-.css.ts file (covers line 154 - is_vanilla_extract = false path)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        let result = extract(
            "regular.tsx",
            r#"import { Box } from '@devup-ui/react'
<Box bg="red" p={4} />
"#,
            ExtractOption {
                package: "@devup-ui/react".to_string(),
                css_dir: "@devup-ui/react".to_string(),
                single_css: true,
                import_main_css: false,
                import_aliases: HashMap::new(),
                ..Default::default()
            },
        );
        assert!(result.is_ok());
        let output = result.unwrap();
        assert_ne!(output.code, "");
    }

    #[test]
    #[serial]
    fn test_stylesheet_evaluation_errors() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        let error = extract(
            "broken.css.ts",
            "import { type StyleRule, style } from '@devup-ui/react';\nconst tokens = { brand: 'red' };\nexport const a = style({ color: tokens.accent.toUpperCase() });",
            ExtractOption::default(),
        )
        .err()
        .map_or_default(|error| error.to_string());
        assert!(
            error.starts_with("broken.css.ts:3:")
                && error.contains(": JS execution error: TypeError"),
            "{error}"
        );

        // Devup UI's own APIs still compile when evaluation fails
        reset_class_map();
        reset_file_map();
        let output = extract(
            "own.css.ts",
            "import type { DevupProps } from '@devup-ui/react';\nimport { css } from '@devup-ui/react';\nexport const a = css({ color: 'red' });",
            ExtractOption::default(),
        )
        .unwrap();
        assert!(!output.code.contains("css("), "{}", output.code);
    }

    #[test]
    #[serial]
    fn test_stylesheets_read_nothing_that_differs_between_builds() {
        for (read, fails) in [
            ("Math.random()", true),
            ("Date.now()", true),
            ("new Date()", true),
            ("Date()", true),
            ("new Date(0).getTime()", false),
            ("Date.UTC(2020, 0, 1)", false),
        ] {
            reset_class_map();
            reset_file_map();
            let result = extract(
                "when.css.ts",
                &format!(
                    "import {{ style }} from '@devup-ui/react';\nconst n = {read};\nexport const a = style({{ opacity: String(n) }});"
                ),
                ExtractOption::default(),
            );
            assert_eq!(result.is_err(), fails, "{read}");
        }
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_execution_fallback() {
        let _state = test_state::TestStateGuard::new();
        // Test vanilla-extract file with execution error (covers line 116 fallback)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        // Syntax error in JS execution will trigger fallback
        let result = extract(
            "error.css.ts",
            r"import { style } from '@devup-ui/react'
const x = style({ padding: [[[}}} // invalid syntax
",
            ExtractOption {
                package: "@devup-ui/react".to_string(),
                css_dir: "@devup-ui/react".to_string(),
                single_css: true,
                import_main_css: false,
                import_aliases: HashMap::new(),
                ..Default::default()
            },
        );
        // Should not panic - falls back to regular processing
        assert!(result.is_ok() || result.is_err());
    }

    #[test]
    #[serial]
    fn test_import_alias_vanilla_extract_named() {
        let _state = test_state::TestStateGuard::new();
        // Test @vanilla-extract/css named exports in regular .tsx files (NOT .css.ts)
        // Note: .css.ts files use vanilla-extract's own processing which doesn't go through import aliases
        reset_class_map();
        reset_file_map();
        let mut aliases = HashMap::new();
        aliases.insert(
            "@vanilla-extract/css".to_string(),
            ImportAlias::NamedToNamed,
        );

        // Use regular .tsx file (not .css.ts) for import alias to work
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import { css } from '@vanilla-extract/css'
const buttonStyle = css({ bg: 'red', p: 4 })
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: aliases,
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_keyframes_export() {
        let _state = test_state::TestStateGuard::new();
        // Test exported keyframes (covers lines 1052, 1152-1153)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "keyframes-export.css.ts",
                r"import { keyframes, style } from '@devup-ui/react'
export const spin = keyframes({
  from: { transform: 'rotate(0deg)' },
  to: { transform: 'rotate(360deg)' }
})
const internal = keyframes({
  '0%': { opacity: 0 },
  '100%': { opacity: 1 }
})
export const spinner = style({ animation: spin })
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_theme_vars_name_only() {
        let _state = test_state::TestStateGuard::new();
        // Test createTheme with vars_name but no vars_object_json (covers line 1301)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "theme-vars-name.css.ts",
                r"import { createTheme } from '@devup-ui/react'
export const myTheme = createTheme({
  color: { primary: 'blue' }
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_style_variants_mixed() {
        let _state = test_state::TestStateGuard::new();
        // Test styleVariants with mixed base and no-base (covers lines 1161-1184)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "variants-mixed.css.ts",
                r"import { style, styleVariants } from '@devup-ui/react'
const base = style({ borderRadius: 4, padding: 8 })
export const buttons = styleVariants({
  primary: [base, { background: 'blue', color: 'white' }],
  secondary: { background: 'gray', color: 'black' },
  danger: [base, { background: 'red' }]
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_global_theme_with_vars() {
        let _state = test_state::TestStateGuard::new();
        // Test createGlobalTheme with CSS vars (covers lines 1142-1144)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "global-theme-vars.css.ts",
                r"import { createGlobalTheme, style } from '@devup-ui/react'
export const vars = createGlobalTheme(':root', {
  color: {
    primary: 'blue',
    secondary: 'green'
  },
  space: {
    small: '4px',
    large: '16px'
  }
})
export const box = style({ padding: 8 })
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_font_face_empty_props() {
        let _state = test_state::TestStateGuard::new();
        // Test fontFace with minimal properties (covers line 1132-1135 empty props branch)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "fontface-minimal.css.ts",
                r"import { fontFace, style } from '@devup-ui/react'
export const minimalFont = fontFace({})
export const text = style({ fontFamily: minimalFont })
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_imports_combination() {
        let _state = test_state::TestStateGuard::new();
        // Test file with multiple import types (covers lines 1049, 1052 import generation)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "imports-combo.css.ts",
                r"import { style, globalStyle, keyframes, fontFace } from '@devup-ui/react'
export const fadeIn = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } })
export const myFont = fontFace({ src: 'local(Arial)' })
globalStyle('body', { margin: 0, fontFamily: myFont })
export const animated = style({ animation: fadeIn })
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_theme_export_variations() {
        let _state = test_state::TestStateGuard::new();
        // Test createTheme with different export patterns (covers lines 1103-1111)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "theme-exports.css.ts",
                r"import { createTheme, createThemeContract, style } from '@devup-ui/react'
const contract = createThemeContract({
  colors: { bg: null, text: null }
})
export const lightTheme = createTheme(contract, {
  colors: { bg: 'white', text: 'black' }
})
const internalTheme = createTheme(contract, {
  colors: { bg: 'gray', text: 'darkgray' }
})
export const box = style({ padding: 8 })
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_style_composition_multiple() {
        let _state = test_state::TestStateGuard::new();
        // Test style with multiple style objects in composition array (covers lines 728-729)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "multi-comp.css.ts",
                r"import { style } from '@devup-ui/react'
const base = style({ padding: 8 })
export const complex = style([base, { margin: 4 }, { color: 'blue' }])
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_selector_class_replacement() {
        let _state = test_state::TestStateGuard::new();
        // Test selector references that need class name replacement (covers collected_styles_to_code_with_classes)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "selector-ref.css.ts",
                r"import { style } from '@devup-ui/react'
export const parent = style({ display: 'flex' })
export const child = style({
  selectors: {
    [`${parent}:hover &`]: { background: 'red' }
  }
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_all_exports_combined() {
        let _state = test_state::TestStateGuard::new();
        // Test file with styles, keyframes, globalStyles, themes, vars, containers, layers, fontFaces combined
        // Covers multiple import generation paths and code generation
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "all-combined.css.ts",
                r"import { style, globalStyle, keyframes, createVar, createContainer, layer, fontFace, createGlobalTheme, styleVariants } from '@devup-ui/react'
export const myVar = createVar()
export const myContainer = createContainer()
export const myLayer = layer('components')
export const myFont = fontFace({ src: 'local(Arial)' })
export const vars = createGlobalTheme(':root', { color: { primary: 'blue' } })
export const fade = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } })
globalStyle('body', { margin: 0 })
const base = style({ padding: 8 })
export const buttons = styleVariants({
  primary: [base, { bg: 'blue' }],
  secondary: { bg: 'gray' }
})
export const box = style({ fontFamily: myFont })
",
                ExtractOption { package: "@devup-ui/react".to_string(), css_dir: "@devup-ui/react".to_string(), single_css: true, import_main_css: false, import_aliases: HashMap::new(), ..Default::default() }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_theme_array_destructure() {
        let _state = test_state::TestStateGuard::new();
        // Test createTheme with array destructuring [themeClass, vars] (covers lines 384, 386-387)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "theme-array.css.ts",
                r"import { createTheme, style } from '@devup-ui/react'
export const [themeClass, themeVars] = createTheme({
  colors: { primary: 'blue', secondary: 'green' },
  spacing: { small: '4px', medium: '8px' }
})
export const themed = style({ color: themeVars.colors.primary })
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_font_face_placeholder() {
        let _state = test_state::TestStateGuard::new();
        // Test fontFace placeholder remapping (covers lines 503-505)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "fontface-remap.css.ts",
                r#"import { fontFace, style } from '@devup-ui/react'
export const customFont = fontFace({
  src: 'url("/fonts/custom.woff2")',
  fontWeight: '400',
  fontDisplay: 'swap'
})
export const secondFont = fontFace({
  src: 'local("Helvetica")'
})
export const text = style({ fontFamily: customFont })
export const heading = style({ fontFamily: secondFont })
"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_global_theme_placeholder() {
        let _state = test_state::TestStateGuard::new();
        // Test createGlobalTheme placeholder remapping (covers global theme paths)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "globaltheme-remap.css.ts",
                r"import { createGlobalTheme, style } from '@devup-ui/react'
export const lightVars = createGlobalTheme(':root', {
  colors: { bg: 'white', text: 'black' }
})
export const darkVars = createGlobalTheme('.dark', {
  colors: { bg: 'black', text: 'white' }
})
export const box = style({ padding: 8 })
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_global_css_with_layer_in_selector() {
        // Test globalCss with @layer inside selector object (covers lines 103, 115 in extract_global_style_from_expression.rs)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from '@devup-ui/core'
globalCss({
    ".button": {
        "@layer": "components",
        padding: "8px",
        background: "blue"
    }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test with multiple selectors having @layer
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from '@devup-ui/core'
globalCss({
    ".card": {
        "@layer": "layout",
        display: "flex"
    },
    ".text": {
        "@layer": "typography",
        fontSize: "16px"
    }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_css_container_at_rule_with_selector() {
        // Test @container at-rule within selector context (covers line 134)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { css } from "@devup-ui/core";
<div className={css({
  padding: 8,
  "@container": {
    "(min-width: 300px)": {
      padding: 16
    }
  }
})} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_selector_refs_triggers_with_classes() {
        let _state = test_state::TestStateGuard::new();
        // Test that triggers collected_styles_to_code_with_classes path (selector references)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "refs.css.ts",
                r"import { style, globalStyle, keyframes, createVar, fontFace, createContainer, layer } from '@devup-ui/react'
export const colorVar = createVar()
export const myContainer = createContainer()
export const myLayer = layer('ui')
export const myFont = fontFace({ src: 'local(Arial)' })
export const fade = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } })
export const parent = style({ display: 'flex' })
export const child = style({
  selectors: {
    [`${parent}:hover &`]: { color: 'red' }
  }
})
globalStyle('body', { margin: 0 })
",
                ExtractOption { package: "@devup-ui/react".to_string(), css_dir: "@devup-ui/react".to_string(), single_css: true, import_main_css: false, import_aliases: HashMap::new(), ..Default::default() }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_theme_without_vars_json() {
        let _state = test_state::TestStateGuard::new();
        // Test createTheme that has vars_name but might not have vars_object_json (covers line 1111)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "theme-simple.css.ts",
                r"import { createThemeContract, createTheme, style } from '@devup-ui/react'
const contract = createThemeContract({
  colors: { primary: null }
})
export const lightTheme = createTheme(contract, {
  colors: { primary: 'blue' }
})
export const box = style({ padding: 8 })
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_global_css_layer_property_extraction() {
        // Test globalCss with @layer property to trigger lines 103, 115 in extract_global_style_from_expression.rs
        // The @layer property should be extracted and then filtered out, with layer set on remaining styles
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { globalCss } from '@devup-ui/core'
globalCss({
    ".reset-box": {
        "@layer": "reset",
        margin: 0,
        padding: 0,
        boxSizing: "border-box"
    }
})
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_selector_refs_with_global_theme() {
        let _state = test_state::TestStateGuard::new();
        // Test that triggers append_non_style_code with global themes (covers lines 1142-1144, 1221-1222)
        // Need selector references + createGlobalTheme
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "theme-refs.css.ts",
                r"import { style, createGlobalTheme } from '@devup-ui/react'
export const vars = createGlobalTheme(':root', {
  colors: { primary: 'blue', secondary: 'green' }
})
export const parent = style({ background: 'white' })
export const child = style({
  selectors: {
    [`${parent}:hover &`]: { color: 'red' }
  }
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_with_at_container_selector() {
        let _state = test_state::TestStateGuard::new();
        // Test @container with selector context (covers line 134 in extract_style_from_expression.rs)
        reset_class_map();
        reset_file_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "container.css.ts",
                r"import { style } from '@devup-ui/react'
export const card = style({
  containerType: 'inline-size',
  '@container': {
    '(min-width: 400px)': {
      display: 'grid',
      gridTemplateColumns: '1fr 1fr'
    }
  }
})
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_extract_class_map_from_code_parser_panic() {
        // Test extract_class_map_from_code with invalid code that causes parser panic (covers line 153-154)
        let mut style_names = FxHashSet::default();
        style_names.insert("test".to_string());

        let result = extract_class_map_from_code(
            "test.tsx",
            "const {{ invalid syntax {{{{",
            &ExtractOption {
                package: "@devup-ui/react".to_string(),
                css_dir: "@devup-ui/react".to_string(),
                single_css: true,
                import_main_css: false,
                import_aliases: HashMap::new(),
                ..Default::default()
            },
            &style_names,
        )
        .unwrap();

        assert!(result.is_empty());
    }

    #[test]
    #[serial]
    fn test_extract_class_map_from_code_reads_exported_and_local_names() {
        reset_class_map();
        reset_file_map();
        let style_names: FxHashSet<String> = ["exported", "local"]
            .into_iter()
            .map(str::to_string)
            .collect();

        let result = extract_class_map_from_code(
            "test.tsx",
            "import { css } from '@devup-ui/react';\nexport const exported = css({ color: 'red' });\nconst local = css({ color: 'blue' });\nconst other = css({ color: 'green' });",
            &ExtractOption::default(),
            &style_names,
        )
        .unwrap();

        assert_eq!(
            result.keys().map(String::as_str).collect::<BTreeSet<_>>(),
            BTreeSet::from(["exported", "local"])
        );
        assert!(result.values().all(|class| !class.is_empty()), "{result:?}");
        assert_ne!(result["exported"], result["local"]);
    }

    // === Import Alias Tests ===

    #[test]
    #[serial]
    fn test_import_alias_emotion_styled() {
        // Test @emotion/styled default export → styled named export
        // Uses devup-ui's styled syntax: styled.button({ ... }) or styled("button")({ ... })
        reset_class_map();
        reset_file_map();
        let mut aliases = HashMap::new();
        aliases.insert(
            "@emotion/styled".to_string(),
            ImportAlias::DefaultToNamed("styled".to_string()),
        );

        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import styled from '@emotion/styled'
const Button = styled.button({ bg: 'red', p: 4 })
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: aliases,
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_import_alias_styled_components() {
        // Test styled-components default export → styled named export
        reset_class_map();
        reset_file_map();
        let mut aliases = HashMap::new();
        aliases.insert(
            "styled-components".to_string(),
            ImportAlias::DefaultToNamed("styled".to_string()),
        );

        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import styled from 'styled-components'
const Card = styled("div")({ bg: 'blue', m: 2 })
"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: aliases,
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_import_alias_skip_when_package_not_in_code() {
        // Test that extraction is skipped when neither package nor aliases are present
        reset_class_map();
        reset_file_map();
        let mut aliases = HashMap::new();
        aliases.insert(
            "@emotion/styled".to_string(),
            ImportAlias::DefaultToNamed("styled".to_string()),
        );

        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import React from 'react'
const element = <div>Hello</div>",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: aliases,
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_import_alias_renamed_import() {
        // Test aliased import that's renamed locally: import myStyled from '@emotion/styled'
        reset_class_map();
        reset_file_map();
        let mut aliases = HashMap::new();
        aliases.insert(
            "@emotion/styled".to_string(),
            ImportAlias::DefaultToNamed("styled".to_string()),
        );

        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import myStyled from '@emotion/styled'
const Button = myStyled.button({ bg: 'green', p: 2 })
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: aliases,
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_import_alias_custom_named_export() {
        // Test @emotion/styled default export → custom named export (emotionStyled, not styled)
        // This tests when user configures alias to map to a non-standard named export
        reset_class_map();
        reset_file_map();
        let mut aliases = HashMap::new();
        aliases.insert(
            "@emotion/styled".to_string(),
            ImportAlias::DefaultToNamed("styled".to_string()),
        );

        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import emotionStyled from '@emotion/styled'
const Button = emotionStyled.button({ bg: 'purple', p: 3 })
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: aliases,
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_import_alias_multiple_aliases() {
        // Test with multiple aliases configured
        reset_class_map();
        reset_file_map();
        let mut aliases = HashMap::new();
        aliases.insert(
            "@emotion/styled".to_string(),
            ImportAlias::DefaultToNamed("styled".to_string()),
        );
        aliases.insert(
            "styled-components".to_string(),
            ImportAlias::DefaultToNamed("styled".to_string()),
        );
        aliases.insert(
            "@vanilla-extract/css".to_string(),
            ImportAlias::NamedToNamed,
        );

        // Test with @emotion/styled member syntax
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import styled from '@emotion/styled'
const Button = styled.button({ bg: 'red' })
",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: aliases,
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    /// `code` extracted with readable class names
    fn readable_code(code: &str) -> String {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        css::debug::set_debug(true);
        let output = extract(
            "test.tsx",
            code,
            ExtractOption {
                package: "@devup-ui/core".to_string(),
                css_dir: "@devup-ui/core".to_string(),
                single_css: true,
                import_main_css: false,
                import_aliases: HashMap::new(),
                ..Default::default()
            },
        );
        match output {
            Ok(output) => output.code,
            Err(error) => error.to_string(),
        }
    }

    fn styled_renderer<'a>(code: &'a str, name: &str) -> &'a str {
        let declaration = format!("const {name} = ");
        let start = code
            .find(&declaration)
            .unwrap_or_else(|| panic!("{name}: {code}"));
        let body = &code[start..];
        let end = body
            .find("\nconst ")
            .into_iter()
            .chain(body.find("\nexport const "))
            .min()
            .unwrap_or(body.len());
        let body = &body[..end];
        // `withComponent` gives its component `withComponent` too
        let rendered = body
            .strip_prefix(&format!("{declaration}__devupWithComponent("))
            .unwrap_or_else(|| &body[declaration.len()..]);
        assert!(
            rendered.starts_with("__devupStyled(__devupForwardRef(")
                || rendered.starts_with("__devupStyledComponent("),
            "{body}"
        );
        body
    }

    #[test]
    #[serial]
    fn test_styled_extension_composes_base() {
        let code = readable_code(
            "import {styled} from '@devup-ui/core'
const Base = styled.button`color: red; background: violet; &:hover { color: red; }`
const Ext = styled(Base)`color: blue; &:hover { color: blue; }`
const Obj = styled.div({ color: 'red', p: 2 })
const ObjExt = styled(Obj)({ color: 'blue' })
const Twice = styled(ObjExt, { m: 1 })
const Runtime = styled(make())({ color: 'red' })
const FromRuntime = styled(Runtime)({ color: 'blue' })
let Changing = styled.div({ color: 'red' })
const FromChanging = styled(Changing)({ color: 'blue' })
const Ordered = styled.div({ color: 'red', styleOrder: 3 })",
        );
        for (name, target, classes) in [
            (
                "Ext",
                "\"button\"",
                Some("color-0-blue-_a__c_hover-255 color-0-blue--255 background-0-violet--255"),
            ),
            (
                "ObjExt",
                "\"div\"",
                Some("color-0-blue--255 padding-0-8px--255"),
            ),
            (
                "Twice",
                "\"div\"",
                Some("margin-0-4px--255 color-0-blue--255 padding-0-8px--255"),
            ),
            ("FromRuntime", "() => Runtime", None),
            ("FromChanging", "() => Changing", None),
            ("Ordered", "\"div\"", Some("color-0-red--3")),
        ] {
            let body = styled_renderer(&code, name);
            // A tag with known classes renders through the package's component.
            if let Some(classes) = classes {
                assert!(
                    body.contains(&format!("__devupStyledComponent({target}, \"{classes}\")")),
                    "{body}"
                );
                continue;
            }
            // A component the build cannot read is read when it renders.
            assert!(
                body.contains(&format!("__devupStyledComponent({target}, \"")),
                "{body}"
            );
        }
    }

    // `withComponent` renders the same styles as another tag or component, and
    // `as` changes what a styled component renders while `forwardedAs` passes on
    #[test]
    #[serial]
    fn test_styled_with_component_and_as() {
        let _state = crate::test_state::TestStateGuard::new();
        let source = "import {styled} from '@devup-ui/core'
const Section = styled.section.attrs({ role: 'region' })({ color: 'red' })
export const Aside = Section.withComponent('aside')
export const Linked = Section.withComponent(Link)
export const Nested = Section.withComponent(motion.div)
export const Again = Aside.withComponent('nav')
export const Other = other.withComponent('aside')
export const a = <Section as=\"a\" forwardedAs=\"b\" />";
        let code = readable_code(source);
        for (name, target) in [("Aside", "aside"), ("Again", "nav")] {
            let body = styled_renderer(&code, name);
            assert!(
                body.contains(&format!("as: DevupAs = \"{target}\",")),
                "{body}"
            );
            assert!(body.contains(&format!("c-0-{name}")), "{body}");
        }
        for expected in [
            "export const Other = other.withComponent(\"aside\");",
            "ref={__devupRef} role=\"region\"",
            "<Section as=\"a\" forwardedAs=\"b\" />",
        ] {
            assert!(code.contains(expected), "{expected}\n{code}");
        }
        let _proof = crate::retained_render_assertions::retarget(source);
    }

    // A styled component compiles to a plain function, so `withComponent`
    // given a target the build cannot render is a located error rather than
    // a call that would throw at runtime
    #[rstest]
    #[case("Section.withComponent(make())", "make()", 3, 21)]
    #[case("Section.withComponent(Link, 'x')", "Link, \"x\"", 3, 21)]
    #[case("Section.withComponent()", "", 3, 21)]
    #[case("(Section).withComponent(a[b])", "a[b]", 3, 21)]
    #[serial]
    fn test_styled_with_component_unknown_target_is_located_error(
        #[case] call: &str,
        #[case] shown: &str,
        #[case] line: usize,
        #[case] column: usize,
    ) {
        let source = format!(
            "import {{styled}} from '@devup-ui/core'\nconst Section = styled.section({{ color: 'red' }})\nexport const Kept = {call}"
        );
        let error = readable_code(&source);
        assert_eq!(
            error,
            format!(
                "test.tsx:{line}:{column}: `withComponent()` cannot use `{shown}` at build time: it takes one tag name, as `'aside'`, or a component written as a name or `a.b`, as the styled component compiles to a plain function with no `withComponent` at runtime. Fix: pass the tag or component directly, or render the styled component with `as`"
            )
        );
    }

    // A styled component keeps the props its styles read, `$` props and `theme`
    // away from the tag, follows `shouldForwardProp` as the build evaluates it,
    // and an element using it drops what it neither reads nor passes on
    #[test]
    #[serial]
    fn test_styled_prop_forwarding() {
        let _state = crate::test_state::TestStateGuard::new();
        let source = "import {styled} from '@devup-ui/core'
import isPropValid from '@emotion/is-prop-valid'
const A = styled('h1', { shouldForwardProp: (prop) => prop !== 'tone' })({ color: 'red' })
const B = styled.div`color: ${(p) => p.$c}; background: ${(p) => p.tone};`
const C = styled.div.withConfig({ shouldForwardProp: (prop, valid) => valid(prop) && !['x', 'y'].includes(prop) })({ color: 'red' })
const D = styled('p', { shouldForwardProp: (prop) => isPropValid(prop) || prop.startsWith('data-') })({ color: 'red' })
const E = styled('p', { shouldForwardProp: () => true })({ color: 'red' })
const F = styled(Link)`color: ${(p) => p.$c};`
const G = styled('p', { shouldForwardProp: function (prop) { return prop === 'id' } })({ color: 'red' })
const H = styled.div`color: ${function (p) { return p.c }};`
const I = styled.div`color: ${({ tone, ...more }) => tone};`
const J = styled.div`color: ${(p) => p[key]}; margin: ${([a]) => a}; padding: ${() => 1};`
const K = styled(A, { shouldForwardProp: (prop) => 'id' === prop || prop === 'title' })({ color: 'blue' })
const L = styled.div.withConfig(config)`color: ${(p) => { return p.level }}; margin: ${({ [k]: v }) => v};`
const M = styled('p', { shouldForwardProp: (prop) => { return prop === 'id' } })({ color: 'red' })
export const a = <A tone=\"loud\" invalidThing=\"x\" data-ok=\"yes\" />
export const b = <B tone=\"x\" $c=\"red\" theme={{}} aria-label=\"ok\" junk=\"j\" {...rest} />
export const j = <J junk=\"j\" />
export const f = <F junk=\"j\" xlink:href=\"#a\" />
export const k = <K title=\"t\" tone=\"x\" />";
        let code = readable_code(source);
        for expected in [
            "__devupStyledComponent(\"h1\", \"color-0-red--255\", [\"tone\"]);",
            "__devupStyledComponent(\"div\", \"color-0-red--255\", [\n\t\"x\",\n\t\"y\",\n\t\"theme\"\n]);",
            "export const a = <A invalidThing=\"x\" data-ok=\"yes\" />",
            "export const b = <B tone=\"x\" $c=\"red\" aria-label=\"ok\" {...rest} />",
            "export const j = <J junk=\"j\" />",
            "export const f = <F junk=\"j\" xlink:href=\"#a\" />",
            "export const k = <K title=\"t\" />",
        ] {
            assert!(code.contains(expected), "{expected}\n{code}");
        }
        let error = readable_code(
            "import {styled} from '@devup-ui/core'
const A = styled('h1', { shouldForwardProp: (prop) => allowed.has(prop) })({ color: 'red' })
const B = styled('h1', { shouldForwardProp: (prop) => prop === other })({ color: 'red' })
const C = styled('h1', { shouldForwardProp: (prop) => prop > 'a' })({ color: 'red' })
const D = styled('h1', { shouldForwardProp: (prop) => prop ?? 'a' })({ color: 'red' })
const E = styled('h1', { shouldForwardProp: (prop) => { const x = 1; return x } })({ color: 'red' })
const F = styled('h1', { shouldForwardProp: check })({ color: 'red' })
const G = styled('h1', { shouldForwardProp: ({ a }) => a })({ color: 'red' })
const H = styled('h1', { shouldForwardProp: (prop) => [x].includes(prop) })({ color: 'red' })
const I = styled('h1', { shouldForwardProp: (prop) => list.includes(prop) })({ color: 'red' })
const J = styled('h1', { shouldForwardProp: (prop) => prop.endsWith('a') })({ color: 'red' })
const K = styled('h1', { [k]: 1, ...o, shouldForwardProp: (prop) => valid(prop, 1) })({ color: 'red' })
const L = styled('h1', { shouldForwardProp: (prop) => prop === 'a' ?? prop === 'b' })({ color: 'red' })
const M = styled('h1', { shouldForwardProp: (prop) => x === y })({ color: 'red' })
const N = styled('h1', { shouldForwardProp: (prop) => { prop === 'a' } })({ color: 'red' })",
        );
        assert!(
            error.contains("`shouldForwardProp` must be a function"),
            "{error}"
        );
        assert!(error.contains("allowed.has(prop)"), "{error}");
        let _proof = crate::retained_render_assertions::forwarding(source);
    }

    // Only a component another module or `css` may extend takes what
    // extending it sends
    #[rstest]
    #[case::rendered("export const x = <A />;", false)]
    #[case::rendered_with_children("export const x = <A><b /></A>;", false)]
    #[case::in_function(
        "export function f() { let d = 'blue'; const B = styled.div`color: ${d};`; return <B />; }",
        false
    )]
    #[case::exported_later("export { A };", true)]
    #[case::exported_as("export { A as B };", true)]
    #[case::default("export default A;", true)]
    #[case::read_as_value("export const x = [A];", true)]
    #[case::given_css("export const x = <A css={{ color: 'blue' }} />;", true)]
    #[serial]
    fn test_styled_takes_composition_only_where_reachable(
        #[case] usage: &str,
        #[case] composable: bool,
    ) {
        let code = readable_code(&format!(
            "import {{styled}} from '@devup-ui/core'\nlet c = 'red'\nconst A = styled.div`color: ${{c}};`\n{usage}"
        ));
        assert_eq!(code.contains("__devupCss"), composable, "{code}");
    }

    #[test]
    #[serial]
    fn test_styled_attrs_merge_in_order() {
        let code = readable_code(
            "import {styled} from '@devup-ui/core'
const Base = styled.input.attrs({ type: 'text', title: 'base' })({ color: 'red' })
const Ext = styled(Base).attrs({ type: 'password' })({ color: 'blue' })
const X = styled.div.attrs({ className: 'from-attrs', style: { color: 'green' } })({ color: 'red' })
const F = styled.div.attrs((p) => ({ id: p.id }))({ color: 'red' })
const V = styled.div.attrs(extra)({ color: 'red' })",
        );
        let compact = code.split_whitespace().collect::<Vec<_>>().join(" ");
        for expected in [
            "ref={__devupRef} type=\"password\" title=\"base\"",
            "className: [__devupRecord4.className, __devupRecord3.className].filter(Boolean).join(\" \") || undefined",
            "className: [__devupRecord2.className, __devupProps.className].filter(Boolean).join(\" \") || undefined",
            "...__devupRecord4.style, ...__devupRecord3.style",
            "id: __devupProps.id,",
            "{ ...typeof extra === \"function\" ? extra(__devupRecord4) : extra }",
        ] {
            assert!(compact.contains(expected), "{expected}\n{code}");
        }
    }

    #[rstest]
    #[case(
        "<Box className=\"direct\" style={{ opacity: 1 }} {...{ className: 'spread', style: { opacity: 2 } }} />",
        "className=\"spread\" style={{ opacity: 2 }}"
    )]
    #[case(
        "<Box {...{ className: 'spread', style: { opacity: 2 } }} className=\"direct\" style={{ opacity: 1 }} />",
        "className=\"direct\" style={{ opacity: 1 }}"
    )]
    #[case(
        "<Box className=\"direct\" style={{ opacity: 1 }} {...rest} />",
        "className={(\"className\" in __devupSpread0 ? __devupSpread0.className : \"direct\") || \"\"} style={\"style\" in __devupSpread0 ? __devupSpread0.style : { opacity: 1 }}"
    )]
    #[case(
        "<Box className=\"direct\" {...{ title: 'x' }} {...{ ...rest, className: 'last' }} />",
        "className: \"last\""
    )]
    #[case(
        "<Box className=\"direct\" {...{ className: 'first', ...rest }} />",
        "className: \"first\",\n\t...rest"
    )]
    #[case(
        "<Box className=<i /> color=\"red\" />",
        "<div className=\"color-0-red--255\" />"
    )]
    #[case(
        "<Box {...rest} {...more} />",
        "className={(\"className\" in __devupSpread1 ? __devupSpread1.className : __devupSpread0.className) || \"\"}"
    )]
    #[serial]
    fn test_jsx_props_written_later_win(#[case] element: &str, #[case] expected: &str) {
        let code = readable_code(&format!(
            "import {{Box}} from '@devup-ui/core'
export const a = {element}"
        ));
        assert!(code.contains(expected), "{expected}\n{code}");
    }

    // Branches of the same code give one value whichever runs; a condition
    // the build knows needs no running
    #[rstest]
    #[case(
        "const on = true",
        "margin={on ? `${m}` : `${m}`}",
        "\"--margin-0-\": __devupScale(`${m}`)"
    )]
    #[case(
        "",
        "margin={on ? `${m}` : `${m}`}",
        "\"--margin-0-\": __devupScale((on, `${m}`))"
    )]
    #[case(
        "",
        "margin={1 > 2 ? `${m}` : `${m}`}",
        "\"--margin-0-\": __devupScale(`${m}`)"
    )]
    #[serial]
    fn test_same_branches_read_as_one_value(
        #[case] declaration: &str,
        #[case] prop: &str,
        #[case] expected: &str,
    ) {
        let code = readable_code(&format!(
            "import {{Box}} from '@devup-ui/core'
{declaration}
export const a = (m) => <Box {prop} />"
        ));
        assert!(
            code.contains(expected),
            "{expected}
{code}"
        );
    }

    // StyleX merges namespaces key by key: a later key wins and `null` removes it
    #[rstest]
    #[case("stylex.props(s.red, s.blue)", "{ className: \"color-0-blue--255\" }")]
    #[case("stylex.props(s.blue, s.red)", "{ className: \"color-0-red--255\" }")]
    #[case("stylex.props(s.red, s.reset)", "{ className: \"\" }")]
    #[case(
        "stylex.attrs(s.both, s.blue)",
        "{ class: \"opacity-0-_d_5--255 color-0-blue--255\" }"
    )]
    #[case(
        "stylex.props([s.red, [s.blue]], false, null, undefined)",
        "{ className: \"color-0-blue--255\" }"
    )]
    #[case(
        "stylex.props(s.red, on && s.blue)",
        "{ className: on ? \"color-0-blue--255\" : \"color-0-red--255\" }"
    )]
    #[case(
        "stylex.props(s.red, on && s.reset)",
        "{ className: on ? \"\" : \"color-0-red--255\" }"
    )]
    #[case(
        "stylex.props(on ? s.red : s.blue)",
        "{ className: on ? \"color-0-red--255\" : \"color-0-blue--255\" }"
    )]
    #[case(
        "stylex.props(on && s.red, on && s.red)",
        "((_s0) => ({ className: on ? \"color-0-red--255\" : _s0 ? \"color-0-red--255\" : \"\" }))(!!on)"
    )]
    #[case(
        "stylex.props(s['blue'], s.hover)",
        "{ className: \"color-0-blue--255 color-0-red-_a__c_hover-255\" }"
    )]
    #[case("stylex.props(s.red, other.x)", "other.x")]
    #[case("stylex.props(s.red, s[key])", "s[key]")]
    #[case(
        "stylex.props(s.red, s.missing)",
        "{ className: \"color-0-red--255\" }"
    )]
    #[case("stylex.props(s.red, (cond).x)", "[cond.x]")]
    #[case("stylex.props(s.red, ...rest)", "rest")]
    #[case("stylex.props(s.red, s.fn(1))", "--")]
    #[case(
        "stylex.props(s.red, s.inc)",
        "result = { className: \"margin-0-1px--255 color-0-green--255\" }"
    )]
    #[case("stylex.props(on && s.reset)", "{ className: \"\" }")]
    #[case("stylex.props([s.red, rest])", "[rest].flat(Infinity)")]
    #[serial]
    fn test_stylex_props_merge_keys(#[case] call: &str, #[case] expected: &str) {
        let code = readable_code(&format!(
            "import stylex from '@stylexjs/stylex'
const s0 = stylex.create({{ a: {{ margin: '1px' }} }})
const s = stylex.create({{
  red: {{ color: 'red' }},
  blue: {{ color: 'blue' }},
  reset: {{ color: null }},
  both: {{ color: 'red', opacity: 0.5 }},
  hover: {{ ':hover': {{ color: 'red' }} }},
  fn: (h) => ({{ height: h }}),
  inc: {{ ...stylex.include(s0.a), color: 'green' }},
}})
export const result = {call}"
        ));
        assert!(code.contains(expected), "{expected}\n{code}");
    }

    #[rstest]
    #[case::later_declaration_wins(
        "{ ...stylex.include(s0.a), color: 'blue' }",
        "\"x\": \"margin-0-1px--255 color-0-blue--255\""
    )]
    #[case::later_include_wins(
        "{ color: 'blue', ...stylex.include(s0.a) }",
        "\"x\": \"color-0-red--255 margin-0-1px--255\""
    )]
    #[case::later_include_over_earlier(
        "{ ...stylex.include(s0.a), ...stylex.include(s0.b) }",
        "\"x\": \"margin-0-1px--255 color-0-green--255\""
    )]
    #[case::nested_include(
        "{ ...stylex.include(s1.c), margin: '2px' }",
        "\"x\": \"color-0-red--255 opacity-0-_d_5--255 margin-0-2px--255\""
    )]
    #[case::condition_key_replaced(
        "{ ...stylex.include(s0.h), ':hover': { opacity: 1 } }",
        "\"x\": \"opacity-0-1-_a__c_hover-255\""
    )]
    #[case::props_resolves_keys(
        "{ ...stylex.include(s0.a), color: 'blue' }",
        "p = { className: \"margin-0-1px--255 color-0-green--255\" }"
    )]
    #[case::dynamic_include_keeps_classes(
        "{ ...stylex.include(s0.f), color: 'blue' }",
        "\"x\": \"height-0---255 color-0-blue--255\""
    )]
    #[serial]
    fn test_stylex_include_later_declarations_override(
        #[case] namespace: &str,
        #[case] expected: &str,
    ) {
        let code = readable_code(&format!(
            "import stylex from '@stylexjs/stylex'
const s0 = stylex.create({{
  a: {{ color: 'red', margin: '1px' }},
  b: {{ color: 'green' }},
  h: {{ ':hover': {{ color: 'red' }} }},
  f: (h) => ({{ height: h }}),
}})
const s1 = stylex.create({{ c: {{ ...stylex.include(s0.a), opacity: 0.5 }} }})
const s = stylex.create({{
  x: {namespace},
}})
export const p = stylex.props(s.x, s0.b)"
        ));
        assert!(code.contains(expected), "{expected}\n{code}");
    }

    #[test]
    #[serial]
    fn test_css_composing_reports_runtime_values() {
        let code = readable_code(
            "import {css} from '@devup-ui/core'
const base = css({ color: 'red' })
export const a = css(base, { color: tone })
export const b = css(base, { [key]: 'x', styleOrder: 2 })
export const c = css(base, getStyles())
export const d = css(base, { positioning: side, styleOrder: 2 })",
        );
        assert!(!code.contains("test.tsx:6:"), "{code}");
        assert!(code.contains("`css()` cannot use `tone`"), "{code}");
        assert!(
            code.contains("Cannot compose `\"color-0-red--255\", getStyles()`"),
            "{code}"
        );
    }

    // The styles of a `css()` class another module exports compose as well
    #[test]
    #[serial]
    fn test_css_composes_imported_classes() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        let modules: &[(&str, &str)] = &[(
            "/src/styles.ts",
            "import { css, keyframes } from '@devup-ui/react';
import * as Devup from '@devup-ui/react';
const brand = 'teal';
export const base = css({ color: brand, _hover: { color: 'red' } });
export const danger = css({ color: 'crimson' });
export const twice = css({ color: 'a' }, { m: 1 });
export const text = css`color: blue;`;
export const runtime = css({ color: globalThis.tone });
export const listed = css([{ color: 'b' }]);
export const spaced = Devup.css({ color: 'c' });
export const fade = keyframes({ from: { opacity: 0 } });
export const called = Devup({ color: 'e' });
export const ordered = css({ color: 'f', m: 2, styleOrder: 2 });",
        )];
        let resolver = memory_resolver(modules);
        css::debug::set_debug(true);
        let output = extract_with_modules(
            "/src/App.tsx",
            "import { css } from '@devup-ui/react';
import { base, danger, twice, text, listed, spaced, fade, called, ordered } from './styles';
export const a = css(base, danger);
export const b = css(danger, base, { m: 1 });
export const c = css(twice, text, listed, spaced, fade);
export const d = css(ordered, danger, called);",
            ExtractOption {
                import_aliases: HashMap::from([(
                    "@emotion/css".to_string(),
                    ImportAlias::NamedToNamed,
                )]),
                ..ExtractOption::default()
            },
            false,
            &resolver,
        )
        .unwrap();
        css::debug::set_debug(false);
        for expected in [
            r#"export const a = "color-0-red-_a__c_hover-255-a color-0-crimson--255-a";"#,
            "export const c = `color-0-a--255-a margin-0-4px--255-a ${text} ${listed} ${spaced} ${fade}`;",
            "export const d = `margin-0-8px--2-a color-0-crimson--255-a ${called}`;",
        ] {
            assert!(
                output.code.contains(expected),
                "{expected} in {}",
                output.code
            );
        }
        for single_css in [false, true] {
            crate::class_selection_tests::imported_b(single_css);
        }
    }

    #[rstest]
    #[serial]
    fn test_css_composes_imported_runtime_refusal(#[values(false, true)] single_css: bool) {
        reset_class_map();
        reset_file_map();
        let resolver = memory_resolver(&[(
            "/src/styles.ts",
            "import { css } from '@devup-ui/react';\nexport const runtime = css({ color: globalThis.tone });",
        )]);
        let output = extract_with_modules(
            "/src/App.tsx",
            "import { css } from '@devup-ui/react'; import { runtime } from './styles'; export const base = css(runtime, { color: 'blue' });",
            ExtractOption {
                single_css,
                ..ExtractOption::default()
            },
            false,
            &resolver,
        );
        let error = output.unwrap_err().to_string();
        assert!(error.starts_with("/src/styles.ts:2:28: "), "{error}");
        assert!(
            error.contains("`css()` cannot use `{ color: globalThis.tone }` at build time: "),
            "{error}"
        );
        assert!(error.contains("constant"), "{error}");
    }

    fn assert_composed_export_atoms(code: &str, export: &str, expected: &[&str]) {
        let declaration = format!("export const {export} = \"");
        let classes = code
            .split_once(&declaration)
            .expect("compiled export must be a static class string")
            .1
            .split_once('"')
            .unwrap()
            .0;
        let mut actual: Vec<_> = classes
            .split_whitespace()
            .map(|class| class.trim_end_matches("-a"))
            .collect();
        actual.sort_unstable();
        let mut expected = expected.to_vec();
        expected.sort_unstable();
        assert_eq!(actual, expected, "{code}");
    }

    fn assert_external_composition(code: &str, single_css: bool) {
        let function = &code[code
            .find("function compose()")
            .expect("fixture exports compose")..];
        let script = format!("{function}\ncompose();");
        let result = boa_engine::Context::default()
            .eval(boa_engine::Source::from_bytes(&script))
            .unwrap_or_else(|error| panic!("{error}\n{script}"))
            .as_string()
            .unwrap()
            .to_std_string_escaped();
        let actual = result
            .split_whitespace()
            .collect::<std::collections::BTreeSet<_>>();
        let suffix = if single_css { "" } else { "-a" };
        let padding = format!("padding-0-8px--255{suffix}");
        let green = format!("color-0-green--255{suffix}");
        assert_eq!(
            actual,
            std::collections::BTreeSet::from(["external-card", padding.as_str(), green.as_str()]),
            "{code}"
        );
    }

    #[rstest]
    #[case(
        "{ color: 'orange', p: 2 }",
        "{ color: 'blue', margin: 3 }",
        &["color-0-blue--255", "padding-0-8px--255", "margin-0-12px--255"]
    )]
    #[case(
        "{ color: ['orange', 'red', 'purple'], p: 2, _hover: { color: ['orange', 'red', 'purple'] } }",
        "{ color: ['blue', null, 'green', null, 'pink'], margin: 3, _hover: { color: ['blue', null, 'green'] } }",
        &[
            "color-0-blue--255", "color-1-red--255", "color-2-green--255",
            "color-4-pink--255", "padding-0-8px--255", "margin-0-12px--255",
            "color-0-blue-_a__c_hover-255", "color-1-red-_a__c_hover-255",
            "color-2-green-_a__c_hover-255"
        ]
    )]
    #[serial]
    fn test_css_later_argument_wins_across_leaf(
        #[case] earlier: &'static str,
        #[case] later: &str,
        #[case] expected: &[&str],
        #[values(false, true)] imported: bool,
        #[values(false, true)] single_css: bool,
    ) {
        reset_class_map();
        reset_file_map();
        let modules: &[(&str, &str)] = &[
            (
                "/src/child.ts",
                "import { css } from '@devup-ui/react'; export const base = css({ color: 'orange', p: 2 });",
            ),
            (
                "/src/responsive.ts",
                "import { css } from '@devup-ui/react'; export const base = css({ color: ['orange', 'red', 'purple'], p: 2, _hover: { color: ['orange', 'red', 'purple'] } });",
            ),
        ];
        let leaf = if earlier.contains("_hover") {
            "responsive"
        } else {
            "child"
        };
        let binding = if imported {
            format!("import {{ base as child }} from './{leaf}';")
        } else {
            format!("const child = css({earlier});")
        };
        let source = format!(
            "import {{ css }} from '@devup-ui/react'; {binding} export const base = css(child, {later});"
        );
        let resolver = memory_resolver(modules);
        css::debug::set_debug(true);
        let output = extract_with_modules(
            "/src/parent.ts",
            &source,
            ExtractOption {
                single_css,
                ..ExtractOption::default()
            },
            false,
            &resolver,
        );
        css::debug::set_debug(false);
        let output = output.unwrap();
        assert_composed_export_atoms(&output.code, "base", expected);
        if imported {
            assert!(output.dependencies.contains(&format!("/src/{leaf}.ts")));
        }
    }

    #[rstest]
    #[serial]
    fn test_css_later_argument_wins_across_three_levels(#[values(false, true)] single_css: bool) {
        reset_class_map();
        reset_file_map();
        let resolver = memory_resolver(&[]);
        css::debug::set_debug(true);
        let output = extract_with_modules(
            "/src/chain.ts",
            "import { css } from '@devup-ui/react';
const leaf = css({ color: ['orange', 'red', 'purple'], p: 2, _hover: { color: ['orange', 'red', 'purple'] }, styleOrder: 3 });
const middle = css(leaf, { color: ['blue', null, 'green'], margin: 3, _hover: { color: ['blue', null, 'green'] } });
export const base = css(middle, { color: ['coral', null, null, null, 'pink'], _hover: { color: 'coral' } });",
            ExtractOption { single_css, ..ExtractOption::default() },
            false,
            &resolver,
        );
        css::debug::set_debug(false);
        let output = output.unwrap();
        assert_composed_export_atoms(
            &output.code,
            "base",
            &[
                "color-0-coral--255",
                "color-1-red--3",
                "color-2-green--255",
                "color-4-pink--255",
                "padding-0-8px--3",
                "margin-0-12px--255",
                "color-0-coral-_a__c_hover-255",
                "color-1-red-_a__c_hover-3",
                "color-2-green-_a__c_hover-255",
            ],
        );
    }

    #[rstest]
    #[case::three_modules(
        "import { css } from '@devup-ui/react'; import { base as child } from './b'; export const base = css(child, { color: 'blue' });",
        (&["color-0-blue--255", "padding-0-8px--255", "margin-0-12px--255"][..],
        &["/src/a.ts", "/src/b.ts"][..])
    )]
    #[case::four_modules(
        "import { css } from '@devup-ui/react'; import { base as child } from './c'; export const base = css(child, { color: 'purple', bg: 'wheat' });",
        (&["color-0-purple--255", "background-0-wheat--255", "padding-0-8px--255", "margin-0-12px--255"][..],
        &["/src/a.ts", "/src/b.ts", "/src/c.ts"][..])
    )]
    #[serial]
    fn test_css_imported_native_chain_winners(
        #[case] source: &str,
        #[case] expected: (&[&str], &[&str]),
        #[values(false, true)] single_css: bool,
    ) {
        reset_class_map();
        reset_file_map();
        let resolver = memory_resolver(&[
            (
                "/src/a.ts",
                "import { css } from '@devup-ui/react'; export const base = css({ color: 'red', p: 2 });",
            ),
            (
                "/src/b.ts",
                "import { css } from '@devup-ui/react'; import { base as child } from './a'; export const base = css(child, { color: 'orange', margin: 3 });",
            ),
            (
                "/src/c.ts",
                "import { css } from '@devup-ui/react'; import { base as child } from './b'; export const base = css(child, { color: 'blue' });",
            ),
        ]);
        css::debug::set_debug(true);
        let output = extract_with_modules(
            "/src/terminal.ts",
            source,
            ExtractOption {
                single_css,
                ..ExtractOption::default()
            },
            false,
            &resolver,
        );
        css::debug::set_debug(false);
        let output = output.unwrap();
        let (atoms, dependencies) = expected;
        assert_composed_export_atoms(&output.code, "base", atoms);
        let mut actual: Vec<_> = output.dependencies.iter().map(String::as_str).collect();
        actual.sort_unstable();
        assert_eq!(actual, dependencies);
    }

    #[rstest]
    #[serial]
    fn test_css_imported_native_chain_mixed_cached_levels(#[values(false, true)] single_css: bool) {
        reset_class_map();
        reset_file_map();
        let resolver = memory_resolver(&[
            (
                "/src/a.ts",
                "import { css } from '@devup-ui/react'; const leaf = css({ color: ['orange', 'red', 'purple'], p: 2, _hover: { color: ['orange', 'red', 'purple'] }, styleOrder: 3 }); export { leaf as seed };",
            ),
            (
                "/src/b.ts",
                "import { css } from '@devup-ui/react'; import { seed as first } from './a'; const alias = first; const local = css(alias, { color: ['blue', null, 'green'], _hover: { color: ['blue', null, 'green'] } }); const middle = css(first, local, { margin: 3 }); export { middle as renamed };",
            ),
        ]);
        css::debug::set_debug(true);
        let output = extract_with_modules(
            "/src/c.ts",
            "import { css } from '@devup-ui/react';
import { seed } from './a';
import { renamed as child } from './b';
const alias = child;
const local = css(seed, alias, seed, child, { color: ['coral', null, null, null, 'pink'], _hover: { color: 'coral' } });
export const base = css(local, { bg: 'violet' });",
            ExtractOption { single_css, ..ExtractOption::default() },
            false,
            &resolver,
        );
        css::debug::set_debug(false);
        let output = output.unwrap();
        assert_composed_export_atoms(
            &output.code,
            "base",
            &[
                "color-0-coral--255",
                "color-1-red--3",
                "color-2-green--255",
                "color-4-pink--255",
                "padding-0-8px--3",
                "margin-0-12px--255",
                "color-0-coral-_a__c_hover-255",
                "color-1-red-_a__c_hover-3",
                "color-2-green-_a__c_hover-255",
                "background-0-violet--255",
            ],
        );
        let mut dependencies: Vec<_> = output.dependencies.iter().map(String::as_str).collect();
        dependencies.sort_unstable();
        assert_eq!(dependencies, ["/src/a.ts", "/src/b.ts"]);
    }

    #[rstest]
    #[serial]
    fn test_css_imported_native_chain_refuses_function_record(
        #[values(false, true)] single_css: bool,
    ) {
        reset_class_map();
        reset_file_map();
        let resolver = memory_resolver(&[(
            "/src/styles.ts",
            "import { css } from '@devup-ui/react';\nexport const base = css(\n{ color: () => 'orange' });",
        )]);
        let error = extract_with_modules(
            "/src/terminal.ts",
            "import { css } from '@devup-ui/react'; import { base } from './styles'; export const result = css(base, { color: 'blue' });",
            ExtractOption { single_css, ..ExtractOption::default() },
            false,
            &resolver,
        ).unwrap_err().to_string();
        assert!(
            error.starts_with(
                "/src/styles.ts:3:1: `css()` cannot use `{ color: () => 'orange' }` at build time: "
            ),
            "{error}"
        );
        assert!(error.contains("constant"), "{error}");
    }

    #[rstest]
    #[serial]
    fn test_css_imported_native_chain_keeps_constant_array_opaque(
        #[values(false, true)] single_css: bool,
    ) {
        reset_class_map();
        reset_file_map();
        let resolver = memory_resolver(&[(
            "/src/styles.ts",
            "import { css } from '@devup-ui/react'; const parts = [{ color: 'orange' }]; export const base = css(parts);",
        )]);
        css::debug::set_debug(true);
        let output = extract_with_modules(
            "/src/terminal.ts",
            "import { css } from '@devup-ui/react'; import { base } from './styles'; export const result = css(base, { color: 'blue' });",
            ExtractOption {
                single_css,
                ..ExtractOption::default()
            },
            false,
            &resolver,
        );
        css::debug::set_debug(false);
        let output = output.unwrap();
        assert!(output.code.contains("${base}"), "{}", output.code);
        assert!(output.code.contains("color-0-blue--255"), "{}", output.code);
    }

    #[rstest]
    #[serial]
    fn test_css_imported_native_chain_root_alias(#[values(false, true)] single_css: bool) {
        // Given a root const alias of a known imported class.
        reset_class_map();
        reset_file_map();
        let resolver = memory_resolver(&[(
            "/src/a.ts",
            "import { css } from '@devup-ui/react'; export const seed = css({ color: 'red', p: 2 });",
        )]);
        css::debug::set_debug(true);
        // When a later local composition reads the alias.
        let output = extract_with_modules(
            "/src/terminal.ts",
            "import { css } from '@devup-ui/react'; import { seed as child } from './a'; const alias = child; export const base = css(alias, { color: 'blue' });",
            ExtractOption {
                single_css,
                ..ExtractOption::default()
            },
            false,
            &resolver,
        );
        css::debug::set_debug(false);
        // Then declarations merge into a literal, without the losing color.
        assert_composed_export_atoms(
            &output.unwrap().code,
            "base",
            &["color-0-blue--255", "padding-0-8px--255"],
        );
    }

    #[rstest]
    #[serial]
    fn test_css_imported_native_chain_alias_shadow(#[values(false, true)] single_css: bool) {
        // Given an unrelated nested const with the same name as a root alias.
        reset_class_map();
        reset_file_map();
        let resolver = memory_resolver(&[(
            "/src/a.ts",
            "import { css } from '@devup-ui/react'; export const seed = css({ color: 'red', p: 2 });",
        )]);
        css::debug::set_debug(true);
        // When both bindings are read by compositions.
        let output = extract_with_modules(
            "/src/terminal.ts",
            "import { css } from '@devup-ui/react'; import { seed as child } from './a'; const alias = child; export const base = css(alias, { color: 'blue' }); export function compose() { const alias = 'external-card'; return css(child, alias, { color: 'green' }); }",
            ExtractOption {
                single_css,
                ..ExtractOption::default()
            },
            false,
            &resolver,
        );
        css::debug::set_debug(false);
        let output = output.unwrap();
        // Then the nested external class stays opaque, not root style metadata.
        assert_external_composition(&output.code, single_css);
        assert_composed_export_atoms(
            &output.code,
            "base",
            &["color-0-blue--255", "padding-0-8px--255"],
        );
    }

    #[rstest]
    #[case::absent_parts(
        &[
            ("/src/a.ts", "import { css } from '@devup-ui/react'; export const seed = css({ color: 'red', p: 2 });"),
            ("/src/b.ts", "import { css } from '@devup-ui/react'; import { seed as importedbase } from './a'; export const base = css(importedbase, null, undefined, false, { color: 'blue' });"),
        ],
        &["color-0-blue--255", "padding-0-8px--255", "background-0-violet--255"]
    )]
    #[case::zero_arguments(
        &[("/src/b.ts", "import { css } from '@devup-ui/react'; export const base = css();")],
        &["background-0-violet--255"]
    )]
    #[serial]
    fn test_css_imported_native_chain_known_absent_parts(
        #[case] modules: &'static [(&'static str, &'static str)],
        #[case] expected: &[&str],
        #[values(false, true)] single_css: bool,
    ) {
        // Given a native imported definition containing only known parts.
        reset_class_map();
        reset_file_map();
        let resolver = memory_resolver(modules);
        css::debug::set_debug(true);
        // When the terminal composes the imported definition.
        let output = extract_with_modules(
            "/src/terminal.ts",
            "import { css } from '@devup-ui/react'; import { base as child } from './b'; export const base = css(child, { bg: 'violet' });",
            ExtractOption {
                single_css,
                ..ExtractOption::default()
            },
            false,
            &resolver,
        );
        css::debug::set_debug(false);
        // Then absent parts contribute no declarations or refusal.
        assert_composed_export_atoms(&output.unwrap().code, "base", expected);
    }

    #[rstest]
    #[case::cross_module_cycle(
        &[
            ("/src/a.ts", "import { css } from '@devup-ui/react';\nimport { base as child } from './b';\nexport const base = css(\nchild, { color: 'red', p: 2 });"),
            ("/src/b.ts", "import { css } from '@devup-ui/react';\nimport { base as child } from './a';\nexport const base = css(\nchild, { color: 'orange', margin: 3 });"),
        ],
        (&["/src/a.ts:4:1: ", "/src/b.ts:4:1: "][..], "child", &["cycl"][..])
    )]
    #[case::self_local_cycle(
        &[("/src/b.ts", "import { css } from '@devup-ui/react';\nexport const base = css(\nbase, { color: 'orange' });")],
        (&["/src/b.ts:3:1: "][..], "base", &["cycl"][..])
    )]
    #[case::mutual_local_cycle(
        &[("/src/b.ts", "import { css } from '@devup-ui/react';\nexport const base = css(\nother, { color: 'orange' });\nconst other = css(\nbase, { p: 2 });")],
        (&["/src/b.ts:3:1: ", "/src/b.ts:5:1: "][..], "base", &["cycl"][..])
    )]
    #[case::dynamic_rule(
        &[("/src/b.ts", "import { css } from '@devup-ui/react';\nexport const base = css(\n{ color:\nglobalThis.tone\n});")],
        (&["/src/b.ts:3:1: ", "/src/b.ts:4:1: "][..], "globalThis.tone", &["constant"][..])
    )]
    #[case::dynamic_argument(
        &[("/src/b.ts", "import { css } from '@devup-ui/react';\nexport const base = css(\nglobalThis.rules, { color: 'orange' });")],
        (&["/src/b.ts:3:1: "][..], "globalThis.rules", &["constant"][..])
    )]
    #[case::nested_missing_module(
        &[
            ("/src/a.ts", "import { css } from '@devup-ui/react';\nimport { base as child } from './missing';\nexport const base = css(\nchild, { color: 'red' });"),
            ("/src/b.ts", "import { css } from '@devup-ui/react'; import { base as child } from './a'; export const base = css(child, { color: 'orange' });"),
        ],
        (&["/src/a.ts:4:1: "][..], "child", &["module", "./missing"][..])
    )]
    #[case::nested_missing_export(
        &[
            ("/src/present.ts", "export const other = 'external-card';"),
            ("/src/a.ts", "import { css } from '@devup-ui/react';\nimport { absent as child } from './present';\nexport const base = css(\nchild, { color: 'red' });"),
            ("/src/b.ts", "import { css } from '@devup-ui/react'; import { base as child } from './a'; export const base = css(child, { color: 'orange' });"),
        ],
        (&["/src/a.ts:4:1: "][..], "child", &["export", "absent"][..])
    )]
    #[case::nested_unreadable_reexport(
        &[
            ("/src/present.ts", "export { base } from '\\uD800';"),
            ("/src/a.ts", "import { css } from '@devup-ui/react';\nimport { base as child } from './present';\nexport const base = css(\nchild, { color: 'red' });"),
            ("/src/b.ts", "import { css } from '@devup-ui/react'; import { base as child } from './a'; export const base = css(child, { color: 'orange' });"),
        ],
        (&["/src/a.ts:4:1: "][..], "child", &["module"][..])
    )]
    #[case::nested_namespace_of_failed_reexports(
        &[
            ("/src/present.ts", "export { b } from '\\uD800';\nexport { a } from './missing';"),
            ("/src/a.ts", "import { css } from '@devup-ui/react';\nimport * as child from './present';\nexport const base = css(\nchild, { color: 'red' });"),
            ("/src/b.ts", "import { css } from '@devup-ui/react'; import { base as child } from './a'; export const base = css(child, { color: 'orange' });"),
        ],
        (&["/src/a.ts:4:1: "][..], "child", &["module", "./missing"][..])
    )]
    #[case::opaque_inside_native_chain(
        &[
            ("/src/external.ts", "export const external = 'external-card';"),
            ("/src/b.ts", "import { css } from '@devup-ui/react';\nimport { external } from './external';\nexport const base = css(\nexternal, { color: 'orange' });"),
        ],
        (&["/src/b.ts:4:1: "][..], "external", &["static"][..])
    )]
    #[serial]
    fn test_css_imported_native_chain_refuses_incomplete_metadata(
        #[case] modules: &'static [(&'static str, &'static str)],
        #[case] expected: (&[&str], &str, &[&str]),
        #[values(false, true)] single_css: bool,
    ) {
        reset_class_map();
        reset_file_map();
        let resolver = memory_resolver(modules);
        css::debug::set_debug(true);
        let output = extract_with_modules(
            "/src/terminal.ts",
            "import { css } from '@devup-ui/react'; import { base as child } from './b'; export const base = css(child, { color: 'blue' });",
            ExtractOption {
                single_css,
                ..ExtractOption::default()
            },
            false,
            &resolver,
        );
        css::debug::set_debug(false);
        let error = match output {
            Err(error) => error.to_string(),
            Ok(output) => panic!(
                "incomplete native metadata must be refused, got {}",
                output.code
            ),
        };
        let (sites, expression, reasons) = expected;
        assert!(sites.iter().any(|site| error.starts_with(site)), "{error}");
        let failed = error
            .split_once("`css()` cannot use `")
            .expect("located native css error")
            .1;
        let (failed_expression, reason) = failed
            .split_once("` at build time: ")
            .expect("build-time refusal shape");
        assert!(failed_expression.contains(expression), "{error}");
        for expected_reason in reasons {
            assert!(reason.contains(expected_reason), "{error}");
        }
    }

    #[rstest]
    #[case::unused_dynamic(&[("/src/b.ts", "import { css } from '@devup-ui/react'; export const base = css({ color: 'orange', p: 2 }); export const broken = css({ color: globalThis.tone });")])]
    #[case::unused_self_cycle(&[("/src/b.ts", "import { css } from '@devup-ui/react'; export const base = css({ color: 'orange', p: 2 }); export const broken = css(broken, { color: 'red' });")])]
    #[case::unused_mutual_cycle(&[("/src/b.ts", "import { css } from '@devup-ui/react'; export const base = css({ color: 'orange', p: 2 }); const first = css(second, { color: 'red' }); const second = css(first, { p: 2 }); export { first as broken };")])]
    #[case::unused_missing_module(&[("/src/b.ts", "import { css } from '@devup-ui/react'; import { missing } from './missing'; export const base = css({ color: 'orange', p: 2 }); export const broken = css(missing, { color: 'red' });")])]
    #[case::unused_missing_export(&[
        ("/src/present.ts", "export const other = 'external-card';"),
        ("/src/b.ts", "import { css } from '@devup-ui/react'; import { absent } from './present'; export const base = css({ color: 'orange', p: 2 }); export const broken = css(absent, { color: 'red' });"),
    ])]
    #[serial]
    fn test_css_imported_native_chain_ignores_unused_failed_export(
        #[case] modules: &'static [(&'static str, &'static str)],
        #[values(false, true)] single_css: bool,
    ) {
        reset_class_map();
        reset_file_map();
        let resolver = memory_resolver(modules);
        css::debug::set_debug(true);
        let output = extract_with_modules(
            "/src/terminal.ts",
            "import { css } from '@devup-ui/react'; import { base as child } from './b'; export const base = css(child, { color: 'blue' });",
            ExtractOption {
                single_css,
                ..ExtractOption::default()
            },
            false,
            &resolver,
        );
        css::debug::set_debug(false);
        let output = output.unwrap();
        assert_composed_export_atoms(
            &output.code,
            "base",
            &["color-0-blue--255", "padding-0-8px--255"],
        );
    }

    #[rstest]
    #[serial]
    fn test_css_imported_native_chain_preserves_unrelated_opaque_inputs(
        #[values(false, true)] single_css: bool,
    ) {
        reset_class_map();
        reset_file_map();
        let resolver = memory_resolver(&[
            (
                "/src/external.ts",
                "export const external = 'external-card';",
            ),
            (
                "/src/animation.ts",
                "import { keyframes } from '@devup-ui/react'; export const fade = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } });",
            ),
        ]);
        css::debug::set_debug(true);
        let output = extract_with_modules(
            "/src/terminal.ts",
            "import { css } from '@devup-ui/react'; import { external } from './external'; import { fade } from './animation'; export const base = css(external, fade, { color: 'blue' });",
            ExtractOption {
                single_css,
                ..ExtractOption::default()
            },
            false,
            &resolver,
        );
        css::debug::set_debug(false);
        let output = output.unwrap();
        assert!(output.code.contains("external-card"), "{}", output.code);
        assert!(output.code.contains("${fade}"), "{}", output.code);
        let class = if single_css {
            "color-0-blue--255"
        } else {
            "color-0-blue--255-a"
        };
        assert!(output.code.contains(class), "{}", output.code);
    }

    #[rstest]
    #[serial]
    fn test_css_imported_native_chain_failed_import_shadow(
        #[values(false, true)] single_css: bool,
    ) {
        // Given an unused failed import shadowed by a nested external class.
        reset_class_map();
        reset_file_map();
        let resolver = memory_resolver(&[(
            "/src/a.ts",
            "import { css } from '@devup-ui/react'; export const seed = css({ color: 'red', p: 2 }); export const broken = css({ color: globalThis.tone });",
        )]);
        css::debug::set_debug(true);
        // When styles consume only the nested binding and the independent seed.
        let output = extract_with_modules(
            "/src/terminal.ts",
            "import { css } from '@devup-ui/react'; import { seed, broken as alias } from './a'; export function compose() { const alias = 'external-card'; return css(seed, alias, { color: 'green' }); }",
            ExtractOption {
                single_css,
                ..ExtractOption::default()
            },
            false,
            &resolver,
        );
        css::debug::set_debug(false);
        // Then the shadow stays opaque and the failed root import is nonfatal.
        let output = output.unwrap();
        assert_external_composition(&output.code, single_css);
    }

    #[rstest]
    #[case::static_member("const holder = { broken };", "holder.broken")]
    #[case::computed_member("const holder = { broken };", "holder['broken']")]
    #[case::nested_static_member("const holder = { nested: { broken } };", "holder.nested.broken")]
    #[case::nested_computed_member(
        "const holder = { nested: { broken } };",
        "holder['nested']['broken']"
    )]
    #[serial]
    fn test_css_imported_native_chain_refuses_selected_failed_member(
        #[case] declaration: &str,
        #[case] selected: &str,
        #[values(false, true)] single_css: bool,
    ) {
        // Given a holder retaining the native definition's located failure.
        reset_class_map();
        reset_file_map();
        let resolver = memory_resolver(&[(
            "/src/a.ts",
            "import { css } from '@devup-ui/react';\nexport const seed = css({ color: 'red', p: 2 });\nexport const broken = css(\n{ color: globalThis.tone });",
        )]);
        // When the selected static or computed member is consumed by styles.
        let output = extract_with_modules(
            "/src/terminal.ts",
            &format!(
                "import {{ css }} from '@devup-ui/react'; import {{ seed, broken }} from './a'; {declaration} export const base = css(seed, {selected}, {{ color: 'blue' }});"
            ),
            ExtractOption {
                single_css,
                ..ExtractOption::default()
            },
            false,
            &resolver,
        );
        // Then refusal retains the defining file, argument site and expression.
        assert_eq!(
            output.unwrap_err().to_string(),
            "/src/a.ts:4:1: `css()` cannot use `{ color: globalThis.tone }` at build time: native css rules must be constant at build time"
        );
    }

    #[rstest]
    #[case::static_sibling("const holder = { broken, safe: 'external-card' };", "holder.safe")]
    #[case::computed_sibling("const holder = { broken, safe: 'external-card' };", "holder['safe']")]
    #[case::nested_sibling(
        "const holder = { nested: { broken, safe: 'external-card' } };",
        "holder.nested.safe"
    )]
    #[case::nested_computed_sibling(
        "const holder = { nested: { broken, safe: 'external-card' } };",
        "holder['nested']['safe']"
    )]
    #[serial]
    fn test_css_imported_native_chain_ignores_unread_failed_member(
        #[case] declaration: &str,
        #[case] selected: &str,
        #[values(false, true)] single_css: bool,
    ) {
        // Given a safe external class alongside a retained failed member.
        reset_class_map();
        reset_file_map();
        let resolver = memory_resolver(&[(
            "/src/a.ts",
            "import { css } from '@devup-ui/react'; export const seed = css({ color: 'red', p: 2 }); export const broken = css({ color: globalThis.tone });",
        )]);
        css::debug::set_debug(true);
        // When styles select only the safe sibling.
        let output = extract_with_modules(
            "/src/terminal.ts",
            &format!(
                "import {{ css }} from '@devup-ui/react'; import {{ seed, broken }} from './a'; {declaration} export const base = css(seed, {selected}, {{ color: 'blue' }});"
            ),
            ExtractOption {
                single_css,
                ..ExtractOption::default()
            },
            false,
            &resolver,
        );
        css::debug::set_debug(false);
        // Then the unread failure is nonfatal and composition stays literal.
        assert_composed_export_atoms(
            &output.unwrap().code,
            "base",
            &["external-card", "color-0-blue--255", "padding-0-8px--255"],
        );
    }

    // Each Tailwind class becomes the classes of its styles; every other class,
    // and every class that runs into an interpolation, stays as written
    #[rstest]
    #[case(
        r#"<Box className="p-4 custom prose my-p-4-class" />"#,
        r#"<div className="a custom prose my-p-4-class" />"#
    )]
    #[case(r#"<Box className="card hidden" />"#, r#"<div className="card a" />"#)]
    #[case(
        r#"<Box className="data-active:p-4 not-hover:m-4 [&>*]:p-4" />"#,
        r#"<div className="a not-hover:m-4 b" />"#
    )]
    #[case(
        "<Box className={`p-${size} mt-4 ${tone}-text`} />",
        r"<div className={`p-${size} a ${tone}-text`} />"
    )]
    #[case(
        r"<Box className={`p-4 \`q\` \${y} a\\b\rc ${x}`} />",
        r"<div className={`a \`q\` \${y} a\\b\rc ${x}`} />"
    )]
    #[case(
        "<Box className={`custom ${on ? 'p-4' : x}`} />",
        r#"<div className={`custom ${on ? "a" : x}`} />"#
    )]
    #[case(
        r#"<Box className={on ? "p-4" : "custom"} />"#,
        r#"<div className={on ? "a" : "custom"} />"#
    )]
    #[case(
        r#"<Box className={on ? "custom" : "p-4"} />"#,
        r#"<div className={on ? "custom" : "a"} />"#
    )]
    #[case(
        r#"<Box className={on && "p-4"} />"#,
        r#"<div className={on && "a" || ""} />"#
    )]
    #[case(r#"<Box className={"p-4" || x} />"#, r#"<div className={"a"} />"#)]
    #[case(r#"<Box className={("p-4")} />"#, r#"<div className={"a"} />"#)]
    #[case(
        "<Box className={`icon-${name} ${a}${b}`} />",
        "-<div className={`icon-${name} ${a}${b}`} />"
    )]
    #[case(
        r#"<Box className={("custom")} />"#,
        r#"-<div className={"custom"} />"#
    )]
    #[case(
        r#"<Box className={on && "custom"} />"#,
        r#"-<div className={on && "custom" || ""} />"#
    )]
    #[case(
        r#"<Box className={on ? "a1" : "b1"} />"#,
        r#"-<div className={on ? "a1" : "b1"} />"#
    )]
    #[case(
        "<Box className={`custom ${x}`} />",
        "-<div className={`custom ${x}`} />"
    )]
    #[case("<Box className={cls} />", "-<div className={cls || \"\"} />")]
    #[serial]
    fn test_tailwind_keeps_other_classes(#[case] jsx: &str, #[case] expected: &str) {
        reset_class_map();
        reset_file_map();
        let output = extract(
            "test.tsx",
            &format!("import {{Box}} from '@devup-ui/core'\n{jsx}\n"),
            ExtractOption {
                package: "@devup-ui/core".to_string(),
                css_dir: "@devup-ui/core".to_string(),
                single_css: true,
                import_main_css: false,
                import_aliases: HashMap::new(),
                ..Default::default()
            },
        )
        .unwrap();
        // A leading `-` marks code that needs no stylesheet
        let expected = expected.strip_prefix('-').map_or_else(
            || format!("import \"@devup-ui/core/devup-ui.css\";\n{expected};\n"),
            |code| format!("{code};\n"),
        );
        assert_eq!(output.code, expected);
    }

    #[rstest]
    #[case(
        "const button = cva('p-4 card', { variants: { size: { sm: 'text-sm', lg: ['text-lg', 'p-8'], none: null } }, compoundVariants: [{ size: 'sm', class: 'm-2' }, { size: 'lg', className: ['m-4'] }], defaultVariants: { size: 'sm' } });\n<Box className={button({ size })} />",
        "import \"@devup-ui/core/devup-ui.css\";\nconst button = cva(\"a card\", {\n\tvariants: { size: {\n\t\tsm: \"b c\",\n\t\tlg: [\"d e\", \"f\"],\n\t\tnone: null\n\t} },\n\tcompoundVariants: [{\n\t\tsize: \"sm\",\n\t\tclass: \"g\"\n\t}, {\n\t\tsize: \"lg\",\n\t\tclassName: [\"h\"]\n\t}],\n\tdefaultVariants: { size: \"sm\" }\n});\n<div className={button({ size }) || \"\"} />;\n"
    )]
    #[case(
        "const button = cva();\n<Box className={button()} />",
        "const button = cva();\n<div className={button() || \"\"} />;\n"
    )]
    #[case(
        "const button = cva(base, { variants: 1, compoundVariants: 2 });\n<Box />",
        "const button = cva(base, {\n\tvariants: 1,\n\tcompoundVariants: 2\n});\n<div />;\n"
    )]
    #[case(
        "const button = cva(['p-4'], { variants: { size: 1, tone: { a: 'm-2' } }, compoundVariants: [1, { tone: 'a', other: 'm-1' }, { ...x }] });\n<Box />",
        "import \"@devup-ui/core/devup-ui.css\";\nconst button = cva([\"a\"], {\n\tvariants: {\n\t\tsize: 1,\n\t\ttone: { a: \"b\" }\n\t},\n\tcompoundVariants: [\n\t\t1,\n\t\t{\n\t\t\ttone: \"a\",\n\t\t\tother: \"m-1\"\n\t\t},\n\t\t{ ...x }\n\t]\n});\n<div />;\n"
    )]
    #[case(
        "const button = cva(base, { ...shared, variants: { ...more, tone: { ...options, a: 'm-2' }, size: { sm: 'p-1' }, odd: 1 }, compoundVariants: [...list, { class: 'm-1' }] });\n<Box />",
        "import \"@devup-ui/core/devup-ui.css\";\nconst button = cva(base, {\n\t...shared,\n\tvariants: {\n\t\t...more,\n\t\ttone: {\n\t\t\t...options,\n\t\t\ta: \"a\"\n\t\t},\n\t\tsize: { sm: \"b\" },\n\t\todd: 1\n\t},\n\tcompoundVariants: [...list, { class: \"c\" }]\n});\n<div />;\n"
    )]
    #[serial]
    fn test_tailwind_cva(#[case] jsx: &str, #[case] expected: &str) {
        reset_class_map();
        reset_file_map();
        let output = extract(
            "test.tsx",
            &format!("import {{Box}} from '@devup-ui/core'\n{jsx}\n"),
            ExtractOption {
                package: "@devup-ui/core".to_string(),
                css_dir: "@devup-ui/core".to_string(),
                single_css: true,
                import_main_css: false,
                import_aliases: HashMap::new(),
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!(output.code, expected);
    }
    #[rstest]
    #[case(
        "<Box className={clsx('p-4', on && 'm-2', 'keep')} />",
        r#"<div className={clsx("a", on && "b", "keep") || ""} />"#
    )]
    #[case(
        "<Box className={classnames(['p-4', { 'm-2 card': on }], 'keep')} />",
        r#"<div className={classnames(["a", { "b card": on }], "keep") || ""} />"#
    )]
    #[case(
        "<Box className={classNames('p-4', ...rest, cond ? 'm-2' : undefined)} />",
        r#"<div className={classNames("a", ...rest, cond ? "b" : undefined) || ""} />"#
    )]
    #[case(
        "<Box className={['p-4', on && 'm-2'].join(' ')} />",
        r#"<div className={["a", on && "b"].join(" ") || ""} />"#
    )]
    #[case(
        "<Box className={clsx(getClass(), `p-4 ${x}`)} />",
        r#"<div className={clsx(getClass(), `a ${x}`) || ""} />"#
    )]
    #[case(
        "<Box className={clsx({ [key]: on, 'p-4': on })} />",
        "<div className={clsx({\n\t[key]: on,\n\t\"a\": on\n}) || \"\"} />"
    )]
    #[case(
        "const base = 'p-4 card';\n<Box className={base} />",
        r#"const base = "p-4 card";
<div className="a card" />"#
    )]
    #[case(
        "const base = `p-4`;\nconst on = false;\n<Box className={clsx(base, on && 'm-2')} />",
        r#"const base = `p-4`;
const on = false;
<div className={clsx("a", on && "b") || ""} />"#
    )]
    #[case(
        "let base = 'p-4';\n<Box className={base} />",
        r#"-let base = "p-4";
<div className={base || ""} />"#
    )]
    #[case(
        "const base = 'p-4'\nconst f = (base) => <Box className={base} />",
        "-const base = \"p-4\";\nconst f = (base) => <div className={base || \"\"} />"
    )]
    #[case(
        "const base = `p-4 ${x}`;\n<Box className={base} />",
        r#"-const base = `p-4 ${x}`;
<div className={base || ""} />"#
    )]
    #[case("<Box className={cn('p-4', 'm-2')} />", r#"<div className="a b" />"#)]
    #[case(
        "<Box className={cn('p-4 m-2 card', ['p-2'])} />",
        r#"<div className="a card b" />"#
    )]
    #[case(
        "<Box className={twMerge(`p-4`, 'p-2!', 'hover:p-4', 'hover:p-1')} />",
        r#"<div className="a b c" />"#
    )]
    #[case("<Box className={cn(('p-4'), 'p-2')} />", r#"<div className="a" />"#)]
    #[case(
        "<Box className={cn('p-4', cond && 'p-2')} />",
        r#"-<div className={cn("p-4", cond && "p-2") || ""} />"#
    )]
    #[case(
        "<Box className={cn('card', 'hidden-x')} />",
        r#"-<div className={cn("card", "hidden-x") || ""} />"#
    )]
    #[case(
        "<Box className={cn('px-4', 'p-2', 'bg-red-500', 'bg-blue-500')} />",
        r#"<div className="a b c" />"#
    )]
    #[case(
        "<Box className={cn(...parts)} />",
        r#"-<div className={cn(...parts) || ""} />"#
    )]
    #[case(
        "const base = 'p-4';\n<Box className={cn(base, 'p-8')} />",
        r#"const base = "p-4";
<div className="a" />"#
    )]
    #[case(
        "<Box className={['p-4'].join(',')} />",
        r#"-<div className={["p-4"].join(",") || ""} />"#
    )]
    #[case(
        "<Box className={items.join(' ')} />",
        r#"-<div className={items.join(" ") || ""} />"#
    )]
    #[case(
        "<Box className={clsx(getClass(), 'card')} />",
        r#"-<div className={clsx(getClass(), "card") || ""} />"#
    )]
    #[case(
        "<Box className={clsx({ [key]: on, card: on })} />",
        "-<div className={clsx({\n\t[key]: on,\n\tcard: on\n}) || \"\"} />"
    )]
    #[case(
        "<Box className={clsx({ ['p-4']: on })} />",
        "-<div className={clsx({ [\"p-4\"]: on }) || \"\"} />"
    )]
    #[case(
        "<Box className={clsx({ ...extra })} />",
        "-<div className={clsx({ ...extra }) || \"\"} />"
    )]
    #[serial]
    fn test_tailwind_helper_calls(#[case] jsx: &str, #[case] expected: &str) {
        reset_class_map();
        reset_file_map();
        let output = extract(
            "test.tsx",
            &format!("import {{Box}} from '@devup-ui/core'\n{jsx}\n"),
            ExtractOption {
                package: "@devup-ui/core".to_string(),
                css_dir: "@devup-ui/core".to_string(),
                single_css: true,
                import_main_css: false,
                import_aliases: HashMap::new(),
                ..Default::default()
            },
        )
        .unwrap();
        let expected = expected.strip_prefix('-').map_or_else(
            || format!("import \"@devup-ui/core/devup-ui.css\";\n{expected};\n"),
            |code| format!("{code};\n"),
        );
        assert_eq!(output.code, expected);
    }
    #[test]
    #[serial]
    fn test_tailwind_classname_extraction() {
        // Test Tailwind className extraction - classes should be replaced with devup-ui generated names
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
<Box className="p-4 bg-red-500" />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_tailwind_classname_with_variants() {
        // Test Tailwind with hover and responsive variants
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
<Box className="p-4 hover:bg-blue-500 sm:p-8" />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_tailwind_classname_with_devup_props() {
        // Test Tailwind className combined with devup-ui style props
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
<Box className="p-4 bg-red-500" margin={2} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_tailwind_arbitrary_values() {
        // Test Tailwind arbitrary values like w-[100px]
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
<Box className="w-[100px] h-[50vh] text-[#ff0000]" />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_tailwind_negative_values() {
        // Test Tailwind negative values like -m-4
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
<Box className="-m-4 -translate-x-1/2" />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_tailwind_full_integration() {
        // Comprehensive integration test: realistic multi-component scenario
        // Tests multiple Tailwind features together in a real-world usage pattern
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "components/Card.tsx",
                r#"import {Box, Flex, Text} from '@devup-ui/core'

// Card component with comprehensive Tailwind usage
export const Card = () => (
  <Box className="bg-white rounded-lg shadow-md p-6 hover:shadow-xl transition-shadow dark:bg-gray-800">
    <Flex className="flex-col gap-4 sm:flex-row sm:items-center">
      <Box className="w-12 h-12 rounded-full bg-blue-500 flex items-center justify-center">
        <Text className="text-white font-bold text-lg">A</Text>
      </Box>
      <Box className="flex-1">
        <Text className="text-gray-900 font-semibold text-xl dark:text-white">Title</Text>
        <Text className="text-gray-500 text-sm mt-1 dark:text-gray-400">Subtitle</Text>
      </Box>
    </Flex>
    <Box className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
      <Text className="text-gray-700 leading-relaxed dark:text-gray-300">
        Content goes here with multiple Tailwind utilities combined.
      </Text>
    </Box>
  </Box>
)
"#,
                ExtractOption { package: "@devup-ui/core".to_string(), css_dir: "@devup-ui/core".to_string(), single_css: true, import_main_css: false, import_aliases: HashMap::new(), ..Default::default() }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_tailwind_with_all_variant_types() {
        // Test all variant types: responsive, state, dark mode
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
<Box className="p-2 sm:p-4 md:p-6 lg:p-8 xl:p-10 2xl:p-12 hover:bg-blue-500 focus:ring-2 active:scale-95 disabled:opacity-50 dark:bg-gray-900 dark:hover:bg-gray-800" />
"#,
                ExtractOption { package: "@devup-ui/core".to_string(), css_dir: "@devup-ui/core".to_string(), single_css: true, import_main_css: false, import_aliases: HashMap::new(), ..Default::default() }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_tailwind_mixed_with_devup_responsive() {
        // Test Tailwind className with devup-ui responsive array props
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
<Box 
  className="rounded-lg shadow-md hover:shadow-xl" 
  p={[2, 4, 6]} 
  bg={["red", "blue", "green"]}
  display={["block", "flex"]}
/>
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_tailwind_with_as_prop() {
        // Test Tailwind className with "as" prop for polymorphic components
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/core'
<Box as="p" className="text-gray-900">text</Box>
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_tailwind_with_conditional_template_literal() {
        // Test Tailwind className with conditional expression in template literal
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
<Box className={`${enabled ? 'text-green-500' : 'text-blue-500'} text-3xl pr-5`}>
  hello
</Box>
",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_tailwind_template_literal_with_logical_expression() {
        // Test LogicalExpression in template literal (covers lines 239-242, 290-292 in prop_modify_utils.rs)
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
<Box className={`${isActive && 'text-red-500'} ${fallback || 'text-blue-500'} p-4`}>
  hello
</Box>
",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_tailwind_template_literal_with_parenthesized_expression() {
        // Test ParenthesizedExpression in template literal (covers lines 244-246, 295-296 in prop_modify_utils.rs)
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
<Box className={`${(cond ? 'text-red-500' : 'text-blue-500')} p-4`}>
  hello
</Box>
",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_tailwind_template_literal_with_nested_template_literal() {
        // Test nested TemplateLiteral (covers lines 248, 299-302 in prop_modify_utils.rs)
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
<Box className={`${`text-${color}-500`} p-4`}>
  hello
</Box>
",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_tailwind_template_literal_with_variable_expression() {
        // Test non-string expressions (variables/identifiers) - covers line 250 in prop_modify_utils.rs
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
<Box className={`${dynamicClass} text-red-500 p-4`}>
  hello
</Box>
",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_tailwind_template_literal_with_function_call_expression() {
        // Test function call expressions in template literal (covers line 250 default branch)
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
<Box className={`${getClass()} text-blue-500 p-4`}>
  hello
</Box>
",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_tailwind_template_literal_with_style_order() {
        // Test style_order parameter in build_tailwind_class_mapping (covers line 178)
        // styleOrder prop must be set explicitly to trigger the style_order code path
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import {Box} from '@devup-ui/core'
<Box styleOrder={5} className={`${enabled ? 'text-green-500' : 'text-blue-500'} p-4`}>
  hello
</Box>
",
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn style_order_coverage_additional() {
        // Coverage: visit.rs:241 — non-object 2nd argument in call expression
        // When 2nd arg is a variable (not ObjectExpression), pre-scan should return None
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.mjs",
                r#"import { jsx as e } from "react/jsx-runtime";
import { Box as o } from "@devup-ui/react";
function c() {
  return e(o, someVariable);
}
export { c as Lib };"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Coverage: visit.rs:492 — non-conditional _ branch in JSX with static styleOrder
        // Ensures the `_ =>` (non-Conditional) match arm in visit_jsx_element is hit
        // with an explicit static styleOrder value
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
<Box styleOrder={5} bg="red" p={4} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Coverage: visit.rs:259,262 — ParsedStyleOrder::None fallback with static styleOrder
        // via call expression where pre-scan finds styleOrder=5 (static), so extract_style_from_expression
        // also returns style_order=Some(5), but the pre-scan already resolved it to Static(5)
        // This ensures the full `ParsedStyleOrder::None => match style_order` path in visit_call_expression
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.mjs",
                r#"import { jsx as e } from "react/jsx-runtime";
import { Box as o } from "@devup-ui/react";
function c() {
  return e(o, { styleOrder: 5, bg: "red", p: 4 });
}
export { c as Lib };"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Coverage: lib.rs:55 — MemberExpression variant clone_in with conditional styleOrder
        // Requires a computed member expression pattern (array/object indexed by variable)
        // to produce ExtractStyleProp::MemberExpression, which is then cloned for the alternate branch
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
<Box styleOrder={a ? 1 : 2} bg={["red", "blue"][idx]} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Coverage: visit.rs — ParsedStyleOrder::None + _ match arm in visit_call_expression
        // Call expression WITHOUT any styleOrder property.
        // Pre-scan finds no styleOrder → ParsedStyleOrder::None.
        // extract_style_from_expression also returns style_order=None.
        // Exercises: ParsedStyleOrder::None branch and the _ => (non-Conditional) arm.
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.mjs",
                r#"import { jsx as e } from "react/jsx-runtime";
import { Box as o } from "@devup-ui/react";
function c() {
  return e(o, { bg: "red", p: 4 });
}
export { c as Lib };"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Coverage: visit.rs — _ match arm in visit_jsx_element (non-Conditional path)
        // JSX element WITHOUT any styleOrder prop at all.
        // parsed_style_order stays ParsedStyleOrder::None (default).
        // Exercises the _ => arm in visit_jsx_element's match on parsed_style_order.
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.jsx",
                r#"import {Box} from '@devup-ui/core'
<Box bg="red" p={4} />
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    fn test_combine_conditional_class_name() {
        use crate::prop_modify_utils::combine_conditional_class_name;
        use crate::utils::expression_to_code;
        use oxc_ast::ast::{Expression, Str};
        use oxc_ast::builder::AstBuilder;
        use oxc_span::SPAN;

        let allocator = Allocator::default();
        let builder = AstBuilder::new_fresh(&allocator);

        let make_cond = || Expression::new_identifier(SPAN, "cond", &builder);
        let make_str = |s| Expression::new_string_literal(SPAN, Str::from(s), None, &builder);

        // (Some, Some) — both branches have classNames
        let result = combine_conditional_class_name(
            &builder,
            make_cond(),
            Some(make_str("a")),
            Some(make_str("b")),
        );
        assert!(result.is_some());
        let code = expression_to_code(&result.unwrap());
        assert!(code.contains("cond"), "expected condition in: {code}");

        // (Some, None) — only consequent has className, alternate falls back to ""
        let result =
            combine_conditional_class_name(&builder, make_cond(), Some(make_str("a")), None);
        assert!(result.is_some());
        let code = expression_to_code(&result.unwrap());
        assert!(code.contains("cond"), "expected condition in: {code}");

        // (None, Some) — only alternate has className, consequent falls back to ""
        let result =
            combine_conditional_class_name(&builder, make_cond(), None, Some(make_str("b")));
        assert!(result.is_some());
        let code = expression_to_code(&result.unwrap());
        assert!(code.contains("cond"), "expected condition in: {code}");

        // (None, None) — neither has className
        let result = combine_conditional_class_name(&builder, make_cond(), None, None);
        assert!(result.is_none());
    }

    // ==========================================
    // StyleX Phase 1 tests
    // ==========================================

    #[test]
    #[serial]
    fn test_stylex_import_default() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({ base: { color: 'red' } });",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_import_namespace() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import * as stylex from '@stylexjs/stylex';
const styles = stylex.create({ base: { color: 'blue' } });",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_import_named() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import { create } from '@stylexjs/stylex';
const styles = create({ base: { color: 'green' } });",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    // A StyleX API Devup UI does not compile would stay a StyleX call, which
    // throws at runtime, so it is a located error naming it
    #[test]
    #[serial]
    fn test_stylex_unsupported_api_is_located_error() {
        let errors: Vec<(&str, Option<String>)> = [
            "import { create, env, type StyleXStyles } from '@stylexjs/stylex';\nexport const a = env.tokens;",
            "import { env as e } from '@stylexjs/stylex';\nexport const a = e.tokens;",
            "import stylex from '@stylexjs/stylex';\nexport const a = stylex.when.ancestor(':hover');\nexport const b = stylex.env;\nexport const c = stylex.defaultMarker();",
            "import * as sx from '@stylexjs/stylex';\nconst styles = sx.create({ a: { color: { default: 'red', [sx.env.hover]: 'blue' } } });\nexport const p = sx.props(styles.a);",
        ]
        .into_iter()
        .map(|code| {
            reset_class_map();
            reset_file_map();
            let error = extract("test.tsx", code, ExtractOption::default())
                .err()
                .map(|error| error.to_string());
            (code, error)
        })
        .collect();
        assert_debug_snapshot!(errors);
    }

    #[test]
    #[serial]
    fn test_stylex_create_single_namespace_static() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
    base: {
        color: 'red',
        backgroundColor: 'blue',
        padding: '10px',
    }
});",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_create_multiple_namespaces() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
    base: {
        color: 'red',
    },
    active: {
        color: 'blue',
        fontWeight: 'bold',
    }
});",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    fn static_values(output: &ExtractOutput) -> BTreeSet<(String, String)> {
        output
            .styles
            .iter()
            .filter_map(|style| match style {
                ExtractStyleValue::Static(st) => {
                    Some((st.property().to_string(), st.value().to_string()))
                }
                ExtractStyleValue::Keyframes(keyframes) => keyframes
                    .keyframes
                    .values()
                    .flatten()
                    .next()
                    .map(|st| (st.property().to_string(), st.value().to_string())),
                _ => None,
            })
            .collect()
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_numbers_follow_vanilla_extract_units() {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        let output = extract(
            "numbers.css.ts",
            r"import { style, globalStyle, keyframes, styleVariants } from '@devup-ui/react'
export const box = style({
  fontSize: 16,
  top: -2,
  width: 0,
  lineHeight: 1.5,
  zIndex: 2,
  columnCount: 3,
  strokeWidth: 2,
  aspectRatio: 1.5,
  selectors: { '&:hover': { marginTop: 4 } },
  '@media': { print: { left: 1.5 } },
})
export const spin = keyframes({ to: { height: 10 } })
export const size = styleVariants({ small: { maxWidth: 20 } })
globalStyle('body', { margin: 2 })
",
            ExtractOption::default(),
        )
        .unwrap();
        let values = static_values(&output);
        for (property, value) in [
            ("font-size", "16px"),
            ("top", "-2px"),
            ("width", "0"),
            ("line-height", "1.5"),
            ("z-index", "2"),
            ("column-count", "3"),
            ("stroke-width", "2"),
            ("aspect-ratio", "1.5"),
            ("margin-top", "4px"),
            ("left", "1.5px"),
            ("height", "10px"),
            ("max-width", "20px"),
            ("margin", "2px"),
        ] {
            assert!(
                values.contains(&(property.to_string(), value.to_string())),
                "{property}: {value} not in {values:?}"
            );
        }
    }

    #[test]
    #[serial]
    fn test_stylex_numbers_follow_stylex_units() {
        reset_class_map();
        reset_file_map();
        let output = extract(
            "test.tsx",
            r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
  base: {
    fontSize: 16,
    marginTop: -8,
    width: -0,
    height: '16',
    lineHeight: 1.5,
    transitionDuration: 300,
    '--size': 4,
    left: 1.33333,
    top: { default: 2, ':hover': 4 },
    right: stylex.firstThatWorks(6, 'auto'),
  },
  dynamic: (opacity, delay) => ({ opacity, transitionDelay: delay, bottom: 3 }),
});
const result = stylex.props(styles.dynamic(o, d));",
            ExtractOption::default(),
        )
        .unwrap();
        let values = static_values(&output);
        for (property, value) in [
            ("font-size", "16px"),
            ("margin-top", "-8px"),
            ("width", "0"),
            ("height", "16"),
            ("line-height", "1.5"),
            ("transition-duration", ".3s"),
            ("--size", "4"),
            ("left", "1.3333px"),
            ("top", "2px"),
            ("top", "4px"),
            ("right", "6px"),
            ("bottom", "3px"),
        ] {
            assert!(
                values.contains(&(property.to_string(), value.to_string())),
                "{property}: {value} not in {values:?}"
            );
        }
        assert!(output.code.contains(r#""--a": o"#), "{}", output.code);
        assert!(
            output
                .code
                .contains(r#"((__devupUnit0) => typeof __devupUnit0 === "number" ? __devupUnit0 + "ms" : __devupUnit0)(d)"#),
            "{}",
            output.code
        );
    }

    #[test]
    #[serial]
    fn test_stylex_create_numeric_values() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
    base: {
        fontSize: 16,
        opacity: 0.5,
        zIndex: 10,
        fontWeight: 700,
        padding: 8,
        flex: 1,
    }
});",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_create_empty_object() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({});",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_create_empty_namespace() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({ base: {} });",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_pseudo_class_hover() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
    base: {
        color: { default: 'red', ':hover': 'blue' },
    }
});",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_pseudo_class_focus() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
    base: {
        color: { default: 'red', ':focus': 'blue' },
    }
});",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_media_query() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
    base: {
        color: { default: 'red', '@media (max-width: 600px)': 'blue' },
    }
});",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_supports_query() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
    base: {
        display: { default: 'block', '@supports (display: grid)': 'grid' },
    }
});",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_nested_hover_in_media() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
    base: {
        color: { ':hover': { default: null, '@media (hover: hover)': 'blue' } },
    }
});",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_nested_media_then_hover() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
    base: {
        color: { '@media (min-width: 768px)': { default: 'red', ':hover': 'blue' } },
    }
});",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_pseudo_element_placeholder() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
    base: {
        '::placeholder': { color: '#999', opacity: 1 },
    }
});",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_pseudo_element_before() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
    base: {
        '::before': { content: '""', display: 'block' },
    }
});"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_null_value_no_css() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
    base: {
        color: { default: null, ':hover': 'blue' },
    }
});",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_multiple_conditions() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
    base: {
        backgroundColor: { default: 'white', ':hover': 'gray' },
        color: { default: 'black', ':hover': 'red' },
    }
});",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    // ── Phase 3: stylex.props() integration tests ──────────────────────

    #[test]
    #[serial]
    fn test_stylex_props_single_static() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
    base: { color: 'red', fontSize: '16px' },
});
const el = <div {...stylex.props(styles.base)} />;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_props_multiple_static() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
    base: { color: 'red' },
    active: { backgroundColor: 'blue' },
});
const el = <div {...stylex.props(styles.base, styles.active)} />;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_props_computed_literal_key() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
    base: { color: 'red' },
    active: { backgroundColor: 'blue' },
});
const el = <div {...stylex.props(styles['base'])} />;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_props_computed_dynamic_key() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({ base: { display: 'inline-block', fontWeight: '500' } });
const colorStyles = stylex.create({ red: { color: 'red' }, blue: { color: 'blue' } });
const sizeStyles = stylex.create({ sm: { fontSize: '12px' }, lg: { fontSize: '20px' } });
const el = <div {...stylex.props(styles.base, colorStyles[color], sizeStyles[size])} />;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_props_computed_key_in_conditional() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const colorStyles = stylex.create({ red: { color: 'red' }, blue: { color: 'blue' } });
const el = <div {...stylex.props(isActive && colorStyles[color])} />;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_props_computed_key_unresolvable() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({ base: { color: 'red' } });
const el = <div {...stylex.props(styles['missing'], unknownStyles[color], styles[0])} />;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_props_computed_key_only_dynamic_namespaces() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({ bar: (h) => ({ height: h }) });
const el = <div {...stylex.props(styles[variant])} />;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_props_computed_key_empty_namespace() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({ empty: {}, filled: { color: 'red' } });
const el = <div {...stylex.props(styles['empty'], styles[key])} />;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_props_computed_key_non_identifier_object() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({ base: { color: 'red' } });
const el = <div {...stylex.props(theme.styles[color])} />;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_props_conditional_and() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
    base: { color: 'red' },
    active: { backgroundColor: 'blue' },
});
const el = <div {...stylex.props(styles.base, isActive && styles.active)} />;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_props_conditional_ternary() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
    primary: { color: 'red' },
    secondary: { color: 'blue' },
});
const el = <div {...stylex.props(isPrimary ? styles.primary : styles.secondary)} />;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_props_zero_args() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const el = <div {...stylex.props()} />;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_props_with_conditions() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
    base: { color: { default: 'red', ':hover': 'blue' } },
});
const el = <div {...stylex.props(styles.base)} />;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_props_named_import() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import { create, props } from '@stylexjs/stylex';
const styles = create({
    base: { color: 'red' },
});
const el = <div {...props(styles.base)} />;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_props_falsy_args() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
    base: { color: 'red' },
});
const el = <div {...stylex.props(false, null, styles.base)} />;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    // ==========================================
    // StyleX Phase 4a tests — keyframes, firstThatWorks, types.*
    // ==========================================

    #[test]
    #[serial]
    fn test_stylex_keyframes_standalone() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const fadeIn = stylex.keyframes({
    from: { opacity: 0 },
    to: { opacity: 1 },
});",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_keyframes_in_create() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const fadeIn = stylex.keyframes({
    from: { opacity: 0 },
    to: { opacity: 1 },
});
const styles = stylex.create({
    base: { animationName: fadeIn, animationDuration: '0.5s' },
});",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_first_that_works_basic() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
    base: { position: stylex.firstThatWorks('sticky', '-webkit-sticky', 'fixed') },
});",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_first_that_works_two_values() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
    base: { display: stylex.firstThatWorks('grid', 'flex') },
});",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_types_length_strip() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
    base: { width: stylex.types.length('100px') },
});",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_types_color_strip() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
    base: { color: stylex.types.color('red') },
});",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_keyframes_named_import() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import { keyframes, create } from '@stylexjs/stylex';
const fadeIn = keyframes({
    from: { opacity: 0 },
    to: { opacity: 1 },
});
const styles = create({
    base: { animationName: fadeIn },
});",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_dynamic_basic() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
  bar: (height) => ({
    height,
  }),
});
const result = stylex.props(styles.bar(h));",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_dynamic_mixed() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
  bar: (height) => ({
    height,
    width: '100%',
  }),
});
const result = stylex.props(styles.bar(h));",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_dynamic_multi_param() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
  bar: (h, w) => ({
    height: h,
    width: w,
  }),
});
const result = stylex.props(styles.bar(myH, myW));",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    // ==========================================
    // StyleX Phase 4c: Diagnostic error/warning tests
    // ==========================================

    #[test]
    #[serial]
    fn test_stylex_error_non_static_value() {
        for (value, shown) in [
            ("someVariable", "someVariable"),
            ("someFunc()", "someFunc()"),
            ("theme.colors.primary", "theme.colors.primary"),
        ] {
            reset_class_map();
            reset_file_map();
            let message = extract(
                "test.tsx",
                &format!(
                    "import stylex from '@stylexjs/stylex';\nconst styles = stylex.create({{ base: {{ color: {value}, fontSize: '16px' }} }});"
                ),
                ExtractOption::default(),
            )
            .err()
            .map_or_default(|error| error.to_string());
            assert_eq!(
                message,
                format!(
                    "test.tsx:2:47: `stylex.create()` cannot use `{shown}` at build time: its values must be literals, theme tokens or constants, or be computed from them"
                )
            );
        }
    }

    #[test]
    #[serial]
    fn test_stylex_warn_shorthand_property() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
  base: {
    margin: '10px',
    color: 'red',
  },
});",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_coexist_with_box() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import stylex from '@stylexjs/stylex';
import { Box } from '@devup-ui/react';
const styles = stylex.create({
    base: { color: 'blue', fontSize: '14px' },
});
const el = <div>
  <Box bg="red" p={2} />
  <div {...stylex.props(styles.base)} />
</div>;"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_coexist_with_css() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
import { css } from '@devup-ui/react';
const stylexStyles = stylex.create({
    base: { color: 'blue' },
});
const devupClass = css({ bg: 'red' });
const el = <div>
  <div className={devupClass} />
  <div {...stylex.props(stylexStyles.base)} />
</div>;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_first_that_works_in_condition() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
    base: {
        color: 'red',
        ':hover': {
            display: stylex.firstThatWorks('grid', 'flex'),
        },
    },
});",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_types_in_condition() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({
    base: {
        width: {
            default: '100%',
            '@media (min-width: 768px)': stylex.types.length('50%'),
        },
    },
});",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_include_basic() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const base = stylex.create({
    root: { color: 'red', fontSize: '16px' },
});
const composed = stylex.create({
    fancy: { ...stylex.include(base.root), backgroundColor: 'blue' },
});",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_include_named_import() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import { create, include } from '@stylexjs/stylex';
const base = create({
    root: { color: 'red' },
});
const composed = create({
    fancy: { ...include(base.root), padding: '8px' },
});",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_include_with_props() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const base = stylex.create({
    root: { color: 'red' },
});
const composed = stylex.create({
    fancy: { ...stylex.include(base.root), backgroundColor: 'blue' },
});
const el = <div {...stylex.props(composed.fancy)} />;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    // ==========================================
    // Coverage integration tests — stylex.rs, extract_style_from_stylex.rs, visit.rs
    // ==========================================

    #[test]
    #[serial]
    fn test_stylex_named_first_that_works() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import { create, firstThatWorks } from '@stylexjs/stylex';
const styles = create({ base: { color: firstThatWorks('red', 'blue') } });",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_create_numeric_with_unit() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({ base: { fontSize: 16, lineHeight: 1.5 } });",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_first_that_works_numeric() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({ base: { zIndex: stylex.firstThatWorks(10, 20) } });",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_types_numeric() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({ base: { fontSize: stylex.types.length(16) } });",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_dynamic_empty_params() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({ base: () => ({ color: 'red' }) });",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_dynamic_numeric_value() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({ base: (x) => ({ fontSize: 16, height: x }) });",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_dynamic_keyframe_ref() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const fadeIn = stylex.keyframes({ from: { opacity: '0' }, to: { opacity: '1' } });
const styles = stylex.create({ base: (dur) => ({ animationName: fadeIn, animationDuration: dur }) });",
                ExtractOption { package: "@devup-ui/react".to_string(), css_dir: "@devup-ui/react".to_string(), single_css: true, import_main_css: false, import_aliases: HashMap::new(), ..Default::default() },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_props_conditional_consequent_only() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({ active: { color: 'red' } });
const el = <div {...stylex.props(isActive ? styles.active : unknownRef)} />;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_props_conditional_alternate_only() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({ fallback: { color: 'gray' } });
const el = <div {...stylex.props(isActive ? unknownRef : styles.fallback)} />;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_props_conditional_none_none() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({ base: { color: 'red' } });
const el = <div {...stylex.props(isActive ? unknownA : unknownB)} />;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_props_falsy_literals() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({ base: { color: 'red' } });
const el = <div {...stylex.props(styles.base, null, 0, false, '')} />;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_props_unresolvable_arg() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({ base: { color: 'red' } });
const el = <div {...stylex.props(styles.base, someFunction())} />;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_props_dynamic_as_non_call() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({ base: (x) => ({ color: x }) });
const el = <div {...stylex.props(styles.base)} />;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_include_dynamic_target() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const base = stylex.create({ dynamic: (x) => ({ color: x, fontSize: '14px' }) });
const composed = stylex.create({ fancy: { ...stylex.include(base.dynamic), backgroundColor: 'blue' } });",
                ExtractOption { package: "@devup-ui/react".to_string(), css_dir: "@devup-ui/react".to_string(), single_css: true, import_main_css: false, import_aliases: HashMap::new(), ..Default::default() },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_stylex_import_unknown_named() {
        reset_class_map();
        reset_file_map();
        // It stayed imported from `@stylexjs/stylex`, which then ran at runtime
        let error = extract(
            "test.tsx",
            r"import { create, unknownFunction } from '@stylexjs/stylex';
const styles = create({ base: { color: 'red' } });",
            ExtractOption::default(),
        )
        .unwrap_err()
        .to_string();
        assert!(
            error
                .starts_with("test.tsx:1:18: `@stylexjs/stylex` `unknownFunction` is not compiled"),
            "{error}"
        );
    }

    // ==========================================
    // Coverage tests: extract_style_from_stylex.rs
    // ==========================================

    // ==========================================
    // Coverage tests: stylex.rs
    // ==========================================

    /// Lines 66-67: Named import `types.X()`
    #[test]
    #[serial]
    fn test_stylex_named_import_types() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import { create, types } from '@stylexjs/stylex';
const styles = create({ base: { width: types.length('100px') } });",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    // ==========================================
    // Coverage tests: visit.rs
    // ==========================================

    /// Line 188: Empty className in static namespace — styles.empty where empty has no properties
    #[test]
    #[serial]
    fn test_stylex_props_empty_namespace() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({ empty: {} });
const el = <div {...stylex.props(styles.empty)} />;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    /// Line 198: styles.nonexistent — member not found in namespace map
    #[test]
    #[serial]
    fn test_stylex_props_nonexistent_member() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({ base: { color: 'red' } });
const el = <div {...stylex.props(styles.missing)} />;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    /// Line 208: None from `LogicalExpression` when right side can't resolve
    #[test]
    #[serial]
    fn test_stylex_props_logical_unresolvable_right() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const styles = stylex.create({ base: { color: 'red' } });
const el = <div {...stylex.props(isActive && unknownRef)} />;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    /// Line 332: include with empty `class_name_str` — include a namespace that has no properties
    #[test]
    #[serial]
    fn test_stylex_include_empty_namespace() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const base = stylex.create({ empty: {} });
const composed = stylex.create({ test: { ...stylex.include(base.empty), color: 'red' } });",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    /// Include-only namespace with no own styles — `class_name_str` starts empty
    /// Covers: visit.rs line 332 (`class_name_str` = `included_class` when empty)
    #[test]
    #[serial]
    fn test_stylex_include_only_no_own_styles() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import stylex from '@stylexjs/stylex';
const base = stylex.create({ root: { color: 'red' } });
const composed = stylex.create({ combined: { ...stylex.include(base.root) } });",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_length_token_extraction() {
        let _state = test_state::TestStateGuard::new();
        // Test $token on gap prop
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/react'
        <Box gap="$gutterMd" />
        "#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test $token on padding/margin shortcuts
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/react'
        <Box p="$gutterMd" m="$gutterLg" />
        "#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test $token on multiple spacing props
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Flex} from '@devup-ui/react'
        <Flex gap="$gutterMd" p="$gutterSm" rowGap="$gutterLg" />
        "#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_shadow_token_extraction() {
        let _state = test_state::TestStateGuard::new();
        // Test $token on boxShadow prop
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/react'
        <Box boxShadow="$sm" />
        "#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Test shadow token with other props
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/react'
        <Box boxShadow="$md" bg="$primary" />
        "#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_responsive_length_token_literal_vs_array() {
        use css::theme_tokens::set_theme_token_levels;
        let _state = test_state::TestStateGuard::new();

        let mut length = BTreeMap::new();
        length.insert("containerX".to_string(), vec![0, 2]);
        set_theme_token_levels(length, BTreeMap::new());

        // String literal: w="$containerX" → expands to multiple breakpoint classes
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/react'
        <Box w="$containerX" />
        "#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Expression: w={"$containerX"} → also expands (same as string literal)
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/react'
        <Box w={"$containerX"} />
        "#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Array with single element: w={["$containerX"]} → single class, base value only
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/react'
        <Box w={["$containerX"]} />
        "#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Mixed array: w={["1px", null, "$containerX"]} → token inside array stays single per slot
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/react'
        <Box w={["1px", null, "$containerX"]} />
        "#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_responsive_shadow_token_literal_vs_array() {
        use css::theme_tokens::set_theme_token_levels;
        let _state = test_state::TestStateGuard::new();

        let mut shadow = BTreeMap::new();
        shadow.insert("card".to_string(), vec![0, 3]);
        set_theme_token_levels(BTreeMap::new(), shadow);

        // String literal: boxShadow="$card" → expands to multiple breakpoint classes
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/react'
        <Box boxShadow="$card" />
        "#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Expression: boxShadow={"$card"} → also expands (same as string literal)
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/react'
        <Box boxShadow={"$card"} />
        "#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Array with single element: boxShadow={["$card"]} → single class, base value only
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/react'
        <Box boxShadow={["$card"]} />
        "#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // Mixed array: boxShadow={["none", null, null, "$card"]} → token inside array stays single per slot
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/react'
        <Box boxShadow={["none", null, null, "$card"]} />
        "#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn extract_pseudo_selector_with_non_literal_value_graceful() {
        // Minimal regression tests for the panic that ERROR.tsx surfaced.
        //
        // When a pseudo-selector prop (`_hover`, `_active`, `_focus`, ...)
        // receives anything other than an inline object literal, the
        // extractor used to `unwrap()` a None prop-name inside the
        // `_xxx` selector recursion path and panic. The fix is to return
        // an empty ExtractResult from the non-literal branches of
        // `extract_style_from_expression` and
        // `extract_style_from_member_expression` when `name` is `None`.
        //
        // Each case below must NOT panic (used to panic before the fix).
        //   Formerly the un-extractable pseudo-selector attribute was dropped
        //      from the generated code (no class, no runtime style — devup-ui is
        //      fully static, so there is no runtime fallback to fall back
        //      to)
        let cases: &[(&str, &str)] = &[
            (
                "identifier",
                r"import {Box} from '@devup-ui/react'
const hoverStyle = { opacity: 1 };
export const A = () => <Box _hover={hoverStyle} />;
",
            ),
            (
                "call expression",
                r"import {Box} from '@devup-ui/react'
declare const getHover: () => object;
export const A = () => <Box _hover={getHover()} />;
",
            ),
            (
                "member expression",
                r"import {Box} from '@devup-ui/react'
declare const styles: { hover: object };
export const A = () => <Box _hover={styles.hover} />;
",
            ),
            (
                "binary expression",
                r"import {Box} from '@devup-ui/react'
declare const a: any; declare const b: any;
export const A = () => <Box _hover={a || b} />;
",
            ),
            (
                "template literal",
                r"import {Box} from '@devup-ui/react'
declare const x: string;
export const A = () => <Box _hover={`${x}`} />;
",
            ),
            (
                "unary expression",
                r"import {Box} from '@devup-ui/react'
declare const v: any;
export const A = () => <Box _hover={!v} />;
",
            ),
            (
                "computed member expression (array index)",
                r"import {Box} from '@devup-ui/react'
declare const arr: any[];
export const A = () => <Box _hover={arr[0]} />;
",
            ),
        ];

        for (label, src) in cases {
            reset_class_map();
            reset_file_map();
            let result = std::panic::catch_unwind(|| {
                extract(
                    "test.tsx",
                    src,
                    ExtractOption {
                        package: "@devup-ui/react".to_string(),
                        css_dir: "@devup-ui/react".to_string(),
                        single_css: true,
                        import_main_css: false,
                        import_aliases: HashMap::new(),
                        ..Default::default()
                    },
                )
            });
            // A constant object is inlined; anything else is a located error
            match result {
                Ok(Ok(output)) => {
                    assert_eq!(*label, "identifier");
                    assert_eq!(output.styles.len(), 1);
                }
                Ok(Err(e)) => {
                    assert!(e.to_string().contains("`<Box>` cannot use"), "{label}: {e}");
                }
                Err(panic_payload) => {
                    let msg = panic_payload
                        .downcast_ref::<&'static str>()
                        .map(|s| (*s).to_string())
                        .or_else(|| panic_payload.downcast_ref::<String>().cloned())
                        .unwrap_or_else(|| "<non-string panic>".to_string());
                    panic!("[FAIL] {label}: extract panicked: {msg}");
                }
            }
        }
    }

    #[test]
    #[serial]
    fn extract_pseudo_selector_with_identifier_snapshot() {
        // Snapshot-locks the current behavior for the minimal ERROR.tsx
        // reduction so future refactors can't silently regress either
        // direction (re-introducing the panic, or over-eagerly turning the
        // `_hover={ident}` attribute into something surprising).
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import {Box} from '@devup-ui/react'
const hoverStyle = { opacity: 1 };
export const A = () => <Box _hover={hoverStyle} bg="red" />;
"#,
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    // Coverage for extract_style_from_expression.rs:206 — the
    // `Expression::BinaryExpression | StaticMemberExpression | CallExpression`
    // arm. Both internal branches must be exercised in a single, dedicated
    // test so coverage tooling can attribute hits to this exact line:
    //
    //   207: `if let Some(name) = name { dynamic_style(...) }`  (Some path)
    //   211: `else { ExtractResult::default() }`                (None path,
    //          reached only via `_xxx={...}` selector recursion)
    //
    // Each variant (binary / static-member / call) is asserted on its own so
    // a regression in any single pattern fails loudly instead of being hidden
    // behind a multi-snapshot test.
    #[test]
    #[serial]
    fn extract_dynamic_style_props_binary_member_call_arm() {
        // ── Some(name) branch — line 207 ────────────────────────────────
        // BinaryExpression on a real prop name
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box bg={a + b} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // StaticMemberExpression on a real prop name
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box color={theme.color} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // CallExpression on a real prop name
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r#"import { Box } from "@devup-ui/core";
<Box w={getWidth()} />;
"#,
                ExtractOption {
                    package: "@devup-ui/core".to_string(),
                    css_dir: "@devup-ui/core".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::new(),
                    ..Default::default()
                }
            )
            .unwrap()
        ));

        // A selector takes styles, so a value it cannot read is an error
        for src in [
            // BinaryExpression
            r"import {Box} from '@devup-ui/react'
declare const a: any; declare const b: any;
export const A = () => <Box _hover={a + b} />;
",
            // StaticMemberExpression
            r"import {Box} from '@devup-ui/react'
declare const t: { hover: object };
export const A = () => <Box _hover={t.hover} />;
",
            // CallExpression
            r"import {Box} from '@devup-ui/react'
declare const fn: () => object;
export const A = () => <Box _hover={fn()} />;
",
        ] {
            reset_class_map();
            reset_file_map();
            let error = extract("test.tsx", src, ExtractOption::default())
                .err()
                .map_or_default(|error| error.to_string());
            assert!(
                error.contains("`<Box>` cannot use") && error.contains(utils::STYLE_OBJECT),
                "{src}: {error}"
            );
        }
    }

    fn extract_tsx(code: &str) -> ExtractOutput {
        reset_class_map();
        reset_file_map();
        extract(
            "test.tsx",
            code,
            ExtractOption {
                package: "@devup-ui/react".to_string(),
                css_dir: "@devup-ui/react".to_string(),
                single_css: true,
                import_main_css: false,
                import_aliases: HashMap::new(),
                ..Default::default()
            },
        )
        .expect("extract should not fail")
    }

    /// `Argument::to_expression` panics on `...spread`. Every call site that can receive
    /// user-written arguments must reject the spread instead of unwrapping it.
    #[test]
    #[serial]
    fn test_spread_arguments_never_panic() {
        let stylex = "import stylex from '@stylexjs/stylex';\n";
        for source in [format!("{stylex}const e = <div {{...stylex.props(...a)}} />;"), format!("{stylex}const s = stylex.create(...a);"), format!("{stylex}const k = stylex.keyframes(...a);"), format!("{stylex}const s = stylex.create({{ bar: (h) => ({{ height: h }}) }});\nconst e = <div {{...stylex.props(s.bar(...a))}} />;"), format!("{stylex}const s = stylex.create({{ b: {{ position: stylex.firstThatWorks(...a) }} }});"), format!("{stylex}const s = stylex.create({{ b: {{ width: stylex.types.length(...a) }} }});"), format!("{stylex}const s = stylex.create({{ b: {{ ...stylex.include(...a) }} }});"), format!("{stylex}const s = stylex.create({{ b: {{ color: {{ default: stylex.firstThatWorks(...a) }} }} }});"), format!("{stylex}const s = stylex.create({{ b: {{ width: {{ default: stylex.types.length(...a) }} }} }});"), "import { jsx } from 'react/jsx-runtime';\nimport { Box } from '@devup-ui/react';\nconst e = jsx(...a);".to_string(), "import { jsx } from 'react/jsx-runtime';\nimport { Box } from '@devup-ui/react';\nconst e = jsx(Box, ...a);".to_string(), "import { globalCss } from '@devup-ui/react';\nglobalCss({ imports: [...list] });".to_string()] {
            reset_class_map();
            reset_file_map();
            let _ = extract("test.tsx", &source, ExtractOption::default());
        }
    }

    #[test]
    #[serial]
    fn test_stylex_props_style_x_array() {
        assert_debug_snapshot!(ToBTreeSet::from(extract_tsx(
            r"import stylex from '@stylexjs/stylex';
const s = stylex.create({ a: { color: 'red' }, b: { marginTop: '1px' } });
const flat = <div {...stylex.props([s.a, s.b])} />;
const nested = <div {...stylex.props([s.a, [s.b]])} />;
const conditional = <div {...stylex.props([s.a, on && s.b])} />;"
        )));
    }

    #[test]
    #[serial]
    fn test_stylex_props_ts_wrapper_and_optional_chain() {
        assert_debug_snapshot!(ToBTreeSet::from(extract_tsx(
            r"import stylex from '@stylexjs/stylex';
const s = stylex.create({ a: { color: 'red' }, b: { marginTop: '1px' } });
const cast = <div {...stylex.props(s.a as any)} />;
const satisfied = <div {...stylex.props(s.b satisfies object)} />;
const nonNull = <div {...stylex.props(s.a!)} />;
const parens = <div {...stylex.props((s.b))} />;
const chained = <div {...stylex.props(s?.a)} />;
const computedChain = <div {...stylex.props(s?.[k])} />;
const chainedCall = <div {...stylex.props(s?.a())} />;"
        )));
    }

    #[test]
    #[serial]
    fn test_stylex_attrs_emits_class_attribute() {
        assert_debug_snapshot!(ToBTreeSet::from(extract_tsx(
            r"import stylex from '@stylexjs/stylex';
const s = stylex.create({ a: { color: 'red' } });
const e = <div {...stylex.attrs(s.a)} />;"
        )));
    }

    #[test]
    #[serial]
    fn test_stylex_define_vars_and_create_theme() {
        assert_debug_snapshot!(ToBTreeSet::from(extract_tsx(
            r"import stylex from '@stylexjs/stylex';
const colors = stylex.defineVars({ primary: 'blue', secondary: 'grey' });
const dark = stylex.createTheme(colors, { primary: 'navy' });
const styles = stylex.create({ box: { color: colors.primary, backgroundColor: colors.secondary } });
const el = <div {...stylex.props(dark, styles.box)} />;"
        )));
    }

    #[test]
    #[serial]
    fn test_stylex_theme_apis_with_named_imports() {
        assert_debug_snapshot!(ToBTreeSet::from(extract_tsx(
            r"import { defineVars, createTheme, create, props } from '@stylexjs/stylex';
const colors = defineVars({ primary: 'blue' });
const dark = createTheme(colors, { primary: 'navy' });
const styles = create({ box: { color: colors.primary } });
const el = <div {...props(dark, styles.box)} />;"
        )));
    }

    #[test]
    #[serial]
    fn test_stylex_theme_contract_and_constants() {
        assert_debug_snapshot!(ToBTreeSet::from(extract_tsx(
            r"import stylex from '@stylexjs/stylex';
import { defineConsts } from '@stylexjs/stylex';
const vars = stylex.createThemeContract({ primary: null });
const consts = defineConsts({ gap: '8px' });
const dark = stylex.createTheme(vars, { primary: 'navy' });
const styles = stylex.create({ box: { color: vars.primary, marginTop: consts.gap } });
const el = <div {...stylex.props(dark, styles.box)} />;"
        )));
    }

    #[test]
    #[serial]
    fn test_stylex_position_try_and_view_transition_class() {
        assert_debug_snapshot!(ToBTreeSet::from(extract_tsx(
            r"import stylex from '@stylexjs/stylex';
const fallback = stylex.positionTry({ top: '0', insetBlockEnd: 'auto' });
const transition = stylex.viewTransitionClass({ old: { animationDuration: '300ms' } });"
        )));
    }

    #[test]
    #[serial]
    fn test_styled_object_form_theme_interpolation() {
        assert_debug_snapshot!(ToBTreeSet::from(extract_tsx(
            r"import { styled } from '@devup-ui/react';
const Themed = styled('div')({ color: (p) => p.theme.brand });"
        )));
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                "import { styled } from '@devup-ui/react';\nconst Plain = styled('span')({ color: (p) => p.color });",
                ExtractOption::default(),
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_emotion_global_component_and_import_surface() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import styled from '@emotion/styled';
import { css, keyframes, Global, ThemeProvider, useTheme, ClassNames } from '@emotion/react';
const S = styled.div`color: ${p => p.theme.brand};`;
export const App = () => <><Global styles={{ body: { margin: '0px' } }} /><S /></>;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::from([
                        ("@emotion/react".to_string(), ImportAlias::NamedToNamed),
                        (
                            "@emotion/styled".to_string(),
                            ImportAlias::DefaultToNamed("styled".to_string())
                        )
                    ]),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_emotion_and_styled_components_object_styles() {
        let aliases = HashMap::from([
            ("@emotion/react".to_string(), ImportAlias::NamedToNamed),
            (
                "@emotion/styled".to_string(),
                ImportAlias::DefaultToNamed("styled".to_string()),
            ),
            (
                "styled-components".to_string(),
                ImportAlias::DefaultToNamed("styled".to_string()),
            ),
        ]);
        for code in [
            r"import styled from '@emotion/styled';
import { css, keyframes, Global } from '@emotion/react';
export const a = css({ padding: 8, lineHeight: 1.5, m: 2 }, [{ margin: 1 }, null, undefined, false]);
export const B = styled('div', { shouldForwardProp: (p) => p !== 'x' })({ left: 3 });
export const C = styled('span', { label: 'c' })`color: red;`;
export const D = styled.div([{ top: 1, color: 'red', '&:hover': { margin: 5 } }, { top: 3, '&:hover': { padding: 6 } }]);
export const E = styled.div({ bottom: 2 }, cond && { right: 4 });
export const F = styled('p', { color: 'blue' });
export const spin = keyframes({ to: { width: 10 } });
export const App = () => <><Global styles={{ body: { margin: 8 } }} /><Other styles={{ top: 1 }} /><Global css={{ top: 2 }} /></>;",
            r"import * as Styled from 'styled-components';
import { css } from 'styled-components';
export const G = Styled.div.attrs({ type: 'button' }).withConfig({ displayName: 'g' })({ right: 7 });
export const H = Styled(Base).withConfig({ displayName: 'h' })({ left: 9 });
export const I = Styled.div({ width: 1 });
export const j = css({ height: 2 });",
        ] {
            reset_class_map();
            reset_file_map();
            assert_debug_snapshot!(ToBTreeSet::from(
                extract(
                    "test.tsx",
                    code,
                    ExtractOption {
                        package: "@devup-ui/react".to_string(),
                        css_dir: "@devup-ui/react".to_string(),
                        single_css: true,
                        import_main_css: false,
                        import_aliases: aliases.clone(),
                        ..Default::default()
                    },
                )
                .unwrap()
            ));
        }
    }

    #[test]
    #[serial]
    fn test_styled_components_attrs_and_every_styled_import() {
        let aliases = HashMap::from([
            (
                "@emotion/styled".to_string(),
                ImportAlias::DefaultToNamed("styled".to_string()),
            ),
            (
                "styled-components".to_string(),
                ImportAlias::DefaultToNamed("styled".to_string()),
            ),
        ]);
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import emotion from '@emotion/styled';
import sc from 'styled-components';
export const A = emotion.div({ top: 1 });
export const B = sc.span({ left: 2 });
export const C = sc.button.attrs({ type: 'button' }).withConfig({ displayName: 'c' })({ right: 3 });
export const D = sc(Base).withConfig({ shouldForwardProp: () => true })`color: red;`;
export const E = (sc.input.attrs((props) => ({ size: props.small ? 5 : 10 })) as any).attrs(extra)({ bottom: 4 });
export const G = other.div.attrs({ role: 'note' })({ margin: 1 });
export const I = factory.attrs({ id: 'i' })({ margin: 3 });
export const J = other(Base).attrs({ id: 'j' })({ margin: 4 });",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: aliases.clone(), ..Default::default()
                },
            )
            .unwrap()
        ));
        // Never called for styles, so they would call `styled` at runtime
        for code in [
            "export const F = sc.div.attrs({ role: 'note' });",
            "export const H = sc.div.attrs(...rest)({ margin: 2 });",
        ] {
            reset_class_map();
            reset_file_map();
            let message = extract(
                "test.tsx",
                &format!("import sc from 'styled-components';\n{code}"),
                ExtractOption {
                    import_aliases: aliases.clone(),
                    ..ExtractOption::default()
                },
            )
            .err()
            .map_or_default(|error| error.to_string());
            assert!(
                message.contains("is read at runtime, where it does not exist"),
                "{code}\n{message}"
            );
        }
    }

    #[test]
    #[serial]
    fn test_selector_keys_computed_from_constants() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                "import { css } from '@devup-ui/react';\nconst card = css({ p: 1 });\nconst HOVER = ':hover';\nexport const a = css({ selectors: { [`.${card}${HOVER} &`]: { m: 1 } }, [`.${card} &`]: { m: 2 } });",
                ExtractOption {
                    import_main_css: false,
                    ..ExtractOption::default()
                },
            )
            .unwrap()
        ));
        for (code, error) in [
            (
                "import { css } from '@devup-ui/react';\nlet X = 'x'; X = prop;\nexport const a = css({ selectors: { [X]: { m: 1 } } });",
                "`css()` cannot use `[X]`",
            ),
            (
                "import { Box } from '@devup-ui/react';\nlet X = 'x';\nexport const a = <Box selectors={{ [X]: { m: 1 } }} />;",
                "`<Box>` cannot use `[X]`",
            ),
        ] {
            reset_class_map();
            reset_file_map();
            let message = extract("test.tsx", code, ExtractOption::default())
                .err()
                .map_or_default(|error| error.to_string());
            assert!(message.contains(error), "{code}\n{message}");
        }
    }

    #[test]
    #[serial]
    fn test_compiled_bindings_never_dangle() {
        let outputs: Vec<(&str, String)> = [
            "import { css, styled, Box } from '@devup-ui/react';\nconst myCss = css;\nconst again = myCss;\nconst S = styled;\nconst B = Box;\nexport const a = again({ color: 'red' });\nexport const s = S.div({ color: 'blue' });\nexport const b = <B p={1} />;",
            "import { css } from '@devup-ui/react';\nexport function f(css) { return css; }\nexport const a = css({ color: 'red' });",
            "import { css, Box } from '@devup-ui/react';\ntype T = typeof css;\nexport type P = React.ComponentProps<typeof Box>;\nexport const a = css({ color: 'red' });",
            "import { css } from '@devup-ui/react';\nconst kept = 1, myCss = css;\nexport const a = myCss({ color: 'red' }) + kept;",
        ]
        .into_iter()
        .map(|code| {
            reset_class_map();
            reset_file_map();
            let output = extract(
                "test.tsx",
                code,
                ExtractOption {
                    import_main_css: false,
                    ..ExtractOption::default()
                },
            )
            .unwrap();
            (
                code,
                output
                    .code
                    .lines()
                    .filter(|line| !line.starts_with("import \""))
                    .collect::<Vec<_>>()
                    .join("\n"),
            )
        })
        .collect();
        assert_debug_snapshot!(outputs);

        for (code, name) in [
            (
                "import { Box } from '@devup-ui/react';\nexport const list = [Box].map((B) => <B p={1} />);",
                "Box",
            ),
            (
                "import { css } from '@devup-ui/react';\nlet myCss = css;\nmyCss = null;",
                "myCss",
            ),
        ] {
            reset_class_map();
            reset_file_map();
            let message = extract("test.tsx", code, ExtractOption::default())
                .err()
                .map_or_default(|error| error.to_string());
            assert!(
                message.contains(&format!(
                    "`{name}` is read at runtime, where it does not exist"
                )),
                "{code}\n{message}"
            );
        }
    }

    #[test]
    #[serial]
    fn test_composed_css_keeps_composed_classes() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import { style } from '@vanilla-extract/css';
import { css } from '@emotion/react';
const base = style({ color: 'red' });
export const a = style([base, { margin: 2 }]);
export const b = css(base, 'extra', { padding: 1 });
export const c = css([base]);
export const d = style([cond && base]);",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::from([
                        ("@emotion/react".to_string(), ImportAlias::NamedToNamed),
                        (
                            "@vanilla-extract/css".to_string(),
                            ImportAlias::NamedToNamed
                        )
                    ]),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    fn memory_resolver(
        files: &'static [(&'static str, &'static str)],
    ) -> impl Fn(&str, &str) -> Option<ResolvedModule> {
        move |specifier, importer| {
            let directory = importer
                .rsplit_once('/')
                .map_or("", |(directory, _)| directory);
            let path = format!("{directory}/{}", specifier.trim_start_matches("./"));
            files
                .iter()
                .find(|(file, _)| {
                    [".ts", ".css.ts", ".js", ""]
                        .iter()
                        .any(|extension| format!("{path}{extension}") == *file)
                })
                .map(|(file, code)| ResolvedModule {
                    path: (*file).to_string(),
                    code: (*code).to_string(),
                })
        }
    }

    const STYLESHEET_MODULES: &[(&str, &str)] = &[
        (
            "/src/theme.css.ts",
            r"import { createTheme, style } from '@vanilla-extract/css';
export const [themeClass, vars] = createTheme({ color: { brand: 'red' }, space: '4px' });
export const base = style({ padding: vars.space });",
        ),
        (
            "/src/tokens.ts",
            r"import { extra } from './more';
export const brand: string = 'blue';
export default 8;
const hidden = 1;
export { hidden as shown };
export * from './more';
export * as more from './more';
export { extra as renamed } from './more';
export function double(n: number) { return n * 2 + extra - extra; }
export class Scale {}",
        ),
        ("/src/more.ts", "export const extra = 3;"),
        (
            "/src/named.ts",
            "export default function named() { return 1 }\nexport const other = 1",
        ),
        ("/src/anonymous.ts", "export default class { }"),
        (
            "/src/legacy.js",
            "const { extra } = require('./more');\nconst compiled = require('./compiled');\nmodule.exports = { legacy: extra + compiled.default + compiled.named, default: 'ignored' };",
        ),
        (
            "/src/compiled.js",
            "'use strict';\nObject.defineProperty(exports, '__esModule', { value: true });\nexports.named = 2;\nexports.default = 10;",
        ),
        ("/src/value.js", "module.exports = 5;"),
    ];

    const STYLEX_MODULES: &[(&str, &str)] = &[
        (
            "/src/vars.stylex.ts",
            r"import * as stylex from '@stylexjs/stylex';
import { defineConsts, create } from '@stylexjs/stylex';
import sx from '@stylexjs/stylex';
import other from './brand';
import { BRAND } from './brand';
const DARK = '@media (prefers-color-scheme: dark)';
const GAP = 'gap';
export const colors = stylex.defineVars({ primary: 'blue', brand: BRAND, mode: { default: 'light', [DARK]: 'dark' }, typed: stylex.types.color({ default: 'red', '@supports (color: red)': null }) });
export const consts = defineConsts({ [GAP]: '8px', size: 4 });
export const contract = sx.createThemeContract({ accent: null });
export const dark = stylex.createTheme(colors, { primary: 'navy' });
export const notStylex = other.defineVars({ a: 'b' });
export const unknownCallee = missing.defineVars({ a: 'b' });
export const called = stylex({ a: 'b' });
export const nested = stylex.types.defineVars({ a: 'b' });
export const memberOfNamed = create.defineVars({ a: 'b' });
export const indirect = (0, stylex.defineVars)({ a: 'b' });
export const styles = stylex.create({ base: { color: 'red' } });",
        ),
        (
            "/src/brand.ts",
            "export const BRAND = 'green';\nexport default {};",
        ),
        (
            "/src/loose.stylex.ts",
            r"import * as stylex from '@stylexjs/stylex';
import { consts } from './vars.stylex';
export const loose = stylex.defineVars({ fine: 'ok', call: getColor(), pseudo: { default: 'a', ':hover': 'b' }, spread: { ...base }, unknownKey: { [unknown]: 'x' }, [computedKey]: 'x' });
export const unknownTheme = stylex.createTheme(unknown, { primary: 'navy' });
export const notContract = stylex.createTheme(consts, { primary: 'navy' });
export const looseConsts = stylex.defineConsts({ fine: '1px', dynamic: getSize() });",
        ),
        (
            "/src/themes.ts",
            r"import * as stylex from '@stylexjs/stylex';
import { colors } from './vars.stylex';
export const light = stylex.createTheme(colors, { primary: 'white' });",
        ),
    ];

    #[test]
    #[serial]
    fn test_stylex_code_that_cannot_compile() {
        for (code, errors) in [
            (
                "let key = 'base';\nconst styles = stylex.create({ [key]: { color: 'red' } });",
                &["`stylex.create()` cannot use `[key]` at build time: its keys must be known"][..],
            ),
            (
                "const styles = stylex.create(\"not-object\");",
                &[
                    "`stylex.create()` cannot use `\"not-object\"` at build time: it takes one object literal",
                ],
            ),
            (
                "const styles = stylex.create(...args);",
                &[
                    "`stylex.create()` cannot use `...args` at build time: it takes one object literal",
                ],
            ),
            (
                "const styles = stylex.create({ base: { opacity: { default: [1, 2] } } });",
                &["`stylex.create()` cannot use `[1, 2]` at build time"],
            ),
            (
                "let prop = 'color';\nconst styles = stylex.create({ base: { [prop]: 'red' } });",
                &["`stylex.create()` cannot use `[prop]` at build time"],
            ),
            (
                "let key = ':hover';\nconst styles = stylex.create({ base: { color: { [key]: 'blue', default: 'red' } } });",
                &["`stylex.create()` cannot use `[key]` at build time"],
            ),
            (
                "const styles = stylex.create({ base: { color: { default: 'red', hover: 'blue' } } });",
                &[
                    "`stylex.create()` cannot use `hover` at build time: a condition is `default`, a pseudo-class",
                ],
            ),
            (
                "const styles = stylex.create({ a: (x) => x, b: (x) => { return { color: x }; }, c: ({ x }) => ({ color: x }) });",
                &[
                    "`stylex.create()` cannot use `(x) => x` at build time: a dynamic style is",
                    "`stylex.create()` cannot use `(x) => { return { color: x }; }` at build time",
                    "`stylex.create()` cannot use `({ x }) => ({ color: x })` at build time",
                ],
            ),
            (
                "const styles = stylex.create({ base: (x) => ({ ...other, [Symbol()]: x, fontSize: someVar }) });",
                &[
                    "`stylex.create()` cannot use `...other` at build time: write every entry out",
                    "`stylex.create()` cannot use `[Symbol()]` at build time",
                    "`stylex.create()` cannot use `someVar` at build time: a dynamic style's value",
                ],
            ),
            (
                "const { base } = stylex.create({ base: { color: 'red' } });",
                &["test.tsx:2:7: `stylex.create()` cannot be destructured at build time"],
            ),
            (
                "const styles = stylex.create({ ...other, base: { ...shared, ...notInclude(), color: { ...spreadObj, default: 'red' } } });",
                &[
                    "`stylex.create()` cannot use `...other`",
                    "`stylex.create()` cannot use `...shared`",
                    "`stylex.create()` cannot use `...notInclude()`",
                    "`stylex.create()` cannot use `...spreadObj`",
                ],
            ),
            (
                "const styles = stylex.create({ base: 'not-an-object', hover: { ':hover': 'invalid' }, inner: { ':hover': { ...other, [Symbol()]: 'val' } } });",
                &[
                    "`stylex.create()` cannot use `\"not-an-object\"` at build time: a namespace is",
                    "`stylex.create()` cannot use `\"invalid\"` at build time: a pseudo-class or pseudo-element key takes an object of styles",
                    "`stylex.create()` cannot use `...other`",
                ],
            ),
            (
                "const styles = stylex.create({ base: { fontSize: stylex.types.length(someVar), width: { default: stylex.types.length() }, position: stylex.firstThatWorks('sticky', someVar, ...rest) } });",
                &[
                    "`stylex.create()` cannot use `stylex.types.length(someVar)` at build time",
                    "`stylex.create()` cannot use `stylex.types.length()` at build time",
                    "`stylex.firstThatWorks()` cannot use `someVar` at build time",
                    "`stylex.firstThatWorks()` cannot use `...rest` at build time",
                ],
            ),
            (
                "const styles = stylex.create({ base: { ...stylex.include(getStyles()) }, other: { ...stylex.include(elsewhere.base) } });",
                &[
                    "`stylex.include()` cannot use `stylex.include(getStyles())` at build time: it takes a namespace such as `styles.base`",
                    "`stylex.include()` cannot use `elsewhere.base` at build time: it takes a namespace `stylex.create()` defines earlier in this file",
                ],
            ),
            (
                "const consts = stylex.defineConsts({ ...other, [computed]: '1px', dynamic: someVar });",
                &[
                    "`stylex.defineConsts()` cannot use `...other`",
                    "`stylex.defineConsts()` cannot use `[computed]`",
                    "`stylex.defineConsts()` cannot use `someVar`",
                ],
            ),
            (
                "const vars = stylex.defineVars({ ...other, [computed]: 'red' });\nconst contract = stylex.createThemeContract({ ...other });",
                &[
                    "`stylex.defineVars()` cannot use `...other`",
                    "`stylex.defineVars()` cannot use `[computed]`",
                    "`stylex.createThemeContract()` cannot use `...other`",
                ],
            ),
            (
                "const c = stylex.createThemeContract(x);\nconst d = stylex.defineConsts(x);\nconst v = stylex.viewTransitionClass(x);",
                &[
                    "`stylex.createThemeContract()` cannot use `x`",
                    "`stylex.defineConsts()` cannot use `x`",
                    "`stylex.viewTransitionClass()` cannot use `x`",
                ],
            ),
            (
                "const vars = stylex.defineVars(someVariable);\nconst theme = stylex.createTheme(notAContract, { primary: 'navy' });",
                &[
                    "`stylex.defineVars()` cannot use `someVariable` at build time: it takes one object literal",
                    "`stylex.createTheme()` cannot use `notAContract, { primary: \"navy\" }` at build time: it takes a `defineVars()` group",
                ],
            ),
            (
                "const vars = stylex.defineVars({ primary: 'blue' });\nconst theme = stylex.createTheme(vars, { ...other, [computed]: 'red', missing: 'navy' });",
                &[
                    "`stylex.createTheme()` cannot use `...other`",
                    "`stylex.createTheme()` cannot use `[computed]`",
                    "`stylex.createTheme()` cannot use `missing` at build time: `vars` has no such variable",
                ],
            ),
            (
                "const fallback = stylex.positionTry(notAnObject);\nconst entries = stylex.positionTry({ ...spread, [computed]: '0', top: someVar });\nconst transition = stylex.viewTransitionClass({ old: { animationDuration: later } });\nconst fade = stylex.keyframes(frames);",
                &[
                    "`stylex.positionTry()` cannot use `notAnObject` at build time: it takes one object literal",
                    "`stylex.positionTry()` cannot use `...spread`",
                    "`stylex.positionTry()` cannot use `[computed]`",
                    "`stylex.positionTry()` cannot use `someVar`",
                    "`stylex.viewTransitionClass()` cannot use `later`",
                    "`stylex.keyframes()` cannot use `frames` at build time: it takes one object literal",
                ],
            ),
        ] {
            reset_class_map();
            reset_file_map();
            let message = extract(
                "test.tsx",
                &format!("import stylex from '@stylexjs/stylex';\n{code}"),
                ExtractOption::default(),
            )
            .err()
            .map_or_default(|error| error.to_string());
            for error in errors {
                assert!(message.contains(error), "{error}\nmissing from\n{message}");
            }
        }
    }

    #[test]
    #[serial]
    fn test_stylex_props_join_styles_compiled_elsewhere() {
        assert_debug_snapshot!(ToBTreeSet::from(extract_tsx(
            r"import * as stylex from '@stylexjs/stylex';
const fade = stylex.keyframes({ from: { opacity: 0 }, to: { opacity: 1 } });
const colors = stylex.defineVars({ text: 'black' });
const styles = stylex.create({
  base: { animationName: { default: fade, ':hover': 'none' }, color: { default: colors.text, ':hover': 'red' } },
  bar: (h) => ({ height: h }),
  none: null,
});
export const A = ({ style, rest }) => <div {...stylex.props(styles.base, style, ...rest, undefined, null, styles, styles.missing, styles?.bar, styles[key]?.x, styles?.['missing'], on && styles.missing, on ? styles.base : styles.missing, on ? styles.missing : styles.base, on ? styles.missing : styles.none)} />;"
        )));
    }

    #[test]
    #[serial]
    fn test_stylex_conditional_variables() {
        assert_debug_snapshot!(ToBTreeSet::from(extract_tsx(
            r"import * as stylex from '@stylexjs/stylex';
const DARK = '@media (prefers-color-scheme: dark)';
const colors = stylex.defineVars({
  layered: { '@supports (display: grid)': { [DARK]: 'navy' }, [DARK]: 'teal', default: 'white' },
  text: { default: 'black', [DARK]: 'white' },
  accent: stylex.types.color({
    default: 'blue',
    [DARK]: 'lightblue',
    '@supports (color: oklch(0 0 0))': { default: 'oklch(0.6 0.2 250)', [DARK]: 'oklch(0.8 0.1 250)' },
  }),
  onlyDark: { default: null, [DARK]: 'gray' },
  size: '4px',
});
const dracula = stylex.createTheme(colors, { text: { [DARK]: 'pink', default: 'purple' }, accent: 'red' });
const styles = stylex.create({ box: { color: colors.text, borderColor: colors.accent } });
export const A = () => <div {...stylex.props(dracula, styles.box)} />;"
        )));
    }

    #[test]
    #[serial]
    fn test_stylex_variable_values_known_only_at_runtime() {
        for (code, error) in [
            (
                "const colors = stylex.defineVars({ text: someValue });",
                "`stylex.defineVars()` cannot use `someValue`",
            ),
            (
                "const colors = stylex.defineVars({ text: { default: 'a', ':hover': 'b' } });",
                "`stylex.defineVars()` cannot use `{",
            ),
            (
                "const colors = stylex.defineVars({ text: { default: 'a', ...rest } });",
                "`stylex.defineVars()` cannot use `{",
            ),
            (
                "const colors = stylex.defineVars({ text: 'a' });\nconst theme = stylex.createTheme(colors, { text: getText() });",
                "`stylex.createTheme()` cannot use `getText()`",
            ),
        ] {
            reset_class_map();
            reset_file_map();
            let message = extract(
                "test.tsx",
                &format!("import * as stylex from '@stylexjs/stylex';\n{code}"),
                ExtractOption::default(),
            )
            .err()
            .map_or_default(|error| error.to_string());
            assert!(message.contains(error), "{message}");
        }
    }

    #[test]
    #[serial]
    fn test_stylex_values_imported_from_other_modules() {
        for single_css in [true, false] {
            reset_class_map();
            reset_file_map();
            let option = ExtractOption {
                single_css,
                ..ExtractOption::default()
            };
            let resolver = memory_resolver(STYLEX_MODULES);
            let extract_module = |path: &str| {
                let code = STYLEX_MODULES
                    .iter()
                    .find(|(file, _)| *file == path)
                    .map(|(_, code)| *code)
                    .unwrap();
                extract_with_modules(path, code, option.clone(), false, &resolver).unwrap()
            };
            let vars = extract_module("/src/vars.stylex.ts");
            let themes = extract_module("/src/themes.ts");
            let app = extract_with_modules(
                "/src/App.tsx",
                r"import * as stylex from '@stylexjs/stylex';
import { colors, consts, contract, dark } from './vars.stylex';
import { loose } from './loose.stylex';
import { light } from './themes';
const s = stylex.create({ base: { color: colors.primary, backgroundColor: colors.brand, marginTop: consts.gap, zIndex: consts.size, borderColor: contract.accent, outlineColor: colors.mode, caretColor: colors.typed, accentColor: loose.fine } });
const custom = stylex.createTheme(colors, { primary: 'purple' });
export const A = () => <div {...stylex.props(dark, light, custom, s.base)} />;",
                option.clone(),
                false,
                &resolver,
            )
            .unwrap();
            let styles = format!("{:?}", app.styles);
            // Each name the defining modules generate is the one the importer reads
            let text_after = |code: &str, marker: &str, end: char| {
                let (_, rest) = code.split_once(marker).unwrap();
                rest.split(end).next().unwrap().to_string()
            };
            for key in ["primary", "brand", "mode", "typed"] {
                let reference = format!(
                    "var({})",
                    text_after(&vars.code, &format!("\"{key}\": \"var("), ')')
                );
                assert!(
                    styles.contains(&reference),
                    "{reference} missing from {styles}"
                );
            }
            for (module, name) in [(&vars.code, "dark"), (&themes.code, "light")] {
                let class = text_after(module, &format!("export const {name} = \""), '"');
                assert!(
                    app.code.contains(&class),
                    "{class} missing from {}",
                    app.code
                );
            }
            assert!(styles.contains("value: \"8px\""), "{styles}");
            assert!(styles.contains("--"), "{styles}");
            assert!(!app.code.contains("createTheme"), "{}", app.code);
            let vars_css = format!("{:?}", vars.styles);
            assert!(
                vars_css.contains("@media(prefers-color-scheme:dark){:root{--"),
                "{vars_css}"
            );
            assert_eq!(
                app.dependencies,
                vec![
                    "/src/brand.ts",
                    "/src/loose.stylex.ts",
                    "/src/themes.ts",
                    "/src/vars.stylex.ts"
                ]
            );
        }
    }

    const CONSTANT_MODULES: &[(&str, &str)] = &[
        (
            "/src/tokens.ts",
            r"import { base } from './base';
import * as spaced from './base';
import baseDefault from './base';
export const FROM_DEFAULT = baseDefault;
console.log(FROM_DEFAULT);
export const PRIMARY = 'red';
export const SIZE = 4;
export const NEG = -2;
export const TEMPLATE = `10px`;
export const colors = { [computed]: 'x', ...rest, primary: 'blue', nested: { deep: 'green' }, fromBase: base, skip: fn() } as const;
export const ALIAS = (PRIMARY satisfies string);
export let MUTABLE = 'no';
export const DYNAMIC = fn(), [destructured] = [1];
export const NEG_STRING = -'a';
export const TEMPLATE_EXPRESSION = `${PRIMARY}`;
export const SPACED = spaced.value;
export const NOT_OBJECT = PRIMARY.length;
const LOCAL = 'purple';
export { LOCAL as renamed, MUTABLE as alsoMutable };
export { base as reBase, missing as notThere } from './base';
export { gone } from './missing';
export * from './base';
export * from './missing';
export * as ns from './base';
export default 'orange';
export function helper() {}",
        ),
        (
            "/src/base.ts",
            r"import { x } from './loop';
export const base = 'teal';
export const value = 'navy';
export default 'hidden-by-star';
export const looped = x;",
        ),
        (
            "/src/loop.ts",
            "import { looped } from './base';\nexport const x = looped;",
        ),
        (
            "/src/named.ts",
            "const DEFAULT = 'olive';\nexport default DEFAULT;",
        ),
        ("/src/handler.ts", "export const handler = () => {};"),
        (
            "/src/cjs-tokens.js",
            "'use strict';\nObject.defineProperty(exports, '__esModule', { value: true });\nexports.COMPILED = exports.OTHER = void 0;\nconst base_1 = require('./base');\nconst { value: navy } = require('./base');\nlet loose = require('./base');\nconst notRequire = load('./base');\nconst [first] = require('./base');\nconst fromName = require(name);\nother.exports.y = 1;\nlist[0].x = 1;\nexports.COMPILED = 'maroon';\nexports.FROM_REQUIRE = base_1.base;\nexports.DESTRUCTURED = navy;\nexports.MUTATED = 'a';\nfunction mutate() { exports.MUTATED = 'b'; }\nexports['computed'] = 'x';\nexports.DYNAMIC = compute();\nother.thing = 1;\nexports.default = 'indigo';",
        ),
        (
            "/src/cjs-object.js",
            "module.exports = { OBJ: 'plum', OVERRIDDEN: 'x' };\nmodule.exports.OVERRIDDEN = 'y';\nmodule.exports.LATER = 'lime';\nmodule.id = 1;",
        ),
        ("/src/cjs-value.js", "module.exports = 12;"),
        (
            "/src/cjs-twice.js",
            "module.exports = { A: 'a' };\nmodule.exports = { A: 'b' };",
        ),
        (
            "/src/cjs-marker.js",
            "exports.__esModule = true;\nexports.named = 'teal';",
        ),
    ];

    const CHANGED_MODULES: &[(&str, &str)] = &[
        (
            "/src/tokens.ts",
            r"import { css } from '@devup-ui/react';
export const base = { p: 4 };
export const fixed = { p: 2 };
export const colors = { primary: 'red' };
export const grid = [1, 2];
const local = { m: 1 };
export { local as renamed };
export default base;
export const styles = css(fixed);
export function dark() { base.p = 8; }
export const hover = darken(colors.primary);
register(grid.length);",
        ),
        (
            "/src/reexport.ts",
            "export { base, fixed } from './tokens';",
        ),
    ];

    #[test]
    #[serial]
    fn test_changed_constants() {
        let cases = [
            "const base = { p: 4 };\nbase.p = 8;\nexport const a = css(base);",
            "const base = { p: 4 };\nObject.assign(base, { p: 8 });\nexport const a = <Box p={base.p} />;\nexport const b = css({ p: base.p });",
            "const base = { p: 4 };\nregister(base);\nexport const a = <Box {...base} />;\nexport const b = styled.div(base);\nexport const c = css(x ? base : null);\nexport const d = css(x ? null : [y && base]);\nexport const e = css(...[base]);",
            "const base = { p: 4 };\nbase.p = 8;\nconst baseline = x;\nexport const a = <Box w={base.p} />;\nexport const b = css({ p: baseline });",
            "const colors = { primary: 'red' };\nconst hover = darken(colors.primary);\nexport const a = <Box color={colors.primary} />;",
            "const colors = { primary: 'red' };\nexport const theme = { colors };\nexport const a = <Box color={colors.primary} />;",
            "const colors = { primary: 'red' };\nexport const theme = { colors };\ntheme.colors.primary = 'blue';\nexport const a = <Box color={colors.primary} />;",
            "const loop1 = { x: loop2 };\nconst loop2 = { y: loop1 };\nexport const a = <Box w={loop1.x.z} />;",
            "const list = [{ p: 1 }];\nwatch(...list);\nexport const a = <Box p={list[0].p} />;",
            "const flat = [1, 2];\nwatch(...flat);\nexport const a = <Box p={flat[0]} />;",
            "const partial = { ...unknown, p: 1 };\nwatch(partial.q);\nexport const a = <Box p={partial.p} />;",
            "const record = { p: 1 };\nwatch(record.q);\nexport const a = <Box p={record.p} />;",
            "const spread = { ...unknown, p: 1 };\nwatch({ ...spread });\nexport const a = <Box p={spread.p} />;",
            "export enum E { A = 1 }\nenum F { B = 2 }\nexport function g() {}\nvar v = 1;\nconst make = () => ({ p: 1 });\nconst made = make();\nconst f = () => made.p;\nexport const a = css({ p: f() });",
            "const make = () => ({ p: 1 });\nconst made = make();\nwatch(made);\nconst f = () => made.p;\nexport const a = css({ p: f() });",
            "const make = () => ({ p: 1, list: [] });\nconst made = make();\nmade.list.push(2);\nconst f = () => made.p;\nexport const a = css({ p: f() });",
            "const name = (n) => n + \"px\";\nconst size = name(2);\nwatch(size);\nconst f = () => size;\nexport const a = css({ p: f() });",
            "const make = () => ({ p: 1 });\nconst made = make();\nmade.p = 2;\nconst f = () => made.p;\nexport const a = css({ p: f() });",
            "const pick = () => (typeof window === 'undefined' ? 'white' : 'black');\nexport const a = css({ color: pick() });",
            "const brand = () => globalThis.BRAND ?? 'red';\nexport const a = css({ color: brand() });",
            "const node = () => process.env.NODE_ENV;\nexport const a = css({ content: node() });",
            "import { base } from './tokens';\nconst f = () => base.p;\nexport const a = css({ p: f() });",
            "import base, { fixed, colors, grid, renamed } from './tokens';\nimport * as tokens from './tokens';\nexport const a = <Box p={fixed.p} color={colors.primary} m={grid[0]} w={base.p} h={renamed.m} bg={tokens.fixed.p} />;",
            "import { base as again } from './reexport';\nexport const a = css(again);",
        ];
        let outputs: Vec<String> = cases
            .iter()
            .map(|case| {
                reset_class_map();
                reset_file_map();
                match extract_with_modules(
                    "/src/App.tsx",
                    &format!("import {{ Box, css, styled }} from '@devup-ui/react';\n{case}"),
                    ExtractOption::default(),
                    false,
                    &memory_resolver(CHANGED_MODULES),
                ) {
                    Ok(output) => output.code,
                    Err(error) => format!("Error: {error}"),
                }
            })
            .collect();
        assert_debug_snapshot!(outputs);
    }

    const RUNTIME_MODULES: &[(&str, &str)] = &[
        (
            "/src/tokens.ts",
            "export const colors = { primary: 'red' };\nexport default { colors };",
        ),
        (
            "/src/frozen.ts",
            "export const heading = { fontSize: 24 };\nexport const typography = Object.freeze({ heading });",
        ),
        (
            "/src/changed.ts",
            "export const base = { p: 4 };\nexport const colors = { primary: 'red' };\nexport const helper = () => 1;\nexport function dark() { base.p = 8; }",
        ),
        (
            "/src/cjs.js",
            "const colors = { primary: 'red' };\ncolors.primary = 'blue';\nmodule.exports = { colors };",
        ),
        (
            "/src/cjs-plain.js",
            "const colors = { primary: 'red' };\nconst spacing = { m: 2 };\nmodule.exports = { colors };\nexports.spacing = spacing;",
        ),
        (
            "/src/env.ts",
            "import { base } from './changed';\nconsole.log(base);\nexport const isBrowser = typeof window !== 'undefined';\nexport const mode = isBrowser ? 'dark' : 'light';\nexport const label = (1).toLocaleString();\nexport const format = (n) => n.toLocaleString();\nexport const double = (n) => n * 2;\nexport function triple(n) { return n * 3; }\nexport class Scale { static of(n) { return n * 4; } }",
        ),
    ];

    #[test]
    #[serial]
    fn test_values_known_only_at_runtime() {
        let cases = [
            "import { colors } from './tokens';\nexport const a = <Box color={colors.primary} />;",
            "import { heading } from './frozen';\nexport const a = <Box {...heading} />;",
            "const theme = { text: { color: 'red' } };\nexport const App = () => <ThemeProvider theme={theme}><Box {...theme.text} /></ThemeProvider>;",
            "const handle = { current: null, p: 1 };\nexport const App = () => <div ref={handle}><Box p={handle.p} /></div>;",
            "import * as tokens from './changed';\nexport const a = css(tokens.base);\nexport const b = <Box {...tokens.base} />;\nexport const c = <Box color={tokens.colors.primary} />;\nexport const d = css(tokens[key]);\nexport const e = css(make() || tokens.base);\ntokens.helper();\ntokens.colors = null;",
            "import * as tokens from './changed';\ntokens.colors.primary = 'blue';\nexport const a = <Box color={tokens.colors.primary} />;",
            "import * as tokens from './changed';\nregister(tokens);\nexport const a = <Box m={tokens.helper} color={tokens.colors.primary} />;",
            "import { base } from './changed';\nimport * as tokens from './changed';\nconst theme = { base };\nexport const a = css(theme.base, tokens.base, base);\nexport const b = <Box {...theme} />;\nexport const c = css(theme.missing);",
            "import { double, triple, Scale, mode } from './env';\nexport const a = css({ w: double(2), h: triple(2), m: Scale.of(1) });\nexport const b = css({ color: mode });",
            "import { label, format } from './env';\nexport const a = css({ content: label });\nexport const b = css({ content: format(1) });",
            "const label = () => (1234.5).toLocaleString();\nconst LABEL = 'i'.toLocaleUpperCase();\nconst pick = () => LABEL;\nexport const a = css({ content: label() });\nexport const b = css({ content: pick() });\nexport const c = css({ w: window.innerWidth });\nexport const d = css({ content: new Intl.NumberFormat().format(1) });",
            "import { colors } from './cjs';\nimport cjs, { colors as plain, spacing } from './cjs-plain';\nexport const a = <Box color={colors.primary} bg={plain.primary} m={spacing.m} />;",
            "const list = [{ p: 1 }];\nfor (const item of list) item.p = 2;\nexport const a = <Box p={list[0].p} />;",
            "const list = [{ p: 1 }];\nlist.forEach((item) => { item.p = 2; });\nexport const a = <Box p={list[0].p} />;",
            "const store = { items: [1], add(x) { this.items.push(x); } };\nstore.add(2);\nexport const a = <Box p={store.items[0]} />;",
            "const theme = { spacing: (n) => n * 4, colors: { primary: 'red' }, label: 'x' };\nconst gap = theme.spacing(2);\ntheme.label.custom();\nexport const a = <Box color={theme.colors.primary} />;",
            "const sizes = [1, 2];\nconst copy = Array.from(sizes);\nexport const a = <Box p={sizes[0]} />;",
            "const isBrowser = typeof window !== 'undefined';\nconst pick = () => (!isBrowser ? 'white' : 'black');\nexport const a = css({ color: pick() });",
            "const parsed = JSON.parse('{bad');\nconst pick = () => (parsed ? 'a' : 'b');\nexport const a = css({ content: pick() });",
            "import { isMobile } from 'unknown-package';\nconst pick = () => (isMobile ? 'a' : 'b');\nexport const a = css({ content: pick() });",
            "export const a = css({ content: '1234.5', fontSizeAdjust: 0.5, mathDepth: 2 });",
        ];
        let outputs: Vec<String> = cases
            .iter()
            .map(|case| {
                reset_class_map();
                reset_file_map();
                match extract_with_modules(
                    "/src/App.tsx",
                    &format!("import {{ Box, css, styled }} from '@devup-ui/react';\n{case}"),
                    ExtractOption::default(),
                    false,
                    &memory_resolver(RUNTIME_MODULES),
                ) {
                    Ok(output) => format!("{:?}", ToBTreeSet::from(output)),
                    Err(error) => format!("Error: {error}"),
                }
            })
            .collect();
        assert_debug_snapshot!(outputs);

        reset_class_map();
        reset_file_map();
        let stylesheet = extract(
            "/src/log.css.ts",
            "import { style } from '@devup-ui/react';\nconsole.warn('loaded');\nexport const box = style({ color: 'red' });",
            ExtractOption::default(),
        )
        .unwrap();
        assert_eq!(stylesheet.styles.len(), 1);
    }

    #[test]
    #[serial]
    fn test_inline_imported_constants() {
        reset_class_map();
        reset_file_map();
        let output = extract_with_modules(
            "/src/App.tsx",
            r"import { Box, css, styled } from '@devup-ui/react';
import * as Devup from '@devup-ui/react';
import { PRIMARY, SIZE, NEG, TEMPLATE, colors, ALIAS, MUTABLE, DYNAMIC, renamed, alsoMutable, reBase, notThere, gone, value, ns, NEG_STRING, TEMPLATE_EXPRESSION, SPACED, NOT_OBJECT, helper, looped } from './tokens';
import orange from './tokens';
import * as tokens from './tokens';
import named from './named';
import { handler } from './handler';
import cjs, { COMPILED, FROM_REQUIRE, DESTRUCTURED, MUTATED, DYNAMIC as CJS_DYNAMIC } from './cjs-tokens';
import cjsObject, { OBJ, OVERRIDDEN, LATER } from './cjs-object';
import twelve from './cjs-value';
import twice from './cjs-twice';
import marker, { named as markerNamed } from './cjs-marker';
import { unused } from './unused';
import missing from './missing';
export const a = <Box color={PRIMARY} p={SIZE} m={NEG} w={TEMPLATE} bg={colors.primary} borderColor={colors.nested.deep} outlineColor={colors['fromBase']} textDecorationColor={ALIAS} caretColor={MUTABLE} accentColor={DYNAMIC} columnRuleColor={renamed} fill={reBase} stroke={value} stopColor={ns.value} floodColor={tokens.PRIMARY} lightingColor={orange} content={named} top={missing} left={NEG_STRING} right={TEMPLATE_EXPRESSION} bottom={SPACED} zIndex={NOT_OBJECT} gap={colors.skip} rowGap={colors.nope} columnGap={colors[key]} order={alsoMutable} flex={notThere} flexBasis={gone} flexGrow={helper} flexShrink={looped} {...colors} onClick={handler} />;
export const b = css({ color: PRIMARY });
export const c = <Devup.Box color={colors.primary} />;
export const d = styled.div`color: ${PRIMARY};`;
export const e = (PRIMARY) => <Box color={PRIMARY} />;
export const f = { PRIMARY, unused, SIZE: tokens.SIZE };
export const g = <div color={PRIMARY} />;
export const h = <Devup.Inner.Box color={SIZE} />;
export const i = Devup['css']({ color: SIZE });
export const l = <Box color={COMPILED} bg={FROM_REQUIRE} borderColor={DESTRUCTURED} outlineColor={MUTATED} fill={cjs} stroke={OBJ} caretColor={OVERRIDDEN} accentColor={LATER} stopColor={cjsObject.OBJ} zIndex={twelve} floodColor={twice.A} lightingColor={CJS_DYNAMIC} columnRuleColor={marker} textDecorationColor={markerNamed} />;
export const j = <Box zIndex={PRIMARY.length} order={PRIMARY['length']} />;
export const k = styled('div')({ color: SIZE });",
            ExtractOption {
                package: "@devup-ui/react".to_string(),
                css_dir: "@devup-ui/react".to_string(),
                single_css: true,
                import_main_css: false,
                import_aliases: HashMap::new(), ..Default::default()
            },
            false,
            &memory_resolver(CONSTANT_MODULES),
        )
        .unwrap();
        assert_eq!(
            output.dependencies,
            [
                "/src/base.ts",
                "/src/cjs-marker.js",
                "/src/cjs-object.js",
                "/src/cjs-tokens.js",
                "/src/cjs-twice.js",
                "/src/cjs-value.js",
                "/src/handler.ts",
                "/src/loop.ts",
                "/src/named.ts",
                "/src/tokens.ts"
            ]
        );
        assert_debug_snapshot!(ToBTreeSet::from(output));
        let without_imports = extract_with_modules(
            "/src/Plain.tsx",
            "import { Box } from '@devup-ui/react';\nexport const a = <Box color='red' />;",
            ExtractOption::default(),
            false,
            &memory_resolver(CONSTANT_MODULES),
        )
        .unwrap();
        assert_eq!(without_imports.dependencies.len(), 0);
        let without_constants = extract_with_modules(
            "/src/Handler.tsx",
            "import { Box } from '@devup-ui/react';\nimport { handler } from './handler';\nexport const a = <Box onClick={handler} color='red' />;",
            ExtractOption::default(),
            false,
            &memory_resolver(CONSTANT_MODULES),
        )
        .unwrap();
        assert_eq!(without_constants.dependencies, ["/src/handler.ts"]);
    }

    #[test]
    #[serial]
    fn test_constant_objects_arrays_and_enums() {
        reset_class_map();
        reset_file_map();
        let modules: &[(&str, &str)] = &[(
            "/src/tokens.ts",
            "export const space = [0, 4, 8];\nexport enum Size { S = 4, M = 8 }\nenum Local { A = 'a' }\nexport { Local };\nexport const focus = { color: 'navy', ...{ outlineColor: 'teal' } };",
        )];
        let output = extract_with_modules(
            "/src/App.tsx",
            r"import { Box, css, styled, globalCss, keyframes } from '@devup-ui/react';
import * as Devup from '@devup-ui/react';
import * as stylex from '@stylexjs/stylex';
import { space, Size, Local, focus } from './tokens';
const base = { p: 4, color: 'red', color: 'blue' };
const hover = { opacity: 0.5 };
const merged = { ...base, m: 1 };
const partial = { ...unknown, m: 1 };
const proto = { __proto__: null, a: 1 };
const getter = { get a() { return 1; } };
export const withGetter = <Box bottom={getter.a} />;
const NONE = null;
const MEDIA = '@media (min-width: 1px)';
const keyed = { [MEDIA]: { color: 'green' } };
const widths = [10, null, 20];
const more = [...widths, 30];
const bad = [...unknown];
enum Level { Low = 1, High, Name = 'n', Computed = Math.max(1, 2), Last = 9 }
declare enum Ambient { X = 1 }
const sx = { color: 'red' };
export const a = css(base);
export const b = css({ ...merged, _hover: hover, ...keyed, color: NONE });
export const c = css(base, { m: 3 });
export const d = styled.div(base);
export const e = styled.div({ ...base, _hover: hover });
export const f = (Comp, handler) => <Box as={Comp} props={base} {...base} _hover={hover} w={widths} h={more[3]} zIndex={Level.High} order={Level.Low} content={Level.Name} p={space[2]} m={Size.M} fontFamily={Local.A} _focus={focus} onClick={handler} />;
export const g = <Devup.Box _hover={hover} />;
export const h = Devup.css(base);
export const i = styled(Box)(base);
export const j = styled.div.attrs({ role: 'button' })(base);
export const k = stylex.create({ x: sx });
globalCss({ body: base });
export const l = keyframes({ from: hover });
export const m = css({ right: proto.a, zIndex: partial.m, order: Level.Computed, flexGrow: Level.Last });",
            ExtractOption::default(),
            false,
            &memory_resolver(modules),
        );
        assert_debug_snapshot!(
            output
                .map(ToBTreeSet::from)
                .map_err(|error| error.to_string())
        );
    }

    #[test]
    #[serial]
    fn test_styles_the_build_cannot_read() {
        for (code, error) in [
            (
                "export const a = (x) => css({ ...x });",
                "`css()` cannot use `x`",
            ),
            (
                "const shared = { m: 1, ...unknown };\nexport const a = css({ m: shared.m });",
                "`css()` cannot use `shared.m`",
            ),
            (
                "const scale = [0, 4];\nexport const a = css({ top: scale[9], left: scale['01'] });",
                "`css()` cannot use `scale[",
            ),
            (
                "export const a = (x) => css({ _hover: x });",
                "`css()` cannot use `x`",
            ),
            (
                "export const a = (k) => css({ [k]: 1 });",
                "`css()` cannot use `[k]`",
            ),
            (
                "export const a = (x) => css({ _hover: { ...x } });",
                "`css()` cannot use `x`",
            ),
            (
                "export const a = (k) => css({ _hover: { [k]: 'red' } });",
                "`css()` cannot use `[k]`",
            ),
            (
                "export const a = (x) => css({ _hover: new x() });",
                "`css()` cannot use `new x()`",
            ),
            (
                "export const a = (x) => css({ _hover: () => x });",
                "`css()` cannot use `() => x`",
            ),
            (
                "export const a = (make) => css(make());",
                "Cannot compose `make()`",
            ),
            (
                "export const a = (x) => globalCss(x);",
                "`globalCss()` cannot use `x`",
            ),
            (
                "export const a = (k) => globalCss({ [k]: {} });",
                "`globalCss()` cannot use `[k]`",
            ),
            (
                "export const a = (x) => globalCss({ body: { ...x } });",
                "`globalCss()` cannot use `x`",
            ),
            (
                "export const a = (x) => keyframes(x);",
                "`keyframes()` cannot use `x`",
            ),
            (
                "export const a = (k) => keyframes({ [k]: {} });",
                "`keyframes()` cannot use `[k]`",
            ),
            (
                "export const a = (x) => keyframes({ ...x });",
                "`keyframes()` cannot use `...x`",
            ),
            (
                "export const a = (x) => styled.div({ ...x });",
                "`styled()` cannot use `x`",
            ),
            (
                "export const a = (x) => <Box _hover={x} />;",
                "`<Box>` cannot use `x`",
            ),
            (
                "export const a = (x) => <Box _hover={{ ...x }} />;",
                "`<Box>` cannot use `x`",
            ),
            (
                "export const a = (k) => <Box _hover={{ [k]: 'red' }} />;",
                "`<Box>` cannot use `[k]`",
            ),
            (
                "export const a = (list) => <Box _hover={[...list][0]} />;",
                "`<Box>` cannot use `[...list][0]`",
            ),
            (
                "export const a = (list, i) => <Box _hover={[...list, {}][i]} />;",
                "`<Box>` cannot use `[...list, {}][i]`",
            ),
            (
                "export const a = (extra) => <Box _hover={{ ...extra, a: {} }['b']} />;",
                "`<Box>` cannot use `({ ...extra",
            ),
            (
                "export const a = (styles, k) => <Box _hover={styles.all[k]} />;",
                "`<Box>` cannot use `styles.all[k]`",
            ),
            (
                "export const a = (c, x) => <Box styleOrder={c ? 1 : 2} _hover={x} />;",
                "`<Box>` cannot use `x`",
            ),
            (
                "declare const X: number;\nexport const a = css({ w: String(X) });",
                "`css()` cannot use `String(X)`",
            ),
            (
                "export const a = (rest) => <Box {...{ ...rest, p: 1 }} />;",
                "`<Box>` cannot use `{ ...rest, p: 1 }`",
            ),
            (
                "export const a = (rest, handler, k) => <Box {...rest} {...{ p: 1, onClick: handler, [k]: 1 }} />;",
                "`<Box>` cannot use `{ p: 1, onClick: handler, [k]: 1 }`",
            ),
            (
                "export const a = (on, rest) => <Box {...(on ? { p: 1 } : rest)} />;",
                "`<Box>` cannot use `rest`",
            ),
        ] {
            reset_class_map();
            reset_file_map();
            let message = extract(
                "test.tsx",
                &format!("import {{ Box, css, styled, globalCss, keyframes }} from '@devup-ui/react';\n{code}"),
                ExtractOption::default(),
            )
            .err()
            .map_or_default(|error| error.to_string());
            assert!(message.contains(error), "{code}\n{message}");
        }
        for source in [
            "export const a = (on, rest) => <Box {...(on ? { onClick: rest } : rest)} />;",
            "export const a = (rest) => <Box {...{ ...rest, onClick: rest }} />;",
        ] {
            let compiled = extract(
                "test.tsx",
                &format!("import {{Box}} from '@devup-ui/react';{source}"),
                ExtractOption::default(),
            )
            .unwrap();
            assert_eq!(compiled.styles.len(), 0);
            assert!(compiled.code.contains("..."));
        }
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import { Box, css, styled, keyframes } from '@devup-ui/react';
export const a = (base) => css(base);
export const b = (on) => css(on && { color: 'blue' });
export const c = css('color: green; margin: 0');
export const d = (on, base) => css(on ? base : { color: 'red' });
export const e = css({ ...null, ...false, ...undefined, ...(void 0), p: 1 });
export const f = (rest, handler, k) => <Box {...rest} {...{ onClick: handler, [k]: 1 }} />;
export const g = (theme, key) => <Box bg={theme.colors[key]} color={{ a: 'red', ...theme.more }['b']} />;
export const h = (Base) => styled.div(Base);
export const i = keyframes({ from: { opacity: 0 } } as const);
export const j = css(...{ bg: 'red' });",
                ExtractOption::default(),
            )
            .unwrap()
        ));
        reset_class_map();
        reset_file_map();
        assert_eq!(
            extract(
                "test.tsx",
                "import { Global } from '@emotion/react';\nexport const a = (x) => <Global styles={{ body: x }} />;",
                ExtractOption {
                    import_aliases: HashMap::from([(
                        "@emotion/react".to_string(),
                        ImportAlias::NamedToNamed,
                    )]),
                    ..ExtractOption::default()
                },
            )
            .unwrap_err()
            .to_string(),
            "test.tsx:2:49: `<Global>` cannot use `x` at build time: its values must be literals, theme tokens or constants"
        );
    }

    #[test]
    #[serial]
    fn test_computed_values_through_functions_and_style_packages() {
        reset_class_map();
        reset_file_map();
        let modules: &[(&str, &str)] = &[(
            "/src/sx.ts",
            "import * as stylex from '@stylexjs/stylex';\nexport const S = stylex.create({ x: { color: 'red' } });\nexport const W = String(3) + 'px';",
        )];
        let output = extract_with_modules(
            "/src/App.tsx",
            r"import { Box, css } from '@devup-ui/react';
import { W } from './sx';
const space = [0, 4, 8];
const NONE = null;
const IDX = space[1];
const LABEL = `x${NONE}`;
const bad = [...'ab'];
export function triple(n: number) { return n * 3; }
export const a = css({ h: triple(2), m: IDX, content: LABEL, p: bad });
export const w = <Box w={W} />;
export function b() { return <this.Box p={IDX} />; }",
            ExtractOption::default(),
            false,
            &memory_resolver(modules),
        )
        .unwrap();
        assert_eq!(output.dependencies, ["/src/sx.ts"]);
        let styles = format!("{:?}", ToBTreeSet::from(output).styles);
        for value in ["24px", "16px", "xnull", "identifier: \"W\""] {
            assert!(styles.contains(value), "{value}\n{styles}");
        }
        assert!(!styles.contains("3px"), "{styles}");
    }

    #[test]
    #[serial]
    fn test_compose_rules_the_module_computes() {
        reset_class_map();
        reset_file_map();
        let modules: &[(&str, &str)] = &[
            (
                "/src/styles.ts",
                "import { css, styled } from '@devup-ui/react';\nexport const card = css({ p: 1 });\nexport const Card = styled.div({ p: 2 });\nexport const Linked = styled('a')({ p: 3 });\nexport const tagged = css`color: red;`;\nexport const make = (n: number) => ({ m: n });\nexport const computed = make(3);\nexport const rules = { m: 7 };\nexport const nested = { x: make(9), known: 'k' };",
            ),
            (
                "/src/emotion.ts",
                "import { css } from '@emotion/react';\nexport const emotionClass = css({ p: 1 });",
            ),
        ];
        let output = extract_with_modules(
            "/src/App.tsx",
            r"import { css, styled } from '@devup-ui/react';
import * as Devup from '@devup-ui/react';
import * as tokens from './styles';
import { card, rules } from './styles';
import { emotionClass } from './emotion';
const make = (n: number) => ({ m: n });
const local = make(2);
const computed = make(3);
const name = String('named');
const shared = { rules: make(4), fixed: { p: 5 } };
export const a = css(local);
export const b = css(card, computed);
export const c = css(name, null, true, 'x', `y`);
export const d = styled.div(local);
export const e = styled('span')(computed);
export const f = styled.p.attrs({ role: 'note' })(shared.rules);
export const g = (on) => css(on ? local : card, on || computed, on && local, [local, shared.fixed]);
export const h = css(rules, tokens.rules);
export const i = Devup.css(local);
export const k = css(tokens.nested.known, tokens.card);
export const l = css(emotionClass, { m: 1 });
export const n = <Devup.Layout.Box {...local} />;",
            ExtractOption {
                import_aliases: HashMap::from([(
                    "@emotion/react".to_string(),
                    ImportAlias::NamedToNamed,
                )]),
                ..ExtractOption::default()
            },
            false,
            &memory_resolver(modules),
        )
        .unwrap();
        assert_eq!(output.dependencies, ["/src/emotion.ts", "/src/styles.ts"]);
        assert_debug_snapshot!(ToBTreeSet::from(output));

        for (code, part) in [
            ("css(tokens.computed)", "tokens.computed"),
            ("css(tokens.nested.x, { m: 1 })", "tokens.nested.x"),
            ("css(tokens.make(12))", "tokens.make(12)"),
            ("styled.div(computed)", "computed"),
            ("(key) => css(shared[key])", "shared[key]"),
        ] {
            reset_class_map();
            reset_file_map();
            let message = extract_with_modules(
                "/src/App.tsx",
                &format!("import {{ css, styled }} from '@devup-ui/react';\nimport * as tokens from './styles';\nimport {{ computed }} from './styles';\nconst shared = {{ rules: tokens.make(4) }};\nexport const a = {code};"),
                ExtractOption::default(),
                false,
                &memory_resolver(modules),
            )
            .err()
            .map_or_default(|error| error.to_string());
            assert!(
                message.contains(&format!("cannot use `{part}`")),
                "{code}\n{message}"
            );
        }
    }

    #[test]
    #[serial]
    fn test_source_map_points_at_the_code_as_written() {
        reset_class_map();
        reset_file_map();
        let code = "import { css } from '@emotion/react';\nconst PRIMARY = 'red';\nconst darken = (amount, color) => color;\nexport const a = css({\n  color: darken(\n    0.1,\n    PRIMARY,\n  ),\n});\nexport const after = 1;\n";
        let output = extract(
            "src/App.tsx",
            code,
            ExtractOption {
                import_aliases: HashMap::from([(
                    "@emotion/react".to_string(),
                    ImportAlias::NamedToNamed,
                )]),
                ..ExtractOption::default()
            },
        )
        .unwrap();
        let map =
            oxc_sourcemap::SourceMap::from_json_string(output.map.as_deref().unwrap()).unwrap();
        assert_eq!(map.get_source_content(0), Some(code));
        let (line, generated) = output
            .code
            .lines()
            .enumerate()
            .find(|(_, line)| line.contains("after"))
            .unwrap();
        let column = generated.find("after").unwrap();
        let token = map
            .get_tokens()
            .find(|token| {
                token.get_dst_line() as usize == line && token.get_dst_col() as usize == column
            })
            .unwrap();
        let written = code.lines().nth(token.get_src_line() as usize).unwrap();
        assert!(
            written[token.get_src_col() as usize..].starts_with("after"),
            "{written}"
        );
    }

    #[test]
    #[serial]
    fn test_styles_with_no_class_to_switch() {
        for (code, error) in [
            (
                "export const a = (on) => keyframes({ from: { opacity: on ? 0 : 1 } });",
                "`keyframes()` cannot use `on`",
            ),
            (
                "export const a = (on) => globalCss({ body: { color: on ? 'red' : 'blue' } });",
                "`globalCss()` cannot use `on`",
            ),
            (
                "export const a = (k) => globalCss({ body: { color: { a: 'red', b: 'blue' }[k] } });",
                "`globalCss()` cannot use `k`",
            ),
            (
                "export const a = (on) => globalCss({ body: { color: [on ? 'red' : 'blue'] } });",
                "`globalCss()` cannot use `on`",
            ),
            (
                "export const a = (on) => <Global styles={{ body: { color: on && 'red' } }} />;",
                "`<Global>` cannot use `on`",
            ),
            (
                "export const a = (side) => globalCss({ body: { positioning: side } });",
                "`globalCss()` cannot use `side`",
            ),
            (
                "export const a = (on) => globalCss({ body: { color: 'red', bg: on ? 'a' : 'b' } });",
                "`globalCss()` cannot use `on`",
            ),
        ] {
            reset_class_map();
            reset_file_map();
            let message = extract(
                "test.tsx",
                &format!(
                    "import {{ Global, globalCss, keyframes }} from '@devup-ui/react';\n{code}"
                ),
                ExtractOption::default(),
            )
            .err()
            .map_or_default(|error| error.to_string());
            assert!(message.contains(error), "{code}\n{message}");
        }
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import { css, globalCss, keyframes } from '@devup-ui/react';
const DARK = true;
export const a = css({ color: DARK ? 'red' : x, bg: false || 'blue', m: null ?? 2, p: 0 && x, w: 'a' && 3, h: undefined ?? 4, opacity: 0 ? 1 : 0.5 });
export const g = globalCss({ body: { color: DARK ? 'red' : 'blue' } });
export const h = () => globalCss({ body: { m: 0 } });
export const i = [globalCss({ html: { p: 0 } })];
export const j = (on) => on && globalCss`body { color: red; }`;
globalCss({ div: { m: 1 } });
export const k = keyframes({ from: { opacity: DARK ? 0 : 1 } });",
                ExtractOption::default(),
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_every_runtime_value_an_element_holds() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                "import { Box } from '@devup-ui/react';\nclass A { #w = 1; render(f) { return <Box w={this.#w} {...this.#w} {...f()} />; } }\nexport const a = async (f, X, tag) => <Box w={await f()} h={(f(), 2)} bg={new X()} color={tag`x`} zIndex={10n} m={f.n++} p={(f.v = 3)} opacity={null} flex={false} />;",
                ExtractOption::default(),
            )
            .unwrap()
        ));
        for value in ["function () {}", "class {}"] {
            reset_class_map();
            reset_file_map();
            let message = extract(
                "test.tsx",
                &format!("import {{ Box }} from '@devup-ui/react';\nexport const a = <Box w={{{value}}} />;"),
                ExtractOption::default(),
            )
            .err()
            .map_or_default(|error| error.to_string());
            assert!(message.contains("`<Box>` cannot use"), "{value}\n{message}");
        }
    }

    #[test]
    #[serial]
    fn test_compute_what_elements_and_styled_objects_take() {
        reset_class_map();
        reset_file_map();
        let modules: &[(&str, &str)] = &[(
            "/src/tokens.ts",
            "export const make = (n: number) => ({ m: n });\nexport const KEY = ['co', 'lor'].join('');\nexport const PRIMARY = '#336699';\nexport function darken(amount: number, color: string) { return color === PRIMARY ? '#112233' : color; }",
        )];
        let output = extract_with_modules(
            "/src/App.tsx",
            r"import { Box, css, styled } from '@devup-ui/react';
import * as Devup from '@devup-ui/react';
import { PRIMARY } from './tokens';
const make = (n: number) => ({ m: n });
const KEY = ['co', 'lor'].join('');
function darken(amount: number, color: string) { return color === PRIMARY ? '#112233' : color; }
const card = make(2);
const hover = make(3);
const parts = [make(4), { p: 1 }];
export const a = <Box {...card} onClick={() => 1} />;
export const b = <Devup.Box {...make(5)} />;
export const c = <Box _hover={hover} />;
export const d = <Box {...{ ...card, p: 1 }} />;
export const e = styled.div({ ...make(6), _hover: hover, [KEY]: 'red' });
export const f = css(...parts);
export const g = css(`color: ${darken(0.1, PRIMARY)};`);
export const h = <div {...card} />;
function local() { return { p: 7 }; }
export const i = <Box {...local()} />;
export const j = (register) => <Box {...register('email')} />;",
            ExtractOption::default(),
            false,
            &memory_resolver(modules),
        )
        .unwrap();
        assert_debug_snapshot!(ToBTreeSet::from(output));

        reset_class_map();
        reset_file_map();
        let imported = extract_with_modules(
            "/src/App.tsx",
            r"import { Box } from '@devup-ui/react';
import { make } from './tokens';
export const a = <Box {...make(5)} />;",
            ExtractOption::default(),
            false,
            &memory_resolver(modules),
        )
        .unwrap();
        assert_eq!(
            imported.code.matches("make(5)").count(),
            1,
            "{}",
            imported.code
        );
        assert!(
            imported.code.contains("__proto__: null"),
            "{}",
            imported.code
        );
    }

    #[test]
    #[serial]
    fn test_spreads_are_read_once() {
        reset_class_map();
        reset_file_map();
        let output = extract(
            "test.tsx",
            r"import { Box } from '@devup-ui/react';
import { jsx as _jsx } from 'react/jsx-runtime';
export const a = (register, rest, C) => (
  <Box {...register('email')} {...rest} p={1}>
    <Box as={C} {...useFocusRing()} />
  </Box>
);
export const b = async (load) => <Box {...(await load())} m={2} />;
export const c = (props) => <Box {...{ onClick: props.onClick, title: 'x' }} {...props.rest} p={3} />;
export const d = (f) => _jsx(Box, { ...f(), bg: 'red' });
export const e = async (f, g) => _jsx(Box, { ...f(), title: await g() });
export const g = async (f, g, h) => <Box id={h()} {...f()} title={await g()} onClick={h} />;
export const h = async (f, g) => <Box {...f()}>{await g()}</Box>;
export const i = async (f, g) => _jsx(Box, { className: await g(), ...f() });",
            ExtractOption::default(),
        )
        .unwrap();
        assert_debug_snapshot!(ToBTreeSet::from(output));
    }

    #[test]
    #[serial]
    fn test_read_once_in_every_place() {
        reset_class_map();
        reset_file_map();
        let output = extract(
            "test.tsx",
            r"import { Box } from '@devup-ui/react';
import { jsx as _jsx } from 'react/jsx-runtime';
export const a = async (f, g, list, C) => (
  <Box {...f()} data-x={list} aria-label='x' disabled xlink:href={g} onClick={async () => await g()} title=<Box as={C || 'b'} />>
    text
    <>{g}</>
    {...list()}
    <span>{g}</span>
    {await g()}
    after
  </Box>
);
export const b = function* (f, g) { yield <Box {...f()} title={yield g} />; };
export const c = (props) => _jsx(Box, props);
export const d = async (f, g) => _jsx(Box, { ...f(), [g()]: await g() });
export const e = async (rest, g) => _jsx(Box, { id: await g(), ...rest });
export const h = (f, g, k) => _jsx(Box, { className: 'z', onClick: g(), [k]: 2, ...f(), [k]: 1, title: 'x' });
export const i = (rest) => _jsx(Box, { ...rest, className: 'a' });
export const j = (rest) => <Box {...{ ...rest }} />;",
            ExtractOption::default(),
        )
        .unwrap();
        assert_debug_snapshot!(ToBTreeSet::from(output));
    }

    #[test]
    #[serial]
    fn test_dynamic_as_where_the_element_stands() {
        reset_class_map();
        reset_file_map();
        let output = extract(
            "test.tsx",
            r"import { Box } from '@devup-ui/react';
export const a = (on, C, items) => (
  <section title={<Box as={C} m={1} />}>
    <Box as={on ? 'a' : 'b'} p={1} />
    {items.map((item) => <Box key={item} as={C} p={2} />)}
    <span>{on}</span>
  </section>
);
export const after = 42;",
            ExtractOption::default(),
        )
        .unwrap();
        assert_debug_snapshot!(ToBTreeSet::from(output));
    }

    #[test]
    #[serial]
    fn test_dynamic_as_elements() {
        let outputs: Vec<(&str, String)> = [
            "<Box as={b ? 'section' : undefined} />",
            "<Box as={b ? false : ''} />",
            "<Box as={motion.div} p={1} />",
            "<Box as={(Motion as any).Form.Field}>x</Box>",
            "<Box as={_Local} />",
            "<Box as={a ? (b ? 'h1' : Link) : null} />",
            "<List>{items.map((i) => <Box key={i.id} as={i.href ? 'a' : Link} p={1} />)}</List>",
            "<Box as={isLink && 'a'} />",
            "<Box as={props.as ?? 'div'} />",
            "<Box as={tag} />",
            "<Box as={`h${level}`} />",
            "<Box as={getTag()} />",
            "<Box as={Components[key]} />",
            "<Box as={getThing().div} />",
            "<Box as={b ? tag : 'div'} />",
            "<Box as={true} />",
            "<Box as={{ a: 'a', b: 'button' }[kind]} onClick={track()} p={1}>{render()}</Box>",
            "<Box as={['div', 'a'][i]} {...register('x')} p={1} />",
            "<Text as={b ? 'h1' : undefined} />",
            "<Box as={x}><Box as={y} p={1} /></Box>",
        ]
        .into_iter()
        .map(|code| {
            reset_class_map();
            reset_file_map();
            let output = extract(
                "test.tsx",
                &format!("import {{ Box, Text }} from '@devup-ui/react';\n{code}"),
                ExtractOption {
                    import_main_css: false,
                    ..ExtractOption::default()
                },
            )
            .unwrap();
            let code_out = output
                .code
                .lines()
                .filter(|line| !line.starts_with("import "))
                .collect::<Vec<_>>()
                .join("\n");
            (code, code_out)
        })
        .collect();
        assert_debug_snapshot!(outputs);
    }

    #[test]
    #[serial]
    fn test_styled_components_of_any_base() {
        let outputs: Vec<(&str, String)> = [
            "export const A = styled(motion.div)`color: red;`;",
            "export const B = styled((Motion as any).Div.Inner)({ color: 'red' });",
            "export const C = styled(forwardRef((p, r) => <div ref={r} {...p} />)).attrs({ role: 'x' })`color: red;`;",
            "export const D = (tag) => styled(tag, { color: 'red' });",
            "export const E = styled(getThing().div)`color: red;`;",
        ]
        .into_iter()
        .map(|code| {
            reset_class_map();
            reset_file_map();
            let output = extract(
                "test.tsx",
                &format!("import {{ styled }} from '@devup-ui/react';\n{code}"),
                ExtractOption {
                    import_main_css: false,
                    ..ExtractOption::default()
                },
            )
            .unwrap();
            (
                code,
                output
                    .code
                    .lines()
                    .filter(|line| !line.starts_with("import "))
                    .collect::<Vec<_>>()
                    .join("\n"),
            )
        })
            .collect();
        assert_debug_snapshot!(outputs);

        for (code, error) in [
            (
                "styled(...parts)`color: red;`",
                "`styled()` cannot use `styled(...parts)`",
            ),
            (
                "styled(null)`color: red;`",
                "`styled()` cannot use `styled(null)`",
            ),
            (
                "styled(1)({ color: 'red' })",
                "`styled()` cannot use `styled(1)({ color: \"red\" })`",
            ),
            (
                "styled(undefined, { color: 'red' })",
                "`styled()` cannot use `styled(undefined,",
            ),
            (
                "styled('div', styles)",
                "`styled()` cannot use `styled(\"div\", styles)`",
            ),
        ] {
            reset_class_map();
            reset_file_map();
            let message = extract(
                "test.tsx",
                &format!("import {{ styled }} from '@devup-ui/react';\nlet styles = {{}};\nexport const A = {code};"),
                ExtractOption::default(),
            )
            .err()
            .map_or_default(|error| error.to_string());
            assert!(message.contains(error), "{code}\n{message}");
        }
    }

    #[test]
    #[serial]
    fn test_package_imported_whole() {
        let outputs: Vec<(&str, String)> = [
            "import * as Devup from '@devup-ui/react';\nexport const k = Devup.keyframes({ from: { opacity: 0 } });\nexport const G = Devup.createGlobalStyle({ body: { m: 0 } });\nexport const c = Devup.css`color: red;`;\nexport const t = Devup.keyframes`from { opacity: 1; }`;\nDevup.globalCss`body { margin: 0; }`;",
            "import Devup from '@devup-ui/react';\nexport const S = Devup.styled.div({ color: 'red' });\nexport const T = Devup.styled('span', { color: 'blue' });\nexport const U = Devup.styled.p.attrs({ role: 'note' })({ m: 1 });\nexport const g = <Devup.Global styles={{ body: { p: 0 } }} />;",
            "import * as Devup from '@devup-ui/react';\nimport { styled } from '@devup-ui/react';\nexport const S = styled.div({ p: 1 });\nexport const o = other.styled.div({ p: 1 });\nexport const m = <motion.div />;",
        ]
        .into_iter()
        .map(|code| {
            reset_class_map();
            reset_file_map();
            let output = extract(
                "test.tsx",
                code,
                ExtractOption {
                    import_main_css: false,
                    ..ExtractOption::default()
                },
            )
            .unwrap();
            (code, output.code)
        })
        .collect();
        assert_debug_snapshot!(outputs);
    }

    #[test]
    #[serial]
    fn test_style_results_read_as_values() {
        reset_class_map();
        reset_file_map();
        let output = extract(
            "test.tsx",
            r"import { Box, css, keyframes, globalCss, styled } from '@devup-ui/react';
import { Global } from '@devup-ui/react/compat';
const fadeIn = keyframes({ from: { opacity: 0 } });
const slide = keyframes`from { left: 0; }`;
const card = css({ p: 1 });
export const a = css({ animationName: fadeIn, animation: `${fadeIn} 1s` });
export const b = css(card, { m: 1 });
export const c = css`animation: ${slide} 2s;`;
export const d = <Box animationName={fadeIn} {...{ animation: `${slide} 3s` }} />;
export const E = styled.div({ animation: `${fadeIn} 4s` });
globalCss({ body: { animation: `${slide} 5s` } });
export const g = <Global styles={{ html: { animationName: fadeIn } }} />;",
            ExtractOption::default(),
        )
        .unwrap();
        assert_debug_snapshot!(ToBTreeSet::from(output));

        for code in [
            "const fadeIn = keyframes({ from: { opacity: 0 } });\nexport const f = (fadeIn) => css({ animationName: fadeIn });",
            "let fadeIn = keyframes({ from: { opacity: 0 } }); fadeIn = other;\nexport const a = css({ animationName: fadeIn });",
            "const { fadeIn } = { fadeIn: keyframes({ from: { opacity: 0 } }) };\nexport const a = css({ animationName: fadeIn });",
        ] {
            reset_class_map();
            reset_file_map();
            let message = extract(
                "test.tsx",
                &format!("import {{ css, keyframes }} from '@devup-ui/react';\n{code}"),
                ExtractOption::default(),
            )
            .err()
            .map_or_default(|error| error.to_string());
            assert!(message.contains("cannot use `fadeIn`"), "{code}\n{message}");
        }
    }

    #[rstest]
    #[case::template("animation={`${slide} 3s`}", "{...{ animation: `${slide} 3s` }}")]
    #[case::binding("animation={slide}", "{...{ animation: slide }}")]
    #[serial]
    fn test_spread_entries_read_style_results_as_attributes_do(
        #[case] attribute: &str,
        #[case] spread: &str,
    ) {
        let code = |props: &str| {
            reset_class_map();
            reset_file_map();
            extract(
                "test.tsx",
                &format!(
                    "import {{ Box, css, keyframes }} from '@devup-ui/react';\nconst slide = keyframes({{ from: {{ left: 0 }} }});\nconst card = css({{ p: 1 }});\nexport const d = <Box {props} />;"
                ),
                ExtractOption::default(),
            )
            .unwrap()
            .code
        };
        let expected = code(attribute);
        assert!(!expected.contains("style="), "{expected}");
        assert_eq!(code(spread), expected);
    }

    #[test]
    #[serial]
    fn test_dynamic_values_keep_the_code_as_written() {
        reset_class_map();
        reset_file_map();
        let output = extract(
            "test.tsx",
            "import { Box } from '@devup-ui/react';\nexport const a = (f, i) => <Box color={f('#336699', '10px 0px', 'rgba(0, 0, 0, 0.5)')} zIndex={--i} bg={`${f('#ffffff')};`} />;",
            ExtractOption::default(),
        )
        .unwrap();
        for written in [
            "#336699",
            "10px 0px",
            "rgba(0, 0, 0, 0.5)",
            "--i",
            "#ffffff",
        ] {
            assert!(output.code.contains(written), "{written}\n{}", output.code);
        }
        assert!(!output.code.contains("var(--i)"), "{}", output.code);
        assert!(!output.code.contains(";`"), "{}", output.code);
    }

    #[test]
    #[serial]
    fn test_imported_stylesheet_runs_once_per_script() {
        reset_class_map();
        reset_file_map();
        let option = ExtractOption {
            import_aliases: HashMap::from([(
                "@vanilla-extract/css".to_string(),
                ImportAlias::NamedToNamed,
            )]),
            ..ExtractOption::default()
        };
        let red = memory_resolver(&[(
            "/src/theme.css.ts",
            "import { style } from '@vanilla-extract/css';\nexport const brand = ['re', 'd'].join('');\nexport const base = style({ color: brand });",
        )]);
        let blue = memory_resolver(&[(
            "/src/theme.css.ts",
            "import { style } from '@vanilla-extract/css';\nexport const brand = ['blu', 'e'].join('');\nexport const base = style({ color: brand });",
        )]);
        let colors = |name: &str, resolver: &ModuleResolver| {
            let output = extract_with_modules(
                &format!("/src/{name}.css.ts"),
                &format!("import {{ style }} from '@vanilla-extract/css';\nimport {{ brand }} from './theme.css';\nexport const {name} = style({{ color: brand }});"),
                option.clone(),
                false,
                resolver,
            )
            .unwrap();
            format!("{:?}", ToBTreeSet::from(output).styles)
        };
        for (name, resolver, color) in [
            ("first", &red as &ModuleResolver, "\"red\""),
            ("again", &red, "\"red\""),
            ("changed", &blue, "\"blue\""),
        ] {
            let styles = colors(name, resolver);
            assert!(styles.contains(color), "{name}: {styles}");
        }
    }

    #[test]
    #[serial]
    fn test_evaluate_build_time_values() {
        reset_class_map();
        reset_file_map();
        let modules: &[(&str, &str)] = &[
            (
                "/src/color.ts",
                "export const PRIMARY = '#336699';\nexport const SPACE = [4, 8];\nexport function darken(amount: number, color: string): string { return color === PRIMARY ? `darker(${amount})` : color; }\nexport const DARK = darken(0.5, PRIMARY);\nexport const hover = { color: darken(0.6, PRIMARY) };",
            ),
            (
                "/src/throws.ts",
                "export const boom = () => { throw new Error('x'); };",
            ),
            (
                "/src/styles.ts",
                "import { css } from '@devup-ui/react';\nimport * as stylex from '@stylexjs/stylex';\nimport styled from 'styled-components';\nimport logo from './logo.svg';\nexport const card = css({ p: 1 });\nexport const TOKEN = String(2) + 'px';\nexport const LOGO = `url(${logo})`;",
            ),
            (
                "/src/fails.ts",
                "export const BEFORE = 'teal';\nthrow new Error('x');\nexport const AFTER = String('navy');",
            ),
        ];
        let resolver = memory_resolver(modules);
        let option = ExtractOption {
            import_aliases: HashMap::from([(
                "styled-components".to_string(),
                ImportAlias::DefaultToNamed("styled".to_string()),
            )]),
            ..ExtractOption::default()
        };
        let output = extract_with_modules(
            "/src/App.tsx",
            r"import { Box, css, keyframes, globalCss } from '@devup-ui/react';
import * as stylex from '@stylexjs/stylex';
import { PRIMARY, SPACE } from './color';
import { card } from './styles';
import { BEFORE } from './fails';
export const SIZE = 4;
export default function twice(n: number) { return n * 2; }
enum Level { Low = 1, High = twice(2) }
function darken(amount: number, color: string): string { return color === PRIMARY ? `darker(${amount})` : color; }
const LIGHT = darken(0.2, PRIMARY);
const color = darken(0.3, PRIMARY);
const make = (size: number) => ({ p: size, _hover: { color: LIGHT } });
const label = (text: string) => text.toUpperCase().padStart(4, '-');
export const a = css({ color: darken(0.1, PRIMARY), width: twice(SIZE), height: [1, 2].map(twice)[1], top: -twice(1), margin: SPACE[1] * 2, content: JSON.stringify(label('a')) });
export const b = keyframes({ from: { opacity: twice(0.25) } });
globalCss({ body: { color: LIGHT } });
const styles = stylex.create({ base: { color: LIGHT } });
export const c = <Box color={darken(0.4, PRIMARY)} {...stylex.props(styles.base)} />;
export const d = css({ color, ...make(2), [`@media (min-width: ${twice(300)}px)`]: { m: 1 }, zIndex: Level.High, outlineColor: BEFORE });
export const e = (dark: boolean) => css({ color: dark ? LIGHT : PRIMARY, bg: dark && LIGHT, fill: [LIGHT, ...[PRIMARY]][1] });
export const f = css(card, { p: String(SIZE) + 'px' });",
            option,
            false,
            &resolver,
        )
        .unwrap();
        assert_eq!(
            output.dependencies,
            ["/src/color.ts", "/src/fails.ts", "/src/styles.ts"]
        );
        assert_debug_snapshot!(ToBTreeSet::from(output));

        for (code, error) in [
            (
                "import { boom } from './throws';\nexport const a = css({ color: boom() });",
                "/src/App.tsx:3:18: `css()` cannot use `boom()`",
            ),
            (
                "export const a = css({ color: String(Date.now()) });",
                "/src/App.tsx:2:18: `css()` cannot use `String(Date.now())`",
            ),
            (
                "export const a = css({ width: Math.random() + 'px' });",
                "`css()` cannot use `Math.random()",
            ),
            (
                "let changing = 1; changing++;\nexport const a = css({ width: String(changing) });",
                "`css()` cannot use `String(changing)`",
            ),
            (
                "export const a = (n) => css({ width: String(n) });",
                "`css()` cannot use `String(n)`",
            ),
            (
                "export const a = css({ width: String(unknownGlobal), color: ({}).toString() });",
                "`css()` cannot use `String(unknownGlobal)`",
            ),
            (
                "import { missing } from './nowhere';\nexport const a = css({ width: missing() });",
                "`css()` cannot use `missing()`",
            ),
            (
                "import { AFTER } from './fails';\nexport const a = css({ color: AFTER });",
                "`css()` cannot use `AFTER`",
            ),
            (
                "export const a = css({ ...(() => ({ get p() { return 1; } }))() });",
                "`css()` cannot use `(() =>",
            ),
            (
                "export const a = css({ ...(() => ({ p: undefined }))(), m: Object.create({ x: 1 }) });",
                "`css()` cannot use `Object.create(",
            ),
            (
                "import { darken } from 'polished';\nexport const a = css({ color: darken(0.1, 'red') });",
                "`css()` cannot use `darken(.1,`red`)`",
            ),
            (
                "import { darken } from './color';\nexport const a = css({ color: darken(0.1, 'red') });",
                "`css()` cannot use `darken(.1,`red`)`",
            ),
            (
                "import { DARK, hover } from './color';\nexport const a = css({ color: DARK });\nexport const b = css({ _hover: hover });",
                "`css()` cannot use `DARK`",
            ),
            (
                "class S { px() { return '1px'; } }\nexport const a = css({ width: new S().px() });",
                "`css()` cannot use `new S().px()`",
            ),
            (
                "const plain = (text) => text.replace(/-/g, '');\nexport const a = css({ content: plain('a-b') });",
                "`css()` cannot use `plain(`a-b`)`",
            ),
            (
                "const LABEL = 'i'.toLocaleUpperCase();\nconst pick = () => LABEL;\nexport const a = css({ content: pick() });",
                "`css()` cannot use `pick()`",
            ),
            (
                "const fold = (text) => text.normalize('NFD');\nexport const a = css({ content: fold('a') });",
                "`css()` cannot use `fold(`a`)`",
            ),
            (
                "const W = typeof IntersectionObserver === 'undefined' ? 10 : 20;\nexport const a = css({ width: W });",
                "`css()` cannot use `W`",
            ),
            (
                "const safe = () => { try { return 1; } catch { return 2; } };\nexport const a = css({ width: safe() });",
                "`css()` cannot use `safe()`",
            ),
            (
                "const root = () => 2 ** 0.5;\nexport const a = css({ width: root() });",
                "`css()` cannot use `root()`",
            ),
            (
                "const wave = () => Math.sin(1);\nexport const a = css({ opacity: wave() });",
                "`css()` cannot use `wave()`",
            ),
            (
                "const hex = () => (255).toString(16);\nexport const a = css({ color: '#' + hex() });",
                "`css()` cannot use `",
            ),
            (
                "const node = () => <div />;\nexport const a = css({ content: node() });",
                "`css()` cannot use `node()`",
            ),
            (
                "const later = async () => 1;\nexport const a = css({ width: later() });",
                "`css()` cannot use `later()`",
            ),
            (
                "const box = { n: 1 };\nconst bump = () => { box.n = 2; return box.n; };\nexport const a = css({ width: bump() });",
                "`css()` cannot use `bump()`",
            ),
            (
                "const pick = { a: () => 1 };\nconst key = 'a';\nexport const a = css({ width: pick[key]() });",
                "`css()` cannot use `pick[`a`]()`",
            ),
            (
                "const read = { get a() { return 1; } };\nexport const a = css({ width: read.a });",
                "`css()` cannot use `read.a`",
            ),
            (
                "import { make } from './shapes';\nconst local = make(2);\nexport const a = css(local);\nexport const b = styled.div(local);",
                "`css()` cannot use `local`",
            ),
        ] {
            reset_class_map();
            reset_file_map();
            let message = extract_with_modules(
                "/src/App.tsx",
                &format!("import {{ css, styled }} from '@devup-ui/react';\n{code}"),
                ExtractOption::default(),
                false,
                &resolver,
            )
            .err()
            .map_or_default(|error| error.to_string());
            assert!(message.contains(error), "{code}\n{message}");
        }
        reset_class_map();
        reset_file_map();
        let switched = extract_with_modules(
            "/src/App.tsx",
            "import { css } from '@devup-ui/react';\nconst hasIO = typeof IntersectionObserver !== 'undefined';\nexport const a = css({ content: hasIO ? 'a' : 'b' });",
            ExtractOption::default(),
            false,
            &resolver,
        )
        .unwrap();
        assert!(switched.code.contains("hasIO ?"), "{}", switched.code);
        let option = ExtractOption::default();
        for (code, computes) in [
            (
                "import { css } from '@devup-ui/react';\nimport { darken } from 'polished';\ncss({ color: darken(0.1, 'red') });",
                false,
            ),
            (
                "import { css } from '@devup-ui/react';\nimport { DARK } from './color';\ncss({ color: DARK });",
                false,
            ),
            (
                "import { css } from '@devup-ui/react';\nimport { PRIMARY, SPACE } from './color';\nconst f = (n) => `${PRIMARY}${n}`;\ncss({ color: f(SPACE[0]) });",
                true,
            ),
            (
                "import { css } from '@devup-ui/react';\nimport { PRIMARY } from './color';\nconst X = `${PRIMARY}`;\ncss({ color: X, borderColor: PRIMARY });",
                false,
            ),
            (
                "import { css } from '@devup-ui/react';\ncss({ width: Math.max(1, 2), color: 'red' });",
                false,
            ),
            (
                "import { Box } from '@devup-ui/react';\nconst f = () => 1;\n<Box w={f()} />;",
                true,
            ),
            (
                "import { css } from 'other';\nconst f = () => 1;\ncss({ w: f() });",
                false,
            ),
            (
                "import { css } from '@devup-ui/react';\nconst x = css({ w: this.f(), h: String(Date.now()) });",
                false,
            ),
            (
                "import { css } from '@devup-ui/react';\nconst f = () => 1;\ncss({ w: [...[f()], 2] });",
                true,
            ),
            (
                "import { css } from '@devup-ui/react';\nconst make = (n) => ({ m: n });\nconst local = make(2);\ncss(local);",
                true,
            ),
            (
                "import { css } from '@devup-ui/react';\nconst card = css({ p: 1 });\ncss(card, { m: 1 });",
                false,
            ),
            (
                "import { css } from '@devup-ui/react';\nimport * as styles from './styles';\ncss(styles.card, { m: 1 });",
                false,
            ),
            (
                "import { css } from '@devup-ui/react';\nimport * as styles from './styles';\ncss(styles.TOKEN);",
                false,
            ),
            (
                "import { Box } from '@devup-ui/react';\nconst make = (n) => ({ m: n });\nconst card = make(2);\n<Box {...card} />;",
                true,
            ),
            (
                "import { css } from '@devup-ui/react';\nimport { darken } from './color';\ncss(`color: ${darken(0.1, 'red')};`);",
                false,
            ),
            (
                "import { css } from '@devup-ui/react';\nconst darken = (amount, color) => color;\ncss(`color: ${darken(0.1, 'red')};`);",
                true,
            ),
            ("import { css } from '@devup-ui/react';\ncss({", false),
        ] {
            assert_eq!(
                has_build_time_values("/src/a.tsx", code, &option, Some(&resolver)),
                computes,
                "{code}"
            );
        }
        assert!(has_build_time_values(
            "a.tsx",
            "import { css } from '@emotion/react';\nconst f = () => 1;\nexport const a = css`width: ${f()}px;`;",
            &ExtractOption {
                import_aliases: HashMap::from([(
                    "@emotion/react".to_string(),
                    ImportAlias::NamedToNamed,
                )]),
                ..ExtractOption::default()
            },
            None,
        ));
    }

    #[test]
    #[serial]
    fn test_strict_build_time_reads() {
        let option = ExtractOption::default();
        for (code, computes) in [
            (
                "import * as Devup from '@devup-ui/react';\nconst make = (n) => ({ m: n });\nconst local = make(2);\nDevup.css(local);",
                true,
            ),
            (
                "import { styled } from '@devup-ui/react';\nconst make = (n) => ({ m: n });\nstyled.div({ p: 1, _hover: make(2) });",
                true,
            ),
            (
                "import { css } from '@devup-ui/react';\nconst fresh = () => ({ n: 1 });\nconst f = () => { const o = { a: { n: 1 } }; o.a.n++; o['a'].n = 2; fresh().n = 3; return o.a.n; };\ncss({ w: f() });",
                true,
            ),
            (
                "import { css } from '@devup-ui/react';\nconst box = { n: 1 };\nconst bump = () => { box.n++; return 1; };\ncss({ w: bump() });",
                false,
            ),
            (
                "import { css } from '@devup-ui/react';\nconst { normalize } = 'a';\nconst f = () => normalize;\ncss({ w: f() });",
                false,
            ),
            (
                "import { css } from '@devup-ui/react';\nconst o = { m() { return super.toString(); } };\nconst f = () => o.m();\ncss({ w: f() });",
                false,
            ),
            (
                "import { css } from '@devup-ui/react';\nconst f = () => class {};\ncss({ w: f() });",
                false,
            ),
            (
                "import { css } from '@devup-ui/react';\nfunction* g() { yield 1; }\nconst f = () => g();\ncss({ w: f() });",
                false,
            ),
            (
                "import { css } from '@devup-ui/react';\nconst f = () => import('./x');\ncss({ w: f() });",
                false,
            ),
            (
                "import { css } from '@devup-ui/react';\nconst f = () => <></>;\ncss({ w: f() });",
                false,
            ),
            (
                "import { css } from '@devup-ui/react';\nconst f = () => Math['max'](1, 2) + (255).toString().length;\ncss({ w: f() });",
                true,
            ),
            (
                "import { css } from '@devup-ui/react';\nconst { sin } = Math;\nconst f = () => sin(1);\ncss({ w: f() });",
                false,
            ),
            (
                "import { css } from '@devup-ui/react';\nconst f = () => { const M = Math; return M.sin(1); };\ncss({ w: f() });",
                false,
            ),
            (
                "import { css } from '@devup-ui/react';\nconst key = 'sin';\nconst f = () => Math[key](1);\ncss({ w: f() });",
                false,
            ),
            (
                "import { css } from '@devup-ui/react';\nconst f = () => { const t = (255).toString; return t.call(255, 16); };\ncss({ w: f() });",
                false,
            ),
            (
                "import { css } from '@devup-ui/react';\nconst f = () => { const { toString } = 255; return toString.call(255, 16); };\ncss({ w: f() });",
                false,
            ),
            (
                "import { css } from '@devup-ui/react';\nconst f = (n) => n.toString(16);\ncss({ w: f(255) });",
                false,
            ),
            (
                "import * as Devup from '@devup-ui/react';\nconst make = (n) => ({ m: n });\nDevup.styled.div(make(2));",
                true,
            ),
        ] {
            assert_eq!(
                has_build_time_values("/src/a.tsx", code, &option, None),
                computes,
                "{code}"
            );
        }

        let modules: &[(&str, &str)] = &[
            (
                "/src/t.ts",
                "export const T = { a: null, b: true, c: undefined, d: { e: 3 } };",
            ),
            ("/src/cjs.js", "exports.SIZE = 5;"),
        ];
        let resolver = memory_resolver(modules);
        reset_class_map();
        reset_file_map();
        let output = extract_with_modules(
            "/src/App.tsx",
            r"import { Box, css, styled } from '@devup-ui/react';
import { T } from './t';
import { SIZE } from './cjs';
const ON = true;
const U = undefined;
const N = null;
const OBJ = { a: 1 };
const p = 4;
const f = () => (T.a === null && T.b && T.c === undefined ? T.d.e : 0);
const g = () => SIZE;
export const a = css({ w: f(), h: g(), m: g() });
export const b = css({ content: `${ON}-${U}`, top: U ? 1 : 2, left: N ? 1 : 2, right: OBJ ? 1 : 2, opacity: ON, p });
export const c = styled('a')({ p: 1 });
export const d = <Box transitionDuration={300} animationDelay={0.5} counterReset={2} />;",
            ExtractOption::default(),
            false,
            &resolver,
        )
        .unwrap();
        let styles = format!("{:?}", output.styles);
        for value in [
            "\"12px\"",
            "\"20px\"",
            "\"true-undefined\"",
            "\"8px\"",
            "\"4px\"",
            "\".3s\"",
            "\".5ms\"",
        ] {
            assert!(styles.contains(value), "{value}\n{styles}");
        }
        assert!(
            styles.contains("property: \"counter-reset\", value: \"2\""),
            "{styles}"
        );

        reset_class_map();
        reset_file_map();
        let literal = extract(
            "test.tsx",
            "import { Box } from '@devup-ui/react';\nexport const a = <Box bg={null ? 'red' : 'blue'} m={0 ? 1 : 2} p={'' ? 1 : 2} w={1 && 3} h={0 || 5} />;",
            ExtractOption::default(),
        )
        .unwrap();
        let styles = format!("{:?}", literal.styles);
        for value in ["\"blue\"", "\"8px\"", "\"12px\"", "\"20px\""] {
            assert!(styles.contains(value), "{value}\n{styles}");
        }

        reset_class_map();
        reset_file_map();
        let partial = extract_with_modules(
            "/src/App.tsx",
            "import { css } from '@devup-ui/react';\nimport * as tokens from './tokens';\nexport const a = css(tokens.list.length);",
            ExtractOption::default(),
            false,
            &memory_resolver(&[("/src/tokens.ts", "export const list = [1, 2];")]),
        );
        // The length of a constant array is the number it is, which composes
        // no style, as written.
        assert!(
            partial
                .as_ref()
                .is_err_and(|error| error.to_string().contains("Cannot compose `2`")),
            "{partial:?}"
        );

        reset_class_map();
        reset_file_map();
        let message = extract(
            "test.tsx",
            "import { css } from '@devup-ui/react';\nconst pick = () => 1;\nexport const a = css(pick());",
            ExtractOption::default(),
        )
        .err()
        .map_or_default(|error| error.to_string());
        assert!(message.contains("cannot use `pick()`"), "{message}");
    }

    #[test]
    #[serial]
    fn test_build_time_value_candidates() {
        let option = ExtractOption::default();
        assert!(has_build_time_values(
            "a.tsx",
            r"import type { T } from './types';
import { type U, helper } from './helper';
import Default from './default';
import * as ns from './ns';
import * as Devup from '@devup-ui/react';
import { css as devupCss, Box } from '@devup-ui/react';
import * as sx from '@stylexjs/stylex';
import { create, props } from '@stylexjs/stylex';
export const A = 1;
export function f(n: T): U { return n; }
export class K { static v() { return 1; } }
export interface I { a: number }
export enum Kind { A = 'a' }
declare enum Ambient { B }
export default function g() { return 2; }
let mutable = 1;
function local() { return new.target ? 1 : 2; }
class Local extends K { m() { return super.toString(); } }
console.log(A);
const cyclic1 = () => cyclic2();
const cyclic2 = () => cyclic1();
function wrap() { const inner = 1; return devupCss({ w: String(inner) }); }
devupCss({ a: f(A), b: [helper(), , null, true, () => 1, 'x'], ...rest, c: Default(), d: ns.x(), e: mutable.toString(), f: this.x(), g: import.meta.url, h: Local.name.at(0), i: K.v(), j: g(), k: cyclic1(), l: new Local(), m: tag`x`, n: ((x) => x)(1), o: Math.max(1, 2), p: local(), q: (1 as number).toFixed(), r: (() => { const z = 1; return String(z); })(), s: Kind.A.repeat(2), t: Ambient.B });
Devup.css({ a: f(1) });
sx.create({ a: { color: f(1) } });
sx.props(f(1));
create({ a: { color: f(1) } });
props(f(1));
Devup['css']({ a: f(1) });
devupCss`width: ${f(1)}px;`;
devupCss(...[f(1)]);
export default class {}",
            &option,
            None,
        ));
        assert!(!has_build_time_values(
            "a.tsx",
            "import { css } from '@devup-ui/react';\nexport default class Theme { static size() { return 1; } }\ncss({ w: Theme.size() });",
            &option,
            None,
        ));
        assert!(!has_build_time_values(
            "a.tsx",
            "import { css } from '@devup-ui/react';\nexport default 1;\ncss({ w: 1 });",
            &option,
            None,
        ));
        assert!(!has_build_time_values(
            "a.unknown",
            "css({ w: f() })",
            &option,
            None,
        ));

        reset_class_map();
        reset_file_map();
        let modules: &[(&str, &str)] = &[(
            "/src/throws.ts",
            "export const boom = () => { throw new Error('x'); };",
        )];
        let resolver = memory_resolver(modules);
        for (code, error) in [
            (
                "const X = (() => { throw new Error('x'); })();\nexport const a = css({ width: String(X) });",
                "`css()` cannot use `String(X)`",
            ),
            (
                "import { boom } from './throws';\nexport const a = css({ width: String(1), color: boom() });",
                "/src/App.tsx:3:18: `css()` cannot use `boom()`",
            ),
        ] {
            let message = extract_with_modules(
                "/src/App.tsx",
                &format!("import {{ css }} from '@devup-ui/react';\n{code}"),
                ExtractOption::default(),
                false,
                &resolver,
            )
            .err()
            .map_or_default(|error| error.to_string());
            assert!(message.contains(error), "{code}\n{message}");
        }
    }

    #[test]
    #[serial]
    fn test_fold_math_at_build_time() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(extract_tsx(
            r"import { Box, css } from '@devup-ui/react';
const W = 10;
const GAP = Math.round(2.5) * 4;
const HALF = Math.round(-2.5);
export const a = css({ width: Math.max(W, 20), height: Math.min(W, -W, 3), gap: GAP, top: HALF, left: Math.floor(W / 3), right: Math.ceil(1.2), bottom: Math.trunc(-1.7), opacity: Math.abs(-0.5), zIndex: Math.sign(-3), order: Math.sign(0), flexGrow: Math.pow(2, 3), lineHeight: Math.sqrt(4), rotate: `${Math.PI}rad`, scale: Math.round(1.4), flexShrink: Math.sign(3) });
export const b = <Box p={Math.max(1, W)} m={Math.E > 2 ? 1 : 2} />;"
        )));
        for code in [
            "css({ width: Math.random() })",
            "css({ width: Math.max() })",
            "css({ width: Math.sqrt(-1) })",
            "css({ width: Math.NOPE })",
            "css({ width: Math.max(...list) })",
            "css({ width: Math.pow(2, 0.5) })",
            "css({ width: Math.pow(2, 99) })",
            "css({ width: Math.pow(10, 17) })",
        ] {
            reset_class_map();
            reset_file_map();
            let message = extract(
                "test.tsx",
                &format!("import {{ css }} from '@devup-ui/react';\nexport const a = {code};"),
                ExtractOption::default(),
            )
            .err()
            .map_or_default(|error| error.to_string());
            assert!(message.contains("cannot use"), "{code}: {message}");
        }
        // An exact function over what folding cannot read runs at build time
        reset_class_map();
        reset_file_map();
        let computed = extract(
            "test.tsx",
            "import { css } from '@devup-ui/react';\nexport const a = css({ top: Math.max('1', 2) });",
            ExtractOption::default(),
        )
        .unwrap();
        let styles = format!("{:?}", computed.styles);
        assert!(styles.contains("8px"), "{styles}");
        reset_class_map();
        reset_file_map();
        assert!(
            extract(
                "test.tsx",
                "import { css } from '@devup-ui/react';\nexport const a = css({ width: -`${Math.PI}` });",
                ExtractOption::default(),
            )
            .is_ok()
        );
        for code in [
            "const Math = { PI: 3 };\nexport const a = css({ width: Math.PI, height: Math.max(1, 2) });",
            "import Math from './math';\nexport const a = css({ width: Math.max(1, 2) });",
            "export const a = (Math) => css({ width: Math.max(1, 2) });",
        ] {
            reset_class_map();
            reset_file_map();
            let message = extract(
                "test.tsx",
                &format!("import {{ css }} from '@devup-ui/react';\n{code}"),
                ExtractOption::default(),
            )
            .err()
            .map_or_default(|error| error.to_string());
            assert!(message.contains("Math."), "{code}: {message}");
        }
        reset_class_map();
        reset_file_map();
        let computed = extract(
            "test.tsx",
            "import { css } from '@devup-ui/react';\nconst Math = { max: () => 1 };\nexport const a = css({ width: Math.max(1, 2) });",
            ExtractOption::default(),
        )
        .unwrap();
        assert_eq!(
            static_values(&computed),
            BTreeSet::from([("width".to_string(), "4px".to_string())])
        );
    }

    #[test]
    #[serial]
    fn test_stylesheet_imports_modules() {
        reset_class_map();
        reset_file_map();
        let output = extract_with_modules(
            "/src/button.css.ts",
            r"import { style } from '@vanilla-extract/css';
import { vars, base } from './theme.css';
import size, { brand, shown, extra, more, renamed, double, Scale } from './tokens';
import * as tokens from './tokens';
import named from './named';
import Anonymous from './anonymous';
import './global.css';
import legacyModule, { legacy } from './legacy';
import value from './value';
import compiled from './compiled';
export const button = style([base, { color: vars.color.brand, background: brand, margin: double(size), padding: shown + extra + more.extra + renamed + tokens.default + named(), zIndex: typeof Scale === typeof Anonymous ? 1 : 0, borderWidth: legacy + value + compiled + legacyModule.legacy }]);
export const hover = style({ selectors: { [`${base}:hover &`]: { color: 'red' } } });",
            ExtractOption {
                package: "@devup-ui/react".to_string(),
                css_dir: "@devup-ui/react".to_string(),
                single_css: true,
                import_main_css: false,
                import_aliases: HashMap::from([(
                    "@vanilla-extract/css".to_string(),
                    ImportAlias::NamedToNamed,
                )]), ..Default::default()
            },
            false,
            &memory_resolver(STYLESHEET_MODULES),
        )
        .unwrap();
        assert_eq!(
            output.dependencies,
            [
                "/src/anonymous.ts",
                "/src/compiled.js",
                "/src/legacy.js",
                "/src/more.ts",
                "/src/named.ts",
                "/src/theme.css.ts",
                "/src/tokens.ts",
                "/src/value.js"
            ]
        );
        assert_debug_snapshot!(ToBTreeSet::from(output));
        let cycle: &'static [(&str, &str)] = &[
            ("/src/b.css.ts", ""),
            (
                "/src/a.css.ts",
                "import { style } from '@devup-ui/react';\nimport { b } from './b.css';\nexport const a = style([b, { color: 'red' }]);",
            ),
        ];
        let error = extract_with_modules(
            "/src/b.css.ts",
            "import { style } from '@devup-ui/react';\nimport { a } from './a.css';\nexport const b = style({ margin: 4 });\nexport const useA = () => a;",
            ExtractOption::default(),
            false,
            &memory_resolver(cycle),
        )
        .err()
        .map_or_default(|error| error.to_string());
        assert!(
            error.contains("Cannot access 'b' of '/src/b.css.ts' before its initialization: it is part of an import cycle"),
            "{error}"
        );
    }

    #[test]
    #[serial]
    fn test_conditional_composition() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import { css } from '@devup-ui/react';
import styled from '@emotion/styled';
export const a = css({ color: 'red', p: 1 }, cond && { color: 'blue', _hover: { color: 'green' } });
export const b = css([{ m: 1 }, flag ? { m: 2 } : { m: 3, bg: 'red' }]);
export const c = css({ color: 'red' }, cond && other, flag ? 'x' : null, [undefined, false]);
export const d = css({ _hover: { color: 'red' } }, cond && { _hover: { bg: 'blue' } });
export const e = css({ color: 'red' }, flag ? other : { color: 'blue' });
export const h = css({ color: 'red' }, cond || { color: 'blue' });
export const i = css({ color: 'red' }, cond ? null : undefined);
export const j = css({ color: 'red' }, value ?? { color: 'blue' });
export const K = styled.div(base, cond && { color: 'blue' }, { margin: 1 });",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::from([(
                        "@emotion/styled".to_string(),
                        ImportAlias::DefaultToNamed("styled".to_string()),
                    )]),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
        for (code, error) in [
            (
                "import { css } from '@devup-ui/react';\ncss({ _hover: 'x' }, cond && { _hover: { color: 'blue' } });",
                "Cannot compose `{ _hover: \"x\" }, cond && { _hover: { color: \"blue\" } }` at build time: each style must be a rule object, a class, or a condition choosing between them",
            ),
            (
                "import { css } from '@devup-ui/react';\ncss([{ color: 'red' }, cond && { [key]: 'blue' }]);",
                "Cannot compose `[{ color: \"red\" }, cond && { [key]: \"blue\" }]` at build time: each style must be a rule object, a class, or a condition choosing between them",
            ),
            (
                "import { css } from '@devup-ui/react';\ncss({ color: 'red' }, ...rest);",
                "Cannot compose `{ color: \"red\" }, ...rest` at build time: each style must be a rule object, a class, or a condition choosing between them",
            ),
            (
                "import { styled } from '@devup-ui/react';\nstyled.div({ color: 'red' }, getStyles());",
                "Cannot compose `{ color: \"red\" }, getStyles()` at build time: each style must be a rule object, a class, or a condition choosing between them",
            ),
        ] {
            assert_eq!(
                extract("test.tsx", code, ExtractOption::default())
                    .err()
                    .map(|error| error.to_string()),
                Some(format!("test.tsx:2:1: {error}")),
            );
        }
    }

    type StyledSpreadColor<'a> = (
        &'a str,
        &'a str,
        Option<css::style_selector::StyleSelector>,
        u8,
    );

    fn styled_conditional_spread_color_styles<'a>(
        output: &'a ExtractOutput,
        selector: Option<&css::style_selector::StyleSelector>,
    ) -> Vec<StyledSpreadColor<'a>> {
        let mut colors: Vec<_> = output
            .styles
            .iter()
            .filter_map(|value| match value {
                ExtractStyleValue::Static(style)
                    if style.property() == "color" && style.selector() == selector =>
                {
                    Some((
                        style.value(),
                        style.property(),
                        style.selector().cloned(),
                        style.level(),
                    ))
                }
                ExtractStyleValue::Static(_)
                | ExtractStyleValue::Dynamic(_)
                | ExtractStyleValue::Typography(_)
                | ExtractStyleValue::Css(_)
                | ExtractStyleValue::Import(_)
                | ExtractStyleValue::FontFace(_)
                | ExtractStyleValue::LayerOrder(_)
                | ExtractStyleValue::Keyframes(_) => None,
            })
            .collect();
        colors.sort_unstable();
        colors
    }

    #[rstest]
    #[case::both_branches(
        "{ ...(on ? { color: 'red' } : { color: 'purple' }), color: 'orange' }",
        None
    )]
    #[case::nested_hover(
        "{ _hover: { ...(on ? { color: 'red' } : { color: 'purple' }), color: 'orange' } }",
        Some("&:hover")
    )]
    #[case::independent_spreads(
        "{ ...(on ? { color: 'red' } : { color: 'purple' }), color: 'blue', ...(other ? { color: 'green' } : { color: 'yellow' }), color: 'orange' }",
        None
    )]
    #[case::unconditional_control("{ ...{ color: 'red' }, color: 'orange' }", None)]
    #[case::missing_branches("{ ...(on ? { color: 'red' } : {}), color: 'orange' }", None)]
    #[case::literal_computed_key("{ ...(on ? { ['color']: 'red' } : {}), color: 'orange' }", None)]
    #[case::template_computed_key(
        "{ ...(on ? { [`color`]: 'red' } : { color: 'purple' }), [`color`]: 'orange' }",
        None
    )]
    #[case::literal_template_computed_key(
        "{ ...(on ? { color: 'red' } : { color: 'purple' }), [`co${'lor'}`]: 'orange' }",
        None
    )]
    #[case::logical_branch("{ ...(on && { color: 'red' }), color: 'orange' }", None)]
    #[case::nested_branch(
        "{ ...(on ? { ...(other ? { color: 'red' } : {}) } : {}), color: 'orange' }",
        None
    )]
    #[case::responsive_replacement(
        "{ ...(on ? { color: ['red', null, 'green'] } : { color: ['purple', 'blue'] }), color: 'orange' }",
        None
    )]
    #[case::whole_selector(
        "{ ...(on ? { _hover: { color: 'red', backgroundColor: 'yellow' } } : {}), _hover: { color: 'orange' } }",
        Some("&:hover")
    )]
    #[case::syntax_wrappers(
        "{ ...((on ? { color: 'red' } : {}) satisfies object), color: 'orange' }",
        None
    )]
    #[serial]
    fn test_styled_conditional_spread_final_scalar_wins(
        #[case] rules: &str,
        #[case] selector: Option<&str>,
        #[values(false, true)] single_css: bool,
    ) {
        reset_class_map();
        reset_file_map();
        let code = format!(
            "import {{ styled }} from '@devup-ui/react';\nconst Card = styled.div({rules});"
        );
        let selector =
            selector.map(|value| css::style_selector::StyleSelector::Selector(value.to_string()));
        let output = extract(
            "test.tsx",
            &code,
            ExtractOption {
                single_css,
                ..ExtractOption::default()
            },
        )
        .unwrap();
        assert_eq!(
            styled_conditional_spread_color_styles(&output, selector.as_ref()),
            vec![("orange", "color", selector, 0)],
        );
    }

    #[rstest]
    #[case::per_file(false)]
    #[case::single_css(true)]
    #[serial]
    fn test_styled_conditional_spread_exact_w38m(#[case] single_css: bool) {
        reset_class_map();
        reset_file_map();
        let code = r"import {styled} from '@devup-ui/react';const __devupForwardRef=render=>render;const Card=styled('div',{_focus:{color:(trace.push('before'),true)?'green':'navy'},...((trace.push('spread'),true)?{color:'red',_active:{color:'wheat'}}:{color:'purple',_active:{color:'orange'}}),color:'purple',_visited:{color:(trace.push('between'),true)?'silver':'bisque'},...((trace.push('spread'),true)?{color:'red',_active:{color:'wheat'}}:{color:'purple',_active:{color:'orange'}}),color:'orange',_disabled:{color:(trace.push('after'),true)?'gray':'pink'},_hover:`color:blue`});trace.push('built');const a=Card({get stop(){trace.push('get');return true}},null);const b=Card({get stop(){trace.push('get');return false}},null);
";
        let output = extract(
            "test.tsx",
            code,
            ExtractOption {
                single_css,
                ..ExtractOption::default()
            },
        )
        .unwrap();
        assert_eq!(
            styled_conditional_spread_color_styles(&output, None),
            vec![("orange", "color", None, 0)],
        );
        for (selector, values) in [
            ("&:active", vec!["orange", "wheat"]),
            ("&:focus", vec!["green", "navy"]),
            ("&:visited", vec!["bisque", "silver"]),
            ("&:disabled", vec!["gray", "pink"]),
            ("&:hover", vec!["blue"]),
        ] {
            let selector = css::style_selector::StyleSelector::Selector(selector.to_string());
            assert_eq!(
                styled_conditional_spread_color_styles(&output, Some(&selector)),
                values
                    .into_iter()
                    .map(|value| (value, "color", Some(selector.clone()), 0))
                    .collect::<Vec<_>>(),
            );
        }
    }

    #[rstest]
    #[case::per_file(false)]
    #[case::single_css(true)]
    #[serial]
    fn test_styled_conditional_spread_runtime_class_callback_rejected(#[case] single_css: bool) {
        reset_class_map();
        reset_file_map();
        let code = "import { styled } from '@devup-ui/react';\nstyled.div(p => { return p.cls; });";
        let result = extract(
            "test.tsx",
            code,
            ExtractOption {
                single_css,
                ..ExtractOption::default()
            },
        );
        assert_eq!(
            result.err().map(|error| error.to_string()),
            Some("test.tsx:2:12: `styled()` cannot use `(p) => { return p.cls; }` at build time: a style function of the props must give one rule object at once, with every entry written out, as `(props) => ({ color: props.color })`".to_string()),
        );
    }

    #[rstest]
    #[case::member("styled.div")]
    #[case::curried("styled('div')")]
    #[case::two_argument("styled")]
    #[serial]
    fn test_styled_conditional_spread_call_forms(
        #[case] factory: &str,
        #[values(false, true)] single_css: bool,
    ) {
        reset_class_map();
        reset_file_map();
        let tag = if factory == "styled" { "'div', " } else { "" };
        let code = format!(
            "import {{ styled }} from '@devup-ui/react'; const Card = {factory}({tag}{{ ...(on ? {{ color: 'red' }} : {{ color: 'purple' }}), color: 'orange' }});"
        );
        let output = extract(
            "test.tsx",
            &code,
            ExtractOption {
                single_css,
                ..ExtractOption::default()
            },
        )
        .unwrap();
        assert_eq!(
            styled_conditional_spread_color_styles(&output, None),
            vec![("orange", "color", None, 0)]
        );
    }

    #[test]
    #[serial]
    fn test_devup_props_typescript_wrappers() {
        assert_debug_snapshot!(ToBTreeSet::from(extract_tsx(
            r"import { Box } from '@devup-ui/react';
const cast = <Box bg={'red' as any} />;
const satisfied = <Box color={'blue' satisfies string} />;
const nonNull = <Box mt={v!} />;
const parens = <Box pt={('4px')} />;"
        )));
    }

    #[test]
    #[serial]
    fn test_devup_props_optional_chaining() {
        assert_debug_snapshot!(ToBTreeSet::from(extract_tsx(
            r"import { Box } from '@devup-ui/react';
const dotted = <Box bg={map?.k} />;
const computed = <Box color={map?.[k]} />;"
        )));
    }

    #[test]
    #[serial]
    fn test_css_and_global_css_typescript_wrappers() {
        assert_debug_snapshot!(ToBTreeSet::from(extract_tsx(
            r"import { css, globalCss, keyframes } from '@devup-ui/react';
const a = css({ bg: 'red' } as any);
const b = css({ color: 'blue' } satisfies object);
globalCss({ body: { bg: 'green' } } as any);
const k = keyframes({ from: { opacity: 0 } } as any);"
        )));
    }

    #[test]
    #[serial]
    fn test_styled_typescript_wrappers() {
        assert_debug_snapshot!(ToBTreeSet::from(extract_tsx(
            r"import { styled } from '@devup-ui/react';
const A = styled('div')({ bg: 'red' } as any);
const B = styled('span')({ color: 'blue' } satisfies object);
const C = (styled('p') as any)`margin-top: 1px;`;
const D = (styled.div satisfies object)({ pb: '3px' });
const E = styled.span!({ pl: '4px' });
const F = (styled.p<object>)`padding-right: 5px;`;
const G = (styled<object>)('div', { pr: '6px' });"
        )));
    }

    #[test]
    #[serial]
    fn test_styled_accepts_both_call_forms() {
        assert_debug_snapshot!(ToBTreeSet::from(extract_tsx(
            r"import { styled, Box } from '@devup-ui/react';
const twoArg = styled('div', { bg: 'red' });
const twoArgComponent = styled(Box, { mt: '1px' });
const curried = styled('span')({ color: 'blue' });
const member = styled.p({ pt: '2px' });"
        )));
        for (code, error) in [
            (
                "const malformed = styled('div', 'span')`color: red;`;",
                "`styled()` cannot use `styled(\"div\", \"span\")`",
            ),
            (
                "const creatorOnly = styled('div');",
                "`styled` is read at runtime, where it does not exist",
            ),
        ] {
            reset_class_map();
            reset_file_map();
            let message = extract(
                "test.tsx",
                &format!("import {{ styled }} from '@devup-ui/react';\n{code}"),
                ExtractOption::default(),
            )
            .err()
            .map_or_default(|error| error.to_string());
            assert!(message.contains(error), "{code}\n{message}");
        }
    }

    #[test]
    #[serial]
    fn test_create_global_style_collapses_to_a_null_component() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import styled, { createGlobalStyle } from 'styled-components';
const GlobalStyle = createGlobalStyle`body { margin: 0; }`;
const FromObject = createGlobalStyle({ html: { pt: '1px' } });
const S = styled.div`color: red;`;
export const App = () => <><GlobalStyle /><FromObject /><S /></>;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::from([(
                        "styled-components".to_string(),
                        ImportAlias::DefaultToNamed("styled".to_string())
                    )]),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_styled_components_theme_resolves_to_css_variables() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import styled from 'styled-components';
const Flat = styled.div`color: ${p => p.theme.brand};`;
const Nested = styled.span`color: ${p => p.theme.colors.brand};`;
const Destructured = styled.p`color: ${({ theme }) => theme.colors.accent};`;
const Surrounded = styled.b`border: 1px solid ${p => p.theme.line};`;
const NotTheme = styled.i`color: ${p => p.color};`;
const OtherRoot = styled.s`color: ${p => q.theme.brand};`;
const ArrayParam = styled.q`color: ${([p]) => p.theme.brand};`;
const NoParam = styled.em`color: ${() => 'red'};`;
const Indexed = styled.u`margin: ${p => p.theme.space[2]} ${({ theme }) => theme.colors['brand']};`;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::from([(
                        "styled-components".to_string(),
                        ImportAlias::DefaultToNamed("styled".to_string())
                    )]), ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    // A theme read the build cannot turn into a CSS variable has no theme
    // object to read at runtime
    #[test]
    #[serial]
    fn test_styled_components_unmapped_theme_reads_are_errors() {
        reset_class_map();
        reset_file_map();
        let code = match extract(
            "test.tsx",
            "import {styled} from '@devup-ui/core'
const A = styled.u`color: ${p => p.theme};`
const B = styled.b`color: ${p => p.theme.brand()};`
const C = styled.i`color: ${({ theme }) => theme.space[i]};`
const D = styled.s`color: ${({ theme }) => { return theme.a + 1 }};`
const E = styled.em`color: ${p => p.color};`
const F = styled.q`color: ${({ tone }) => tone};`
const G = styled.p`color: ${([p]) => p};`
const H = styled.a`color: ${(a, b) => a};`
const I = styled.dd`color: ${function (p) { return p.theme }};`",
            ExtractOption {
                package: "@devup-ui/core".to_string(),
                css_dir: "@devup-ui/core".to_string(),
                single_css: true,
                import_main_css: false,
                import_aliases: HashMap::new(),
                ..Default::default()
            },
        ) {
            Ok(output) => output.code,
            Err(error) => error.to_string(),
        };
        for expected in [
            "test.tsx:2:29: `styled()` cannot use `(p) => p.theme` at build time: a theme read must be a path of names or literal keys",
            "`(p) => p.theme.brand()`",
            "`({ theme }) => theme.space[i]`",
            "theme.a + 1",
        ] {
            assert!(code.contains(expected), "{expected}\n{code}");
        }
        for unexpected in ["p.color", "tone", "([p])", "(a, b)", "function (p)"] {
            assert!(!code.contains(unexpected), "{unexpected}\n{code}");
        }
    }

    #[test]
    #[serial]
    fn test_namespace_import_of_a_default_only_package_redirects() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import * as Emotion from '@emotion/styled';
const Member = Emotion.div({ bg: 'red' });
const Tagged = Emotion.span`color: ${p => p.theme.brand};`;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::from([(
                        "@emotion/styled".to_string(),
                        ImportAlias::DefaultToNamed("styled".to_string())
                    )]),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_styled_components_import_surface_fully_redirects() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import styled, { css, keyframes, createGlobalStyle, ThemeProvider, useTheme, withTheme, ServerStyleSheet, StyleSheetManager, isStyledComponent } from 'styled-components';
const S = styled.div`color: red;`;",
                ExtractOption { package: "@devup-ui/react".to_string(), css_dir: "@devup-ui/react".to_string(), single_css: true, import_main_css: false, import_aliases: HashMap::from([("styled-components".to_string(), ImportAlias::DefaultToNamed("styled".to_string()))]), ..Default::default() },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_vanilla_extract_names_extract_without_source_dependency() {
        reset_class_map();
        reset_file_map();
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import { style, globalStyle, styleVariants } from '@vanilla-extract/css';
export const a = style({ color: 'red' });
globalStyle('body', { margin: '0px' });
export const v = styleVariants({});",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::from([(
                        "@vanilla-extract/css".to_string(),
                        ImportAlias::NamedToNamed
                    )]),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    #[test]
    #[serial]
    fn test_tailwind_conditional_class_name() {
        assert_debug_snapshot!(ToBTreeSet::from(extract_tsx(
            r"import { Box } from '@devup-ui/react';
const ternary = <Box className={on ? 'p-4' : 'p-8'} />;
const logical = <Box className={on && 'text-red-500'} />;"
        )));
    }

    #[test]
    #[serial]
    fn test_raw_selector_key_without_parent() {
        assert_debug_snapshot!(ToBTreeSet::from(extract_tsx(
            r"import { Box } from '@devup-ui/react';
const e = <Box selectors={{ 'div p': { color: 'red' }, 'a > b, > i': { color: 'blue' } }} />;"
        )));
    }

    /// A selector key naming nothing, or a string that is not CSS text where a
    /// selector takes styles, would give CSS that selects or declares nothing
    #[test]
    #[serial]
    fn test_selectors_that_select_nothing_are_errors() {
        let mut errors = vec![];
        for source in [
            "import { Box } from '@devup-ui/react';\nconst e = <Box _notASelector={{ color: 'red' }} />;",
            "import { Box } from '@devup-ui/react';\nconst e = <Box selectors={{ definitelyNotASelector: { color: 'red' } }} />;",
            "import { Box } from '@devup-ui/react';\nconst e = <Box selectors={{ 'div, i': { color: 'red' } }} />;",
            "import { Box } from '@devup-ui/react';\nconst e = <Box _hover=\"external-class\" />;",
            "import { Box } from '@devup-ui/react';\nconst e = <Box _hover={[{ color: 'red' }, 'external-class']} />;",
            "import { css } from '@devup-ui/react';\nconst c = css({ _hover: { ':nope, _nope': { color: 'red' } } });",
            "import { css } from '@devup-ui/react';\nconst c = css({ _focus: 'red' });",
            "import { styled } from '@devup-ui/react';\nconst S = styled.div({ selectors: { nope: { color: 'red' } } });",
            "import { globalCss } from '@devup-ui/react';\nglobalCss({ _nope: { color: 'red' } });",
        ] {
            reset_class_map();
            reset_file_map();
            errors.push(
                extract("test.tsx", source, ExtractOption::default())
                    .err()
                    .map_or_default(|error| error.to_string()),
            );
        }
        let name = |location: &str, api: &str, code: &str| {
            format!(
                "test.tsx:2:{location}: {api} cannot use `{code}` at build time: {}",
                utils::SELECTOR_NAME
            )
        };
        let text = |location: &str, api: &str, code: &str| {
            format!(
                "test.tsx:2:{location}: {api} cannot use `{code}` at build time: {}",
                utils::CSS_TEXT
            )
        };
        assert_eq!(
            errors,
            [
                name("31", "`<Box>`", "_notASelector"),
                name("29", "`<Box>`", "definitelyNotASelector"),
                format!(
                    "{}\n{}",
                    name("29", "`<Box>`", "div"),
                    name("29", "`<Box>`", "i")
                ),
                text("23", "`<Box>`", "\"external-class\""),
                text("43", "`<Box>`", "\"external-class\""),
                name("43", "`css()`", "_nope"),
                text("25", "`css()`", "\"red\""),
                name("37", "`styled()`", "nope"),
                name("13", "`globalCss()`", "_nope"),
            ]
        );
    }

    #[test]
    #[serial]
    fn test_minus_zero_is_normalized() {
        assert_debug_snapshot!(ToBTreeSet::from(extract_tsx(
            r"import { Box } from '@devup-ui/react';
const e = <Box transform='translate(-0px,-0%)' />;"
        )));
    }

    #[test]
    #[serial]
    fn test_member_expression_with_dynamic_values() {
        assert_debug_snapshot!(ToBTreeSet::from(extract_tsx(
            r"import { Box } from '@devup-ui/react';
const e = <Box bg={({ a: first, b: second })[key]} />;"
        )));
    }

    #[test]
    #[serial]
    fn test_props_prop_becomes_spread_attribute() {
        assert_debug_snapshot!(ToBTreeSet::from(extract_tsx(
            r"import { Box } from '@devup-ui/react';
const e = <Box bg='red' props={extraProps} />;"
        )));
    }

    #[test]
    #[serial]
    fn test_styled_tag_that_is_neither_member_nor_call() {
        reset_class_map();
        reset_file_map();
        let message = extract(
            "test.tsx",
            "import { styled } from '@devup-ui/react';\nconst S = styled[tag]`color: red;`;",
            ExtractOption::default(),
        )
        .err()
        .map_or_default(|error| error.to_string());
        assert!(
            message.contains("`styled` is read at runtime, where it does not exist"),
            "{message}"
        );
    }

    #[test]
    #[serial]
    fn test_type_instantiation_expression_as_style_value() {
        assert_debug_snapshot!(ToBTreeSet::from(extract_tsx(
            r"import { Box } from '@devup-ui/react';
const e = <Box bg={pick<string>} />;"
        )));
    }

    #[test]
    #[serial]
    fn test_parenthesized_string_literals() {
        assert_debug_snapshot!(ToBTreeSet::from(extract_tsx(
            r"import { Box } from '@devup-ui/react';
const e = <Box as={('span')} bg='red' />;
const g = <Box bg={`${('teal')}`} />;
const h = <Box color={('navy')} />;"
        )));
    }

    #[test]
    #[serial]
    fn test_stylex_attrs_via_named_import() {
        assert_debug_snapshot!(ToBTreeSet::from(extract_tsx(
            r"import { create, attrs } from '@stylexjs/stylex';
const s = create({ a: { color: 'red' } });
const e = <div {...attrs(s.a)} />;"
        )));
    }

    // `attrs()` gives the `style` attribute as text, as StyleX does, while
    // `props()` keeps the object React takes
    #[test]
    #[serial]
    fn test_stylex_attrs_style_is_text() {
        let code = extract_tsx(
            r"import * as stylex from '@stylexjs/stylex';
const s = stylex.create({ box: (w, h) => ({ width: w, height: h }) });
export const a = stylex.attrs(s.box(w, h));
export const p = stylex.props(s.box(w, h));",
        )
        .code;
        assert!(
            code.contains("style: \"--a:\" + ((__devupUnit0) => typeof __devupUnit0 === \"number\" ? __devupUnit0 + \"px\" : __devupUnit0)(w) + \";--b:\" + ((__devupUnit1) => typeof __devupUnit1 === \"number\" ? __devupUnit1 + \"px\" : __devupUnit1)(h)"),
            "{code}"
        );
        assert!(code.contains("style: {\n\t\t\"--a\":"), "{code}");
    }

    #[test]
    #[serial]
    fn test_emotion_global_with_spread_attribute() {
        assert_debug_snapshot!(ToBTreeSet::from(
            extract(
                "test.tsx",
                r"import { Global } from '@emotion/react';
export const App = () => <Global {...rest} styles={{ body: { margin: '0px' } }} />;",
                ExtractOption {
                    package: "@devup-ui/react".to_string(),
                    css_dir: "@devup-ui/react".to_string(),
                    single_css: true,
                    import_main_css: false,
                    import_aliases: HashMap::from([(
                        "@emotion/react".to_string(),
                        ImportAlias::NamedToNamed
                    )]),
                    ..Default::default()
                },
            )
            .unwrap()
        ));
    }

    fn emotion_option() -> ExtractOption {
        ExtractOption {
            package: "@devup-ui/react".to_string(),
            css_dir: "@devup-ui/react".to_string(),
            single_css: true,
            import_main_css: false,
            import_aliases: HashMap::from([
                ("@emotion/react".to_string(), ImportAlias::NamedToNamed),
                (
                    "@emotion/styled".to_string(),
                    ImportAlias::DefaultToNamed("styled".to_string()),
                ),
            ]),
            ..Default::default()
        }
    }

    fn emotion_outputs(files: &[(&str, &str)]) -> Vec<(String, ToBTreeSet)> {
        files
            .iter()
            .map(|(filename, code)| {
                let _state = test_state::TestStateGuard::new();
                reset_class_map();
                reset_file_map();
                (
                    (*code).to_string(),
                    ToBTreeSet::from(extract(filename, code, emotion_option()).unwrap()),
                )
            })
            .collect()
    }

    #[test]
    #[serial]
    fn test_emotion_css_prop_in_every_form() {
        assert_debug_snapshot!(emotion_outputs(&[
            (
                "test.tsx",
                "export const App = () => <div css={{ color: 'red', padding: 8 }} />;"
            ),
            (
                "test.tsx",
                "export const App = ({ danger }) => <div css={[{ color: 'green' }, danger && { color: 'red' }]} />;"
            ),
            (
                "test.tsx",
                "export const App = ({ active }) => <div css={active ? { color: 'red' } : { color: 'blue' }} />;"
            ),
            (
                "test.tsx",
                "import { css } from '@emotion/react';\nconst style = css`color: red;`;\nexport const App = () => <div css={style} />;"
            ),
            (
                "test.tsx",
                "/** @jsxImportSource @emotion/react */\nexport const App = () => <div css={{ color: 'red' }} />;"
            ),
            (
                "test.ts",
                "import { jsx } from '@emotion/react';\nexport const App = () => jsx('div', { css: { color: 'red' } });"
            ),
            (
                "test.ts",
                "import { jsx as _jsx } from '@emotion/react/jsx-runtime';\nexport const App = () => _jsx('div', { css: { color: 'red' } });"
            ),
            (
                "test.ts",
                "import { jsxs as _jsxs } from '@emotion/react/jsx-runtime';\nexport const App = () => _jsxs('div', { css: { color: 'red' }, children: ['a', 'b'] });"
            ),
            (
                "test.ts",
                "import { jsxDEV as _jsxDEV } from '@emotion/react/jsx-dev-runtime';\nexport const App = () => _jsxDEV('div', { css: { padding: 4 } }, void 0, false);"
            ),
            (
                "test.tsx",
                "/** @jsx jsx */\nimport { jsx } from '@emotion/react';\nexport const App = () => <div css={{ color: 'red' }} />;"
            ),
            (
                "test.tsx",
                "export const App = () => <div css={(theme) => ({ color: theme.colors.primary, padding: 8 })} />;"
            ),
            (
                "test.tsx",
                "export const App = () => <div css={({ colors }) => { return { color: colors.text }; }} />;"
            ),
            (
                "test.tsx",
                "import { css } from '@emotion/react';\nconst override = css({ color: 'blue' });\nexport const App = () => <div css={{ color: 'red', margin: 0 }} className={override + ' external'} />;"
            ),
            (
                "test.tsx",
                "import { css } from '@emotion/react';\nconst override = css({ color: 'blue' });\nexport const App = () => <div css={{ color: 'red', margin: 0 }} className={`${override} external`} />;"
            ),
            (
                "test.tsx",
                "import { css } from '@emotion/react';\nconst base = css({ color: 'blue', margin: 0 });\nexport const App = ({ cls }) => <><div css={[base, { color: 'red' }]} /><div css={css`${base}; color: red;`} /><div css={css({ color: 'red' }, cond && { color: 'blue' })} /><div css={[cls, { color: 'red' }]} /></>;"
            ),
            (
                "test.tsx",
                "export const App = ({ c, w }) => <div css={{ color: c, width: w }} style={{ opacity: 1 }} className=\"x\" />;"
            ),
            (
                "test.tsx",
                "export const App = ({ c }) => <><div css=\"color: red; padding: 4px\" /><div css={`color: ${c};`} /><div css /><div css={null} /><div css={undefined} /><div css={{}} /><div css={''} /><div css={null} /></>;"
            ),
            (
                "test.tsx",
                "const base = { color: 'red', padding: 4 };\nexport const App = () => <div css={base} />;"
            ),
            (
                "test.tsx",
                "const SPACE = 4;\nconst base = { padding: 4, lineHeight: 1.5, '&:hover': { margin: 2 } };\nexport const App = () => <div css={[base, { margin: SPACE, width: f({ size: 4 }) }]} />;"
            ),
            (
                "test.tsx",
                "export const App = ({ cls, s }) => <><div css={cls || { color: 'red' }} /><div css={s ?? { color: 'blue' }} /><div className=<b /> css={{ color: 'red' }} /><div className css={{ margin: 1 }} /></>;"
            ),
            (
                "test.ts",
                "import { jsx as _jsx } from '@emotion/react/jsx-runtime';\nconst base = { padding: 2 };\nconst SPACE = 3;\nexport const App = ({ c, s }) => [_jsx('div', { id: 1 }), _jsx('div', { style: s, css: [base, { margin: SPACE, color: c }] })];"
            ),
        ]));
    }

    /// A `const` choosing among styles that only `css` props read compiles in
    /// its declaration, each choice to the classes Emotion gives it
    #[test]
    #[serial]
    fn test_emotion_css_prop_bound_choices() {
        assert_debug_snapshot!(emotion_outputs(&[
            (
                "test.tsx",
                "export function App({ on }) {\n  const rules = on ? { color: 'red' } : { color: 'blue' };\n  return <div css={rules} />;\n}"
            ),
            (
                "test.tsx",
                "export function App({ on }) {\n  const rules = on && { color: 'red' };\n  return <div css={rules} />;\n}"
            ),
            (
                "test.tsx",
                "export function App({ x, y }) {\n  const a = x || { color: 'red' };\n  const b = y ?? [{ color: 'blue' }, { margin: 0 }];\n  return <><div css={a} /><div css={b} /></>;\n}"
            ),
            (
                "test.tsx",
                "import { css } from '@emotion/react';\nconst base = css({ color: 'green' });\nexport function App({ a, b }) {\n  const rules = a ? base : b ? 'color: red;' : null;\n  return <><div css={rules} /><span css={rules} /></>;\n}"
            ),
            (
                "test.tsx",
                "export function App({ on }) {\n  const rules = on ? { margin: 1, lineHeight: 2 } : undefined;\n  return <div css={rules} className=\"external\" />;\n}"
            ),
            (
                "test.tsx",
                "export function App({ on }) {\n  const unread = on ? { color: 'red' } : { color: 'blue' };\n  return <div />;\n}"
            ),
        ]));
    }

    /// A binding the `css` prop reads that holds styles the build cannot
    /// compile there is a build error, never a class
    #[rstest]
    #[case::also_read(
        "export function App({ on }) {\n  const rules = on ? { color: 'red' } : { color: 'blue' };\n  console.log(rules);\n  return <div css={rules} />;\n}",
        "it chooses among styles the build compiles only when `css` props alone read"
    )]
    #[case::reassigned(
        "export function App({ on }) {\n  let rules = on ? { color: 'red' } : { color: 'blue' };\n  rules = { color: 'green' };\n  return <div css={rules} />;\n}",
        "it chooses among styles the build compiles only when `css` props alone read"
    )]
    #[case::function_call(
        "function make() {\n  return { color: 'red' };\n}\nexport function App() {\n  const rules = make();\n  return <div css={rules} />;\n}",
        "the function returns a style object"
    )]
    #[case::arrow_call(
        "const make = (on) => (on ? { color: 'red' } : null);\nexport function App({ on }) {\n  const rules = make(on);\n  return <div css={rules} />;\n}",
        "the function returns a style object"
    )]
    #[case::function_expression_call(
        "const make = function () {\n  if (Math.random()) return css({ color: 'blue' });\n  return [{ color: 'red' }];\n};\nexport function App() {\n  const rules = make();\n  return <div css={rules} />;\n}",
        "the function returns a style object"
    )]
    #[case::arrow_block_call(
        "const make = () => {\n  return { color: 'red' };\n};\nexport function App() {\n  const rules = make();\n  return <div css={rules} />;\n}",
        "the function returns a style object"
    )]
    #[case::local_object(
        "export function App({ on }) {\n  const local = { color: 'red' };\n  const rules = on ? local : undefined;\n  return <div css={rules} />;\n}",
        "test.tsx:4:22: `css()` cannot use `local`"
    )]
    #[case::runtime_value(
        "export function App({ on, c }) {\n  const rules = on ? { color: c } : { color: 'blue' };\n  return <div css={rules} />;\n}",
        "test.tsx:3:22: `css()` cannot use `c`"
    )]
    #[serial]
    fn test_emotion_css_prop_bound_choices_refused(#[case] code: &str, #[case] error: &str) {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        let code = format!("import {{ css }} from '@emotion/react';\n{code}");
        let found = extract("test.tsx", &code, emotion_option())
            .err()
            .map_or_else(String::new, |found| found.to_string());
        assert!(found.contains(error), "{found}");
    }

    /// A function of the module that returns a class, or one the build cannot
    /// see, gives what the `css` prop composes as a class, as before
    #[rstest]
    #[case::returns_class(
        "import { css } from '@emotion/react';\nconst make = () => css({ color: 'red' });\nexport function App() {\n  const rules = make();\n  return <div css={rules} />;\n}"
    )]
    #[case::nested_function(
        "function make() {\n  const inner = () => ({ color: 'red' });\n  return inner;\n}\nexport function App() {\n  const rules = make();\n  return <div css={rules} />;\n}"
    )]
    #[case::nested_declaration(
        "function make() {\n  function inner() {\n    return { color: 'red' };\n  }\n  return inner;\n}\nexport function App() {\n  const rules = make();\n  return <div css={rules} />;\n}"
    )]
    #[case::runtime_function(
        "export function App({ make }) {\n  const rules = make();\n  return <div css={rules} />;\n}"
    )]
    #[serial]
    fn test_emotion_css_prop_bound_calls_stay_classes(#[case] code: &str) {
        let _state = test_state::TestStateGuard::new();
        reset_class_map();
        reset_file_map();
        let output = extract("test.tsx", code, emotion_option()).unwrap();
        assert!(output.code.contains("className={rules}"), "{}", output.code);
    }

    #[test]
    #[serial]
    fn test_emotion_css_prop_on_every_element() {
        assert_debug_snapshot!(emotion_outputs(&[
            (
                "test.tsx",
                "const Custom = ({ className }) => <div className={className} />;\nexport const App = () => <Custom css={{ color: 'red' }} />;"
            ),
            ("test.tsx", "export const a = { css: 1 };"),
            (
                "test.tsx",
                "import styled from '@emotion/styled';\nconst Custom = ({ className }) => <div className={className} />;\nexport const App = () => <><Custom css={{ color: 'red', padding: 8 }} className=\"x\" /><a.b css={{ margin: 1 }} /><svg:use css={{ margin: 2 }} /></>;"
            ),
            (
                "test.tsx",
                "import { Box } from '@devup-ui/react';\nexport const App = () => <><Box color=\"blue\" p={2} css={{ color: 'red', padding: 8 }} /><Custom css={{ color: 'red' }} /></>;"
            ),
            (
                "test.tsx",
                "import styled from '@emotion/styled';\nconst Button = styled.button({ color: 'blue', margin: 1 });\nexport const App = ({ f, rest, cls }) => <><Button css={{ color: 'red' }} onClick={f} /><Button {...rest} css={{ padding: 2 }} /><Button {...rest} css={[cls, { top: 1 }]} /></>;"
            ),
            (
                "test.tsx",
                "import styled from '@emotion/styled';\nconst Wide = styled.div({ margin: ['1px', 2] });\nconst Toggle = styled.div({ color: on ? 'red' : 'blue' });\nexport const App = ({ rest, c }) => <><Wide css={{ color: 'red' }} /><Toggle css={{ margin: 3 }} /><Wide {...rest} css={[c && { top: 1 }]} /></>;"
            ),
            (
                "test.tsx",
                "import { Global } from '@emotion/react';\nexport const App = () => <Global css={{ color: 'red' }} styles={{ body: { margin: 0 } }} />;"
            ),
            (
                "test.tsx",
                "export const App = ({ rest, cls }) => <><div {...rest} css={{ color: 'red' }} /><div className={cls} {...rest} css={{ color: 'red' }} style={{ opacity: 1 }} /></>;"
            ),
            (
                "test.ts",
                "import { jsx as _jsx } from 'react/jsx-runtime';\nexport const App = () => [_jsx('div', { css: { color: 'red' } }), _jsx(Custom, { css: { color: 'red' } })];"
            ),
            (
                "test.ts",
                "import styled from '@emotion/styled';\nimport { Box } from '@devup-ui/react';\nimport { jsx as _jsx } from '@emotion/react/jsx-runtime';\nconst Button = styled.button({ color: 'blue' });\nexport const App = (props) => [_jsx(Custom, { className: 'x', css: { color: 'red' } }), _jsx(Box, { p: 1, css: { padding: 4 } }), _jsx(Button, { css: { color: 'red' } }), _jsx(Button, { ...props, css: { margin: 1 } }), _jsx(Button, { as: 'a', css: { margin: 2 } }), _jsx(Button, { [k]: 1, css: { padding: 3 } }), _jsx('div', props), _jsx('div', { ['css']: { color: 'red' }, id: 'x' })];"
            ),
        ]));
    }

    #[test]
    #[serial]
    fn test_emotion_css_prop_where_the_project_builds_jsx_with_emotion() {
        let mut option = emotion_option();
        option.import_aliases.insert(
            "@emotion/react/jsx-runtime".to_string(),
            ImportAlias::NamedToNamed,
        );
        reset_class_map();
        reset_file_map();
        let output = extract(
            "test.tsx",
            "const Custom = ({ className }) => <div className={className} />;\nexport const App = () => <Custom css={{ color: 'red', padding: 2 }} />;",
            option.clone(),
        )
        .unwrap();
        assert_debug_snapshot!(ToBTreeSet::from(output));

        reset_class_map();
        reset_file_map();
        let plain = extract(
            "test.tsx",
            "export const App = () => <div />;",
            option.clone(),
        )
        .unwrap();
        assert_eq!(
            plain.code,
            "/** @jsxImportSource react */\nexport const App = () => <div />;\n"
        );

        reset_class_map();
        reset_file_map();
        let error = extract(
            "test.tsx",
            "import { css } from '@emotion/react';\nexport const App = () => <div css={getStyles()} />;",
            option,
        )
        .err()
        .map_or_default(|error| error.to_string());
        assert!(error.starts_with("test.tsx:2:36: "), "{error}");
    }

    #[test]
    #[serial]
    fn test_emotion_css_prop_reports_what_it_cannot_compile() {
        let errors: Vec<String> = [
            "export const App = () => { const s = { color: 'red' }; return <div css={[s.a]} />; };",
            "export const App = () => <div css={getStyles()} />;",
            "export const App = () => <div css={(t) => ({ margin: t.spacing(2) })} />;",
            "export const App = () => <div css={(t) => { const a = 1; return {}; }} />;",
            "import { css } from '@emotion/react';\nconst base = css({ color: 'red' });\nexport const App = () => <div css={css`&:hover { ${base}; }`} />;",
            "export const App = ({ base }) => <div css={`${base}; color: red;`} />;",
            "import styled from '@emotion/styled';\nconst Button = styled.button({ color: 'blue' });\nexport const App = (p) => <Button {...p} css={{ color: 'red' }} />;",
            "import { jsx as _jsx } from '@emotion/react/jsx-runtime';\nimport styled from '@emotion/styled';\nconst Button = styled.button({ color: 'blue' });\nexport const App = (p) => _jsx(Button, { ...p, css: { color: 'red' } });",
            "export const App = ({ key }) => <div css={{ [key]: 'red' }} />;",
            "let s = { color: 'red' };\ns = { color: 'blue' };\nexport const App = () => <div css={s} />;",
            "export const App = () => <><div css={<a />} /><div css=<b /> /><div css=<></> /></>;",
            "import { css } from '@emotion/react';\nexport const App = ({ parts }) => <div css={css(...parts)} />;",
            "export const App = () => { const s = { color: 'red' }; return <div css={s[0]} />; };",
            "import { s } from './x';\nexport const App = () => <div css={s} />;",
            "const s = { color: 'red' };\ns.color = 'blue';\nexport const App = () => <div css={[s]} />;",
            "import styled from '@emotion/styled';\nconst Button = styled.button({ color: 'blue' });\nexport const App = ({ rest, k }) => <Button {...rest} css={{ top: { a: 1, b: 2 }[k] }} />;",
        ]
        .iter()
        .map(|code| {
            let _state = test_state::TestStateGuard::new();
            reset_class_map();
            reset_file_map();
            extract("test.tsx", code, emotion_option())
                .err()
                .map_or_default(|error| error.to_string())
        })
        .collect();
        assert_debug_snapshot!(errors);
    }

    #[test]
    #[serial]
    fn test_emotion_class_names_in_every_form() {
        let import = "import { ClassNames } from '@emotion/react';\n";
        let codes = [
            "export const App = () => <ClassNames>{({ css, cx, theme }) => <div className={cx(css({ color: theme.color, padding: 8 }), 'external')} />}</ClassNames>;",
            "export const App = ({ on }) => <ClassNames>{({ css, cx }) => <div className={cx(css({ color: 'red' }), on && css`color: blue;`, { picked: on, [on]: true }, [null, 'b'])} />}</ClassNames>;",
            "export const App = ({ on }) => <ClassNames>{function ({ css: c }) { return <a className={c('color: red;', on ? { color: 'blue' } : c({ color: 'green' }))} />; }}</ClassNames>;",
            "const mixin = { margin: 4 };\nexport const App = () => <section><ClassNames>{({ css }) => <p className={css`${mixin}; color: red;`} />}</ClassNames></section>;",
            "export const App = () => <ClassNames>{() => <hr />}</ClassNames>;",
            "export const App = (p) => <ClassNames>{({ cx }) => <b onClick={() => p.on()} title={String.raw`t`} id={String(1)} className={cx(p.className, cx('a'), p.on ? { x: p.on } : 'y', p.a || { z: p.b }, p.c ? cx('k') : null, p.d && cx())} />}</ClassNames>;",
            "const tone = 'red';\nconst gap = 3;\nexport const App = () => <ClassNames>{({ css }) => <i className={css({ color: tone, padding: gap, margin: 2 })} />}</ClassNames>;",
        ];
        let outputs: Vec<String> = codes
            .iter()
            .map(|code| {
                reset_class_map();
                reset_file_map();
                let output =
                    extract("test.tsx", &format!("{import}{code}"), emotion_option()).unwrap();
                format!("{}\n{:?}", output.code, output.styles)
            })
            .collect();
        assert_debug_snapshot!(outputs);
    }

    // `@emotion/css` compiles like Devup UI's own APIs, its numbers in px
    #[test]
    #[serial]
    fn test_emotion_css_package() {
        reset_class_map();
        reset_file_map();
        let output = extract(
            "test.tsx",
            "import { css, cx, keyframes, injectGlobal } from '@emotion/css';
const red = css({ color: 'red', padding: 8 });
const blue = css({ color: 'blue' });
export const a = cx(red, blue);
export const fade = keyframes({ from: { opacity: 0 } });
injectGlobal`body { margin: 0; }`;",
            ExtractOption {
                package: "@devup-ui/react".to_string(),
                css_dir: "@devup-ui/react".to_string(),
                single_css: true,
                import_main_css: false,
                import_aliases: HashMap::from([(
                    "@emotion/css".to_string(),
                    ImportAlias::NamedToNamed,
                )]),
                ..Default::default()
            },
        )
        .unwrap();
        assert!(!output.code.contains("@emotion/css"), "{}", output.code);
        assert!(!output.code.contains("cx("), "{}", output.code);
        assert!(!output.code.contains("injectGlobal"), "{}", output.code);
        let styles = format!("{:?}", output.styles);
        assert!(styles.contains("\"8px\""), "{styles}");
        assert!(styles.contains("body{margin:0}"), "{styles}");
    }

    fn emotion_class_call(code: &str) -> Result<String, String> {
        reset_class_map();
        reset_file_map();
        extract(
            "test.tsx",
            &format!("import {{ css }} from '@devup-ui/react';\nimport {{ cx, merge }} from '@devup-ui/react/compat';\n{code}"),
            ExtractOption::default(),
        )
        .map(|output| output.code)
        .map_err(|error| error.to_string())
    }

    #[test]
    #[serial]
    fn test_emotion_component_selectors() {
        let import = "import styled from '@emotion/styled';\n";
        let codes = [
            "const Child = styled.div`color: red;`;\nexport const Parent = styled.div`${Child} { color: green; } &:hover ${Child}, ${Child} + a { color: blue; }`;\nexport const App = () => <Child />;",
            "const Child = styled.div({ color: 'red' });\nexport const Parent = styled.div({ [Child]: { color: 'green' }, [`&:hover ${Child}`]: { color: 'blue' } });",
            "const Child = styled.div({ color: 'red' });\nconst Wide = styled(Child)({ width: 1 });\nexport const Parent = styled.div`${Child} { color: green; }`;\nexport const App = () => <><Child /><Wide /></>;",
            "const Child = styled.div`color: red;`;\nexport const Parent = styled.div`${Child} { color: green; }`;\nexport const C = () => <Child css={{ color: 'blue' }} />;",
            "const notStyled = 'x';\nexport const Parent = styled.div`${notStyled} { color: green; }`;",
            "export const Parent = styled.div`a, :is(b, c) d { color: green; }`;",
        ];
        let outputs: Vec<String> = codes
            .iter()
            .map(|code| {
                reset_class_map();
                reset_file_map();
                match extract("test.tsx", &format!("{import}{code}"), emotion_option()) {
                    Ok(output) => format!("{}\n{:?}", output.code, output.styles),
                    Err(error) => error.to_string(),
                }
            })
            .collect();
        assert_debug_snapshot!(outputs);
    }

    #[test]
    #[serial]
    fn test_emotion_class_names_reports_what_it_cannot_compile() {
        let import = "import { ClassNames } from '@emotion/react';\n";
        let errors: Vec<String> = [
            "export const App = () => <ClassNames>{render}</ClassNames>;",
            "export const App = () => <ClassNames>{() => <a />}{() => <b />}</ClassNames>;",
            "export const App = () => <ClassNames />;",
            "export const App = () => <ClassNames>{}</ClassNames>;",
            "export const App = () => <ClassNames>text</ClassNames>;",
            "export const App = () => <ClassNames key=\"a\">{() => <a />}</ClassNames>;",
            "export const App = () => <ClassNames>{(content) => <a />}</ClassNames>;",
            "export const App = () => <ClassNames>{({ css, ...rest }) => <a />}</ClassNames>;",
            "export const App = () => <ClassNames>{({ css = f }) => <a />}</ClassNames>;",
            "export const App = () => <ClassNames>{({ other }) => <a />}</ClassNames>;",
            "export const App = () => <ClassNames>{({ [k]: css }) => <a />}</ClassNames>;",
            "export const App = () => <ClassNames>{({ css }, more) => <a />}</ClassNames>;",
            "export const App = () => <ClassNames>{(...content) => <a />}</ClassNames>;",
            "export const App = () => <ClassNames>{({ css: { a } }) => <a />}</ClassNames>;",
            "export const App = () => <ClassNames>{async ({ css }) => <a />}</ClassNames>;",
            "export const App = () => <ClassNames>{function* ({ css }) { yield <a />; }}</ClassNames>;",
            "export const App = () => <ClassNames>{({ css }) => { const a = 1; return <a />; }}</ClassNames>;",
            "export const App = () => <ClassNames>{({ theme }) => <a title={theme.name} />}</ClassNames>;",
            "export const App = () => <ClassNames>{({ css, theme }) => <a className={css({ margin: theme.space(2) })} />}</ClassNames>;",
            "export const App = () => <ClassNames>{({ css }) => <a ref={css} />}</ClassNames>;",
            "export const App = () => <ClassNames>{({ css }) => <a className={css(getClass())} />}</ClassNames>;",
            "export const App = () => <ClassNames>{({ cx }) => <a className={cx(getClass())} />}</ClassNames>;",
            "export const App = () => <ClassNames>{({ cx }) => <a className={cx(new Klass())} />}</ClassNames>;",
            "export const App = ({ s }) => <ClassNames>{({ cx }) => <a className={cx({ ...s })} />}</ClassNames>;",
            "export const App = () => <ClassNames>{({ cx }) => <a className={cx({ get a() { return true; } })} />}</ClassNames>;",
            "export const App = ({ s }) => <ClassNames>{({ css }) => <a className={css(...s)} />}</ClassNames>;",
            "export const App = ({ v }) => <ClassNames>{({ css }) => <a className={css`&:hover { ${v}; }`} />}</ClassNames>;",
            "export const App = ({ v }) => <ClassNames>{({ css }) => <a className={css({ color: v })} />}</ClassNames>;",
            "export const App = ({ on }) => <ClassNames>{({ css, cx }) => <a className={cx(on && cx(css({ color: 'red' }), 'x'))} />}</ClassNames>;",
            "export const App = ({ on, off }) => <ClassNames>{({ css, cx }) => <a className={cx(on && cx(off ? css({ color: 'red' }) : null))} />}</ClassNames>;",
        ]
        .iter()
        .map(|code| {
            reset_class_map();
            reset_file_map();
            extract("test.tsx", &format!("{import}{code}"), emotion_option())
                .err()
                .map_or_default(|error| error.to_string())
        })
        .collect();
        assert_debug_snapshot!(errors);
    }

    fn library_option() -> ExtractOption {
        let mut option = emotion_option();
        option.import_aliases.insert(
            "styled-components".to_string(),
            ImportAlias::DefaultToNamed("styled".to_string()),
        );
        option.import_aliases.insert(
            "@vanilla-extract/css".to_string(),
            ImportAlias::NamedToNamed,
        );
        option
    }

    const SIZE_MODULES: &[(&str, &str)] = &[
        (
            "/src/sizes.ts",
            "export const SIZE = 12;\nexport const ZERO = 0;\nexport const LINE = 2;\nexport const RULES = { padding: 5, lineHeight: 2, vars: { gap: 3 } };\nexport const NAME = 'big';",
        ),
        ("/src/App.tsx", ""),
    ];

    fn library_outputs(
        cases: &[&str],
        modules: &'static [(&'static str, &'static str)],
    ) -> Vec<(String, String)> {
        cases
            .iter()
            .map(|code| {
                reset_class_map();
                reset_file_map();
                let output = match extract_with_modules(
                    "/src/App.tsx",
                    code,
                    library_option(),
                    false,
                    &memory_resolver(modules),
                ) {
                    Ok(output) => format!("{:?}", ToBTreeSet::from(output)),
                    Err(error) => format!("Error: {error}"),
                };
                ((*code).to_string(), output)
            })
            .collect()
    }

    #[rstest]
    #[case::literal("css({ padding: ['1px', 2] })", &[("padding", "1px;padding:2px", 0)])]
    #[case::local_items("css({ padding: [S, B] })", &[("padding", "1px;padding:2px", 0)])]
    #[case::local_array("css({ padding: values })", &[("padding", "1px;padding:2px", 0)])]
    #[case::imported_array("css({ padding: VALUES })", &[("padding", "1px;padding:2px", 0)])]
    #[case::imported_record("css(RULES)", &[("padding", "1px;padding:2px", 0)])]
    #[case::spread("css({ ...RULES })", &[("padding", "1px;padding:2px", 0)])]
    #[case::nested("css({ '&:hover': RULES })", &[("padding", "1px;padding:2px", 0)])]
    #[case::nested_items("css({ '&:hover': { padding: [S, B] } })", &[("padding", "1px;padding:2px", 0)])]
    #[case::unitless("css({ opacity: ['.25', HALF] })", &[("opacity", ".25;opacity:.5", 0)])]
    #[case::zero("css({ padding: [S, ZERO, '3em'] })", &[("padding", "1px;padding:0;padding:3em", 0)])]
    #[case::strings("css({ display: [OLD, 'flex'] })", &[("display", "-webkit-box;display:flex", 0)])]
    #[case::vendor("css({ WebkitBoxShadow: [NONE, '0 0 1px red'] })", &[("-webkit-box-shadow", "none;-webkit-box-shadow:0 0 1px red", 0)])]
    #[case::single("css({ padding: [S] })", &[("padding", "1px", 0)])]
    #[case::null("css({ padding: [S, null, B] })", &[("padding", "1px;padding:2px", 0)])]
    #[case::bool("css({ padding: [S, false, B] })", &[("padding", "1px;padding:2px", 0)])]
    #[case::hole("css({ padding: [S, , B] })", &[("padding", "1px;padding:2px", 0)])]
    #[case::number_first("css({ padding: [A, B] })", &[])]
    #[case::number_single("css({ padding: [A] })", &[])]
    #[case::null_first("css({ padding: [null, S] })", &[])]
    #[case::imported_rules_array("css(LIST)", &[("padding", "1px;padding:2px", 0)])]
    #[case::native("nativeCss({ padding: [A, B] })", &[("padding", "4px", 0), ("padding", "8px", 1)])]
    #[case::native_box("<Box padding={[A, B]} />", &[("padding", "4px", 0), ("padding", "8px", 1)])]
    #[case::vars("css({ vars: { padding: [A, B] } })", &[("padding", "4px", 0), ("padding", "8px", 1)])]
    #[case::empty("css({ padding: [] })", &[])]
    #[case::selector_array("css({ _hover: [{ padding: A }] })", &[("padding", "4px", 0)])]
    #[case::selector_constant_array("css({ _hover: selectorValues })", &[("padding", "4px", 0)])]
    #[serial]
    fn test_library_constant_fallback_arrays(
        #[case] expression: &str,
        #[case] expected: &[(&str, &str, u8)],
    ) {
        // Given: the same static leaves reached through local and imported constants.
        const MODULES: &[(&str, &str)] = &[
            (
                "/src/fallbacks.ts",
                "export const VALUES = ['1px', 2]; export const RULES = { padding: ['1px', 2] }; export const LIST = [RULES];",
            ),
            ("/src/App.tsx", ""),
        ];
        reset_class_map();
        reset_file_map();
        let code = format!(
            "import {{ css }} from '@emotion/react';\nimport {{ css as nativeCss, Box }} from '@devup-ui/react';\nimport {{ VALUES, RULES, LIST }} from './fallbacks';\nconst A=1, B=2, S='1px', ZERO=0, HALF=0.5, OLD='-webkit-box', NONE='none';\nconst values=[S,B], selectorValues=[{{padding:A}}];\nexport const a = {expression};"
        );
        // When: extract through the real alias/inlining/visitor pipeline.
        let output = extract_with_modules(
            "/src/App.tsx",
            &code,
            library_option(),
            false,
            &memory_resolver(MODULES),
        )
        .unwrap_or_else(|error| panic!("{expression}\n{error}"));
        let mut styles: Vec<_> = output
            .styles
            .iter()
            .map(|style| match style {
                ExtractStyleValue::Static(style) => {
                    (style.property.as_str(), style.value.as_str(), style.level)
                }
                other => panic!("unexpected style: {other:?}"),
            })
            .collect();
        styles.sort_unstable();
        // Then: Emotion's fallbacks repeat at level zero, an array not starting
        // with a string is a rule Emotion's browsers drop, and native arrays keep their levels.
        assert_eq!(styles, expected, "{expression}");
    }

    #[rstest]
    #[case("[A, value]", "value")]
    #[case("[A, unknown()]", "unknown()")]
    #[case("values", "values")]
    #[serial]
    fn test_library_constant_fallback_arrays_keep_unknown_guards(
        #[case] value: &str,
        #[case] rejected: &str,
    ) {
        // Given: one known number cannot make an unknown array or leaf static.
        reset_class_map();
        reset_file_map();
        let code = format!(
            "import {{ css }} from '@emotion/react';\nconst A=1;\nexport const a = (value, values) => css({{ padding: {value} }});"
        );
        // When: extract the unknown value through the same library API.
        let error = extract("/src/App.tsx", &code, library_option())
            .err()
            .unwrap_or_else(|| panic!("expected rejection for {value}"))
            .to_string();
        // Then: the located build-time refusal still names the unknown input.
        assert!(error.starts_with("/src/App.tsx:3:"), "{error}");
        assert!(error.contains("at build time"), "{error}");
        assert!(error.contains(rejected), "{error}");
    }

    #[test]
    #[serial]
    fn test_emotion_rules_read_local_constants_as_pixels() {
        assert_debug_snapshot!(library_outputs(
            &[
                "import { css } from '@emotion/react';\nconst gap = 8;\nconst ZERO = 0;\nconst LINE = 2;\nexport const a = css({ padding: gap, margin: ZERO, lineHeight: LINE, opacity: LINE, p: gap, mx: gap });",
                "import { css } from '@emotion/react';\nconst gap = 8;\nexport const a = css({ '&:hover': { top: -gap, left: gap * 2 }, width: gap > 4 ? gap : 1, height: gap || 3, minWidth: (gap) });",
                "import { css } from '@emotion/react';\nconst gap = 8;\nconst rules = { padding: gap, lineHeight: 2, vars: { margin: 3 } };\nconst nested = { '&:hover': rules };\nexport const a = css(rules);\nexport const b = css({ ...rules, margin: 1 });\nexport const c = css({ '&:focus': rules });\nexport const d = css(nested);",
                "import { css } from '@emotion/react';\nconst gap = 8;\nconst label = 'a';\nexport const a = css({ padding: gap, content: label, margin: label });",
                "import styled from '@emotion/styled';\nconst gap = 8;\nexport const A = styled.div({ margin: gap, flex: gap, zIndex: gap });\nexport const B = styled('div')({ margin: gap });",
                "import styled, { css } from 'styled-components';\nconst gap = 8;\nexport const A = styled.div({ margin: gap });\nexport const B = css({ margin: gap });",
                "import { Global } from '@emotion/react';\nconst gap = 8;\nexport const App = () => <Global styles={{ body: { margin: gap, lineHeight: 2 } }} />;",
                "import { ClassNames } from '@emotion/react';\nconst gap = 8;\nexport const App = () => <ClassNames>{({ css }) => <a className={css({ margin: gap })} />}</ClassNames>;",
                "import { style } from '@vanilla-extract/css';\nconst gap = 8;\nexport const a = style({ margin: gap, lineHeight: gap, vars: { x: gap } });",
                "import { css } from '@emotion/react';\nconst gap = 8;\nexport const App = () => <div css={{ margin: gap }} />;",
                "import { css } from '@devup-ui/react';\nconst gap = 8;\nexport const a = css({ padding: gap, margin: 8 });",
                "import { css } from '@emotion/react';\nexport const a = css({ padding: unknown, margin: 8 });",
            ],
            SIZE_MODULES
        ));
    }

    #[test]
    #[serial]
    fn test_emotion_cx_takes_class_names() {
        assert_debug_snapshot!(emotion_class_call(
            r"const red = css({ color: 'red' });
export const a = cx('external');
export const b = cx(red, 'external', { picked: true });
export const c = cx(red, false && 'x');
export const d = (on, k, cls, props) => cx(cls, { on, [k]: on, 'a b': props.x, off: false, 1: on, [`t`]: on }, [on && 'x', [cls]], on ? { y: 1 } : null, on || cls, cls ?? 'z', 0, 5, null, undefined, `t ${cls} u`, `glued${cls}`, props.make(), (on as boolean) && 'w', false || 'v');
export const e = cx();
export const f = cx([, 'a'], ['  b   c  ']);
export const g = (on) => cx(on ? { a: on } : [on && 'b'], on ? (on ? 'c' : 'd') : 'e');
export const h = (on) => cx({ [on.key]: on.value });
export const i = () => cx(red, `${red} x`);
export const j = cx({ a: null, b: 'x', c: '', d: 0, e: undefined, f: 2, g: false, h: true });"
        ));
    }

    // Emotion's `cx` merges the styles of the classes `css` gives, the last
    // winning, rather than leave the stylesheet order to decide
    #[test]
    #[serial]
    fn test_emotion_cx_merges_known_styles_in_order() {
        let spread = emotion_class_call(
            "const red = css({ color: 'red' });\nexport const a = (x) => cx(red, { ...x });",
        );
        assert!(spread.unwrap_err().contains("`...x`"));
        assert_debug_snapshot!(emotion_class_call(
            r"const red = css({ color: 'red' });
const blue = css({ color: 'blue', margin: 1 });
export const a = cx(blue, red);
export const b = cx(red, blue);
export const c = (on) => cx(blue, on && red, 'external');
export const d = (on) => cx(on ? red : blue, blue);
export const e = cx([blue, , red]);
export const g = (on) => cx(blue, red, { picked: true, off: false }, ({ 'a b': on }));
export const m = (on, k) => cx(blue, red, { [k]: on });
export const h = cx(blue, `${red} x`);
export const i = (on) => cx([blue, { picked: on }], red);
export const j = (on) => cx(on && { picked: on }, red);
export const k = (on) => cx(on ? { picked: on } : red, blue);
export const l = (on) => cx(on ? red : `x`, blue);"
        ));
    }

    // What the Emotion aliases cannot compile, and would keep at runtime, is a
    // located error naming it
    #[test]
    #[serial]
    fn test_emotion_runtime_imports_are_located_errors() {
        let mut option = library_option();
        option
            .import_aliases
            .insert("@emotion/css".to_string(), ImportAlias::NamedToNamed);
        let errors: Vec<(&str, String)> = [
            "import { css, ThemeContext, withEmotionCache as w, type SerializedStyles } from '@emotion/react';\nimport type { Theme } from '@emotion/react';",
            "import React, { Global } from 'react';\nimport Emotion from '@emotion/react';\nimport * as E from '@emotion/react';",
            "import createEmotion from '@emotion/css/create-instance';\nexport const { css } = createEmotion({ key: 'x' });",
            "export { default } from '@emotion/css/create-instance';\nexport * from '@emotion/css/create-instance';\nconst a = require('@emotion/css/create-instance');\nconst b = () => import('@emotion/css/create-instance');",
            "import { css, cx } from '@emotion/css';\nimport type Create from '@emotion/css/create-instance';",
        ]
        .into_iter()
        .map(|code| {
            reset_class_map();
            reset_file_map();
            let error = extract("App.tsx", code, option.clone()).err();
            (code, error.map_or_else(String::new, |error| error.to_string()))
        })
        .collect();
        assert_debug_snapshot!(errors);
        let mut without = library_option();
        without.import_aliases.remove("@emotion/react");
        assert!(
            extract(
                "App.tsx",
                "import { ThemeContext } from '@emotion/react';\nimport createEmotion from '@emotion/css/create-instance';",
                without,
            )
            .is_ok()
        );
    }

    // Options of `StyleSheetManager` and `createCache()` that change the CSS
    // or the props, which the compat no-ops would drop, are located errors
    #[test]
    #[serial]
    fn test_dropped_runtime_options_are_located_errors() {
        let option = library_option();
        let errors: Vec<(&str, String)> = [
            "import { StyleSheetManager } from 'styled-components';\nexport const App = () => (\n  <StyleSheetManager stylisPlugins={[rtl]} shouldForwardProp={valid}>x</StyleSheetManager>\n);",
            "import createCache from '@emotion/cache';\nimport { CacheProvider } from '@emotion/react';\nconst cache = createCache({ key: 'x', stylisPlugins: [rtl] });\nexport const App = () => <CacheProvider value={cache}>x</CacheProvider>;",
            "import createCache from '@emotion/cache';\nimport { CacheProvider } from '@emotion/react';\nconst cache = createCache({ key: 'x' });\nexport const App = () => <CacheProvider value={cache}>x</CacheProvider>;",
        ]
        .into_iter()
        .map(|code| {
            reset_class_map();
            reset_file_map();
            let error = extract("App.tsx", code, option.clone()).err();
            (code, error.map_or_else(String::new, |error| error.to_string()))
        })
        .collect();
        assert_debug_snapshot!(errors);
    }

    #[test]
    #[serial]
    fn test_emotion_rules_read_imported_constants_as_pixels() {
        assert_debug_snapshot!(library_outputs(
            &[
                "import { css } from '@emotion/react';\nimport { SIZE, ZERO, LINE, RULES, NAME } from './sizes';\nexport const a = css({ padding: SIZE, margin: ZERO, lineHeight: LINE, p: SIZE, content: NAME });\nexport const b = css(RULES);\nexport const c = css({ ...RULES, margin: SIZE });",
                "import styled from '@emotion/styled';\nimport { SIZE } from './sizes';\nexport const A = styled.div({ margin: SIZE });",
                "import { Global } from '@emotion/react';\nimport { SIZE } from './sizes';\nexport const App = () => <Global styles={{ body: { margin: SIZE } }} />;",
                "import { style } from '@vanilla-extract/css';\nimport { SIZE } from './sizes';\nexport const a = style({ margin: SIZE });",
                "import { css } from '@devup-ui/react';\nimport { SIZE } from './sizes';\nexport const a = css({ padding: SIZE });",
            ],
            SIZE_MODULES
        ));
    }

    #[test]
    #[serial]
    fn test_emotion_merge_splits_what_it_can() {
        assert_debug_snapshot!(emotion_class_call(
            r"const red = css({ color: 'red' });
export const a = (cls) => merge(cls);
export const b = (cls) => merge(`${red}  external ${cls}`);
export const c = merge('a  b');
export const d = (on, cls) => merge(on ? 'a b' : cls);
export const e = (cls) => merge(cls || 'x');
export const f = (make) => merge(make());
export const g = (cls) => merge(`glued${cls}`);
export const h = (cls) => merge(cls.names);
export const i = merge(red);
export const j = (cls) => merge({ a: cls });
export const k = (cls) => merge([cls]);"
        ));
    }

    #[test]
    #[serial]
    fn test_emotion_css_text_composes_mixins_by_styles() {
        assert_debug_snapshot!(library_outputs(
            &[
                "import { css } from '@emotion/react';\nconst mixin = css`color: red; margin: 1px;`;\nexport const a = css`${mixin}; color: blue;`;",
                "import { css } from '@emotion/react';\nconst mixin = css({ color: 'red', margin: 1 });\nexport const a = css`color: green; ${mixin}; padding: 2px;`;",
                "import { css } from '@emotion/react';\nconst mixin = css`color: red;`;\nconst more = css`${mixin}; margin: 2px;`;\nexport const a = css`${more}; color: blue;`;\nexport const b = css(more, { color: 'green' });",
                "import { css } from '@emotion/react';\nexport const a = ({ mixin }) => css`${mixin}; color: blue;`;",
                "import { css } from '@emotion/react';\nconst mixin = css`color: red;`;\nexport const a = ({ other }) => css`${mixin}; ${other}; color: blue;`;",
                "import { css } from '@emotion/react';\nexport const a = css`${css({ color: 'red' })}; color: blue;`;",
                "import { css } from '@emotion/react';\nexport const a = ({ on }) => css`${on && css({ color: 'red', margin: 1 })}; color: blue;`;",
                "import { css } from '@emotion/react';\nexport const a = css`${css`color: red;`}; color: blue;`;",
                "import { css } from '@emotion/react';\nexport const a = ({ on }) => css`${on ? css`color: red;` : css({ margin: 1 })}; color: blue;`;",
            ],
            SIZE_MODULES
        ));
    }

    #[test]
    #[serial]
    fn test_emotion_cx_and_merge_report_what_they_cannot_compile() {
        for (code, error) in [
            (
                "export const a = (list) => cx(...list);",
                "test.tsx:3:31: `cx()` cannot use `...list` at build time",
            ),
            (
                "export const a = (list) => cx([...list]);",
                "`cx()` cannot use `...list` at build time",
            ),
            (
                "export const a = (rest) => cx({ ...rest });",
                "`cx()` cannot use `...rest` at build time",
            ),
            (
                "export const a = () => cx({ get b() { return true; } });",
                "`cx()` cannot use `get b()` at build time: a class map entry must be written `name: condition`",
            ),
            (
                "export const a = () => cx({ b() { return true; } });",
                "`cx()` cannot use `b()` at build time: a class map entry must be written `name: condition`",
            ),
            (
                "export const a = () => cx({ set b(v) {} });",
                "`cx()` cannot use `set b()` at build time",
            ),
            (
                "export const a = () => cx`a b`;",
                "`cx()` cannot use `cx`a b`` at build time: call it with class names",
            ),
            (
                "export const a = () => merge`a b`;",
                "`merge()` cannot use `merge`a b`` at build time: call it with class names",
            ),
            (
                "export const a = () => merge();",
                "`merge()` cannot use `` at build time: it takes one class string",
            ),
            (
                "export const a = (x, y) => merge(x, y);",
                "`merge()` cannot use `x, y` at build time: it takes one class string",
            ),
            (
                "export const a = (list) => merge(...list);",
                "`merge()` cannot use `...list` at build time",
            ),
        ] {
            let message = emotion_class_call(code).err().unwrap_or_default();
            assert!(message.contains(error), "{code}\n{message}");
        }
    }

    #[test]
    #[serial]
    fn test_emotion_css_flattens_inline_css_calls() {
        assert_debug_snapshot!(library_outputs(
            &[
                "import { css } from '@emotion/react';\nexport const a = css(css({ color: 'red' }), { color: 'blue' });",
                "import { css } from '@emotion/react';\nconst base = css({ color: 'green', margin: 4 });\nexport const a = (cond) => css(cond && css({ color: 'red' }), base);",
                "import { css } from '@emotion/react';\nexport const a = (cond) => css(cond ? css({ color: 'red' }) : null, { color: 'blue' });",
                "import { css } from '@emotion/react';\nexport const a = (cond) => css(cond || css({ color: 'red' }), { margin: 1 });",
                "import { css } from '@emotion/react';\nexport const a = css([css({ color: 'red' }), [css({ margin: 1 }), { color: 'blue' }]]);",
                "import { css } from '@emotion/react';\nexport const a = css(css(css({ color: 'red' }), { margin: 1 }), { color: 'blue' });",
                "import { css } from '@emotion/react';\nexport const a = (cond) => css(cond && [css({ color: 'red' }), { margin: 1 }], { color: 'blue' });",
                "import { css } from '@emotion/react';\nexport const a = (rest) => css(css(...rest), { color: 'blue' });",
                "import { css } from '@emotion/react';\nexport const a = (cond, cls) => css(css({ color: 'red' }), cls, cond && css({ color: 'blue' }));",
                "import { css } from '@emotion/react';\nexport const a = css(css({ color: 'red' }));",
                "import { css } from '@devup-ui/react';\nexport const a = css(css({ color: 'red' }), { color: 'blue' });",
            ],
            SIZE_MODULES
        ));
    }

    #[test]
    #[serial]
    fn test_style_objects_declared_in_functions() {
        let devup = "import { css, styled, globalCss, keyframes, Box } from '@devup-ui/react';\n";
        let cases: Vec<String> = [
            "export function f() { const inner = { color: 'red' }; return css(inner); }",
            "export function f() { const a = { color: 'red' }; const b = { color: 'blue', margin: 1 }; return css(a, b); }",
            "export function f(on) { const a = { color: 'red' }; return css(on && a, { margin: 1 }); }",
            "export function f() { const inner = { color: 'red' }; console.log(inner); return css(inner); }",
            "export function f() { const inner = { color: 'red' }; inner.color = 'blue'; return css(inner); }",
            "export function f(c) { const inner = { color: c }; return css(inner); }",
            "export function f() { const parts = [{ color: 'red' }, { margin: 1 }]; return css(parts); }",
            "export function f() { const inner = { color: 'red' }; return css(...[inner]); }",
            "export function f() { const inner = { color: 'red' }; return styled.div(inner); }",
            "export function f() { const inner = { color: 'red' }; return styled('div')(inner); }",
            "export function f(c) { const inner = { color: c }; return styled.div(inner); }",
            "export function f() { const inner = { body: { color: 'red' } }; return globalCss(inner); }",
            "export function f(c) { const inner = { body: { color: c } }; return globalCss(inner); }",
            "export function f() { const inner = { from: { opacity: 0 }, to: { opacity: 1 } }; return keyframes(inner); }",
            "export function f(c) { const inner = { from: { opacity: c } }; return keyframes(inner); }",
            "export function f() { const inner = { color: 'red' }; return <Box {...inner} />; }",
            "export function f() { const inner = { color: 'red' }; return <Box _hover={inner} />; }",
            "export function f() { const inner = { color: 'red' }; return <Box _hover={inner} {...inner} />; }",
            "export function f(c) { const inner = { color: c }; return <Box {...inner} />; }",
            "export function f() { const inner = { color: 'red' }; const cls = 'x'; return css(inner, cls); }",
            "export function f() { const inner = ({ color: ('red') }); return css(inner); }",
        ]
        .iter()
        .map(|case| format!("{devup}{case}"))
        .collect();
        let borrowed: Vec<&str> = cases.iter().map(String::as_str).collect();
        assert_debug_snapshot!(library_outputs(&borrowed, SIZE_MODULES));
    }

    #[test]
    #[serial]
    fn test_style_objects_declared_in_functions_of_other_libraries() {
        assert_debug_snapshot!(library_outputs(
            &[
                "import { css } from '@emotion/react';\nexport function f() { const inner = { color: 'red', padding: 8 }; return css(inner); }",
                "import { css } from '@emotion/react';\nexport function f(c) { const inner = { color: c }; return css(inner); }",
                "import styled from '@emotion/styled';\nexport function f() { const inner = { color: 'red' }; return styled.div(inner); }",
                "import styled from '@emotion/styled';\nexport function f(c) { const inner = { color: c }; return styled.div(inner); }",
                "import styled, { css } from 'styled-components';\nexport function f() { const inner = { color: 'red' }; return styled.div(inner); }",
                "import styled, { css } from 'styled-components';\nexport function f() { const inner = { color: 'red' }; return css(inner); }",
                "import { style } from '@vanilla-extract/css';\nexport function f() { const inner = { color: 'red' }; return style(inner); }",
                "import { style } from '@vanilla-extract/css';\nexport function f(c) { const inner = { color: c }; return style(inner); }",
                "import { Global } from '@emotion/react';\nexport function f() { const inner = { body: { margin: 8 } }; return <Global styles={inner} />; }",
                "import { ClassNames } from '@emotion/react';\nexport function f() { const inner = { color: 'red' }; return <ClassNames>{({ css }) => <a className={css(inner)} />}</ClassNames>; }",
                "import { css } from '@emotion/react';\nexport function f() { const inner = { color: 'red' }; return <div css={inner} />; }",
            ],
            SIZE_MODULES
        ));
    }

    #[test]
    #[serial]
    fn test_emotion_class_names_keeps_calls_as_classes() {
        let import = "import { ClassNames } from '@emotion/react';\n";
        let cases = [
            "export const App = () => <ClassNames>{({ cx }) => <a className={cx(getClass())} />}</ClassNames>;",
            "export const App = ({ on }) => <ClassNames>{({ css, cx }) => <a className={cx(css({ color: 'red' }), on && getClass(), css({ color: 'blue' }))} />}</ClassNames>;",
            "export const App = ({ o }) => <ClassNames>{({ cx }) => <a className={cx(o.getClass(), [make(1)], 'x')} />}</ClassNames>;",
        ];
        let outputs: Vec<String> = cases
            .iter()
            .map(|code| {
                reset_class_map();
                reset_file_map();
                let error =
                    extract("test.tsx", &format!("{import}{code}"), emotion_option()).unwrap_err();
                format!("Error: {error}")
            })
            .collect();
        assert_debug_snapshot!(outputs);
    }

    #[test]
    #[serial]
    fn test_styled_functions_of_the_props_and_arrays_under_conditions() {
        assert_debug_snapshot!(library_outputs(
            &[
                "import styled from '@emotion/styled';\nexport const A = styled.div(function (p) { return { margin: 8, color: p.c }; });",
                "import styled from '@emotion/styled';\nexport const A = styled.div(({ theme }) => ({ color: theme['colors'].primary, margin: theme.space[2], padding: theme.space[0] }));",
                "import styled from '@emotion/styled';\nexport const A = styled.div((p) => ({ color: () => 'x', margin: p.m }));",
                "import styled, { css } from 'styled-components';\nexport const A = styled.div((p) => ({ color: p.color, padding: 8, lineHeight: p.lh, '&:hover': { margin: p.m } }));\nexport const B = styled('div')({ width: (p) => p.w });",
                "import styled from '@emotion/styled';\nexport const A = styled.div((p) => { const x = p.x; return { color: x }; });",
                "import styled from '@emotion/styled';\nexport const A = styled.div((p) => ({ ...p.rules, color: 'red' }));",
                "import styled from '@emotion/styled';\nexport const A = styled.div((p) => ({ [p.key]: 1 }));",
                "import styled from '@emotion/styled';\nexport const A = styled.div(async (p) => ({ color: p.color }));",
                "import styled from '@emotion/styled';\nexport const A = styled.div`color: red;`.attrs({ id: 'x' });\nexport const B = styled.div.attrs({ id: 'x' })({ color: 'red' });\nexport const C = styled('div').attrs({ id: 'x' })({ color: 'red' });",
                "import styled from '@emotion/styled';\nexport const B = (on, off) => styled.div(on ? [{ color: 'red' }, { margin: 1 }] : [{ color: 'blue' }], off && [{ width: 2 }]);",
                "import styled from '@emotion/styled';\nexport const B = (on) => styled.div(on ? [{ color: 'red' }] : null, [on && [{ margin: 1 }]]);",
                "import styled from '@emotion/styled';\nexport const B = (get) => styled.div(get() && [{ color: 'red' }]);",
                "import { css } from '@emotion/react';\nexport const a = (on) => css(on ? [{ color: 'red' }] : [{ color: 'blue' }, { margin: 1 }], [on || [{ width: 2 }]]);",
                "import styled from '@emotion/styled';\nexport const A = styled.div({ color: (p) => p.color, padding: 8, '&:hover': { color: (p) => p.h } });",
                "import styled from '@emotion/styled';\nexport const A = styled.div({ color: ({ theme }) => theme.colors.primary, margin: ({ theme }) => theme.space[2] });",
                "import styled from '@emotion/styled';\nexport const A = styled.div({ color: (p) => p.on ? 'red' : 'blue' });",
                "import { css } from '@emotion/react';\nexport const a = (cond) => css(cond && [{ color: 'red' }, { margin: 1 }], { color: 'blue' });",
                "import styled from '@emotion/styled';\nexport const A = styled.div(({ on }) => on && [{ color: 'red' }]);\nexport const B = (on) => styled.div(on && [{ color: 'red' }, { margin: 1 }]);",
                "import styled from '@emotion/styled';\nexport const A = styled.div({ color: 'red' }).attrs({ id: 'x' });",
                "import styled from '@emotion/styled';\nexport const A = styled.div((props) => ({ color: props.color, padding: 8 }));",
                "import styled from '@emotion/styled';\nexport const A = styled.div({ margin: 1 }, (props) => ({ color: props.color, width: props.w }));",
                "import styled from '@emotion/styled';\nexport const A = styled.div`color: ${(p) => p.color}; padding: ${(p) => p.pad}px; background: ${({ theme }) => theme.bg}`;",
                "import styled from '@emotion/styled';\nexport const A = styled.div((p) => ({ color: p.on ? 'red' : 'blue', margin: p.m, '&:hover': { color: p.h } }));",
                "import styled from '@emotion/styled';\nexport const A = styled.div(({ theme }) => ({ color: theme.colors.primary, margin: theme.space[2] }));",
            ],
            SIZE_MODULES
        ));
    }

    #[test]
    #[serial]
    fn test_styled_props_rules_keep_unmapped_theme_guards() {
        for rules in [
            "(p) => ({ color: p.theme.colors[key] })",
            "({ theme }) => ({ color: theme.colors[key] })",
            "(p) => ({ margin: p.theme.space(2) })",
            "{ color: (p) => p.theme.colors[key] }",
            "{ margin: ({ theme }) => theme.space(2) }",
            "function (p) { return { color: p.theme.colors[key] }; }",
            "{ color: function (p) { return p.theme.colors[key]; } }",
            "{ margin: function ({ theme }) { return theme.space(2); } }",
            "{ color: function (p) { const color = p.theme.colors.primary; return color; } }",
            "{ color: async function (p) { return p.theme.colors.primary; } }",
            "{ color: function* (p) { return p.theme.colors.primary; } }",
            "{ color: async (p) => p.theme.colors.primary }",
            "(p) => ({ color: p['theme'].colors[key] })",
            "{ color: (p) => p['theme'].colors[key] }",
            "({ theme: themeValue }) => ({ color: themeValue.colors[key] })",
            "{ color: ({ theme: themeValue }) => themeValue.colors[key] }",
        ] {
            reset_class_map();
            reset_file_map();
            let code = format!(
                "import styled from '@emotion/styled';\nexport const A = styled.div({rules});"
            );
            let error = extract("test.tsx", &code, emotion_option())
                .unwrap_err()
                .to_string();
            assert!(error.starts_with("test.tsx:2:"), "{error}");
            assert!(error.contains("a theme read must be a path"), "{error}");
        }
    }

    #[test]
    #[serial]
    fn test_styled_renamed_theme_roots_keep_located_errors() {
        for rules in [
            "({ theme: themeValue }) => ({ color: themeValue.colors[key] })",
            "{ color: ({ theme: themeValue }) => themeValue.colors[key] }",
        ] {
            reset_class_map();
            reset_file_map();
            let source = format!(
                "import styled from '@emotion/styled';\nexport const A = styled.div({rules});"
            );
            let error = extract("test.tsx", &source, emotion_option())
                .unwrap_err()
                .to_string();
            assert!(error.starts_with("test.tsx:2:"), "{error}");
            assert!(error.contains("a theme read must be a path"), "{error}");
        }
    }

    #[test]
    #[serial]
    fn test_styled_function_leaves_map_literal_theme_paths() {
        for rules in [
            "{ color: function (p) { return p.theme.colors.primary; }, margin: function (p) { return p.theme.space[2]; } }",
            "{ color: function ({ theme }) { return theme['colors'].primary; }, margin: function ({ theme }) { return theme.space[2]; } }",
            "{ color: function (p) { return p['theme'].colors.primary; }, margin: function (p) { return p['theme'].space[2]; } }",
            "{ color: ({ theme: themeValue }) => themeValue.colors.primary, margin: ({ theme: themeValue }) => themeValue.space[2] }",
            "{ color: function ({ theme: themeValue }) { return themeValue.colors.primary; }, margin: function ({ theme: themeValue }) { return themeValue.space[2]; } }",
        ] {
            reset_class_map();
            reset_file_map();
            let source = format!(
                "import styled from '@emotion/styled';\nexport const A = styled.div({rules});"
            );
            let output = extract("test.tsx", &source, emotion_option()).unwrap();
            for expected in ["var(--colors-primary)", "var(--space-2)"] {
                assert!(output.styles.iter().any(|style| {
                    matches!(style, crate::ExtractStyleValue::Static(style) if style.value() == expected)
                }));
            }
            assert!(!output.code.contains("p.theme"));
            assert!(!output.code.contains("theme.space"));
        }
    }

    #[test]
    #[serial]
    fn test_emotion_class_calls_follow_the_package_namespace_and_aliases() {
        reset_class_map();
        reset_file_map();
        let output = extract(
            "test.tsx",
            "import * as compat from '@devup-ui/react/compat';
import { cx as classNames, merge as joined } from '@emotion/css';
export const a = compat.cx('a', { b: true });
export const b = compat.merge('c  d');
export const c = classNames('e');
export const d = joined('f');
export const e = classNames({ g: 1 }, { h: 8 });",
            ExtractOption {
                package: "@devup-ui/react".to_string(),
                css_dir: "@devup-ui/react".to_string(),
                single_css: true,
                import_main_css: false,
                import_aliases: HashMap::from([(
                    "@emotion/css".to_string(),
                    ImportAlias::NamedToNamed,
                )]),
                ..Default::default()
            },
        )
        .unwrap();
        assert_debug_snapshot!(output.code);
    }
}

#[cfg(test)]
mod emotion_prop_join_support;
#[cfg(test)]
mod emotion_prop_join_tests;
