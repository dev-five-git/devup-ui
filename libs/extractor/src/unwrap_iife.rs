//! A function the build writes only to pass values in, called where a
//! statement evaluates first, gives what declaring those values right before
//! the statement gives: they are evaluated first either way, in the same order.
//! What the build declares and nothing reads, or declares only to name what
//! already has a name, goes too, and a string a template literal holds as a
//! value is written as its text.

use oxc_allocator::{CloneIn, GetAllocator, TakeIn, Vec};
use oxc_ast::{
    ast::{
        Argument, ArrowFunctionBody, ArrowFunctionExpression, AssignmentTargetPropertyIdentifier,
        BindingIdentifier, BindingPattern, CallExpression, CatchClause, ExportSpecifier,
        Expression, FormalParameters, Function, FunctionBody, IdentifierReference,
        ImportDeclarationSpecifier, JSXElementName, ObjectProperty, Program,
        SimpleAssignmentTarget, Statement, TaggedTemplateExpression, TemplateLiteral,
        VariableDeclaration, VariableDeclarationKind, VariableDeclarator,
    },
    builder::AstBuilder,
};
use oxc_ast_visit::{Visit, VisitMut, walk, walk_mut};
use oxc_span::SPAN;
use oxc_syntax::scope::ScopeFlags;
use rustc_hash::{FxHashMap, FxHashSet};

/// Unwrap the generated functions of `program` that only pass values in
pub(crate) fn unwrap<'a>(ast: &AstBuilder<'a>, program: &mut Program<'a>) {
    let mut scan = Scan::default();
    scan.visit_program(program);
    // Code given to direct eval could read a name declared here.
    if !scan.eval {
        let imports = if scan.generated {
            sole_imports(program)
        } else {
            FxHashSet::default()
        };
        Unwrap {
            ast,
            parameters: std::vec::Vec::new(),
            imports,
        }
        .visit_program(program);
    }
}

/// Whether a program calls direct eval, and whether it holds a generated
/// arrow or `const`: only those can declare what [`tidy`] removes, so the
/// imports it reads are needed only then
#[derive(Default)]
struct Scan {
    eval: bool,
    generated: bool,
}

impl<'a> Visit<'a> for Scan {
    fn visit_call_expression(&mut self, it: &CallExpression<'a>) {
        self.eval |= matches!(it.callee.get_inner_expression(), Expression::Identifier(id) if id.name == "eval");
        walk::walk_call_expression(self, it);
    }

    fn visit_arrow_function_expression(&mut self, it: &ArrowFunctionExpression<'a>) {
        self.generated |= it.span == SPAN;
        walk::walk_arrow_function_expression(self, it);
    }

    fn visit_variable_declaration(&mut self, it: &VariableDeclaration<'a>) {
        self.generated |= it.span == SPAN && it.kind == VariableDeclarationKind::Const;
        walk::walk_variable_declaration(self, it);
    }
}

/// How often each name is bound or read
#[derive(Default)]
struct Names<'a>(FxHashMap<&'a str, usize>);

impl<'a> Visit<'a> for Names<'a> {
    fn visit_binding_identifier(&mut self, it: &BindingIdentifier<'a>) {
        *self.0.entry(it.name.as_str()).or_default() += 1;
    }
    fn visit_identifier_reference(&mut self, it: &IdentifierReference<'a>) {
        *self.0.entry(it.name.as_str()).or_default() += 1;
    }
}

fn names_of<'a>(parameters: &FormalParameters<'a>) -> FxHashSet<&'a str> {
    let mut names = Names::default();
    names.visit_formal_parameters(parameters);
    names.0.into_keys().collect()
}

struct Unwrap<'s, 'a> {
    ast: &'s AstBuilder<'a>,
    /// The names a function body cannot declare again: its parameters
    parameters: std::vec::Vec<FxHashSet<&'a str>>,
    /// The names the module imports and binds nowhere else
    imports: FxHashSet<&'a str>,
}

impl<'a> VisitMut<'a> for Unwrap<'_, 'a> {
    fn visit_template_literal(&mut self, it: &mut TemplateLiteral<'a>) {
        walk_mut::walk_template_literal(self, it);
        inline_strings(self.ast, it);
    }

    fn visit_tagged_template_expression(&mut self, it: &mut TaggedTemplateExpression<'a>) {
        // A tag reads the parts of its template as written.
        self.visit_expression(&mut it.tag);
        for expression in &mut it.quasi.expressions {
            self.visit_expression(expression);
        }
    }

    fn visit_program(&mut self, it: &mut Program<'a>) {
        walk_mut::walk_program(self, it);
        statements(self.ast, &mut it.body, &FxHashSet::default(), &self.imports);
    }

    fn visit_function(&mut self, it: &mut Function<'a>, flags: ScopeFlags) {
        self.parameters.push(names_of(&it.params));
        walk_mut::walk_function(self, it, flags);
        self.parameters.pop();
    }

    fn visit_arrow_function_expression(&mut self, it: &mut ArrowFunctionExpression<'a>) {
        self.parameters.push(names_of(&it.params));
        walk_mut::walk_arrow_function_expression(self, it);
        let parameters = self.parameters.pop().unwrap_or_default();
        if let Some(value) = it.body.as_expression_mut()
            && candidate(value, false).is_some()
        {
            let value = value.take_in(self.ast);
            let mut body = Vec::from_array_in(
                [Statement::new_return_statement(SPAN, Some(value), self.ast)],
                self.ast,
            );
            statements(self.ast, &mut body, &parameters, &self.imports);
            it.body =
                ArrowFunctionBody::new_function_body(SPAN, Vec::new_in(self.ast), body, self.ast);
        }
        // A generated function left only returning a value is written as it.
        if it.span == SPAN
            && let ArrowFunctionBody::FunctionBody(body) = &mut it.body
            && body.directives.is_empty()
            && let [Statement::ReturnStatement(returned)] = body.statements.as_mut_slice()
            && let Some(value) = returned.argument.take()
        {
            it.body = ArrowFunctionBody::from(value);
        }
    }

    fn visit_function_body(&mut self, it: &mut FunctionBody<'a>) {
        walk_mut::walk_function_body(self, it);
        let none = FxHashSet::default();
        let parameters = self.parameters.last().unwrap_or(&none);
        statements(self.ast, &mut it.statements, parameters, &self.imports);
    }

    fn visit_block_statement(&mut self, it: &mut oxc_ast::ast::BlockStatement<'a>) {
        walk_mut::walk_block_statement(self, it);
        statements(self.ast, &mut it.body, &FxHashSet::default(), &self.imports);
    }

    fn visit_catch_clause(&mut self, it: &mut CatchClause<'a>) {
        let mut names = Names::default();
        if let Some(parameter) = &it.param {
            names.visit_catch_parameter(parameter);
        }
        walk_mut::walk_block_statement(self, &mut it.body);
        statements(
            self.ast,
            &mut it.body.body,
            &names.0.into_keys().collect(),
            &self.imports,
        );
    }

    fn visit_static_block(&mut self, it: &mut oxc_ast::ast::StaticBlock<'a>) {
        walk_mut::walk_static_block(self, it);
        statements(self.ast, &mut it.body, &FxHashSet::default(), &self.imports);
    }
}

/// Write each string `template` holds as a value as part of its text
fn inline_strings<'a>(ast: &AstBuilder<'a>, template: &mut TemplateLiteral<'a>) {
    let mut index = 0;
    while index < template.expressions.len() {
        let Expression::StringLiteral(text) = parenthesized(&template.expressions[index]) else {
            index += 1;
            continue;
        };
        let (Some(before), Some(after)) = (
            template.quasis[index].value.cooked,
            template.quasis[index + 1].value.cooked,
        ) else {
            index += 1;
            continue;
        };
        let (Some(text), Some(before), Some(after)) =
            (text.value.as_str(), before.as_str(), after.as_str())
        else {
            index += 1;
            continue;
        };
        let raw = format!(
            "{}{}{}",
            template.quasis[index].value.raw.as_str(),
            raw_text(text),
            template.quasis[index + 1].value.raw.as_str()
        );
        let cooked = format!("{before}{text}{after}");
        template.quasis[index].value.raw = ast.allocator().alloc_str(&raw).into();
        template.quasis[index].value.cooked = Some(ast.allocator().alloc_str(&cooked).into());
        template.quasis[index].tail = template.quasis[index + 1].tail;
        template.quasis.remove(index + 1);
        template.expressions.remove(index);
    }
}

/// `text` as the raw text of a template, which reads back as it
fn raw_text(text: &str) -> String {
    let mut raw = String::with_capacity(text.len());
    let mut chars = text.chars().peekable();
    while let Some(char) = chars.next() {
        match char {
            '\\' | '`' => {
                raw.push('\\');
                raw.push(char);
            }
            '$' if chars.peek() == Some(&'{') => raw.push_str("\\$"),
            // A carriage return written raw reads back as a line feed.
            '\r' => raw.push_str("\\r"),
            char => raw.push(char),
        }
    }
    raw
}

fn parenthesized<'s, 'a>(mut value: &'s Expression<'a>) -> &'s Expression<'a> {
    while let Expression::ParenthesizedExpression(inner) = value {
        value = &inner.expression;
    }
    value
}

fn parenthesized_mut<'s, 'a>(mut value: &'s mut Expression<'a>) -> &'s mut Expression<'a> {
    while let Expression::ParenthesizedExpression(inner) = value {
        value = &mut inner.expression;
    }
    value
}

/// The value a statement evaluates first and whole, and whether it is a
/// statement of its own
fn head<'s, 'a>(statement: &'s mut Statement<'a>) -> Option<(&'s mut Expression<'a>, bool)> {
    match statement {
        Statement::ExpressionStatement(statement) => Some((&mut statement.expression, true)),
        Statement::ReturnStatement(statement) => {
            statement.argument.as_mut().map(|value| (value, false))
        }
        Statement::VariableDeclaration(declaration) if declaration.declarations.len() == 1 => {
            declaration.declarations[0]
                .init
                .as_mut()
                .map(|value| (value, false))
        }
        _ => None,
    }
}

/// The names a generated call declares once unwrapped, when it can be
fn candidate<'a>(value: &mut Expression<'a>, alone: bool) -> Option<std::vec::Vec<&'a str>> {
    let call = generated_call(value)?;
    if call.optional || call.arguments.iter().any(Argument::is_spread) {
        return None;
    }
    let count = call.arguments.len();
    let arrow = called_arrow(&mut call.callee)?;
    if arrow.span != SPAN
        || arrow.r#async
        || arrow.params.rest.is_some()
        || arrow.params.items.len() != count
    {
        return None;
    }
    let mut names = std::vec::Vec::new();
    for parameter in &arrow.params.items {
        let BindingPattern::BindingIdentifier(id) = &parameter.pattern else {
            return None;
        };
        if parameter.initializer.is_some() {
            return None;
        }
        names.push(id.name.as_str());
    }
    let returned = match &mut arrow.body {
        ArrowFunctionBody::FunctionBody(body) => {
            if !body.directives.is_empty() {
                return None;
            }
            let (last, declarations) = body.statements.split_last_mut()?;
            let returned = return_value(last)?.as_ref()?;
            for statement in &*declarations {
                let Statement::VariableDeclaration(declaration) = statement else {
                    return None;
                };
                if declaration.kind != VariableDeclarationKind::Const {
                    return None;
                }
                for declarator in &declaration.declarations {
                    let BindingPattern::BindingIdentifier(id) = &declarator.id else {
                        return None;
                    };
                    names.push(id.name.as_str());
                }
            }
            returned
        }
        body => body.as_expression()?,
    };
    // A string alone in a statement could read as a directive.
    if alone && matches!(parenthesized(returned), Expression::StringLiteral(_)) {
        return None;
    }
    Some(names)
}

fn statements<'a>(
    ast: &AstBuilder<'a>,
    statements: &mut Vec<'a, Statement<'a>>,
    parameters: &FxHashSet<&'a str>,
    imports: &FxHashSet<&'a str>,
) {
    let mut index = 0;
    while index < statements.len() {
        let Some((names, inside)) = head(&mut statements[index]).and_then(|(value, alone)| {
            let names = candidate(value, alone)?;
            let mut inside = Names::default();
            if let Expression::CallExpression(call) = parenthesized(value) {
                inside.visit_expression(&call.callee);
            }
            Some((names, inside))
        }) else {
            index += 1;
            continue;
        };
        let mut everywhere = Names::default();
        for statement in statements.iter() {
            everywhere.visit_statement(statement);
        }
        // Each name declared must be read nowhere else here, nor be a parameter.
        let free = names
            .iter()
            .all(|name| !parameters.contains(name) && everywhere.0.get(name) == inside.0.get(name));
        let declaration = matches!(&statements[index], Statement::VariableDeclaration(_));
        let Some(inserted) = head(&mut statements[index])
            .filter(|_| free)
            .and_then(|(value, _)| unwrap_call(ast, value, declaration))
        else {
            index += 1;
            continue;
        };
        let count = inserted.len();
        for (offset, statement) in inserted.into_iter().enumerate() {
            statements.insert(index + offset, statement);
        }
        // What the call gave may be another call to unwrap.
        index += count;
    }
    while tidy(statements, parameters, imports) {}
}

/// Replace the generated call `value` by what it returns, giving the
/// statements that declare what it read before
fn unwrap_call<'a>(
    ast: &AstBuilder<'a>,
    value: &mut Expression<'a>,
    declaration: bool,
) -> Option<Vec<'a, Statement<'a>>> {
    let call = generated_call(value)?;
    let arguments = call.arguments.take_in(ast);
    let arrow = called_arrow(&mut call.callee)?;
    let mut declarators = Vec::new_in(ast);
    for (parameter, argument) in arrow.params.items.iter().zip(arguments) {
        declarators.push(VariableDeclarator::new(
            SPAN,
            parameter.pattern.clone_in(ast.allocator()),
            None,
            Some(unbound(ast, argument.into_expression())),
            false,
            ast,
        ));
    }
    let (mut body, returned) = match arrow.body.take_in(ast) {
        ArrowFunctionBody::FunctionBody(mut body) => {
            let returned = body.statements.last_mut().and_then(return_value)?.take()?;
            body.statements.pop();
            (body.statements.take_in(ast), returned)
        }
        body => (Vec::new_in(ast), body.into_expression()),
    };
    *value = if declaration {
        unbound(ast, returned)
    } else {
        returned
    };
    let mut statements = Vec::new_in(ast);
    if !declarators.is_empty() {
        statements.push(Statement::new_variable_declaration(
            SPAN,
            VariableDeclarationKind::Const,
            declarators,
            false,
            ast,
        ));
    }
    statements.append(&mut body);
    Some(statements)
}

/// The call `value` makes
fn generated_call<'s, 'a>(value: &'s mut Expression<'a>) -> Option<&'s mut CallExpression<'a>> {
    match parenthesized_mut(value) {
        Expression::CallExpression(call) => Some(call),
        _ => None,
    }
}

/// The arrow `callee` is
fn called_arrow<'s, 'a>(
    callee: &'s mut Expression<'a>,
) -> Option<&'s mut ArrowFunctionExpression<'a>> {
    match parenthesized_mut(callee) {
        Expression::ArrowFunctionExpression(arrow) => Some(arrow),
        _ => None,
    }
}

/// What the return `statement` returns
fn return_value<'s, 'a>(
    statement: &'s mut Statement<'a>,
) -> Option<&'s mut Option<Expression<'a>>> {
    match statement {
        Statement::ReturnStatement(returned) => Some(&mut returned.argument),
        _ => None,
    }
}

/// `value`, without taking the name of the binding it initializes
fn unbound<'a>(ast: &AstBuilder<'a>, value: Expression<'a>) -> Expression<'a> {
    if matches!(
        parenthesized(&value),
        Expression::ArrowFunctionExpression(_)
            | Expression::FunctionExpression(_)
            | Expression::ClassExpression(_)
    ) {
        crate::utils::unbound_value(ast, value)
    } else {
        value
    }
}

/// How often each name is bound
#[derive(Default)]
struct Bindings<'a>(FxHashMap<&'a str, usize>);

impl<'a> Visit<'a> for Bindings<'a> {
    fn visit_binding_identifier(&mut self, it: &BindingIdentifier<'a>) {
        *self.0.entry(it.name.as_str()).or_default() += 1;
    }
}

/// The imported names `program` binds nowhere else, which every read of them
/// anywhere reads
fn sole_imports<'a>(program: &Program<'a>) -> FxHashSet<&'a str> {
    let imported = imported_names(program);
    if imported.is_empty() {
        return imported;
    }
    let mut bindings = Bindings::default();
    bindings.visit_program(program);
    imported
        .into_iter()
        .filter(|name| bindings.0.get(name) == Some(&1))
        .collect()
}

/// The value names `program` imports
fn imported_names<'a>(program: &Program<'a>) -> FxHashSet<&'a str> {
    program
        .body
        .iter()
        .filter_map(|statement| match statement {
            Statement::ImportDeclaration(import) if !import.import_kind.is_type() => {
                import.specifiers.as_ref()
            }
            _ => None,
        })
        .flatten()
        .filter(|specifier| {
            !matches!(specifier, ImportDeclarationSpecifier::ImportSpecifier(specifier) if specifier.import_kind.is_type())
        })
        .map(|specifier| specifier.local().name.as_str())
        .collect()
}

/// The names written, exported by name or naming an element, which a read
/// renamed could not keep meaning the same
#[derive(Default)]
struct Uses<'a> {
    written: FxHashSet<&'a str>,
    exported: FxHashSet<&'a str>,
    elements: FxHashSet<&'a str>,
}

impl<'a> Visit<'a> for Uses<'a> {
    fn visit_simple_assignment_target(&mut self, it: &SimpleAssignmentTarget<'a>) {
        if let SimpleAssignmentTarget::AssignmentTargetIdentifier(id) = it {
            self.written.insert(id.name.as_str());
        }
        walk::walk_simple_assignment_target(self, it);
    }

    fn visit_assignment_target_property_identifier(
        &mut self,
        it: &AssignmentTargetPropertyIdentifier<'a>,
    ) {
        self.written.insert(it.binding.name.as_str());
        walk::walk_assignment_target_property_identifier(self, it);
    }

    fn visit_export_specifier(&mut self, it: &ExportSpecifier<'a>) {
        self.exported.insert(it.local.name().as_str());
        walk::walk_export_specifier(self, it);
    }

    fn visit_jsx_element_name(&mut self, it: &JSXElementName<'a>) {
        if let JSXElementName::IdentifierReference(id) = it {
            self.elements.insert(id.name.as_str());
        }
        walk::walk_jsx_element_name(self, it);
    }
}

/// Read `to` wherever `from` is read
struct Rename<'n, 'a> {
    from: &'n str,
    to: IdentifierReference<'a>,
}

impl<'a> VisitMut<'a> for Rename<'_, 'a> {
    fn visit_identifier_reference(&mut self, it: &mut IdentifierReference<'a>) {
        if it.name == self.from {
            it.name = self.to.name;
        }
    }

    fn visit_object_property(&mut self, it: &mut ObjectProperty<'a>) {
        // A shorthand property keeps its key once its value reads another name.
        if it.shorthand && matches!(&it.value, Expression::Identifier(id) if id.name == self.from) {
            it.shorthand = false;
        }
        walk_mut::walk_object_property(self, it);
    }
}

/// The name and value of `statement` when it is a generated `const name = value;`
fn generated_const<'s, 'a>(statement: &'s Statement<'a>) -> Option<(&'s str, &'s Expression<'a>)> {
    let Statement::VariableDeclaration(declaration) = statement else {
        return None;
    };
    let [declarator] = declaration.declarations.as_slice() else {
        return None;
    };
    let BindingPattern::BindingIdentifier(id) = &declarator.id else {
        return None;
    };
    if declaration.span != SPAN
        || declaration.kind != VariableDeclarationKind::Const
        || !id.name.starts_with("__devup")
    {
        return None;
    }
    declarator
        .init
        .as_ref()
        .map(|value| (id.name.as_str(), value))
}

/// Remove one generated declaration of `statements` that nothing reads, or
/// that only names a parameter or import nothing writes, reading that
/// instead; whether one was
fn tidy<'a>(
    statements: &mut Vec<'a, Statement<'a>>,
    parameters: &FxHashSet<&'a str>,
    imports: &FxHashSet<&'a str>,
) -> bool {
    // Only a generated declaration can go: without one, nothing here changes.
    if !statements
        .iter()
        .any(|statement| generated_const(statement).is_some())
    {
        return false;
    }
    let mut everywhere = Names::default();
    let mut bindings = Bindings::default();
    let mut uses = Uses::default();
    for statement in statements.iter() {
        everywhere.visit_statement(statement);
        bindings.visit_statement(statement);
        uses.visit_statement(statement);
    }
    let named = |name: &str| parameters.contains(name) || imports.contains(name);
    for index in 0..statements.len() {
        let Some((name, value)) = generated_const(&statements[index]) else {
            continue;
        };
        if bindings.0.get(name) != Some(&1) || uses.exported.contains(name) {
            continue;
        }
        let value = parenthesized(value);
        // A value made only to be named is not needed when nothing reads it.
        if everywhere.0.get(name) == Some(&1)
            && match value {
                Expression::ArrayExpression(array) => array.elements.is_empty(),
                Expression::ObjectExpression(object) => object.properties.is_empty(),
                Expression::Identifier(id) => named(&id.name),
                Expression::ArrowFunctionExpression(_) | Expression::FunctionExpression(_) => true,
                value => value.is_literal(),
            }
        {
            statements.remove(index);
            return true;
        }
        let Expression::Identifier(target) = value else {
            continue;
        };
        let mut before = Names::default();
        for statement in &statements[..index] {
            before.visit_statement(statement);
        }
        // The name read instead must mean what it did everywhere it is read.
        if !named(&target.name)
            || bindings.0.contains_key(target.name.as_str())
            || uses.written.contains(target.name.as_str())
            || everywhere.0.contains_key("arguments")
            || before.0.contains_key(name)
            || (uses.elements.contains(name)
                && target.name.starts_with(|c: char| c.is_ascii_lowercase()))
        {
            continue;
        }
        let (from, to) = (name.to_string(), (**target).clone());
        statements.remove(index);
        let mut rename = Rename { from: &from, to };
        for statement in statements.iter_mut() {
            rename.visit_statement(statement);
        }
        return true;
    }
    false
}

#[cfg(test)]
#[path = "unwrap_iife_tests.rs"]
mod tests;
