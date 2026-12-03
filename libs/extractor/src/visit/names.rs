use oxc_ast::ast::{BindingIdentifier, IdentifierReference};
use oxc_ast_visit::Visit;
use rustc_hash::{FxHashMap, FxHashSet};

/// The prefixes of every name [`Names::fresh`] gives
const FRESH_PREFIXES: [&str; 2] = ["__devup", "DevupAs"];

/// Whether `name` could be a name [`Names::fresh`] gives, so the only kind of
/// name it must keep clear of
fn may_collide(name: &str) -> bool {
    FRESH_PREFIXES.iter().any(|prefix| name.starts_with(prefix))
}

/// The names bound or referenced in a program that could collide with a fresh name
struct Collisions<'s>(&'s mut FxHashSet<String>);

impl<'a> Visit<'a> for Collisions<'_> {
    fn visit_binding_identifier(&mut self, it: &BindingIdentifier<'a>) {
        if may_collide(&it.name) {
            self.0.insert(it.name.to_string());
        }
    }

    fn visit_identifier_reference(&mut self, it: &IdentifierReference<'a>) {
        if may_collide(&it.name) {
            self.0.insert(it.name.to_string());
        }
    }
}

/// The names the visit gives what it evaluates once, with the code each stands for.
#[derive(Default)]
pub(super) struct Names {
    taken: FxHashSet<String>,
    next: FxHashMap<&'static str, usize>,
    stand_for: Vec<(String, String)>,
}

impl Names {
    /// Keep clear of the names `program` writes or binds that a fresh name could be
    pub(super) fn reserve_program(&mut self, program: &oxc_ast::ast::Program<'_>) {
        // A token starting with a prefix holds it, so text without one has none
        if FRESH_PREFIXES
            .iter()
            .any(|prefix| program.source_text.contains(prefix))
        {
            self.taken.extend(
                program
                    .source_text
                    .split(|ch: char| !ch.is_alphanumeric() && ch != '_' && ch != '$')
                    .filter(|token| may_collide(token))
                    .map(str::to_string),
            );
        }
        Collisions(&mut self.taken).visit_program(program);
    }

    /// Keep clear of the names `scoping` binds or leaves unresolved that a fresh name could be
    pub(super) fn reserve(&mut self, scoping: &oxc_semantic::Scoping) {
        self.taken.extend(
            scoping
                .symbol_names()
                .filter(|name| may_collide(name))
                .map(str::to_string),
        );
        self.taken.extend(
            scoping
                .root_unresolved_references()
                .keys()
                .map(oxc_ast::ast::Ident::as_str)
                .filter(|name| may_collide(name))
                .map(str::to_string),
        );
    }

    pub(super) fn fresh(&mut self, prefix: &'static str) -> String {
        debug_assert!(
            may_collide(prefix),
            "fresh names must start with a reserved prefix"
        );
        loop {
            let next = self.next.entry(prefix).or_default();
            let name = format!("{prefix}{next}");
            *next += 1;
            if self.taken.insert(name.clone()) {
                return name;
            }
        }
    }

    pub(super) fn stands_for(&mut self, name: &str, code: String) {
        self.stand_for.push((name.to_string(), code));
    }

    pub(super) fn restore(&self, message: &str) -> String {
        self.stand_for
            .iter()
            .rev()
            .fold(message.to_string(), |message, (name, code)| {
                let boundary = |ch: char| !ch.is_alphanumeric() && ch != '_' && ch != '$';
                let mut restored = String::new();
                for chunk in message.split_inclusive(boundary) {
                    let token = chunk.trim_end_matches(boundary);
                    restored.push_str(if token == name { code } else { token });
                    restored.push_str(&chunk[token.len()..]);
                }
                restored
            })
    }
}

#[cfg(test)]
mod tests {
    use super::Names;
    use oxc_allocator::Allocator;
    use oxc_parser::Parser;
    use oxc_semantic::SemanticBuilder;
    use oxc_span::SourceType;

    #[test]
    fn fresh_names_skip_the_bindings_references_and_text_that_could_collide() {
        let allocator = Allocator::default();
        let source =
            "const __devupValue0 = 1; DevupAs0; const other = __devupValue2; '__devupSpread0'";
        let program = Parser::new(&allocator, source, SourceType::mjs())
            .parse()
            .program;
        let mut names = Names::default();
        names.reserve_program(&program);
        assert_eq!(names.fresh("__devupValue"), "__devupValue1");
        assert_eq!(names.fresh("__devupValue"), "__devupValue3");
        assert_eq!(names.fresh("DevupAs"), "DevupAs1");
        assert_eq!(names.fresh("__devupSpread"), "__devupSpread1");
    }

    #[test]
    fn fresh_names_start_from_zero_where_nothing_could_collide() {
        let allocator = Allocator::default();
        let source = "const value = other; function devupAs() {}";
        let program = Parser::new(&allocator, source, SourceType::mjs())
            .parse()
            .program;
        let mut names = Names::default();
        names.reserve_program(&program);
        let scoping = SemanticBuilder::new()
            .build(&program)
            .semantic
            .into_scoping();
        names.reserve(&scoping);
        assert_eq!(names.fresh("__devupValue"), "__devupValue0");
        assert_eq!(names.fresh("DevupAs"), "DevupAs0");
    }

    #[test]
    fn fresh_names_skip_what_the_scoping_binds_or_leaves_unresolved() {
        let allocator = Allocator::default();
        let source = "let __devupBranch0, kept; __devupBranch1; unresolved;";
        let program = Parser::new(&allocator, source, SourceType::mjs())
            .parse()
            .program;
        let scoping = SemanticBuilder::new()
            .build(&program)
            .semantic
            .into_scoping();
        let mut names = Names::default();
        names.reserve(&scoping);
        assert_eq!(names.fresh("__devupBranch"), "__devupBranch2");
    }
}
