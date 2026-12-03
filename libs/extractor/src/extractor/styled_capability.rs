use oxc_ast::{
    ast::{Expression, Program},
    builder::AstBuilder,
};

use super::styled_css_slot::StyledCssSlot;

#[cfg(test)]
#[path = "styled_capability_tests.rs"]
mod tests;

/// Independently reserved complete replacements consumed by the defining renderer.
#[derive(Clone)]
pub(crate) struct StyledCapability {
    pub classes: StyledCssSlot,
    pub forwarded: StyledCssSlot,
}

impl StyledCapability {
    pub(crate) fn reserve(program: &Program<'_>) -> Self {
        let names = StyledCssSlot::reserved(program);
        Self {
            classes: StyledCssSlot::free(&names, "__devupCss"),
            forwarded: StyledCssSlot::free(&names, "__devupForwarded"),
        }
    }

    pub(crate) fn omit(&self, names: &mut Vec<String>) {
        names.extend([
            self.classes.name().to_string(),
            self.forwarded.name().to_string(),
        ]);
    }

    pub(crate) fn forwarded<'a>(
        &self,
        ast: &AstBuilder<'a>,
        ordinary: &Expression<'a>,
    ) -> Expression<'a> {
        self.forwarded.classes(ast, Some(ordinary))
    }
}
