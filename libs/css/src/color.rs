use phf::phf_map;

/// The CSS color keywords and their shortest forms
static NAMED_COLORS: phf::Map<&str, &str> = phf_map! {
    "aliceblue" => "#F0F8FF",
    "antiquewhite" => "#FAEBD7",
    "aqua" => "aqua",
    "aquamarine" => "#7FFFD4",
    "azure" => "azure",
    "beige" => "beige",
    "bisque" => "bisque",
    "black" => "#000",
    "blanchedalmond" => "#FFEBCD",
    "blue" => "blue",
    "blueviolet" => "#8A2BE2",
    "brown" => "brown",
    "burlywood" => "#DEB887",
    "cadetblue" => "#5F9EA0",
    "chartreuse" => "#7FFF00",
    "chocolate" => "#D2691E",
    "coral" => "coral",
    "cornflowerblue" => "#6495ED",
    "cornsilk" => "#FFF8DC",
    "crimson" => "crimson",
    "cyan" => "aqua",
    "darkblue" => "#00008B",
    "darkcyan" => "#008B8B",
    "darkgoldenrod" => "#B8860B",
    "darkgray" => "#A9A9A9",
    "darkgreen" => "#006400",
    "darkgrey" => "#A9A9A9",
    "darkkhaki" => "#BDB76B",
    "darkmagenta" => "#8B008B",
    "darkolivegreen" => "#556B2F",
    "darkorange" => "#FF8C00",
    "darkorchid" => "#9932CC",
    "darkred" => "darkred",
    "darksalmon" => "#E9967A",
    "darkseagreen" => "#8FBC8F",
    "darkslateblue" => "#483D8B",
    "darkslategray" => "#2F4F4F",
    "darkslategrey" => "#2F4F4F",
    "darkturquoise" => "#00CED1",
    "darkviolet" => "#9400D3",
    "deeppink" => "#FF1493",
    "deepskyblue" => "#00BFFF",
    "dimgray" => "dimgray",
    "dimgrey" => "dimgray",
    "dodgerblue" => "#1E90FF",
    "firebrick" => "#B22222",
    "floralwhite" => "#FFFAF0",
    "forestgreen" => "#228B22",
    "fuchsia" => "#F0F",
    "gainsboro" => "#DCDCDC",
    "ghostwhite" => "#F8F8FF",
    "gold" => "gold",
    "goldenrod" => "#DAA520",
    "gray" => "gray",
    "green" => "green",
    "greenyellow" => "#ADFF2F",
    "grey" => "gray",
    "honeydew" => "#F0FFF0",
    "hotpink" => "hotpink",
    "indianred" => "#CD5C5C",
    "indigo" => "indigo",
    "ivory" => "ivory",
    "khaki" => "khaki",
    "lavender" => "#E6E6FA",
    "lavenderblush" => "#FFF0F5",
    "lawngreen" => "#7CFC00",
    "lemonchiffon" => "#FFFACD",
    "lightblue" => "#ADD8E6",
    "lightcoral" => "#F08080",
    "lightcyan" => "#E0FFFF",
    "lightgoldenrodyellow" => "#FAFAD2",
    "lightgray" => "#D3D3D3",
    "lightgreen" => "#90EE90",
    "lightgrey" => "#D3D3D3",
    "lightpink" => "#FFB6C1",
    "lightsalmon" => "#FFA07A",
    "lightseagreen" => "#20B2AA",
    "lightskyblue" => "#87CEFA",
    "lightslategray" => "#789",
    "lightslategrey" => "#789",
    "lightsteelblue" => "#B0C4DE",
    "lightyellow" => "#FFFFE0",
    "lime" => "lime",
    "limegreen" => "#32CD32",
    "linen" => "linen",
    "magenta" => "#F0F",
    "maroon" => "maroon",
    "mediumaquamarine" => "#66CDAA",
    "mediumblue" => "#0000CD",
    "mediumorchid" => "#BA55D3",
    "mediumpurple" => "#9370DB",
    "mediumseagreen" => "#3CB371",
    "mediumslateblue" => "#7B68EE",
    "mediumspringgreen" => "#00FA9A",
    "mediumturquoise" => "#48D1CC",
    "mediumvioletred" => "#C71585",
    "midnightblue" => "#191970",
    "mintcream" => "#F5FFFA",
    "mistyrose" => "#FFE4E1",
    "moccasin" => "#FFE4B5",
    "navajowhite" => "#FFDEAD",
    "navy" => "navy",
    "oldlace" => "oldlace",
    "olive" => "olive",
    "olivedrab" => "#6B8E23",
    "orange" => "orange",
    "orangered" => "#FF4500",
    "orchid" => "orchid",
    "palegoldenrod" => "#EEE8AA",
    "palegreen" => "#98FB98",
    "paleturquoise" => "#AFEEEE",
    "palevioletred" => "#DB7093",
    "papayawhip" => "#FFEFD5",
    "peachpuff" => "#FFDAB9",
    "peru" => "peru",
    "pink" => "pink",
    "plum" => "plum",
    "powderblue" => "#B0E0E6",
    "purple" => "purple",
    "rebeccapurple" => "#639",
    "red" => "red",
    "rosybrown" => "#BC8F8F",
    "royalblue" => "#4169E1",
    "saddlebrown" => "#8B4513",
    "salmon" => "salmon",
    "sandybrown" => "#F4A460",
    "seagreen" => "#2E8B57",
    "seashell" => "#FFF5EE",
    "sienna" => "sienna",
    "silver" => "silver",
    "skyblue" => "skyblue",
    "slateblue" => "#6A5ACD",
    "slategray" => "#708090",
    "slategrey" => "#708090",
    "snow" => "snow",
    "springgreen" => "#00FF7F",
    "steelblue" => "#4682B4",
    "tan" => "tan",
    "teal" => "teal",
    "thistle" => "thistle",
    "tomato" => "tomato",
    "turquoise" => "#40E0D0",
    "violet" => "violet",
    "wheat" => "wheat",
    "white" => "#FFF",
    "whitesmoke" => "#F5F5F5",
    "yellow" => "#FF0",
    "yellowgreen" => "#9ACD32",
    "transparent" => "#0000",
    "currentcolor" => "currentColor",
};

/// The names no longer than the hex form of their color
static SHORT_NAMES: phf::Map<u32, &str> = phf_map! {
    0x0000_0080_u32 => "navy",
    0x0000_00FF_u32 => "blue",
    0x0000_8000_u32 => "green",
    0x0000_8080_u32 => "teal",
    0x0000_FF00_u32 => "lime",
    0x0000_FFFF_u32 => "aqua",
    0x004B_0082_u32 => "indigo",
    0x0069_6969_u32 => "dimgray",
    0x0080_0000_u32 => "maroon",
    0x0080_0080_u32 => "purple",
    0x0080_8000_u32 => "olive",
    0x0080_8080_u32 => "gray",
    0x0087_CEEB_u32 => "skyblue",
    0x008B_0000_u32 => "darkred",
    0x00A0_522D_u32 => "sienna",
    0x00A5_2A2A_u32 => "brown",
    0x00C0_C0C0_u32 => "silver",
    0x00CD_853F_u32 => "peru",
    0x00D2_B48C_u32 => "tan",
    0x00D8_BFD8_u32 => "thistle",
    0x00DA_70D6_u32 => "orchid",
    0x00DC_143C_u32 => "crimson",
    0x00DD_A0DD_u32 => "plum",
    0x00EE_82EE_u32 => "violet",
    0x00F0_E68C_u32 => "khaki",
    0x00F0_FFFF_u32 => "azure",
    0x00F5_DEB3_u32 => "wheat",
    0x00F5_F5DC_u32 => "beige",
    0x00FA_8072_u32 => "salmon",
    0x00FA_F0E6_u32 => "linen",
    0x00FD_F5E6_u32 => "oldlace",
    0x00FF_0000_u32 => "red",
    0x00FF_6347_u32 => "tomato",
    0x00FF_69B4_u32 => "hotpink",
    0x00FF_7F50_u32 => "coral",
    0x00FF_A500_u32 => "orange",
    0x00FF_C0CB_u32 => "pink",
    0x00FF_D700_u32 => "gold",
    0x00FF_E4C4_u32 => "bisque",
    0x00FF_FAFA_u32 => "snow",
    0x00FF_FFF0_u32 => "ivory",
};

/// Whether values of `property` take colors, so a bare `red` in one is a color
pub(crate) fn takes_color(property: &str) -> bool {
    if property.starts_with("--") {
        return false;
    }
    let property = without_vendor(property);
    let (first, rest) = property.split_once('-').unwrap_or((property, ""));
    match first {
        "background" | "border" | "outline" | "fill" | "stroke" | "filter" | "mask" | "color" => {
            true
        }
        "box" => rest == "shadow",
        "backdrop" => rest == "filter",
        "text" => ["shadow", "decoration", "emphasis", "stroke", "fill-color"]
            .iter()
            .any(|kind| rest.starts_with(kind)),
        "column" => rest.starts_with("rule"),
        _ => rest.contains("color"),
    }
}

/// `property` without its vendor prefix
pub(crate) fn without_vendor(property: &str) -> &str {
    if !property.starts_with('-') {
        return property;
    }
    ["-webkit-", "-moz-", "-ms-"]
        .iter()
        .find_map(|vendor| property.strip_prefix(vendor))
        .unwrap_or(property)
}

/// The shortest form of the color keyword `name`, when it is one
pub(crate) fn optimize_color_name(name: &str) -> Option<&'static str> {
    // The longest name is `lightgoldenrodyellow`
    let mut lower = [0; 20];
    let lower = lower.get_mut(..name.len())?;
    lower.copy_from_slice(name.as_bytes());
    lower.make_ascii_lowercase();
    NAMED_COLORS.get(std::str::from_utf8(lower).ok()?).copied()
}

/// The RGBA channels of the hex color with these digits
pub(crate) fn parse_hex(digits: &str) -> Option<[u8; 4]> {
    let mut nibbles = [15; 8];
    let count = digits.len();
    if !matches!(count, 3 | 4 | 6 | 8) {
        return None;
    }
    for (nibble, digit) in nibbles.iter_mut().zip(digits.chars()) {
        *nibble = digit.to_digit(16)? as u8;
    }
    Some(if count < 6 {
        [nibbles[0], nibbles[1], nibbles[2], nibbles[3]].map(|nibble| nibble * 17)
    } else {
        [0, 2, 4, 6].map(|index| nibbles[index] * 16 + nibbles[index + 1])
    })
}

/// Push the shortest form of a color: a name only where `named`, as anywhere else a
/// name would not be a color
pub(crate) fn push_color(out: &mut String, rgba: [u8; 4], named: bool) {
    let [red, green, blue, alpha] = rgba;
    if named
        && alpha == 255
        && let Some(name) = SHORT_NAMES.get(&u32::from_be_bytes([0, red, green, blue]))
    {
        out.push_str(name);
        return;
    }
    let channels = if alpha == 255 { &rgba[..3] } else { &rgba[..] };
    let digit = |nibble: u8| char::from(b"0123456789ABCDEF"[usize::from(nibble)]);
    let doubled = channels.iter().all(|channel| channel % 17 == 0);
    out.push('#');
    for channel in channels {
        out.push(digit(channel >> 4));
        if !doubled {
            out.push(digit(channel & 15));
        }
    }
}

/// The color `name(arguments)` in sRGB, when every component is a plain number
pub(crate) fn parse_color_function(name: &str, arguments: &str) -> Option<[u8; 4]> {
    let comma = arguments.contains(',');
    let (components, slash_alpha) = match arguments.split_once('/') {
        Some((components, alpha)) if !comma => (components, Some(alpha)),
        _ => (arguments, None),
    };
    let mut components = components
        .split(|c: char| {
            if comma {
                c == ','
            } else {
                c.is_ascii_whitespace()
            }
        })
        .filter(|component| comma || !component.is_empty());
    let (first, second, third) = (components.next()?, components.next()?, components.next()?);
    let alpha = if comma {
        components.next()
    } else {
        slash_alpha
    };
    if components.next().is_some() {
        return None;
    }
    let alpha = match alpha.map(component) {
        None => 1.0,
        Some(Some((alpha, ""))) => alpha,
        Some(Some((alpha, "%"))) => alpha / 100.0,
        Some(_) => return None,
    };
    let [red, green, blue] = if name.starts_with("rgb") {
        [channel(first)?, channel(second)?, channel(third)?]
    } else {
        hsl_to_rgb(hue(first)?, percentage(second)?, percentage(third)?)
    };
    Some([red, green, blue, alpha].map(|value| (value.clamp(0.0, 1.0) * 255.0).round() as u8))
}

/// A plain number and its unit
fn component(text: &str) -> Option<(f64, &str)> {
    let text = text.trim();
    let end = text
        .find(|c: char| !(c.is_ascii_digit() || matches!(c, '.' | '+' | '-')))
        .unwrap_or(text.len());
    Some((text[..end].parse().ok()?, &text[end..]))
}

fn channel(text: &str) -> Option<f64> {
    match component(text)? {
        (value, "") => Some(value / 255.0),
        (value, "%") => Some(value / 100.0),
        _ => None,
    }
}

fn percentage(text: &str) -> Option<f64> {
    match component(text)? {
        (value, "" | "%") => Some((value / 100.0).clamp(0.0, 1.0)),
        _ => None,
    }
}

/// A hue in degrees
fn hue(text: &str) -> Option<f64> {
    match component(text)? {
        (value, "" | "deg") => Some(value),
        (value, "turn") => Some(value * 360.0),
        _ => None,
    }
}

fn hsl_to_rgb(hue: f64, saturation: f64, lightness: f64) -> [f64; 3] {
    let amplitude = saturation * lightness.min(1.0 - lightness);
    [0.0, 8.0, 4.0].map(|offset: f64| {
        let k = (offset + hue / 30.0).rem_euclid(12.0);
        amplitude.mul_add(-(k - 3.0).min(9.0 - k).clamp(-1.0, 1.0), lightness)
    })
}
