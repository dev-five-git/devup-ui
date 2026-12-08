//! A batch extracts its sources as extracting them one by one in order does,
//! however many threads it runs on.

use std::cell::{Cell, RefCell};
use std::fmt::Write as _;
use std::rc::Rc;

use devup_ui_binding_core::{
    Ask, BatchOptions, BatchSource, ExtractionMode, HostAnswer, Output, ResolverState,
    SourceMapMode, code_extract, export_class_map_internal, export_file_map_internal,
    export_sheet_internal, extract_batch, get_css, import_canonical_map_internal,
    reset_state_internal, seed_file_map, set_atom_hoist,
};
use extractor::ExtractOption;
use serial_test::serial;

const COMPONENTS: usize = 48;
const ROUTES: usize = 6;
const BARREL: &str = "src/components/index.ts";

/// A large app: components behind one barrel, collapsed into its bucket, read
/// by routes, all reading shared tokens; and sources that fail, that import
/// nothing to extract, or that the file numbering does not know.
fn app() -> Vec<(String, String)> {
    let mut files = vec![(
        "src/tokens.ts".to_string(),
        "export const tones = { a: '#123456', b: '#abcdef', c: 'red' } as const\nexport const space = { s: 4, m: 8 } as const\n".to_string(),
    )];
    for index in 0..COMPONENTS {
        files.push((
            format!("src/components/C{index:03}.tsx"),
            format!(
                "import {{ Box, css, Flex, keyframes, styled, Text }} from '@devup-ui/react'
import {{ space, tones }} from '../tokens'

const Frame = styled('section', {{ borderRadius: {radius}, p: space.m }})
const spin = keyframes({{ from: {{ opacity: 0 }}, to: {{ opacity: {opacity} }} }})

export function C{index:03}({{ active }}: {{ active?: boolean }}) {{
  return (
    <Frame>
      <Flex className={{css({{ gap: {gap} }})}} flexDir={{['column', 'row']}}>
        <Box _hover={{{{ opacity: {opacity} }}}} animationName={{spin}} bg={{tones.{tone}}} color={{active ? '$text' : 'gray'}}>
          <Text fontSize={{[12, {size}]}}>item {index}</Text>
        </Box>
      </Flex>
    </Frame>
  )
}}
",
                radius = 4 + index % 8,
                gap = 2 + index % 12,
                opacity = format!("0.{}", index % 9 + 1),
                tone = ["a", "b", "c"][index % 3],
                size = 12 + index % 10,
            ),
        ));
    }
    files.push((
        BARREL.to_string(),
        (0..COMPONENTS).fold(String::new(), |mut barrel, index| {
            let _ = writeln!(barrel, "export {{ C{index:03} }} from './C{index:03}'");
            barrel
        }),
    ));
    for route in 0..ROUTES {
        let names: Vec<String> = (0..COMPONENTS / ROUTES)
            .map(|offset| {
                format!(
                    "C{:03}",
                    (route * COMPONENTS / ROUTES + offset) % COMPONENTS
                )
            })
            .collect();
        files.push((
            format!("src/app/r{route}/page.tsx"),
            format!(
                "import {{ Box }} from '@devup-ui/react'\nimport {{ {} }} from '@/components'\n\nexport default function Page() {{\n  return <Box p={{{route}}}>{}</Box>\n}}\n",
                names.join(", "),
                names.iter().fold(String::new(), |mut tags, name| {
                    let _ = write!(tags, "<{name} />");
                    tags
                }),
            ),
        ));
    }
    files.extend([
        (
            "src/app/broken.tsx".to_string(),
            "import { Box } from '@devup-ui/react'\nexport const view = <Box bg=\"red\"".to_string(),
        ),
        (
            "src/plain.ts".to_string(),
            "export const plain = 1\n".to_string(),
        ),
        (
            "src/shared.tsx".to_string(),
            "import { Box } from '@devup-ui/react'\nexport const Shared = () => <Box bg=\"blue\" p={3} />\n".to_string(),
        ),
        (
            "src/unnumbered.tsx".to_string(),
            "import { Box } from '@devup-ui/react'\nexport const view = <Box color=\"green\" m={2} />\n".to_string(),
        ),
    ]);
    files
}

/// Resolve an import of the app as the bundler does.
fn module(app: &[(String, String)], specifier: &str, importer: &str) -> Option<(String, String)> {
    let base = if let Some(rest) = specifier.strip_prefix("@/") {
        format!("src/{rest}")
    } else if specifier.starts_with('.') {
        let mut parts: Vec<&str> = importer.split('/').collect();
        parts.pop();
        for part in specifier.split('/') {
            match part {
                "." => {}
                ".." => {
                    parts.pop();
                }
                part => parts.push(part),
            }
        }
        parts.join("/")
    } else {
        return None;
    };
    ["", ".ts", ".tsx", "/index.ts"]
        .iter()
        .find_map(|extension| {
            let path = format!("{base}{extension}");
            app.iter()
                .find(|(filename, _)| *filename == path)
                .map(|(filename, code)| (filename.clone(), code.clone()))
        })
}

thread_local! {
    /// Whether the app is extracted into one stylesheet
    static SINGLE_CSS: Cell<bool> = const { Cell::new(false) };
}

fn option() -> ExtractOption {
    ExtractOption {
        package: "@devup-ui/react".to_string(),
        single_css: SINGLE_CSS.get(),
        ..ExtractOption::default()
    }
}

fn css_dir(filename: &str) -> String {
    format!("./{}df", "../".repeat(filename.matches('/').count()))
}

/// The engine as the build sets it up: the components collapse into their
/// barrel's bucket, one shared file goes to the global sheet, and every file
/// but one is numbered in path order.
fn set_up(app: &[(String, String)]) {
    reset_state_internal(|| {});
    import_canonical_map_internal(
        app.iter()
            .filter(|(filename, _)| filename.starts_with("src/components/C"))
            .map(|(filename, _)| (filename.clone(), BARREL.to_string()))
            .chain([(
                "src/shared.tsx".to_string(),
                css::file_map::GLOBAL_BUCKET.to_string(),
            )])
            .collect(),
    );
    let mut numbered: Vec<String> = app
        .iter()
        .map(|(filename, _)| filename.clone())
        .filter(|filename| filename != "src/unnumbered.tsx")
        .collect();
    numbered.sort();
    seed_file_map(&numbered);
}

/// A source's code, map, CSS file, base-style flag and dependencies.
type Extracted = (String, Option<String>, Option<String>, bool, Vec<String>);

/// Everything a source's output and the engine state tell.
#[derive(Debug, PartialEq, Eq)]
struct Outcome {
    outputs: Vec<Result<Extracted, String>>,
    sheet: String,
    classes: String,
    files: String,
    css: Vec<String>,
}

fn outcome(outputs: Vec<Result<Output, String>>) -> Outcome {
    Outcome {
        outputs: outputs
            .into_iter()
            .map(|output| {
                output.map(|output| {
                    (
                        output.code,
                        output.map,
                        output.css_file,
                        output.updated_base_style,
                        output.dependencies,
                    )
                })
            })
            .collect(),
        sheet: export_sheet_internal().unwrap_or_default(),
        classes: export_class_map_internal().unwrap_or_default(),
        files: export_file_map_internal().unwrap_or_default(),
        css: [None, Some(0), Some(1), Some(2)]
            .into_iter()
            .map(|file| get_css(file, false))
            .collect(),
    }
}

/// Extract the app one source after another, as a loader does.
fn one_by_one(app: &[(String, String)], source_map: bool) -> Outcome {
    set_up(app);
    let outputs = app
        .iter()
        .map(|(filename, code)| {
            let diagnostics = Rc::new(RefCell::new(ResolverState::new(filename, code)));
            let resolver = {
                let (diagnostics, app) = (Rc::clone(&diagnostics), app.to_vec());
                move |specifier: &str, importer: &str| {
                    let request = diagnostics.borrow().request(specifier, importer)?;
                    let (path, code) = module(&app, specifier, importer)?;
                    let module = extractor::ResolvedModule { path, code };
                    diagnostics.borrow_mut().cache(&module, &request);
                    Some(module)
                }
            };
            let check = || diagnostics.borrow().check();
            code_extract(
                (filename, code),
                ExtractOption {
                    css_dir: css_dir(filename),
                    ..option()
                },
                ExtractionMode {
                    source_map: if source_map {
                        SourceMapMode::Generate
                    } else {
                        SourceMapMode::Skip
                    },
                    resolver: Some(&resolver),
                    resolver_check: Some(&check),
                    import_main_css_in_css: true,
                },
            )
            .map(|output| Output {
                css: None,
                ..output
            })
        })
        .collect();
    outcome(outputs)
}

fn sources(app: &[(String, String)]) -> Vec<BatchSource> {
    app.iter()
        .map(|(filename, code)| BatchSource {
            filename: filename.clone(),
            code: code.clone(),
            css_dir: css_dir(filename),
        })
        .collect()
}

fn resolver(app: &[(String, String)]) -> Ask {
    let app = app.to_vec();
    Rc::new(move |specifier: &str, importer: &str| {
        module(&app, specifier, importer).map_or(HostAnswer::Unresolved, |(path, code)| {
            HostAnswer::Module { path, code }
        })
    })
}

fn batch(app: &[(String, String)], threads: usize, source_map: bool) -> (Outcome, bool) {
    set_up(app);
    let batch = extract_batch(
        &sources(app),
        &BatchOptions {
            option: option(),
            source_map: if source_map {
                SourceMapMode::Generate
            } else {
                SourceMapMode::Skip
            },
            import_main_css_in_css: true,
            threads,
        },
        Some(&resolver(app)),
    );
    (outcome(batch.outputs), batch.parallel)
}

#[test]
#[serial]
fn a_batch_extracts_as_one_by_one_on_any_number_of_threads() {
    let app = app();
    let expected = one_by_one(&app, false);
    assert!(
        expected.outputs.iter().any(Result::is_err),
        "one source fails"
    );
    assert!(expected.classes.contains(BARREL));

    for threads in [1, 2, 3, 4, 8, 16, 64] {
        for _ in 0..if threads == 8 { 8 } else { 2 } {
            let (outcome, parallel) = batch(&app, threads, false);
            assert_eq!(parallel, threads > 1);
            assert_eq!(outcome, expected, "{threads} threads");
        }
    }
}

/// Into one stylesheet every source names its classes in one bucket, so a
/// source often takes a number an earlier one hands out first.
#[test]
#[serial]
fn a_batch_into_one_stylesheet_extracts_as_one_by_one() {
    SINGLE_CSS.set(true);
    let app = app();
    let expected = one_by_one(&app, false);

    for threads in [2, 4, 8] {
        for _ in 0..2 {
            assert_eq!(batch(&app, threads, false).0, expected, "{threads} threads");
        }
    }
}

#[test]
#[serial]
fn a_batch_maps_sources_as_one_by_one() {
    let app = app();
    let expected = one_by_one(&app, true);
    assert!(
        expected
            .outputs
            .iter()
            .flatten()
            .any(|output| output.1.is_some())
    );

    let (outcome, _) = batch(&app, 4, true);
    assert_eq!(outcome, expected);
}

#[test]
#[serial]
fn a_batch_under_atom_hoisting_extracts_one_by_one() {
    let app = app();
    set_up(&app);
    set_atom_hoist(Some(2));
    let batch = extract_batch(
        &sources(&app[..3]),
        &BatchOptions {
            option: option(),
            source_map: SourceMapMode::Skip,
            import_main_css_in_css: true,
            threads: 4,
        },
        None,
    );
    set_atom_hoist(None);

    assert!(!batch.parallel);
    assert_eq!(batch.outputs.len(), 3);
}

#[test]
#[serial]
fn a_batch_without_a_resolver_extracts_as_one_by_one_without_one() {
    let app = app();
    let sources = sources(&app);
    let run = |threads| {
        set_up(&app);
        let batch = extract_batch(
            &sources,
            &BatchOptions {
                option: option(),
                source_map: SourceMapMode::Generate,
                import_main_css_in_css: false,
                threads,
            },
            None,
        );
        outcome(batch.outputs)
    };

    assert_eq!(run(4), run(1));
}

/// The output of a source reading `./tokens`, resolved through `answer`.
fn resolved_through(answer: HostAnswer, threads: usize) -> Result<Output, String> {
    reset_state_internal(|| {});
    let answer = RefCell::new(Some(answer));
    let ask: Ask = Rc::new(move |_: &str, _: &str| {
        answer.borrow_mut().take().unwrap_or(HostAnswer::Unresolved)
    });
    let sources = [BatchSource {
        filename: "src/view.tsx".to_string(),
        code: "import { Box } from '@devup-ui/react'\nimport { tones } from './tokens'\nexport const view = <Box bg={tones.a} />\n".to_string(),
        css_dir: "./df".to_string(),
    }];
    extract_batch(
        &sources,
        &BatchOptions {
            option: option(),
            source_map: SourceMapMode::Skip,
            import_main_css_in_css: false,
            threads,
        },
        Some(&ask),
    )
    .outputs
    .remove(0)
}

#[test]
#[serial]
fn a_batch_reports_what_the_resolver_answers_as_one_by_one() {
    for threads in [1, 2] {
        let module = resolved_through(
            HostAnswer::Module {
                path: "src/tokens.ts".to_string(),
                code: "export const tones = { a: '#123456' } as const\n".to_string(),
            },
            threads,
        );
        assert!(module.is_ok_and(|output| output.code.contains("className")));

        let failed = resolved_through(HostAnswer::Failed("no tokens".to_string()), threads);
        assert!(failed.is_err_and(
            |error| error.contains("module resolver failed for `./tokens`")
                && error.contains("no tokens")
        ));

        let unnamed = resolved_through(
            HostAnswer::Module {
                path: String::new(),
                code: String::new(),
            },
            threads,
        );
        assert!(unnamed.is_err_and(|error| error.contains("`path` must be a non-empty string")));

        let transport = resolved_through(HostAnswer::Transport("gone".to_string()), threads);
        assert_eq!(transport.err().as_deref(), Some("gone"));

        let unresolved = resolved_through(HostAnswer::Unresolved, threads);
        assert!(unresolved.is_ok());
    }
}

#[test]
#[serial]
fn an_empty_batch_extracts_nothing() {
    reset_state_internal(|| {});
    let batch = extract_batch(
        &[],
        &BatchOptions {
            option: option(),
            source_map: SourceMapMode::Skip,
            import_main_css_in_css: false,
            threads: 4,
        },
        None,
    );
    assert!(batch.outputs.is_empty());
    assert!(batch.parallel);
}

#[test]
#[serial]
fn workers_ask_the_resolver_once_for_each_import_of_each_source() {
    let app = app();
    let run = |threads| {
        set_up(&app);
        let asked = Rc::new(RefCell::new(Vec::new()));
        let ask: Ask = {
            let (asked, resolve) = (Rc::clone(&asked), resolver(&app));
            Rc::new(move |specifier: &str, importer: &str| {
                asked
                    .borrow_mut()
                    .push((specifier.to_string(), importer.to_string()));
                resolve(specifier, importer)
            })
        };
        let batch = extract_batch(
            &sources(&app),
            &BatchOptions {
                option: option(),
                source_map: SourceMapMode::Skip,
                import_main_css_in_css: true,
                threads,
            },
            Some(&ask),
        );
        let asked = asked.borrow().clone();
        (outcome(batch.outputs), asked)
    };
    let (expected, one_by_one) = run(1);
    let (outcome, parallel) = run(4);

    let mut unique = one_by_one.clone();
    unique.sort();
    unique.dedup();
    assert!(
        unique.len() < one_by_one.len(),
        "sources ask for an import again"
    );
    let mut asked = parallel;
    asked.sort();
    assert_eq!(asked, unique);
    assert_eq!(outcome, expected);
}

/// Global styles a source reaches through an import are named when the
/// source is committed, after the sources extracted before it.
#[test]
#[serial]
fn a_batch_commits_each_source_before_a_later_one_names() {
    let file = |name: &str, code: &str| (name.to_string(), code.to_string());
    let mut app = vec![
        file(
            "src/reset.ts",
            "import { globalCss } from '@devup-ui/react'
export function reset() {
  globalCss({ body: { margin: 0 }, h1: { fontSize: '2em' }, '*': { boxSizing: 'border-box' } })
}
",
        ),
        file(
            "src/layout.tsx",
            "import { Box } from '@devup-ui/react'
import { reset } from './reset'
reset()
export const Layout = () => <Box p={1} />
",
        ),
    ];
    for index in 0..6 {
        app.push(file(
            &format!("src/page{index}.tsx"),
            &format!(
                "import {{ Grid, Flex }} from '@devup-ui/react'
export const Page = () => <Grid gap={{{index}}}><Flex m={{{index}}} /></Grid>
"
            ),
        ));
    }
    let expected = one_by_one(&app, false);

    for threads in [1, 2, 4, 8] {
        for _ in 0..4 {
            assert_eq!(batch(&app, threads, false).0, expected, "{threads} threads");
        }
    }
}

/// A resolver that panics on the calling thread fails the batch: no worker
/// waits for an answer it can no longer get.
#[test]
#[serial]
fn a_resolver_that_panics_fails_the_batch_without_hanging() {
    let app = app();
    set_up(&app);
    let ask: Ask = Rc::new(|_: &str, _: &str| panic!("resolver panicked"));
    let sources = sources(&app);

    let batch = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        extract_batch(
            &sources,
            &BatchOptions {
                option: option(),
                source_map: SourceMapMode::Skip,
                import_main_css_in_css: true,
                threads: 8,
            },
            Some(&ask),
        )
    }));

    assert!(batch.is_err());
}
