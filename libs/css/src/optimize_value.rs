use std::borrow::Cow;

use crate::canonical_shorthand::{optimize_keyword, optimize_shorthand};
use crate::color::{optimize_color_name, parse_color_function, parse_hex, push_color, takes_color};
use crate::quoted::string_end;

const LENGTH_UNITS: phf::Set<&str> = phf::phf_set! {
    "px", "cm", "mm", "q", "in", "pc", "pt",
    "em", "rem", "ex", "rex", "cap", "rcap", "ch", "rch", "ic", "ric", "lh", "rlh",
    "vw", "vh", "vi", "vb", "vmin", "vmax",
    "svw", "svh", "svi", "svb", "svmin", "svmax",
    "lvw", "lvh", "lvi", "lvb", "lvmin", "lvmax",
    "dvw", "dvh", "dvi", "dvb", "dvmin", "dvmax",
    "cqw", "cqh", "cqi", "cqb", "cqmin", "cqmax",
};
const ANGLE_UNITS: [&str; 4] = ["deg", "grad", "rad", "turn"];
const OTHER_UNITS: [&str; 10] = ["", "%", "s", "ms", "fr", "x", "dpi", "dpcm", "dppx", "hz"];
/// Math functions taking lengths, where a bare `0` beside a length is invalid
const LENGTH_MATH: [&str; 12] = [
    "abs",
    "atan2",
    "calc",
    "calc-size",
    "clamp",
    "hypot",
    "max",
    "min",
    "mod",
    "rem",
    "round",
    "sign",
];
/// Math functions taking plain numbers
const NUMBER_MATH: [&str; 10] = [
    "acos", "asin", "atan", "cos", "exp", "log", "pow", "sin", "sqrt", "tan",
];
/// Parts of the names of the properties where `0%` is not `0`: a percentage of an
/// indefinite size behaves as `auto`, and some properties take percentages only
const PERCENT_PROPERTIES: [&str; 8] = [
    "height", "size", "basis", "flex", "grid", "stretch", "adjust", "override",
];

/// The math function around a value
#[derive(Clone, Copy, PartialEq, Eq)]
enum Math {
    Outside,
    /// Computes a number, a time or an angle: a bare `0` is complete
    Number,
    /// May compute a length: a bare `0` needs a unit
    Length,
}

/// What a zero may lose in the function (or the value itself) being read
#[derive(Clone, Copy)]
struct Scope {
    /// `0px` is `0`
    length: bool,
    /// `0%` is `0`
    percent: bool,
    /// `0deg` is `0`
    angle: bool,
    math: Math,
}

/// `value` in its shortest equivalent form
#[must_use]
pub fn optimize_value(value: &str) -> Cow<'_, str> {
    optimize_property_value("", value)
}

/// `value` of `property` in its shortest equivalent form.
///
/// The property tells whether a zero can lose its unit: `flex: 1 0px` is not
/// `flex: 1 0`, and a custom property
/// may be read inside `calc()`, where a unitless zero is not a length.
#[must_use]
pub fn optimize_property_value<'a>(property: &str, value: &'a str) -> Cow<'a, str> {
    let trimmed = crate::quoted::trim_css(value);
    let color = takes_color(property);
    if is_plain(trimmed) {
        let keyword = if color {
            optimize_color_name(trimmed)
        } else {
            optimize_keyword(property, trimmed)
        };
        return Cow::Borrowed(keyword.unwrap_or(trimmed));
    }

    // A custom property name used as a value: `--x` is `var(--x)`
    if trimmed.starts_with("--") {
        let name = trimmed.trim_end_matches(';');
        if !name
            .bytes()
            .any(|b| b.is_ascii_whitespace() || matches!(b, b',' | b'('))
        {
            return Cow::Owned(format!("var({name})"));
        }
    }

    let custom = property.starts_with("--");
    let keeps_units = custom || property == "flex";
    let mut optimizer = Optimizer {
        src: trimmed,
        pos: 0,
        out: String::with_capacity(trimmed.len() + 8),
        property,
        color,
        glued: true,
        scope: Scope {
            length: !keeps_units,
            percent: !keeps_units && !PERCENT_PROPERTIES.iter().any(|p| property.contains(p)),
            angle: false,
            math: Math::Outside,
        },
        outer_scopes: Vec::new(),
        depth: 0,
        unterminated: false,
    };
    optimizer.run();
    let mut optimized = optimizer.finish();
    optimize_shorthand(property, &mut optimized);
    Cow::Owned(optimized)
}

/// Whether nothing in `value` can be shortened, so it is borrowed. Every rewrite needs
/// one of these bytes: a time only shortens from `ms`, or from a fraction with a `0`.
fn is_plain(value: &str) -> bool {
    let mut previous = 0;
    for byte in value.bytes() {
        if byte.is_ascii_whitespace()
            || matches!(byte, b',' | b'(' | b')' | b';' | b'#' | b'0' | b'+' | b'!')
            || (byte == b'-' && previous == b'-')
            || (matches!(byte, b's' | b'S') && matches!(previous, b'm' | b'M'))
        {
            return false;
        }
        previous = byte;
    }
    true
}

struct Optimizer<'a> {
    src: &'a str,
    pos: usize,
    out: String,
    property: &'a str,
    /// Names are colors
    color: bool,
    /// The last token was `(` or `,`: whitespace after it goes
    glued: bool,
    /// The innermost scope
    scope: Scope,
    /// The scopes around it
    outer_scopes: Vec<Scope>,
    /// `(` minus `)`
    depth: i32,
    /// A string never closes, so parentheses can't be balanced after it
    unterminated: bool,
}

impl Optimizer<'_> {
    fn run(&mut self) {
        let src = self.src;
        while self.pos < src.len() {
            let start = self.pos;
            self.skip_whitespace();
            let Some(byte) = self.peek(0) else { break };
            let is_operator = self.is_operator(byte);
            if self.pos > start && !self.glued && !is_operator && !matches!(byte, b',' | b')') {
                self.out.push(' ');
            }
            self.glued = false;
            match byte {
                _ if is_operator => {
                    self.push_byte();
                    self.glued = true;
                }
                b',' => {
                    self.push_byte();
                    self.glued = true;
                }
                b'(' => self.open(""),
                b')' => {
                    self.push_byte();
                    self.depth -= 1;
                    if let Some(scope) = self.outer_scopes.pop() {
                        self.scope = scope;
                    }
                }
                b';' => {
                    // Only the `;` ending the value goes
                    if src[self.pos..]
                        .bytes()
                        .all(|b| matches!(b, b';' | b')') || b.is_ascii_whitespace())
                    {
                        self.pos += 1;
                    } else {
                        self.push_byte();
                    }
                }
                b'"' | b'\'' => {
                    let end = string_end(src.as_bytes(), self.pos, byte);
                    self.unterminated = end == src.len() && !closes_string(src, self.pos);
                    self.push_until(end);
                }
                b'`' => self.template(),
                b'/' if self.peek(1) == Some(b'*') => {
                    let end = src[self.pos + 2..]
                        .find("*/")
                        .map_or(src.len(), |end| self.pos + end + 4);
                    self.push_until(end);
                }
                b'#' => self.hash(),
                _ if self.starts_number() => self.number(),
                _ if byte == b'$' || is_name_byte(byte) => self.name(),
                _ => self.push_byte(),
            }
        }
    }

    /// Whether `byte`, the next one, needs no whitespace around it
    fn is_operator(&self, byte: u8) -> bool {
        !self.is_custom()
            && match byte {
                b'/' => self.peek(1) != Some(b'*'),
                b'*' => self.scope.math != Math::Outside,
                b'!' => true,
                _ => false,
            }
    }

    fn finish(mut self) -> String {
        if !self.unterminated {
            if self.depth < 0 {
                self.out
                    .insert_str(0, &"(".repeat(self.depth.unsigned_abs() as usize));
            }
            for _ in 0..self.depth {
                self.out.push(')');
            }
        }
        self.out
    }

    /// Whether the value is of a custom property
    fn is_custom(&self) -> bool {
        self.property.starts_with("--")
    }

    fn peek(&self, offset: usize) -> Option<u8> {
        self.src.as_bytes().get(self.pos + offset).copied()
    }

    fn skip_whitespace(&mut self) {
        while self.peek(0).as_ref().is_some_and(u8::is_ascii_whitespace) {
            self.pos += 1;
        }
    }

    /// Copy a template literal as written, without the `;` ending the CSS value it holds
    fn template(&mut self) {
        let end = string_end(self.src.as_bytes(), self.pos, b'`');
        let text = &self.src[self.pos..end];
        let ends_value = self.src[end..]
            .bytes()
            .all(|b| matches!(b, b';' | b')') || b.is_ascii_whitespace());
        match text.strip_suffix('`') {
            Some(text) if ends_value && text.ends_with(';') => {
                self.out.push_str(text.trim_end_matches(';'));
                self.out.push('`');
            }
            _ => self.out.push_str(text),
        }
        self.pos = end;
    }

    /// Copy an ASCII byte
    fn push_byte(&mut self) {
        self.push_until(self.pos + 1);
    }

    fn push_until(&mut self, end: usize) {
        self.out.push_str(&self.src[self.pos..end]);
        self.pos = end;
    }

    /// Copy everything up to the next separator as written
    fn push_run(&mut self) {
        let end = self.src[self.pos..]
            .find(|c: char| {
                c.is_ascii_whitespace() || matches!(c, ',' | '(' | ')' | ';' | '"' | '\'' | '/')
            })
            .map_or(self.src.len(), |end| self.pos + end);
        self.push_until(end);
    }

    /// The end of the name starting at `start`
    fn name_end(&self, start: usize, dots: bool) -> usize {
        let bytes = self.src.as_bytes();
        let mut end = start;
        while let Some(&byte) = bytes.get(end) {
            if byte == b'\\' {
                end += 1;
                end += self.src[end..].chars().next().map_or(0, char::len_utf8);
            } else if is_name_byte(byte) || (dots && byte == b'.') {
                end += 1;
            } else {
                break;
            }
        }
        end
    }

    fn name(&mut self) {
        let start = self.pos;
        let token = self.peek(0) == Some(b'$');
        let end = self.name_end(start + usize::from(token), token);
        let name = &self.src[start..end];
        if self.color
            && self.src.as_bytes().get(end) != Some(&b'(')
            && let Some(color) = optimize_color_name(name)
        {
            self.out.push_str(color);
            self.pos = end;
            return;
        }
        self.push_until(end);
        match self.peek(0) {
            // `unicode-range`
            Some(b'+') if name.eq_ignore_ascii_case("u") => self.push_run(),
            Some(b'(') => {
                let name = lowercase(name);
                match &*name {
                    "url" | "src" | "attr" => self.url(),
                    "rgb" | "rgba" | "hsl" | "hsla" | "cubic-bezier"
                        if self.replace_function(&name) => {}
                    _ => self.open(&name),
                }
            }
            _ => {}
        }
    }

    /// Copy `(…)` of a `url` or an `attr` as written, without the whitespace around it
    fn url(&mut self) {
        let end = closing_paren(self.src, self.pos);
        let address = self.src[self.pos + 1..end.unwrap_or(self.src.len())].trim();
        self.out.push('(');
        self.out.push_str(address);
        self.out.push(')');
        self.pos = end.map_or(self.src.len(), |end| end + 1);
    }

    /// Replace the function `name`, whose name was just copied, with the color or the
    /// easing keyword it computes
    fn replace_function(&mut self, name: &str) -> bool {
        let end = closing_paren(self.src, self.pos).unwrap_or(self.src.len());
        let arguments = &self.src[self.pos + 1..end];
        let start = self.out.len() - name.len();
        if name == "cubic-bezier" {
            let Some(keyword) = easing_keyword(arguments) else {
                return false;
            };
            self.out.truncate(start);
            self.out.push_str(keyword);
        } else {
            let Some(rgba) = parse_color_function(name, arguments) else {
                return false;
            };
            self.out.truncate(start);
            push_color(&mut self.out, rgba, self.color);
        }
        self.pos = self.src.len().min(end + 1);
        true
    }

    fn open(&mut self, name: &str) {
        let scope = self.scope_of(name);
        self.outer_scopes.push(self.scope);
        self.scope = scope;
        self.push_byte();
        self.depth += 1;
        self.glued = true;
    }

    /// The scope inside the `(` at the current position, opened by the function `name`
    fn scope_of(&self, name: &str) -> Scope {
        let outer = self.scope;
        if LENGTH_MATH.contains(&name) || NUMBER_MATH.contains(&name) {
            let math = if NUMBER_MATH.contains(&name) {
                Math::Number
            } else if outer.math != Math::Outside {
                outer.math
            } else if self.may_hold_length() {
                Math::Length
            } else {
                Math::Number
            };
            return Scope {
                length: false,
                percent: false,
                angle: false,
                math,
            };
        }
        if name.is_empty() {
            let math = if outer.math == Math::Length && self.is_factor() {
                Math::Number
            } else {
                outer.math
            };
            return Scope { math, ..outer };
        }
        if self.is_custom() {
            return outer;
        }
        if matches!(name, "var" | "env") {
            // The fallback may stand for a number
            let math = if outer.math == Math::Length {
                Math::Number
            } else {
                outer.math
            };
            return Scope { math, ..outer };
        }
        let gradient = name.ends_with("linear-gradient");
        let transform = ["rotate", "skew", "scale"]
            .iter()
            .any(|prefix| name.starts_with(prefix));
        Scope {
            length: !(name.starts_with("--") || name == "if"),
            percent: gradient || name.ends_with("radial-gradient") || name.starts_with("translate"),
            angle: gradient || transform || name == "hue-rotate",
            math: Math::Outside,
        }
    }

    /// Whether the parentheses at the current position are multiplied or divided
    fn is_factor(&self) -> bool {
        self.follows_operator()
            || closing_paren(self.src, self.pos)
                .is_some_and(|end| starts_with_operator(&self.src[end + 1..]))
    }

    fn follows_operator(&self) -> bool {
        self.out.trim_end().ends_with(['*', '/'])
    }

    /// Whether the math function at the current position can compute a length: it holds
    /// a length, a percentage or something unknown, not only numbers, times or angles
    fn may_hold_length(&self) -> bool {
        let end = closing_paren(self.src, self.pos).unwrap_or(self.src.len());
        let bytes = self.src.as_bytes();
        let mut index = self.pos + 1;
        while index < end {
            let byte = bytes[index];
            if byte == b'%' || byte == b'$' {
                return true;
            }
            if !is_name_byte(byte) {
                index += 1;
                continue;
            }
            let word_end = self.name_end(index, false);
            let word = self.src[index..word_end].to_ascii_lowercase();
            let unit = word.trim_start_matches(|c: char| c.is_ascii_digit());
            let is_unknown_function = bytes.get(word_end) == Some(&b'(')
                && !LENGTH_MATH.contains(&word.as_str())
                && !NUMBER_MATH.contains(&word.as_str());
            if is_unknown_function || (unit.len() < word.len() && LENGTH_UNITS.contains(unit)) {
                return true;
            }
            index = word_end;
        }
        false
    }

    fn hash(&mut self) {
        let end = self.name_end(self.pos + 1, false);
        let name = &self.src[self.pos + 1..end];
        if let Some(rgba) = parse_hex(name) {
            push_color(&mut self.out, rgba, self.color);
            self.pos = end;
        } else {
            self.push_until(end);
        }
    }

    fn starts_number(&self) -> bool {
        let sign = usize::from(matches!(self.peek(0), Some(b'+' | b'-')));
        let digit = |offset| self.peek(offset).as_ref().is_some_and(u8::is_ascii_digit);
        digit(sign) || (self.peek(sign) == Some(b'.') && digit(sign + 1))
    }

    fn number(&mut self) {
        let bytes = self.src.as_bytes();
        let digits_end = |mut end: usize| {
            while bytes.get(end).is_some_and(u8::is_ascii_digit) {
                end += 1;
            }
            end
        };
        let sign = match bytes[self.pos] {
            sign @ (b'+' | b'-') => Some(sign),
            _ => None,
        };
        let int_start = self.pos + usize::from(sign.is_some());
        let int_end = digits_end(int_start);
        let mut end = int_end;
        if bytes.get(int_end) == Some(&b'.') {
            let frac_end = digits_end(int_end + 1);
            if frac_end > int_end + 1 {
                end = frac_end;
            }
        }
        let unit_end = if bytes.get(end) == Some(&b'%') {
            end + 1
        } else if bytes.get(end) == Some(&b'-')
            && !bytes.get(end + 1).is_some_and(u8::is_ascii_alphabetic)
        {
            end
        } else {
            self.name_end(end, false)
        };
        let unit = lowercase(&self.src[end..unit_end]);
        let is_length = LENGTH_UNITS.contains(&*unit);
        let is_angle = ANGLE_UNITS.contains(&&*unit);

        // Not a number on its own (`1.0.0`, `1-0`, `gray.100`), an exponent or an unknown unit
        if !(is_length || is_angle || OTHER_UNITS.contains(&&*unit))
            || bytes.get(unit_end) == Some(&b'.')
            || self
                .out
                .bytes()
                .last()
                .is_some_and(|b| is_name_byte(b) || b == b'%')
        {
            self.push_run();
            return;
        }

        let int = self.src[int_start..int_end].trim_start_matches('0');
        let frac = self.src[(int_end + 1).min(end)..end].trim_end_matches('0');
        let scope = self.scope;
        let follows_operator = self.follows_operator();
        self.pos = unit_end;
        let is_time = matches!(&*unit, "s" | "ms") && !self.is_custom();

        if int.is_empty() && frac.is_empty() {
            self.out.push('0');
            if unit.is_empty() {
                if scope.math == Math::Length
                    && !follows_operator
                    && !starts_with_operator(&self.src[self.pos..])
                {
                    self.out.push('%');
                }
            } else if is_time {
                self.out.push('s');
            } else if !(is_length && scope.length
                || is_angle && scope.angle
                || unit == "%" && scope.percent)
            {
                self.out.push_str(&unit);
            }
            return;
        }

        match sign {
            Some(b'-') => self.out.push('-'),
            // `1px +2px` in a math function is not `1px 2px`
            Some(_) if scope.math != Math::Outside => self.out.push('+'),
            _ => {}
        }
        if is_time {
            self.out.push_str(&shortest_time(int, frac, unit == "ms"));
        } else if self.property.ends_with("opacity") && unit == "%" && self.outer_scopes.is_empty()
        {
            let (int, frac) = shift_point(int, frac, 2);
            push_number(&mut self.out, &int, &frac);
        } else {
            push_number(&mut self.out, int, frac);
            self.out.push_str(&unit);
        }
    }
}

fn lowercase(text: &str) -> Cow<'_, str> {
    if text.bytes().any(|b| b.is_ascii_uppercase()) {
        Cow::Owned(text.to_ascii_lowercase())
    } else {
        Cow::Borrowed(text)
    }
}

const fn is_name_byte(byte: u8) -> bool {
    byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'\\') || !byte.is_ascii()
}

fn starts_with_operator(rest: &str) -> bool {
    rest.trim_start().starts_with(['*', '/'])
}

fn push_number(out: &mut String, int: &str, frac: &str) {
    out.push_str(int);
    if !frac.is_empty() {
        out.push('.');
        out.push_str(frac);
    }
}

/// A time in the shorter of `s` and `ms`, in `s` when both are as long.
///
/// Equal times share one form. The digits only move across the point, so no precision is lost.
fn shortest_time(int: &str, frac: &str, is_ms: bool) -> String {
    let mut seconds = String::new();
    let mut millis = String::new();
    if is_ms {
        let (whole, rest) = shift_point(int, frac, 3);
        push_number(&mut seconds, &whole, &rest);
        push_number(&mut millis, int, frac);
    } else {
        let padded = format!("{frac:0<3}");
        let (whole, rest) = padded.split_at(3);
        let whole = format!("{int}{whole}");
        push_number(&mut seconds, int, frac);
        push_number(&mut millis, whole.trim_start_matches('0'), rest);
    }
    if seconds.len() <= millis.len() + 1 {
        seconds.push('s');
        seconds
    } else {
        millis.push_str("ms");
        millis
    }
}

/// The digits of a number divided by `10^places`
fn shift_point(int: &str, frac: &str, places: usize) -> (String, String) {
    let padded = format!("{int:0>places$}");
    let (whole, rest) = padded.split_at(padded.len() - places);
    let rest = format!("{rest}{frac}");
    (whole.to_string(), rest.trim_end_matches('0').to_string())
}

/// The keyword of the `cubic-bezier()` with these arguments, when it has one
fn easing_keyword(arguments: &str) -> Option<&'static str> {
    let points: Vec<f64> = arguments
        .split(',')
        .map(|point| point.trim().parse().ok())
        .collect::<Option<_>>()?;
    [
        ("ease", [0.25, 0.1, 0.25, 1.0]),
        ("linear", [0.0, 0.0, 1.0, 1.0]),
        ("ease-in", [0.42, 0.0, 1.0, 1.0]),
        ("ease-out", [0.0, 0.0, 0.58, 1.0]),
        ("ease-in-out", [0.42, 0.0, 0.58, 1.0]),
    ]
    .into_iter()
    .find_map(|(keyword, curve)| (points == curve).then_some(keyword))
}

/// Whether the string whose quote is at `start` has a closing quote
const fn closes_string(src: &str, start: usize) -> bool {
    let bytes = src.as_bytes();
    let mut index = start + 1;
    while index < bytes.len() {
        match bytes[index] {
            b'\\' => index += 1,
            byte if byte == bytes[start] => return true,
            _ => {}
        }
        index += 1;
    }
    false
}

/// The `)` closing the `(` at `open`
fn closing_paren(src: &str, open: usize) -> Option<usize> {
    let bytes = src.as_bytes();
    let mut depth = 0;
    let mut index = open;
    while index < bytes.len() {
        match bytes[index] {
            b'\\' => index += 1,
            quote @ (b'"' | b'\'') => {
                index = string_end(bytes, index, quote);
                continue;
            }
            b'(' => depth += 1,
            b')' => {
                depth -= 1;
                if depth == 0 {
                    return Some(index);
                }
            }
            _ => {}
        }
        index += 1;
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use rstest::rstest;

    #[rstest]
    #[case("0px", "0")]
    #[case("0.12px", ".12px")]
    #[case("-0.12px", "-.12px")]
    #[case("0.0px", "0")]
    #[case("0.0em", "0")]
    #[case("0.0rem", "0")]
    #[case("0.0vh", "0")]
    #[case("0.0vw", "0")]
    #[case("0.0%", "0")]
    #[case("0.0dvh", "0")]
    #[case("0.0dvw", "0")]
    #[case("1.3s", "1.3s")]
    #[case("0.3s", ".3s")]
    #[case("0.3s ease-in-out", ".3s ease-in-out")]
    #[case("0em", "0")]
    #[case("0rem", "0")]
    #[case("0vh", "0")]
    #[case("0vw", "0")]
    #[case("0%", "0")]
    #[case("0dvh", "0")]
    #[case("0dvw", "0")]
    #[case("0px 0px", "0 0")]
    #[case("-0px -0px", "0 0")]
    #[case("0.0px   -0px", "0 0")]
    #[case("0em 0em", "0 0")]
    #[case("0rem 0rem", "0 0")]
    #[case("0vh 0vh", "0 0")]
    #[case("0vw 0vw", "0 0")]
    #[case("-0vw -0vw", "0 0")]
    #[case("-0.2em", "-.2em")]
    #[case("-0.02em", "-.02em")]
    #[case("scale(0px)", "scale(0)")]
    #[case("scale(-0px)", "scale(0)")]
    #[case("scale(-0px);", "scale(0)")]
    #[case("rgba(255,12,12,0.5)", "#FF0C0C80")]
    #[case("rgba(255,12,12,.5)", "#FF0C0C80")]
    #[case("rgba(255,12,12,1)", "#FF0C0C")]
    #[case("rgba(255, 0, 0,    0.5)", "#FF000080")]
    #[case("rgba(255, 255, 255,   0.8  )", "#FFFC")]
    #[case("rgb(255,12,12)", "#FF0C0C")]
    #[case("rgb(255, 0, 0)", "#F00")]
    #[case("rgb(255, 255, 255)", "#FFF")]
    #[case("red;", "red")]
    #[case("translate(0px)", "translate(0)")]
    #[case("translate(-0px,0px)", "translate(0,0)")]
    #[case("translate(-0px, 0px)", "translate(0,0)")]
    #[case("translate(0px, 0px)", "translate(0,0)")]
    #[case("translate(10px, 0px)", "translate(10px,0)")]
    #[case("translate(     10px  , 0px   )", "translate(10px,0)")]
    #[case("translate(     0px  , 0px   )", "translate(0,0)")]
    #[case("         translate(     0px  , 0px   )         ", "translate(0,0)")]
    #[case("clamp(0, 10px, 10px)", "clamp(0%,10px,10px)")]
    #[case("clamp(10px, 0, 10px)", "clamp(10px,0%,10px)")]
    #[case("clamp(10px, 10px, 0)", "clamp(10px,10px,0%)")]
    #[case("clamp(0px, 10px, 0px)", "clamp(0px,10px,0px)")]
    // A zero keeps its unit in a math function, at any depth
    #[case("calc(23px - var(--room, 0px))", "calc(23px - var(--room,0px))")]
    #[case("CALC(23px - var(--room, 0px))", "CALC(23px - var(--room,0px))")]
    #[case(
        "max(0px, calc(3px - var(--room, 0px)))",
        "max(0px,calc(3px - var(--room,0px)))"
    )]
    #[case("calc((0px + 10px) * 2)", "calc((0px + 10px)*2)")]
    #[case("calc(1px - -0px)", "calc(1px - 0px)")]
    #[case("max(0.0px, 1px)", "max(0px,1px)")]
    #[case("max(0%, 1px)", "max(0%,1px)")]
    #[case(
        "rotate(calc(0deg + var(--turn, 0deg)))",
        "rotate(calc(0deg + var(--turn,0deg)))"
    )]
    #[case("calc(0s + 1s)", "calc(0s + 1s)")]
    #[case("calc(-1px * var(--room, 0))", "calc(-1px*var(--room,0))")]
    // And has none outside of one
    #[case("translate(0px, min(0px, 10px))", "translate(0,min(0px,10px))")]
    #[case("translate(min(0px, 10px), 0px)", "translate(min(0px,10px),0)")]
    #[case("max(1px, 0px) 0px", "max(1px,0px) 0")]
    #[case("var(--room, 0px)", "var(--room,0)")]
    #[case(
        "fit-content(0px) minmax(1px, any(0px))",
        "fit-content(0) minmax(1px,any(0))"
    )]
    #[case(") 0px", "() 0")]
    #[case("min(0, 10px)", "min(0%,10px)")]
    #[case("max(0, 10px)", "max(0%,10px)")]
    #[case("min(10px, 0)", "min(10px,0%)")]
    #[case("max(10px, 0)", "max(10px,0%)")]
    #[case("max(some(0), 0)", "max(some(0),0%)")]
    #[case("max(some(0), -0)", "max(some(0),0%)")]
    #[case("translate(0, min(0, 10px))", "translate(0,min(0%,10px))")]
    #[case("minmax(0, 1fr)", "minmax(0,1fr)")]
    #[case("repeat(3, minmax(0, 1fr))", "repeat(3,minmax(0,1fr))")]
    #[case("calc(10px) translate(0)", "calc(10px) translate(0)")]
    #[case("min(1px, 2px) min(0, 3px)", "min(1px,2px) min(0%,3px)")]
    #[case("\"red\"", "\"red\"")]
    #[case("'red'", "'red'")]
    #[case("`red`", "`red`")]
    #[case("\"red;\"", "\"red;\"")]
    #[case("'red;'", "'red;'")]
    #[case("`red;`", "`red`")]
    // A template value that already ends in an inner `;` arrives with TWO trailing
    // semicolons; BOTH must be stripped. Regression guard for `remove_semicolon` (a
    // premature `break` used to keep the inner one, e.g. `` `${color};` ``). The `;`
    // inside a `'` or `"` string is data and stays.
    #[case("`red;`;", "`red`")]
    #[case("\"red;\";", "\"red;\"")]
    #[case("'red;';", "'red;'")]
    #[case("`${color};`;", "`${color}`")]
    #[case("(\"red;\")", "(\"red;\")")]
    #[case("(`red;`)", "(`red`)")]
    #[case("('red;')", "('red;')")]
    #[case("('red') + 'blue;'", "('red') + 'blue;'")]
    #[case("translateX(0px) translateY(0px)", "translateX(0) translateY(0)")]
    // recovery case
    #[case("max(10px, 0", "max(10px,0%)")]
    #[case("max(10px, calc(0", "max(10px,calc(0%))")]
    #[case("max(10px, any(0", "max(10px,any(0))")]
    #[case("10px, any(0))", "(10px,any(0))")]
    #[case("scale(0deg, 0deg)", "scale(0,0)")]
    #[case(
        "scaleX(0deg) scaleY(0deg) scaleZ(0deg)",
        "scaleX(0) scaleY(0) scaleZ(0)"
    )]
    #[case("scaleX(0deg)", "scaleX(0)")]
    #[case("scaleY(0deg)", "scaleY(0)")]
    #[case("scaleZ(0deg)", "scaleZ(0)")]
    #[case("translate(0px) scale(0deg)", "translate(0) scale(0)")]
    #[case("translate(-0px) scale(-0deg)", "translate(0) scale(0)")]
    #[case("translate(-10px) scale(-10deg)", "translate(-10px) scale(-10deg)")]
    // a channel past its end is at its end
    #[case("rgba(2147483648,0,0,0.5)", "#FF000080")]
    #[case("rgb(2147483648,0,0)", "#F00")]
    // f32 parse failure for alpha (".") → falls back to original
    #[case("rgba(255,0,0,.)", "rgba(255,0,0,.)")]
    // whitespace other than a space between values
    #[case("10px\t20px", "10px 20px")]
    #[case("1px\n2px", "1px 2px")]
    #[case("1.0px", "1px")]
    #[case("10.0%", "10%")]
    #[case("1.0rem 2.0em", "1rem 2em")]
    #[case("calc(1.0px + 0px)", "calc(1px + 0px)")]
    #[case("1.0px 0px", "1px 0")]
    fn test_optimize_value(#[case] input: &str, #[case] expected: &str) {
        assert_eq!(optimize_value(input), expected);
    }

    #[rstest]
    #[case("#ff0000", "#F00")]
    #[case("#123456", "#123456")]
    #[case("#ff0000ff", "#F00")]
    #[case("#f00", "#F00")]
    #[case("#f00f", "#F00")]
    #[case("red", "red")]
    #[case("blue", "blue")]
    #[case("transparent", "transparent")]
    #[case("url(#clip0)", "url(#clip0)")]
    #[case("url( #aabbcc )", "url(#aabbcc)")]
    #[case("URL(#bg) #ffffff", "URL(#bg) #FFF")]
    #[case("url(sprite.svg#abc) #ffffff", "url(sprite.svg#abc) #FFF")]
    #[case("drop-shadow(0 0 2px #aabbcc)", "drop-shadow(0 0 2px #ABC)")]
    fn test_optimize_color(#[case] input: &str, #[case] expected: &str) {
        assert_eq!(optimize_value(input), expected);
    }

    #[rstest]
    #[case("--var-0", "var(--var-0)")]
    #[case("--my-custom-prop", "var(--my-custom-prop)")]
    #[case("--primary-color", "var(--primary-color)")]
    #[case("var(--var-0)", "var(--var-0)")] // Already wrapped, don't double wrap
    #[case("--a --b", "--a --b")] // Contains space, don't wrap
    #[case("--a, --b", "--a,--b")] // Contains comma, don't wrap (spaces after commas are removed)
    fn test_css_custom_property_wrapping(#[case] input: &str, #[case] expected: &str) {
        assert_eq!(optimize_value(input), expected);
    }

    #[rstest]
    #[case(r"'0.5'")]
    #[case(r#""0.5""#)]
    #[case(r"'-0.12px'")]
    #[case(r"'0.0px'")]
    #[case(r"'0px'")]
    #[case(r"'-0px'")]
    #[case(r"'#ff0000'")]
    #[case(r##""#ff0000ff""##)]
    #[case(r"'rgba(255,0,0,0.5)'")]
    #[case(r#""rgb(255, 0, 0)""#)]
    #[case(r"'a, b'")]
    #[case(r#""a ,b""#)]
    #[case(r"'1   2'")]
    #[case(r#""1px   2px""#)]
    #[case(r"'( x )'")]
    #[case(r#""(""#)]
    #[case(r"')'")]
    #[case(r"'(('")]
    #[case(r"'red;'")]
    #[case(r#""a;b""#)]
    #[case(r"'translate(0px, 0px)'")]
    #[case(r"'clamp(0, 10px)'")]
    #[case(r#""max(0, 1px)""#)]
    #[case(r"'--x'")]
    #[case(r"'it\'s 0.5'")]
    #[case(r#""say \"0.5\" , x""#)]
    #[case(r"'\\'")]
    #[case(r#""\\\"0.5""#)]
    #[case(r#""it's 0.5""#)]
    #[case(r#"'say "0.5"'"#)]
    #[case("'한글 0.5, #ff0000'")]
    #[case(r"'0.5''0.5'")]
    #[case(r#""a""b""#)]
    #[case(r#"("(")"#)]
    #[case(r#"(")")"#)]
    // a string the input ends inside runs to the end
    #[case(r"'0.5")]
    #[case(r#""a, b"#)]
    #[case(r"'\")]
    fn test_quoted_strings_are_kept(#[case] input: &str) {
        assert_eq!(optimize_value(input), input);
        let expected = match input {
            r"'0.5" | r#""a, b"# | r"'\" => format!("{input}\t"),
            _ => input.to_string(),
        };
        assert_eq!(optimize_value(&format!("  {input}\t")), expected);
    }

    #[rstest]
    #[case(r#""0.5" 0.5px"#, r#""0.5" .5px"#)]
    #[case(r"0.5px '0.5' 0.5px", r".5px '0.5' .5px")]
    #[case(r"url('a-0.5.png') 0.5", r"url('a-0.5.png') .5")]
    #[case(r"'a' , 'b'", r"'a','b'")]
    #[case(r"fn( 'x' )", r"fn('x')")]
    #[case(r#"url( "a b" )"#, r#"url("a b")"#)]
    #[case(r#"0px "0px" 0px"#, r#"0 "0px" 0"#)]
    #[case(r"-0px '-0px'", r"0 '-0px'")]
    #[case(r"#ff0000 '#ff0000'", r"#F00 '#ff0000'")]
    #[case(
        r"rgba(255,0,0,0.5) 'rgba(255,0,0,0.5)'",
        r"#FF000080 'rgba(255,0,0,0.5)'"
    )]
    #[case(r#"fn("(", ")")"#, r#"fn("(",")")"#)]
    #[case(r"'x' 1px   2px", r"'x' 1px 2px")]
    #[case(r"'a b' , 'c d' , 0.5", r"'a b','c d',.5")]
    #[case("'x';", "'x'")]
    #[case(r#""red;";"#, r#""red;""#)]
    #[case(r"'red;';", "'red;'")]
    #[case("'한글' 0.5", "'한글' .5")]
    #[case(r"'a\'b' 0.50", r"'a\'b' .5")]
    #[case(r#"("(" 0px"#, r#"("(" 0)"#)]
    fn test_text_around_quoted_strings_is_optimized(#[case] input: &str, #[case] expected: &str) {
        assert_eq!(optimize_value(input), expected);
        assert_eq!(optimize_value(expected), expected);
    }

    #[rstest]
    #[case("( 1px  ,  2px )", "(1px,2px)")]
    #[case("a(b( c )", "a(b(c))")]
    #[case("1px2px", "1px2px")]
    #[case("0.0.5", "0.0.5")]
    #[case("1px , -0px", "1px,0")]
    #[case("f(\x0B1)", "f(\x0B1)")]
    #[case("1px  2px", "1px 2px")]
    #[case("a ,b", "a,b")]
    #[case("calc( 1px +  -0px )", "calc(1px + 0px)")]
    #[case("rgba( 0 , 0 , 0 , 0.50 )", "#00000080")]
    #[case("0.0px 0.5em", "0 .5em")]
    #[case("translate( 0px, -0% )", "translate(0,0)")]
    fn test_gated_passes_still_run(#[case] input: &str, #[case] expected: &str) {
        assert_eq!(optimize_value(input), expected);
    }

    #[rstest]
    // numbers
    #[case("1.0px", "1px")]
    #[case("10.0px", "10px")]
    #[case("1.50em", "1.5em")]
    #[case("1.0", "1")]
    #[case("0.0", "0")]
    #[case("0.50", ".5")]
    #[case("00.5px", ".5px")]
    #[case("-1.0px", "-1px")]
    #[case("+.5px", ".5px")]
    #[case("100px", "100px")]
    #[case("1.05px", "1.05px")]
    #[case("1e3px", "1e3px")]
    #[case("1.0.0", "1.0.0")]
    #[case("1-0", "1-0")]
    #[case("16/9", "16/9")]
    #[case("gray.100", "gray.100")]
    #[case("a-2.0", "a-2.0")]
    #[case("repeat(2, minmax(0, 1fr))", "repeat(2,minmax(0,1fr))")]
    #[case("url(#clip0_1)", "url(#clip0_1)")]
    #[case("U+0025-00FF, u+4??", "U+0025-00FF,u+4??")]
    #[case("1.0foo", "1.0foo")]
    // zero units
    #[case("0svh", "0")]
    #[case("0ch", "0")]
    #[case("0cqw", "0")]
    #[case("0Q", "0")]
    #[case("0PX", "0")]
    #[case("0fr", "0fr")]
    #[case("0deg", "0deg")]
    #[case("rotate(0turn)", "rotate(0)")]
    #[case("minmax(0px, 1fr)", "minmax(0,1fr)")]
    // times
    #[case("100ms", ".1s")]
    #[case("150ms", ".15s")]
    #[case("1000ms", "1s")]
    #[case("1500ms", "1.5s")]
    #[case("125ms", ".125s")]
    #[case("50ms", ".05s")]
    #[case("75ms", "75ms")]
    #[case(".075s", "75ms")]
    #[case("5ms", "5ms")]
    #[case(".5ms", ".5ms")]
    #[case("0.001s", "1ms")]
    #[case("0ms", "0s")]
    #[case("0s", "0s")]
    #[case("-200ms", "-.2s")]
    #[case("200MS", ".2s")]
    #[case(
        "opacity 200ms ease-in 0ms, color 1.0s",
        "opacity .2s ease-in 0s,color 1s"
    )]
    // whitespace
    #[case("1px  solid \n  red", "1px solid red")]
    #[case("translate( calc( 1px + 2px ) , 0 )", "translate(calc(1px + 2px),0)")]
    #[case("10px  !important", "10px!important")]
    // strings, urls and names are not numbers or colors
    #[case("\"0px  0.5, #aabbcc\"", "\"0px  0.5, #aabbcc\"")]
    #[case("'it\\'s  0px'", "'it\\'s  0px'")]
    #[case("\"open  0px (", "\"open  0px (")]
    #[case("url(img-0px.png)", "url(img-0px.png)")]
    #[case("url(a.svg#ffaabb)", "url(a.svg#ffaabb)")]
    #[case("url( \"a  0.5px.png\" )", "url(\"a  0.5px.png\")")]
    #[case("url(a.png", "url(a.png)")]
    #[case("var(--delay-100ms)", "var(--delay-100ms)")]
    #[case("$gap.0.50  $x", "$gap.0.50 $x")]
    #[case("a\\ \\ b", "a\\ \\ b")]
    #[case("#header", "#header")]
    #[case("/*  0px  */ 0px", "/*  0px  */ 0")]
    #[case("red; blue", "red; blue")]
    // colors
    #[case("rgb(300, 0, 0)", "#F00")]
    #[case("rgba(0, 0, 0, 2)", "#000")]
    #[case("rgb(255 0 0)", "#F00")]
    #[case("rgb(255 0 0 / 50%)", "#FF000080")]
    #[case("rgb(100% 0% 0% / .5)", "#FF000080")]
    #[case("rgb(255 0 0 / var(--a))", "rgb(255 0 0/var(--a))")]
    #[case("rgb(from red r g b)", "rgb(from red r g b)")]
    #[case("rgb(255 0)", "rgb(255 0)")]
    #[case("rgb(1deg 0 0)", "rgb(1deg 0 0)")]
    #[case("rgb(none 0 0)", "rgb(none 0 0)")]
    #[case("hsl(120deg 100% 50%)", "#0F0")]
    #[case("hsl(-240, 100%, 50%)", "#0F0")]
    #[case("hsl(.5turn 100% 50%)", "#0FF")]
    #[case("hsla(0, 100%, 50%, 0.5)", "#FF000080")]
    #[case("hsl(0 100 50 / 0)", "#F000")]
    #[case("hsl(var(--h) 100% 50%)", "hsl(var(--h) 100% 50%)")]
    #[case("hsl(0 50px 50%)", "hsl(0 50px 50%)")]
    #[case("rgb(255, 0, 0", "#F00")]
    #[case("rgba(255, 0, 0)", "#F00")]
    #[case("url(a\\).0.50.png)", "url(a\\).0.50.png)")]
    #[case("0.", "0.")]
    #[case("rgba(255, 0, 0, 50%)", "#FF000080")]
    #[case("hsl(0, 0%, 50%)", "#808080")]
    #[case("color-mix(in srgb, red 0%, blue)", "color-mix(in srgb,red 0%,blue)")]
    #[case(
        "linear-gradient(0deg, red 0%, blue 100%)",
        "linear-gradient(0,red 0,blue 100%)"
    )]
    #[case(
        "conic-gradient(red 0%, blue 0deg)",
        "conic-gradient(red 0%,blue 0deg)"
    )]
    #[case("linear(0 0%, 1 100%)", "linear(0 0%,1 100%)")]
    // math functions
    #[case("calc(1px + 0px)", "calc(1px + 0px)")]
    #[case("calc(100% - 0.0px)", "calc(100% - 0px)")]
    #[case("max(0, 0.5)", "max(0,.5)")]
    #[case("calc(0 * 1px)", "calc(0*1px)")]
    #[case("calc(100% / 3)", "calc(100%/3)")]
    #[case("calc(-1 * -1px)", "calc(-1*-1px)")]
    #[case("12px / 1.50 Arial", "12px/1.5 Arial")]
    #[case("calc(1px * (0 + 1))", "calc(1px*(0 + 1))")]
    #[case("calc((0 + 1) * 1px)", "calc((0 + 1)*1px)")]
    #[case("calc(1px * sin(0))", "calc(1px*sin(0))")]
    #[case("calc(1px * tan(0))", "calc(1px*tan(0))")]
    #[case("calc(1px +0.5px)", "calc(1px +.5px)")]
    #[case("max(0, 100ms)", "max(0,.1s)")]
    #[case("max(0, var(--x))", "max(0%,var(--x))")]
    #[case("max(0, $gap)", "max(0%,$gap)")]
    #[case("min(0, 1px) max(0, 2px)", "min(0%,1px) max(0%,2px)")]
    #[case("--fn(0px)", "--fn(0px)")]
    fn test_optimize_tokens(#[case] input: &str, #[case] expected: &str) {
        let optimized = optimize_value(input);
        assert_eq!(optimized, expected);
        assert_eq!(optimize_value(&optimized), expected, "not idempotent");
    }

    #[rstest]
    #[case("flex", "1 0px", "1 0px")]
    #[case("flex", "1 1 0%", "1")]
    #[case("flex", "2 1 0%", "2")]
    #[case("flex", "1 0 0%", "1 0 0%")]
    #[case("flex", "1 1 auto", "auto")]
    #[case("flex", "0 0 auto", "none")]
    #[case("flex", "initial", "0 1 auto")]
    #[case("flex", "1 1 0%!important", "1!important")]
    #[case("flex-basis", "0%", "0%")]
    #[case("flex-basis", "0px", "0")]
    #[case("height", "0%", "0%")]
    #[case("min-height", "0px", "0")]
    #[case("grid-template-rows", "0% 1fr", "0% 1fr")]
    #[case("font-stretch", "0%", "0%")]
    #[case("ascent-override", "0%", "0%")]
    #[case("background-position", "0% 0px", "0 0")]
    #[case("--gap", "0px", "0px")]
    #[case("--gap", "var(--x, 0px)", "var(--x,0px)")]
    #[case("--gap", "0%", "0%")]
    #[case("--delay", "300ms", "300ms")]
    #[case("--delay", "0ms", "0ms")]
    #[case("--gap", "1.0px", "1px")]
    fn test_optimize_property_value(
        #[case] property: &str,
        #[case] input: &str,
        #[case] expected: &str,
    ) {
        assert_eq!(optimize_property_value(property, input), expected);
    }

    // Values with one meaning have one form, so they share one class
    #[rstest]
    #[case("color", &["#F00", "red", "RED", "#f00", "#ff0000", "#FF0000FF", "rgb(255,0,0)", "rgb(255 0 0)", "hsl(0 100% 50%)"], "red")]
    #[case("background", &["white", "White", "#fff", "#FFFFFF", "rgb(255, 255, 255)"], "#FFF")]
    #[case("background-color", &["transparent", "#0000", "#00000000", "rgba(0,0,0,0)"], "#0000")]
    #[case("color", &["black", "#000", "#000000"], "#000")]
    #[case("color", &["blue", "#00f", "#0000ff"], "blue")]
    #[case("color", &["fuchsia", "magenta", "#ff00ff"], "#F0F")]
    #[case("color", &["cyan", "aqua", "#0ff"], "aqua")]
    #[case("color", &["gray", "grey", "#808080"], "gray")]
    #[case("color", &["currentcolor", "currentColor", "CURRENTCOLOR"], "currentColor")]
    #[case("border", &["1px solid black", "1px  solid #000000", "1.0px solid #000"], "1px solid #000")]
    #[case("-webkit-text-fill-color", &["white", "#fff"], "#FFF")]
    #[case("box-shadow", &["0 0 1px black, 0 0 2px white", "0px 0px 1px #000,0 0 2px #fff"], "0 0 1px #000,0 0 2px #FFF")]
    #[case("background", &["linear-gradient(white, black)", "linear-gradient(#fff,#000)"], "linear-gradient(#FFF,#000)")]
    #[case("color", &["var(--white, white)", "var(--white,#fff)"], "var(--white,#FFF)")]
    #[case("color", &["white !important", "#fff!important", "white!important"], "#FFF!important")]
    #[case("padding", &["10px", "10px 10px", "10px 10px 10px", "10px 10px 10px 10px"], "10px")]
    #[case("padding", &["1px 2px", "1px 2px 1px", "1px 2px 1px 2px"], "1px 2px")]
    #[case("margin", &["1px 2px 3px", "1px 2px 3px 2px"], "1px 2px 3px")]
    #[case("margin", &["1px 2px 3px 4px"], "1px 2px 3px 4px")]
    #[case("margin", &["0 auto", "0px auto 0 auto"], "0 auto")]
    #[case("margin", &["10px 10px !important", "10px!important"], "10px!important")]
    #[case("margin", &["calc(1px + 2px) calc(1px + 2px)"], "calc(1px + 2px)")]
    #[case("margin", &["$gap $gap"], "$gap")]
    #[case("inset", &["0", "0 0 0 0"], "0")]
    #[case("border-color", &["white #fff", "white"], "#FFF")]
    #[case("border-radius", &["5px 5px 5px 5px", "5px / 5px", "5px"], "5px")]
    #[case("border-radius", &["1px 1px / 2px 2px", "1px/2px"], "1px/2px")]
    #[case("border-top-left-radius", &["5px 5px", "5px"], "5px")]
    #[case("gap", &["8px 8px", "8px"], "8px")]
    #[case("padding-inline", &["8px 8px", "8px"], "8px")]
    #[case("overflow", &["hidden hidden", "hidden"], "hidden")]
    #[case("place-items", &["center center", "center"], "center")]
    #[case("background-position", &["center center", "center"], "center")]
    #[case("scale", &["1.5 1.5", "1.5"], "1.5")]
    #[case("translate", &["10px 0px", "10px"], "10px")]
    #[case("font-weight", &["bold", "700", "BOLD"], "700")]
    #[case("font-weight", &["bold !important", "700!important"], "700!important")]
    #[case("font-weight", &["normal", "400"], "400")]
    #[case("opacity", &["50%", "0.5", ".50"], ".5")]
    #[case("opacity", &["100%", "1"], "1")]
    #[case("opacity", &["0%", "0"], "0")]
    #[case("transition-timing-function", &["ease", "cubic-bezier(0.25, 0.1, 0.25, 1.0)"], "ease")]
    #[case("transition", &["all .2s linear", "all 200ms cubic-bezier(0,0,1,1)"], "all .2s linear")]
    #[case("transition-timing-function", &["ease-in-out", "cubic-bezier(.42,0,.58,1)"], "ease-in-out")]
    #[case("aspect-ratio", &["16 / 9", "16/9"], "16/9")]
    fn test_equal_values_share_one_form(
        #[case] property: &str,
        #[case] values: &[&str],
        #[case] expected: &str,
    ) {
        for value in values {
            let optimized = optimize_property_value(property, value);
            assert_eq!(optimized, expected, "{property}: {value}");
            assert_eq!(optimize_property_value(property, &optimized), expected);
        }
    }

    #[rstest]
    #[case("background-size", "10px 10px")]
    #[case("padding", "1px 1px 1px 1px 1px")]
    #[case("color", "rgb(1,2,3,4,5)")]
    #[case("color", "#12345")]
    #[case("color", "hsl(1rad 100% 50%)")]
    #[case("content", "`a;` b")]
    #[case("background-position", "10px 10px")]
    #[case("padding", "var(--a) var(--a)")]
    #[case("place-content", "baseline baseline")]
    #[case("flex", "1 1")]
    #[case("grid-area", "1/1/1/1")]
    #[case("transform-origin", "0 0")]
    #[case("font-family", "Black,White")]
    #[case("animation-name", "white")]
    #[case("grid-area", "red")]
    #[case("transition", "color .2s")]
    #[case("--color", "white")]
    #[case("content", "\"white  #ffffff\"")]
    #[case("background", "url(white.png)")]
    #[case("color", "$white")]
    #[case("font-weight", "bolder")]
    #[case("fill", "url(#red)")]
    #[case("color", "attr(red)")]
    #[case("transition-timing-function", "cubic-bezier(0,0,1,.5)")]
    fn test_different_values_stay(#[case] property: &str, #[case] value: &str) {
        assert_eq!(optimize_property_value(property, value), value);
    }

    #[rstest]
    #[case("red")]
    #[case("14px")]
    #[case("1.3s")]
    #[case("$primary")]
    fn test_plain_values_are_borrowed(#[case] input: &str) {
        assert!(matches!(optimize_value(input), Cow::Borrowed(_)));
    }
}
