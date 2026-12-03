//! Whether code could print a text, without printing it.

use oxc_ast::ast::{
    BindingIdentifier, Directive, Expression, IdentifierName, IdentifierReference, JSXIdentifier,
    JSXText, LabelIdentifier, PrivateIdentifier, RegExpLiteral, StringLiteral,
    TSIndexSignatureName, TemplateElement,
};
use oxc_ast_visit::{Visit, walk};

/// Whether the code of `expression` holds `text`, made of letters, digits, `_`
/// and `$`: such a text is printed only inside a name, a string, a template, a
/// regular expression or a JSX text, which this reads instead of printing them.
/// Keywords and numbers print none of the texts it is asked for.
pub(crate) fn mentions(expression: &Expression<'_>, text: &str) -> bool {
    let mut mentions = Mentions { text, found: false };
    mentions.visit_expression(expression);
    mentions.found
}

struct Mentions<'t> {
    text: &'t str,
    found: bool,
}

impl Mentions<'_> {
    fn read(&mut self, value: &str) {
        self.found |= value.contains(self.text);
    }

    /// The text as written, which a node the build made has none of
    fn read_raw(&mut self, raw: Option<&str>) {
        self.read(raw.unwrap_or_default());
    }

    /// A string holding a lone surrogate is printed escaped: read as found
    fn read_js(&mut self, value: Option<&str>) {
        self.found |= value.is_none_or(|value| value.contains(self.text));
    }
}

impl<'a> Visit<'a> for Mentions<'_> {
    fn visit_expression(&mut self, it: &Expression<'a>) {
        if !self.found {
            walk::walk_expression(self, it);
        }
    }

    fn visit_identifier_name(&mut self, it: &IdentifierName<'a>) {
        self.read(&it.name);
    }

    fn visit_identifier_reference(&mut self, it: &IdentifierReference<'a>) {
        self.read(&it.name);
    }

    fn visit_binding_identifier(&mut self, it: &BindingIdentifier<'a>) {
        self.read(&it.name);
    }

    fn visit_label_identifier(&mut self, it: &LabelIdentifier<'a>) {
        self.read(&it.name);
    }

    fn visit_private_identifier(&mut self, it: &PrivateIdentifier<'a>) {
        self.read(&it.name);
    }

    fn visit_jsx_identifier(&mut self, it: &JSXIdentifier<'a>) {
        self.read(&it.name);
    }

    fn visit_ts_index_signature_name(&mut self, it: &TSIndexSignatureName<'a>) {
        self.read(&it.name);
        walk::walk_ts_index_signature_name(self, it);
    }

    fn visit_directive(&mut self, it: &Directive<'a>) {
        self.read(&it.directive);
        walk::walk_directive(self, it);
    }

    fn visit_string_literal(&mut self, it: &StringLiteral<'a>) {
        self.read_js(it.value.as_str());
        self.read_raw(it.raw.as_deref());
    }

    fn visit_template_element(&mut self, it: &TemplateElement<'a>) {
        self.read(&it.value.raw);
    }

    fn visit_jsx_text(&mut self, it: &JSXText<'a>) {
        self.read(&it.value);
        self.read_raw(it.raw.as_deref());
    }

    fn visit_reg_exp_literal(&mut self, it: &RegExpLiteral<'a>) {
        self.read(&it.regex.pattern.text);
        self.read_raw(it.raw.as_deref());
    }
}

#[cfg(test)]
#[path = "mentions_tests.rs"]
mod tests;
