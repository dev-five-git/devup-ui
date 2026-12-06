use std::cell::OnceCell;
use std::collections::{BTreeSet, HashMap};

use extractor::ResolvedModule;
use extractor::module_reference::{ModuleReferenceLocation, original_module_references};

#[derive(Clone, PartialEq, Eq, PartialOrd, Ord)]
struct OriginSite {
    filename: String,
    location: ModuleReferenceLocation,
}

#[derive(Clone)]
struct OriginSites {
    first: OriginSite,
    rest: Vec<OriginSite>,
}

struct ModuleSource {
    code: String,
    ingress: Option<OriginSites>,
    /// Where the code references each module, found on the first request
    references: OnceCell<HashMap<String, Vec<ModuleReferenceLocation>>>,
}

impl ModuleSource {
    fn new(code: &str, ingress: Option<OriginSites>) -> Self {
        Self {
            code: code.to_string(),
            ingress,
            references: OnceCell::new(),
        }
    }
}

/// A callback request with at least one original reference site.
pub struct ResolverRequest {
    specifier: String,
    importer: String,
    origins: OriginSites,
}

impl ResolverRequest {
    pub fn specifier(&self) -> &str {
        &self.specifier
    }

    pub fn importer(&self) -> &str {
        &self.importer
    }
}

#[derive(PartialEq, Eq, PartialOrd, Ord)]
struct ResolverFailure {
    site: OriginSite,
    specifier: String,
    importer: String,
    cause: String,
}

/// Resolver diagnostics and original module sources owned by one extraction.
#[derive(Default)]
pub struct ResolverState {
    sources: HashMap<String, ModuleSource>,
    failures: BTreeSet<ResolverFailure>,
    /// The path each specifier resolved to from each importer, or nothing when
    /// it did not resolve: the extraction asks again for every name it reads
    /// through an import, and the host answers once
    resolved: HashMap<String, HashMap<String, Option<String>>>,
}

impl ResolverState {
    pub fn new(filename: &str, source: &str) -> Self {
        Self {
            sources: HashMap::from([(filename.to_string(), ModuleSource::new(source, None))]),
            ..Self::default()
        }
    }

    pub fn cache(&mut self, module: &ResolvedModule, request: &ResolverRequest) {
        self.sources.insert(
            module.path.clone(),
            ModuleSource::new(&module.code, Some(request.origins.clone())),
        );
        self.remember(request, Some(&module.path));
    }

    /// What the host answered `request` with before, when it did: the module
    /// is loaded again from that request, as a new answer would load it
    pub fn reuse(&mut self, request: &ResolverRequest) -> Option<Option<ResolvedModule>> {
        let path = self
            .resolved
            .get(&request.importer)?
            .get(&request.specifier)?
            .clone();
        Some(path.and_then(|path| self.reload(path, request)))
    }

    fn reload(&mut self, path: String, request: &ResolverRequest) -> Option<ResolvedModule> {
        let source = self.sources.get_mut(&path)?;
        source.ingress = Some(request.origins.clone());
        Some(ResolvedModule {
            code: source.code.clone(),
            path,
        })
    }

    /// Remember that the host resolved `request` to no module
    pub fn unresolved(&mut self, request: &ResolverRequest) -> Option<ResolvedModule> {
        self.remember(request, None);
        None
    }

    fn remember(&mut self, request: &ResolverRequest, path: Option<&str>) {
        self.resolved
            .entry(request.importer.clone())
            .or_default()
            .insert(request.specifier.clone(), path.map(str::to_string));
    }

    pub fn add_source(&mut self, filename: &str, code: &str) {
        self.sources
            .insert(filename.to_string(), ModuleSource::new(code, None));
    }

    /// Bind original references before calling JS; recursive exploratory reads
    /// without a semantic reference retain the real import that loaded the module.
    pub fn request(&self, specifier: &str, importer: &str) -> Option<ResolverRequest> {
        let source = self.sources.get(importer)?;
        let mut sites = source
            .references
            .get_or_init(|| original_module_references(importer, &source.code))
            .get(specifier)
            .into_iter()
            .flatten()
            .map(|&location| OriginSite {
                filename: importer.to_string(),
                location,
            });
        let origins = match sites.next() {
            Some(first) => OriginSites {
                first,
                rest: sites.collect(),
            },
            None => source.ingress.clone()?,
        };
        Some(ResolverRequest {
            specifier: specifier.to_string(),
            importer: importer.to_string(),
            origins,
        })
    }

    pub fn record(&mut self, request: &ResolverRequest, cause: &str) {
        for site in std::iter::once(&request.origins.first).chain(&request.origins.rest) {
            self.failures.insert(ResolverFailure {
                site: site.clone(),
                specifier: request.specifier.clone(),
                importer: request.importer.clone(),
                cause: cause.to_string(),
            });
        }
        self.remember(request, None);
    }

    pub fn check(&self) -> Result<(), String> {
        if self.failures.is_empty() {
            Ok(())
        } else {
            Err(self.failures.iter().map(|failure| {
                let OriginSite { filename, location } = &failure.site;
                format!(
                    "{filename}:{}:{}: module resolver failed for `{}` from `{}`: {}\nFix: repair the module resolver; return {{path:string,code:string}} with a non-empty path, or null/undefined for an unresolved module.",
                    location.line, location.column, failure.specifier, failure.importer, failure.cause,
                )
            }).collect::<Vec<_>>().join("\n"))
        }
    }
}

/// Accept a resolver result only when it names a module, the rule every host enforces.
pub fn resolved_module(path: String, code: String) -> Result<ResolvedModule, String> {
    check_resolved_path(&path)?;
    Ok(ResolvedModule { path, code })
}

/// Reject a resolver result whose `path` names no module.
pub fn check_resolved_path(path: &str) -> Result<(), String> {
    if path.is_empty() {
        return Err(
            "malformed module resolver result: `path` must be a non-empty string".to_string(),
        );
    }
    Ok(())
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;

    #[test]
    fn resolved_module_rejects_an_empty_path() {
        assert_eq!(
            resolved_module(String::new(), "code".to_string())
                .err()
                .as_deref(),
            Some("malformed module resolver result: `path` must be a non-empty string")
        );
        let module = resolved_module("a.ts".to_string(), "code".to_string());
        assert_eq!(
            module.map(|module| (module.path, module.code)),
            Ok(("a.ts".to_string(), "code".to_string()))
        );
    }

    #[test]
    fn reservation_root_storage_cardinality() {
        // Given: retain main's private assertions; finite public probes miss ghost sources.
        let mut state = ResolverState::default();
        assert_eq!(state.sources.len(), 0);
        // When
        state.add_source("first.ts", "import './shared';");
        state.add_source("second.ts", "\nimport './shared';");
        // Then
        assert_eq!(state.sources.len(), 2);
    }

    #[test]
    fn a_request_answered_before_is_answered_again_without_the_host() {
        // Given: an entry that imports a barrel, and the barrel one module
        let mut state = ResolverState::new("entry.tsx", "import { a, b } from './barrel';");
        let request = state.request("./barrel", "entry.tsx").unwrap();
        assert!(state.reuse(&request).is_none());
        let barrel = ResolvedModule {
            path: "barrel.ts".to_string(),
            code: "export { a, b } from './color';".to_string(),
        };
        state.cache(&barrel, &request);
        let inner = state.request("./color", "barrel.ts").unwrap();
        assert!(state.reuse(&inner).is_none());
        state.unresolved(&inner);
        // When
        let again = state.reuse(&request).unwrap().unwrap();
        // Then: the same module, loaded again from the same import
        assert_eq!((again.path, again.code), (barrel.path, barrel.code));
        assert_eq!(
            state.sources["barrel.ts"]
                .ingress
                .as_ref()
                .unwrap()
                .first
                .filename,
            "entry.tsx"
        );
        assert!(state.reuse(&inner).unwrap().is_none());
        assert!(
            state
                .reuse(&state.request("./other", "barrel.ts").unwrap())
                .is_none()
        );
    }

    #[test]
    fn a_failed_request_is_not_asked_again() {
        // Given
        let mut state = ResolverState::new("entry.tsx", "import './color';");
        let request = state.request("./color", "entry.tsx").unwrap();
        // When
        state.record(&request, "broken resolver");
        // Then
        assert!(state.reuse(&request).unwrap().is_none());
        assert_eq!(state.failures.len(), 1);
    }

    #[test]
    fn a_remembered_module_no_longer_loaded_is_nothing() {
        // Given: a path remembered without its source
        let mut state = ResolverState::new("entry.tsx", "import './color';");
        let request = state.request("./color", "entry.tsx").unwrap();
        state.remember(&request, Some("color.ts"));
        // When / Then
        assert!(state.reuse(&request).unwrap().is_none());
    }
}
