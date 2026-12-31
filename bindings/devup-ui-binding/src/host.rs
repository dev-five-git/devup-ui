use crate::output::NativeOutput;
use crate::value::{Access, AccessCallback, binding_error, decode, decode_preflight, schema_error};
use devup_ui_binding_core as core;
use extractor::{ExtractOption, ImportAlias, ModuleResolver};
use napi::bindgen_prelude::{Array, Either, FnArgs, FromNapiValue, FunctionRef, Unknown};
use napi::{Env, Error, Result};
use napi_derive::napi;
use std::{cell::RefCell, collections::HashMap, rc::Rc};

/// Fresh private resolver return; no original callback result reaches native code.
#[napi(object)]
pub struct Resolved {
    /// Resolved physical filename.
    pub path: String,
    /// Resolved source contents.
    pub code: String,
}
type Resolver = FunctionRef<FnArgs<(String, String)>, Option<Either<String, Resolved>>>;
/// The resolver each engine session set in this environment
struct State(core::PerSession<Rc<Resolver>>);

/// Initialize environment-local ownership without overwriting existing state.
#[napi]
pub fn init(env: Env) -> Result<()> {
    if env.get_instance_data::<State>()?.is_none() {
        env.set_instance_data(State(core::PerSession::new()), (), |context| {
            drop(context.value);
        })?;
    }
    Ok(())
}
/// Replace the owned synchronous resolver in the current environment only.
#[napi]
pub fn set_resolver(env: Env, resolver: Option<Resolver>) -> Result<()> {
    state(&env)?.0.set_live(resolver.map(Rc::new));
    Ok(())
}
fn state(env: &Env) -> Result<&'static mut State> {
    env.get_instance_data()?
        .ok_or_else(|| binding_error(*env, "native facade is not initialized"))
}
/// Keep production and full-test reset effects distinct, clearing the resolver in both.
#[napi]
pub fn reset(env: Env, full: bool) -> Result<()> {
    let state = state(&env)?;
    if full {
        core::reset_state_internal(|| state.0 = core::PerSession::new());
    } else {
        core::reset_build_state_internal();
        state.0.set_live(None);
    }
    Ok(())
}
/// Create an engine session with a clean state and return its id.
#[napi]
pub fn create_session() -> u32 {
    core::create_session()
}
/// Make session `id` live until another is selected.
#[napi]
pub fn select_session(env: Env, id: u32) -> Result<()> {
    core::select_session(id)
        .map(drop)
        .map_err(|error| binding_error(env, error))
}
/// Drop session `id` with its state and this environment's resolver for it.
#[napi]
pub fn drop_session(env: Env, id: u32) -> Result<bool> {
    let dropped = core::drop_session(id).map_err(|error| binding_error(env, error))?;
    state(&env)?.0.remove(id);
    Ok(dropped)
}
fn with_resolver<T>(
    env: Env,
    diagnostics: core::ResolverState,
    action: impl FnOnce(
        Option<&ModuleResolver>,
        &dyn Fn() -> std::result::Result<(), String>,
    ) -> Result<T>,
) -> Result<T> {
    let current = state(&env)?.0.live();
    let diagnostics = Rc::new(RefCell::new(diagnostics));
    let failure = Rc::new(RefCell::new(None));
    let resolver = current.map(|current| {
        let failure = Rc::clone(&failure);
        let diagnostics = Rc::clone(&diagnostics);
        move |specifier: &str, importer: &str| {
            let request = diagnostics.borrow().request(specifier, importer)?;
            let reused = diagnostics.borrow_mut().reuse(&request);
            reused.unwrap_or_else(|| {
                match current.borrow_back(&env).and_then(|callback| {
                    callback.call((specifier.to_string(), importer.to_string()).into())
                }) {
                    Ok(Some(Either::B(module))) => {
                        match core::resolved_module(module.path, module.code) {
                            Ok(module) => {
                                diagnostics.borrow_mut().cache(&module, &request);
                                Some(module)
                            }
                            Err(cause) => {
                                diagnostics.borrow_mut().record(&request, &cause);
                                None
                            }
                        }
                    }
                    Ok(Some(Either::A(cause))) => {
                        diagnostics.borrow_mut().record(&request, &cause);
                        None
                    }
                    Ok(None) => diagnostics.borrow_mut().unresolved(&request),
                    Err(error) => {
                        *failure.borrow_mut() = Some(error);
                        None
                    }
                }
            })
        }
    });
    let check = || {
        if failure.borrow().is_some() {
            return Err("private module resolver transport failed".to_string());
        }
        diagnostics.borrow().check()
    };
    let result = action(
        resolver
            .as_ref()
            .map(|resolver| resolver as &ModuleResolver),
        &check,
    );
    match failure.take() {
        Some(error) => Err(error),
        None => result,
    }
}
fn arg<T: FromNapiValue>(request: &Array<'_>, index: u32) -> Result<T> {
    request
        .get(index)?
        .ok_or_else(|| Error::from_reason("missing private request field"))
}
fn aliases(values: HashMap<String, Option<String>>) -> HashMap<String, ImportAlias> {
    values
        .into_iter()
        .map(|(key, value)| {
            (
                key,
                match value {
                    Some(name) => ImportAlias::DefaultToNamed(name),
                    None => ImportAlias::NamedToNamed,
                },
            )
        })
        .collect()
}
/// Check extraction eligibility with forgiving aliases and this environment's resolver.
///
/// # Errors
/// Returns an error if the private request or environment cannot be read.
#[napi]
pub fn has_devup_ui<'env>(
    env: Env,
    request: Array<'env>,
    callback: AccessCallback<'env>,
    schema_token: Unknown<'env>,
    access_token: Unknown<'env>,
) -> Result<bool> {
    let access = Access {
        env,
        callback,
        schema_token,
        failure_token: access_token,
    };
    let filename: String = arg(&request, 0)?;
    let code: String = arg(&request, 1)?;
    let package: String = arg(&request, 2)?;
    let aliases = aliases(decode_preflight(arg(&request, 3)?, &access)?);
    with_resolver(
        env,
        core::ResolverState::new(&filename, &code),
        |resolver, check| {
            let result = core::has_devup_ui_with(&filename, &code, &package, &aliases, resolver);
            check().map_err(|error| binding_error(env, error))?;
            Ok(result)
        },
    )
}
/// Private positional request retains both public eight-argument extraction signatures.
#[napi]
pub fn extract<'env>(
    env: Env,
    request: Array<'env>,
    callback: AccessCallback<'env>,
    schema_token: Unknown<'env>,
    access_token: Unknown<'env>,
) -> Result<NativeOutput> {
    let access = Access {
        env,
        callback,
        schema_token,
        failure_token: access_token,
    };
    let filename: String = arg(&request, 0)?;
    let code: String = arg(&request, 1)?;
    let option = ExtractOption {
        package: arg(&request, 2)?,
        css_dir: arg(&request, 3)?,
        single_css: arg(&request, 4)?,
        import_main_css: arg(&request, 5)?,
        import_aliases: aliases(decode(arg(&request, 7)?, &access, 7)?),
        ..Default::default()
    };
    let import_main_css_in_css = arg(&request, 6)?;
    let source_map = if arg(&request, 8)? {
        core::SourceMapMode::Generate
    } else {
        core::SourceMapMode::Skip
    };
    with_resolver(
        env,
        core::ResolverState::new(&filename, &code),
        |resolver, check| {
            core::code_extract(
                (&filename, &code),
                option,
                core::ExtractionMode {
                    source_map,
                    resolver,
                    resolver_check: Some(check),
                    import_main_css_in_css,
                },
            )
            .map(|output| NativeOutput(Some(output)))
            .map_err(|error| binding_error(env, error))
        },
    )
}
/// Turn a resolver call into what core reads, without keeping JavaScript values.
fn host_answer(answer: Result<Option<Either<String, Resolved>>>) -> core::HostAnswer {
    match answer {
        Ok(Some(Either::B(module))) => core::HostAnswer::Module {
            path: module.path,
            code: module.code,
        },
        Ok(Some(Either::A(cause))) => core::HostAnswer::Failed(cause),
        Ok(None) => core::HostAnswer::Unresolved,
        Err(error) => core::HostAnswer::Transport(error.reason),
    }
}
/// Extract many sources on worker threads as one by one in order would.
///
/// This thread alone calls the resolver. Each result is an output without CSS
/// or the error extracting its source failed with.
#[napi]
pub fn extract_batch<'env>(
    env: Env,
    request: Array<'env>,
    callback: AccessCallback<'env>,
    schema_token: Unknown<'env>,
    access_token: Unknown<'env>,
) -> Result<Vec<Either<NativeOutput, String>>> {
    let access = Access {
        env,
        callback,
        schema_token,
        failure_token: access_token,
    };
    let value = arg(&request, 0)?;
    let rows: Vec<Vec<String>> = decode(value, &access, 0)?;
    let sources = rows
        .into_iter()
        .map(|row| {
            let [filename, code, css_dir]: [String; 3] = row
                .try_into()
                .map_err(|_: Vec<String>| schema_error(value, &access, 0))?;
            Ok(core::BatchSource {
                filename,
                code,
                css_dir,
            })
        })
        .collect::<Result<Vec<_>>>()?;
    let threads: Option<f64> = arg(&request, 7)?;
    let options = core::BatchOptions {
        option: ExtractOption {
            package: arg(&request, 1)?,
            single_css: arg(&request, 2)?,
            import_main_css: arg(&request, 3)?,
            import_aliases: aliases(decode(arg(&request, 5)?, &access, 5)?),
            ..ExtractOption::default()
        },
        import_main_css_in_css: arg(&request, 4)?,
        source_map: if arg(&request, 6)? {
            core::SourceMapMode::Generate
        } else {
            core::SourceMapMode::Skip
        },
        threads: core::batch_threads(threads),
    };
    let ask = state(&env)?.0.live().map(|current| {
        Rc::new(move |specifier: &str, importer: &str| {
            host_answer(current.borrow_back(&env).and_then(|callback| {
                callback.call((specifier.to_string(), importer.to_string()).into())
            }))
        }) as core::Ask
    });
    let outputs = core::extract_batch(&sources, &options, ask.as_ref()).outputs;
    Ok(outputs.into_iter().map(either_output).collect())
}

fn either_output(
    output: std::result::Result<core::Output, String>,
) -> Either<NativeOutput, String> {
    match output {
        Ok(output) => Either::A(NativeOutput(Some(output))),
        Err(error) => Either::B(error),
    }
}

/// Prepare the entire reservation packet before any core allocation or scratch state.
#[napi]
pub fn reserve<'env>(
    env: Env,
    request: Array<'env>,
    callback: AccessCallback<'env>,
    schema_token: Unknown<'env>,
    access_token: Unknown<'env>,
) -> Result<Vec<String>> {
    let access = Access {
        env,
        callback,
        schema_token,
        failure_token: access_token,
    };
    let value = arg(&request, 0)?;
    let rows: Vec<Vec<String>> = decode(value, &access, 0)?;
    let inputs = rows
        .into_iter()
        .map(|row| {
            let [filename, code, css_dir]: [String; 3] = row
                .try_into()
                .map_err(|_: Vec<String>| schema_error(value, &access, 0))?;
            Ok(core::ReservationInput {
                filename,
                code,
                css_dir,
            })
        })
        .collect::<Result<Vec<_>>>()?;
    let option = ExtractOption {
        package: arg(&request, 1)?,
        single_css: arg(&request, 2)?,
        import_main_css: arg(&request, 3)?,
        import_aliases: aliases(decode(arg(&request, 5)?, &access, 5)?),
        ..ExtractOption::default()
    };
    let mut diagnostics = core::ResolverState::default();
    for input in &inputs {
        diagnostics.add_source(&input.filename, &input.code);
    }
    with_resolver(env, diagnostics, |resolver, _check| {
        Ok(core::reserve_class_slots_selecting(
            &inputs, option, resolver,
        ))
    })
}
/// Compile a source for React Native on a platform: its code and source map, no CSS.
#[napi]
pub fn extract_native(
    env: Env,
    filename: String,
    code: String,
    package: String,
    platform: String,
    runtime: bool,
    reanimated: bool,
) -> Result<NativeOutput> {
    core::code_extract_native(
        (&filename, &code),
        &package,
        &platform,
        (runtime, reanimated),
    )
    .map(|output| NativeOutput(Some(output)))
    .map_err(|error| binding_error(env, error))
}
