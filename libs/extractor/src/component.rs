use crate::extract_style::{
    extract_static_style::ExtractStaticStyle, extract_style_value::ExtractStyleValue,
};

/// devup-ui export variable kind
#[derive(Debug, PartialEq, Eq, Clone)]
pub enum ExportVariableKind {
    Box,
    Text,
    Button,
    Input,
    Flex,
    VStack,
    Center,
    Image,
    Grid,
}

impl ExportVariableKind {
    pub const ALL: [Self; 9] = [
        Self::Box,
        Self::Text,
        Self::Button,
        Self::Input,
        Self::Flex,
        Self::VStack,
        Self::Center,
        Self::Image,
        Self::Grid,
    ];

    /// The name the package exports the component by
    pub const fn name(&self) -> &'static str {
        match self {
            Self::Box => "Box",
            Self::Text => "Text",
            Self::Button => "Button",
            Self::Input => "Input",
            Self::Flex => "Flex",
            Self::VStack => "VStack",
            Self::Center => "Center",
            Self::Image => "Image",
            Self::Grid => "Grid",
        }
    }

    /// The component the package exports as `name`
    pub fn from_name(name: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|kind| kind.name() == name)
    }

    /// Convert the kind to a tag
    pub const fn to_tag(&self) -> &'static str {
        match self {
            ExportVariableKind::Center
            | ExportVariableKind::VStack
            | ExportVariableKind::Grid
            | ExportVariableKind::Flex
            | ExportVariableKind::Box => "div",
            ExportVariableKind::Text => "span",
            ExportVariableKind::Image => "img",
            ExportVariableKind::Button => "button",
            ExportVariableKind::Input => "input",
        }
    }

    pub fn extract(&self) -> Vec<ExtractStyleValue> {
        match self {
            ExportVariableKind::Input
            | ExportVariableKind::Button
            | ExportVariableKind::Text
            | ExportVariableKind::Image
            | ExportVariableKind::Box => vec![],
            ExportVariableKind::Flex => {
                vec![ExtractStyleValue::Static(ExtractStaticStyle::new_basic(
                    "display", "flex", 0, None,
                ))]
            }
            ExportVariableKind::VStack => {
                vec![
                    ExtractStyleValue::Static(ExtractStaticStyle::new_basic(
                        "display", "flex", 0, None,
                    )),
                    ExtractStyleValue::Static(ExtractStaticStyle::new_basic(
                        "flex-direction",
                        "column",
                        0,
                        None,
                    )),
                ]
            }
            ExportVariableKind::Center => {
                vec![
                    ExtractStyleValue::Static(ExtractStaticStyle::new_basic(
                        "display", "flex", 0, None,
                    )),
                    ExtractStyleValue::Static(ExtractStaticStyle::new_basic(
                        "justify-content",
                        "center",
                        0,
                        None,
                    )),
                    ExtractStyleValue::Static(ExtractStaticStyle::new_basic(
                        "align-items",
                        "center",
                        0,
                        None,
                    )),
                ]
            }
            ExportVariableKind::Grid => {
                vec![ExtractStyleValue::Static(ExtractStaticStyle::new_basic(
                    "display", "grid", 0, None,
                ))]
            }
        }
    }
}

impl std::str::FromStr for ExportVariableKind {
    type Err = ();

    fn from_str(name: &str) -> Result<Self, Self::Err> {
        Self::from_name(name).ok_or(())
    }
}

impl TryFrom<String> for ExportVariableKind {
    type Error = ();

    fn try_from(value: String) -> Result<Self, Self::Error> {
        value.parse()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_kind_from_export_variable() {
        assert_eq!(
            ExportVariableKind::try_from("Box".to_string()),
            Ok(ExportVariableKind::Box)
        );
        assert_eq!(
            ExportVariableKind::try_from("Text".to_string()),
            Ok(ExportVariableKind::Text)
        );
        assert_eq!(
            ExportVariableKind::try_from("Image".to_string()),
            Ok(ExportVariableKind::Image)
        );
        assert_eq!(
            ExportVariableKind::try_from("Button".to_string()),
            Ok(ExportVariableKind::Button)
        );
        assert_eq!(
            ExportVariableKind::try_from("Input".to_string()),
            Ok(ExportVariableKind::Input)
        );
        assert_eq!(
            ExportVariableKind::try_from("Flex".to_string()),
            Ok(ExportVariableKind::Flex)
        );
        assert_eq!(
            ExportVariableKind::try_from("VStack".to_string()),
            Ok(ExportVariableKind::VStack)
        );
        assert_eq!(
            ExportVariableKind::try_from("Center".to_string()),
            Ok(ExportVariableKind::Center)
        );
        assert_eq!(
            ExportVariableKind::try_from("Grid".to_string()),
            Ok(ExportVariableKind::Grid)
        );
        assert!(ExportVariableKind::try_from("css".to_string()).is_err());
        assert!(ExportVariableKind::try_from("foo".to_string()).is_err());
    }

    #[test]
    fn test_to_tag() {
        assert_eq!(ExportVariableKind::Box.to_tag(), "div");
        assert_eq!(ExportVariableKind::Text.to_tag(), "span");
        assert_eq!(ExportVariableKind::Image.to_tag(), "img");
        assert_eq!(ExportVariableKind::Button.to_tag(), "button");
        assert_eq!(ExportVariableKind::Input.to_tag(), "input");
        assert_eq!(ExportVariableKind::Flex.to_tag(), "div");
        assert_eq!(ExportVariableKind::VStack.to_tag(), "div");
        assert_eq!(ExportVariableKind::Center.to_tag(), "div");
        assert_eq!(ExportVariableKind::Grid.to_tag(), "div");
    }

    #[test]
    fn test_extract_style_from_kind() {
        assert_eq!(ExportVariableKind::Box.extract(), vec![]);
        assert_eq!(ExportVariableKind::Text.extract(), vec![]);
        assert_eq!(ExportVariableKind::Image.extract(), vec![]);
        assert_eq!(ExportVariableKind::Button.extract(), vec![]);
        assert_eq!(ExportVariableKind::Input.extract(), vec![]);
        assert_eq!(
            ExportVariableKind::Flex.extract(),
            vec![ExtractStyleValue::Static(ExtractStaticStyle::new_basic(
                "display", "flex", 0, None,
            ))]
        );
        assert_eq!(
            ExportVariableKind::VStack.extract(),
            vec![
                ExtractStyleValue::Static(ExtractStaticStyle::new_basic(
                    "display", "flex", 0, None,
                )),
                ExtractStyleValue::Static(ExtractStaticStyle::new_basic(
                    "flex-direction",
                    "column",
                    0,
                    None,
                ))
            ]
        );
        assert_eq!(
            ExportVariableKind::Center.extract(),
            vec![
                ExtractStyleValue::Static(ExtractStaticStyle::new_basic(
                    "display", "flex", 0, None,
                )),
                ExtractStyleValue::Static(ExtractStaticStyle::new_basic(
                    "justify-content",
                    "center",
                    0,
                    None,
                )),
                ExtractStyleValue::Static(ExtractStaticStyle::new_basic(
                    "align-items",
                    "center",
                    0,
                    None,
                ))
            ]
        );
        assert_eq!(
            ExportVariableKind::Grid.extract(),
            vec![ExtractStyleValue::Static(ExtractStaticStyle::new_basic(
                "display", "grid", 0, None,
            ))]
        );
    }
}
