/// JSX extraction outcomes used for final admission.
#[derive(Default)]
pub(crate) struct Outcome {
    /// Whether the visit compiled the `css` prop of an element.
    pub(crate) compiled_css_prop: bool,
}

#[cfg(test)]
#[path = "jsx_emission_tests.rs"]
mod tests;
