//! The imports constant inlining leaves unread: once every read of a constant
//! imported from a project module is written as its value, the binding is
//! dropped; an import left binding nothing goes too where its module
//! evaluates nothing, and otherwise stays as a bare import, so the module is
//! still evaluated where it was

use oxc_ast::ast::{
    IdentifierReference, ImportDeclarationSpecifier, JSXIdentifier, Program, Statement,
};
use oxc_ast_visit::Visit;
use oxc_span::GetSpan;
use rustc_hash::FxHashSet;

/// Every name the code may read: each name in a reference or an element
/// name, which the build may write as text like `UI.Box`
#[derive(Default)]
struct Reads<'a>(FxHashSet<&'a str>);

impl<'a> Reads<'a> {
    fn names(&mut self, text: &'a str) {
        self.0.extend(
            text.split(|c: char| !(c.is_alphanumeric() || c == '_' || c == '$'))
                .filter(|name| !name.is_empty()),
        );
    }
}

impl<'a> Visit<'a> for Reads<'a> {
    fn visit_identifier_reference(&mut self, it: &IdentifierReference<'a>) {
        self.names(it.name.as_str());
    }

    fn visit_jsx_identifier(&mut self, it: &JSXIdentifier<'a>) {
        self.names(it.name.as_str());
    }
}

/// Whether `specifier` binds a value
fn binds_value(specifier: &ImportDeclarationSpecifier<'_>) -> bool {
    !matches!(specifier, ImportDeclarationSpecifier::ImportSpecifier(named) if named.import_kind.is_type())
}

/// Drops from the imports of `program` the bindings of `inlined`, the names
/// whose constants the build inlined, that nothing reads any more: where only
/// type bindings would remain, or the code calls `eval`, the imports stay as
/// they are. An import of `pure`, the sources whose modules evaluate
/// nothing, goes once it binds nothing
pub(crate) fn drop_unread(
    program: &mut Program<'_>,
    inlined: &FxHashSet<String>,
    pure: &FxHashSet<String>,
) {
    if inlined.is_empty() {
        return;
    }
    let mut reads = Reads::default();
    reads.visit_program(program);
    // Code given to eval may read any binding.
    if reads.0.contains("eval") {
        return;
    }
    let unread: FxHashSet<String> = inlined
        .iter()
        .filter(|name| !reads.0.contains(name.as_str()))
        .cloned()
        .collect();
    if unread.is_empty() {
        return;
    }
    let dropped = |specifier: &ImportDeclarationSpecifier<'_>| {
        binds_value(specifier) && unread.contains(specifier.local().name.as_str())
    };
    let mut emptied = FxHashSet::default();
    for statement in &mut program.body {
        if let Statement::ImportDeclaration(import) = statement
            && !import.import_kind.is_type()
            && drop_from(&mut import.specifiers, dropped)
            && import
                .source
                .value
                .as_str()
                .is_some_and(|source| pure.contains(source))
        {
            emptied.insert(import.span);
        }
    }
    program
        .body
        .retain(|statement| !emptied.contains(&statement.span()));
}

/// Drops the `dropped` bindings from `specifiers` unless only type bindings
/// would remain, telling whether none remains
fn drop_from<'a>(
    specifiers: &mut Option<oxc_allocator::Vec<'a, ImportDeclarationSpecifier<'a>>>,
    dropped: impl Fn(&ImportDeclarationSpecifier<'a>) -> bool,
) -> bool {
    let Some(list) = specifiers else {
        return false;
    };
    if !list.iter().any(&dropped) {
        return false;
    }
    let only_types = list
        .iter()
        .filter(|specifier| !dropped(specifier))
        .all(|specifier| !binds_value(specifier));
    if only_types && !list.iter().all(&dropped) {
        return false;
    }
    list.retain(|specifier| !dropped(specifier));
    let emptied = list.is_empty();
    if emptied {
        *specifiers = None;
    }
    emptied
}

#[cfg(test)]
mod tests {
    use oxc_allocator::Allocator;
    use oxc_codegen::Codegen;
    use oxc_parser::Parser;
    use oxc_span::SourceType;
    use rstest::rstest;
    use rustc_hash::FxHashSet;

    use super::drop_unread;

    #[rstest]
    #[case::all_unread(
        "import { a, b } from './t';\nexport const x = 1;",
        "a,b",
        "import \"./t\";\nexport const x = 1;\n"
    )]
    #[case::one_read(
        "import { a, b } from './t';\nexport const x = b;",
        "a,b",
        "import { b } from \"./t\";\nexport const x = b;\n"
    )]
    #[case::default_and_namespace(
        "import d, * as n from './t';\nexport const x = 1;",
        "d,n",
        "import \"./t\";\nexport const x = 1;\n"
    )]
    #[case::not_inlined(
        "import { a, c } from './t';\nexport const x = 1;",
        "a",
        "import { c } from \"./t\";\nexport const x = 1;\n"
    )]
    #[case::untouched_import(
        "import { c } from './u';
import { a } from './t';
export const x = c;",
        "a",
        "import { c } from \"./u\";
import \"./t\";
export const x = c;
"
    )]
    #[case::nothing_inlined(
        "import { a } from './t';\nexport const x = 1;",
        "",
        "import { a } from \"./t\";\nexport const x = 1;\n"
    )]
    #[case::all_read(
        "import { a } from './t';\nexport const x = a;",
        "a",
        "import { a } from \"./t\";\nexport const x = a;\n"
    )]
    #[case::only_types_would_remain(
        "import { a, type T } from './t';\nexport let x: T;",
        "a",
        "import { a, type T } from \"./t\";\nexport let x: T;\n"
    )]
    #[case::type_import(
        "import type { a } from './t';\nexport const x = 1;",
        "a",
        "import type { a } from \"./t\";\nexport const x = 1;\n"
    )]
    #[case::type_kept_beside_value(
        "import { a, b, type T } from './t';\nexport const x: T = b;",
        "a",
        "import { b, type T } from \"./t\";\nexport const x: T = b;\n"
    )]
    #[case::pure_module(
        "import './pure';
import { a } from './pure';
import { b, c } from './pure';
import { d } from './t';
export const x = c;",
        "a,b,d",
        "import \"./pure\";
import { c } from \"./pure\";
import \"./t\";
export const x = c;
"
    )]
    #[case::bare_import(
        "import './t';\nexport const x = 1;",
        "a",
        "import \"./t\";\nexport const x = 1;\n"
    )]
    #[case::element_text(
        "import * as UI from './t';\nexport const x = <UI.Box />;",
        "UI",
        "import * as UI from \"./t\";\nexport const x = <UI.Box />;\n"
    )]
    #[case::eval(
        "import { a } from './t';\nexport const x = eval('a');",
        "a",
        "import { a } from \"./t\";\nexport const x = eval(\"a\");\n"
    )]
    #[case::attributes(
        "import data from './t.json' with { type: 'json' };\nexport const x = 1;",
        "data",
        "import \"./t.json\" with { type: \"json\" };\nexport const x = 1;\n"
    )]
    fn unread_bindings_are_dropped(
        #[case] source: &str,
        #[case] inlined: &str,
        #[case] expected: &str,
    ) {
        let pure = FxHashSet::from_iter(["./pure".to_string()]);
        // Given a module and the imported names whose constants the build inlined.
        let allocator = Allocator::default();
        let mut program = Parser::new(&allocator, source, SourceType::tsx())
            .parse()
            .program;
        let inlined: FxHashSet<String> = inlined
            .split(',')
            .filter(|name| !name.is_empty())
            .map(str::to_string)
            .collect();
        // When the bindings nothing reads are dropped.
        drop_unread(&mut program, &inlined, &pure);
        // Then only those go, and an import binding nothing stays bare.
        assert_eq!(Codegen::new().build(&program).code, expected);
    }
}
