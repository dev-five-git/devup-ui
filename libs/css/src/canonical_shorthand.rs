use crate::color::without_vendor;

/// Properties taking up to four values, one per side or corner
const FOUR_VALUES: phf::Set<&str> = phf::phf_set! {
    "margin", "padding", "inset", "scroll-margin", "scroll-padding",
    "border-width", "border-style", "border-color", "border-radius",
    "border-image-width", "border-image-outset",
};
/// Properties taking up to two values, where one stands for both
const TWO_VALUES: phf::Set<&str> = phf::phf_set! {
    "margin-block", "margin-inline", "padding-block", "padding-inline",
    "inset-block", "inset-inline",
    "scroll-margin-block", "scroll-margin-inline",
    "scroll-padding-block", "scroll-padding-inline",
    "border-block-width", "border-block-style", "border-block-color",
    "border-inline-width", "border-inline-style", "border-inline-color",
    "border-top-left-radius", "border-top-right-radius",
    "border-bottom-left-radius", "border-bottom-right-radius",
    "border-start-start-radius", "border-start-end-radius",
    "border-end-start-radius", "border-end-end-radius",
    "border-spacing", "border-image-repeat",
    "gap", "grid-gap", "overflow", "overscroll-behavior",
    "place-content", "place-items", "place-self",
    "background-repeat", "mask-repeat", "scale",
};
/// Properties taking a position, where a missing second value is `center`
const POSITIONS: [&str; 5] = [
    "background-position",
    "mask-position",
    "object-position",
    "perspective-origin",
    "transform-origin",
];

/// The keyword `value` of `property` in the form its other values take
pub(crate) fn optimize_keyword(property: &str, value: &str) -> Option<&'static str> {
    match property {
        "font-weight" if value.eq_ignore_ascii_case("bold") => Some("700"),
        "font-weight" if value.eq_ignore_ascii_case("normal") => Some("400"),
        "flex" if value.eq_ignore_ascii_case("initial") => Some("0 1 auto"),
        _ => None,
    }
}

/// Rewrite `value`, whose tokens are optimized already, in the one form of the values
/// of `property` meaning the same
pub(crate) fn optimize_shorthand(property: &str, value: &mut String) {
    let property = without_vendor(property);
    let end = value
        .strip_suffix("!important")
        .map_or(value.len(), str::len);
    let whole = &value[..end];
    if let Some(keyword) = optimize_keyword(property, whole) {
        value.replace_range(..end, keyword);
        return;
    }
    if property == "border-radius"
        && !holds_variable(whole)
        && let Some(slash) = split_radii(whole)
    {
        let horizontal = collapse(&whole[..slash], 4);
        let vertical = collapse(&whole[slash + 1..], 4);
        if whole[..horizontal] == whole[slash + 1..slash + 1 + vertical] {
            value.replace_range(horizontal..end, "");
        } else {
            value.replace_range(slash + 1 + vertical..end, "");
            value.replace_range(horizontal..slash, "");
        }
        return;
    }
    // Every other form is the start of a longer one
    let kept = match property {
        "flex" => match whole {
            "1 1 auto" => {
                value.replace_range(..end, "auto");
                return;
            }
            "0 0 auto" => {
                value.replace_range(..end, "none");
                return;
            }
            _ => whole
                .strip_suffix(" 1 0%")
                .filter(|grow| grow.bytes().all(|b| b.is_ascii_digit() || b == b'.'))
                .map_or(end, str::len),
        },
        _ if !whole.contains(' ') || holds_variable(whole) => end,
        "translate" => whole
            .strip_suffix(" 0")
            .filter(|x| value_ends(x).1 == 1)
            .map_or(end, str::len),
        _ if FOUR_VALUES.contains(property) => collapse(whole, 4),
        _ if TWO_VALUES.contains(property) && whole != "baseline baseline" => collapse(whole, 2),
        _ if POSITIONS.contains(&property) && whole == "center center" => "center".len(),
        _ => end,
    };
    if kept < end {
        value.replace_range(kept..end, "");
    }
}

/// A variable may hold more than one value
fn holds_variable(value: &str) -> bool {
    value.contains("var(") || value.contains("env(")
}

/// The `/` between the horizontal and the vertical radii
fn split_radii(value: &str) -> Option<usize> {
    let mut depth = 0;
    value.bytes().position(|byte| {
        match byte {
            b'(' => depth += 1,
            b')' => depth -= 1,
            _ => {}
        }
        byte == b'/' && depth == 0
    })
}

/// The length of `value` without the values a side takes from the opposite one
fn collapse(value: &str, max: usize) -> usize {
    let (ends, count) = value_ends(value);
    if count > max {
        return value.len();
    }
    let nth = |index: usize| {
        let start = if index == 0 { 0 } else { ends[index - 1] + 1 };
        &value[start..ends[index]]
    };
    let mut kept = count;
    if kept == 4 && nth(3) == nth(1) {
        kept = 3;
    }
    if kept == 3 && nth(2) == nth(0) {
        kept = 2;
    }
    if kept == 2 && nth(1) == nth(0) {
        kept = 1;
    }
    ends[kept - 1]
}

/// Where the first four values separated by spaces outside parentheses end, and how
/// many values there are
fn value_ends(value: &str) -> ([usize; 4], usize) {
    let mut ends = [value.len(); 4];
    let mut count = 0;
    let mut depth = 0;
    for (index, byte) in value.bytes().enumerate() {
        match byte {
            b'(' => depth += 1,
            b')' => depth -= 1,
            b' ' if depth == 0 => {
                if let Some(end) = ends.get_mut(count) {
                    *end = index;
                }
                count += 1;
            }
            _ => {}
        }
    }
    (ends, count + 1)
}
