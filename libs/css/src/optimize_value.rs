use std::borrow::Cow;

use crate::constant::{
    COLOR_HASH, DOT_ZERO_RE, F_DOT_RE, F_RGB_RE, F_RGBA_RE, F_SPACE_RE, INNER_TRIM_RE, NUM_TRIM_RE,
    RM_MINUS_ZERO_RE, ZERO_PERCENT_FUNCTION, ZERO_RE,
};
use crate::quoted;

/// (symbol, ";{symbol}", ";{symbol})") — compile-time constants, zero probe allocation
const SEMI_SUFFIXES: [(&str, &str, &str); 2] = [("", ";", ";)"), ("`", ";`", ";`)")];

// What one scan of a value finds. Every mutating pass of `rewrite` syntactically
// REQUIRES at least one of these bytes to fire:
//   - var() wrap: leading `--` (⇒ `DOUBLE_DASH`)
//   - INNER_TRIM_RE `\(\s*([^)]*?)\s*\)`: a `(`
//   - RM_MINUS_ZERO_RE `-0(px|…|\)|,)`: a `0`
//   - NUM_TRIM_RE `(\d(unit)?)\s+(\d)`: ASCII whitespace
//   - F_SPACE_RE `\s*,\s*` (gated on `contains(',')`): a `,`
//   - F_RGBA_RE / F_RGB_RE (gated on `contains("rgba(")`/`contains("rgb(")`): a `(`
//   - COLOR_HASH `#([0-9a-zA-Z]+)`: a `#`
//   - DOT_ZERO_RE / F_DOT_RE / ZERO_RE / ZERO_PERCENT (all inside `has_zero`): a `0`
//   - SEMI_SUFFIXES strip: a `;`
//   - unbalanced-paren fixup: a `(` or `)`
// so a value with NONE of them set is provably returned byte-for-byte unchanged
// and can be borrowed instead of copied into a fresh `String`.
// `SPACE` (a literal `' '`) is tracked separately from `WS` (any ASCII whitespace)
// because the var()-wrap condition only rejects `' '`/`,`. `QUOTE` (a `'` or `"`)
// routes the value through `optimize_quoted`.
#[derive(Clone, Copy)]
struct Flags(u16);

impl Flags {
    const SPACE: u16 = 1;
    const WS: u16 = 1 << 1;
    const COMMA: u16 = 1 << 2;
    const OPEN_PAREN: u16 = 1 << 3;
    const CLOSE_PAREN: u16 = 1 << 4;
    const DOUBLE_DASH: u16 = 1 << 5;
    const SEMI: u16 = 1 << 6;
    const HASH: u16 = 1 << 7;
    const ZERO: u16 = 1 << 8;
    const QUOTE: u16 = 1 << 9;
    /// Every flag a pass keys off; the others only route (`SPACE`, `QUOTE`)
    const MUTATING: u16 = Self::WS
        | Self::COMMA
        | Self::OPEN_PAREN
        | Self::CLOSE_PAREN
        | Self::DOUBLE_DASH
        | Self::SEMI
        | Self::HASH
        | Self::ZERO;

    /// ONE pre-scan of `trimmed` for every byte flag the passes key off
    fn scan(trimmed: &str) -> Self {
        let mut flags = 0;
        let mut prev_dash = false;
        for b in trimmed.bytes() {
            flags |= match b {
                b' ' => Self::SPACE | Self::WS,
                b'\t' | b'\n' | b'\x0C' | b'\r' => Self::WS,
                b',' => Self::COMMA,
                b'(' => Self::OPEN_PAREN,
                b')' => Self::CLOSE_PAREN,
                b';' => Self::SEMI,
                b'#' => Self::HASH,
                b'0' => Self::ZERO,
                b'\'' | b'"' => Self::QUOTE,
                b'-' if prev_dash => Self::DOUBLE_DASH,
                _ => 0,
            };
            prev_dash = b == b'-';
        }
        Self(flags)
    }

    const fn has(self, flag: u16) -> bool {
        self.0 & flag != 0
    }

    /// No pass can modify the value, so the caller may borrow it. A leading `--`
    /// raises `DOUBLE_DASH` (two consecutive dashes), so the var()-wrap path can
    /// never be skipped by this early return.
    const fn is_inert(self) -> bool {
        !self.has(Self::MUTATING)
    }
}

pub fn optimize_value(value: &str) -> Cow<'_, str> {
    let trimmed = quoted::trim_css(value);
    let flags = Flags::scan(trimmed);

    // FAST PATH: no flag set ⇒ no pass can modify `trimmed`, so hand the caller a
    // borrow of the trimmed input. This covers the dominant plain values (`red`,
    // `14px`, `$primary`, `1.3s`) with zero allocation.
    if flags.is_inert() {
        return Cow::Borrowed(trimmed);
    }
    if flags.has(Flags::QUOTE) {
        return optimize_quoted(trimmed);
    }
    Cow::Owned(rewrite(trimmed, flags))
}

/// Optimize the text around the quoted strings of `trimmed`, which are data and
/// stay byte-for-byte as written: each stands for one inert character while the
/// passes run, so the text beside it is optimized as if the string were one word
fn optimize_quoted(trimmed: &str) -> Cow<'_, str> {
    let (masked, spans) = quoted::mask(trimmed);
    let flags = Flags::scan(&masked);
    if flags.is_inert() {
        return Cow::Borrowed(trimmed);
    }
    Cow::Owned(quoted::unmask(&rewrite(&masked, flags), &spans))
}

/// Run every optimization pass over `trimmed`, which holds no quoted string
fn rewrite(trimmed: &str, flags: Flags) -> String {
    let has_space = flags.has(Flags::SPACE);
    let has_comma = flags.has(Flags::COMMA);
    let pre_open_paren = flags.has(Flags::OPEN_PAREN);
    let pre_close_paren = flags.has(Flags::CLOSE_PAREN);
    let has_double_dash = flags.has(Flags::DOUBLE_DASH);
    let saw_semi = flags.has(Flags::SEMI);
    let mut ret = String::with_capacity(trimmed.len() + 8);

    // Wrap CSS custom property names in var() when used as values
    // e.g., "--var-0" becomes "var(--var-0)". Probe `trimmed` up front so the
    // buffer is built FORWARD (`var(` + trimmed + `)`) instead of pushing
    // `trimmed` then `insert_str(0, "var(")` — the latter memmoves the whole
    // buffer right by 4 bytes on every custom-prop value. Output is byte-identical.
    // `--`-prefixed values are wrapped in `var()` only when they hold no space and no
    // comma; both flags come from the single pre-scan above.
    let wrapped_custom_prop = trimmed.starts_with("--") && !has_space && !has_comma;
    if wrapped_custom_prop {
        ret.push_str("var(");
        ret.push_str(trimmed);
        ret.push(')');
    } else {
        ret.push_str(trimmed);
    }

    // Derive the post-wrap flags the passes below gate on from the pre-scan:
    // the var() wrap only adds `var(` + `)` — one `(`, one `)`, no `;` — so
    //   - `has_open_paren` / `may_have_paren` are seeded `true` by the wrap,
    //   - `saw_semi` is unchanged by the wrap (folded before any regex pass runs;
    //     no later replacement can introduce a `;`: every one either inserts fixed
    //     literals with no `;` (INNER_TRIM `(${1})`, F_SPACE `,`, F_RGBA/F_RGB/
    //     COLOR_HASH hex, F_DOT `${1}.${2}`, ZERO `${1}0`, ZERO_PERCENT `%`) or
    //     re-emits bytes captured FROM `ret` (RM_MINUS_ZERO `0${1}`, NUM_TRIM
    //     `${1} ${3}`, DOT_ZERO `${1}0${2}`)).
    // The paren flags are only ever allowed to *skip* when provably paren-free:
    // seeded `true` on any `(`/`)` present (or the var()-wrap) and never cleared —
    // the rgba/rgb hex replacements only REMOVE parens, so leaving the flag set
    // there is conservative (runs a redundant scan, never misses a needed fix).
    let has_open_paren = wrapped_custom_prop || pre_open_paren;
    let may_have_paren = wrapped_custom_prop || pre_open_paren || pre_close_paren;

    // When the var()-wrap above fired, the value started with `--`, so the flag is
    // trivially true. Otherwise a value can still carry an interior `--` (e.g. a
    // pre-wrapped `var(--x)`), captured by `has_double_dash` above. INNER_TRIM_RE only
    // wraps its capture in parens and cannot add or remove `--`, so the flag stays valid
    // across that step (the fold runs before it, same as the old `contains("--")` did).
    let has_custom_prop = wrapped_custom_prop || has_double_dash;

    // Use Cow-aware replacement: only allocate when regex matches.
    // INNER_TRIM_RE = `\(\s*([^)]*?)\s*\)` requires a `(` to match; the only code
    // that can introduce a `(` before here is the var() wrap above. Probe the
    // post-wrap buffer so we skip the regex-engine setup on the common no-paren
    // values (`red`, `14px`, `$primary`, `0px`) — matching the existing
    // `if ret.contains(',')` / `if ret.contains("rgba(")` guard style below.
    // Every match keeps what it encloses and only drops the whitespace right
    // inside its parentheses, so it changes nothing where whitespace neither
    // follows a `(` nor precedes a `)`.
    if has_open_paren && pads_parenthesis(ret.as_bytes()) {
        let replaced = INNER_TRIM_RE.replace_all(&ret, "(${1})");
        if let std::borrow::Cow::Owned(s) = replaced {
            ret = s;
        }
    }

    // Skip RM_MINUS_ZERO_RE for values containing CSS custom property references
    // to preserve names like --var-0 (the -0 should not be converted to 0)
    // Every match starts with `-0`.
    if !has_custom_prop && ret.contains("-0") {
        let replaced = RM_MINUS_ZERO_RE.replace_all(&ret, "0${1}");
        if let std::borrow::Cow::Owned(s) = replaced {
            ret = s;
        }
    }
    // NUM_TRIM_RE = `(\d(unit)?)\s+(\d)` needs `\s+` to match. `value` was
    // trim()-ed above so only interior whitespace can remain; a value with none
    // (`red`, `14px`, `0px`, `$primary`) can never match — skip the regex pass.
    // `\s` in regex_lite is ASCII-only (`[ \t\n\r\x0b\x0c]`), so an ASCII byte
    // scan is a sound (and cheaper, non-Unicode) gate matching the sibling scans.
    // A match only changes the whitespace it joins numbers across into one
    // space, so it changes nothing where every whitespace is a lone space.
    if ret.bytes().any(|b| b.is_ascii_whitespace()) && uneven_space(ret.as_bytes()) {
        let replaced = NUM_TRIM_RE.replace_all(&ret, "${1} ${3}");
        if let std::borrow::Cow::Owned(s) = replaced {
            ret = s;
        }
    }

    // A match only drops the whitespace around a comma.
    if ret.contains(',') && pads_comma(ret.as_bytes()) {
        let replaced = F_SPACE_RE.replace_all(&ret, ",");
        if let std::borrow::Cow::Owned(s) = replaced {
            ret = s;
        }
    }
    if ret.contains("rgba(") {
        let replaced = F_RGBA_RE.replace_all(&ret, |c: &regex_lite::Captures| {
            match (
                c[1].parse::<i32>(),
                c[2].parse::<i32>(),
                c[3].parse::<i32>(),
                c[4].parse::<f32>(),
            ) {
                (Ok(r), Ok(g), Ok(b), Ok(a)) => format!(
                    "#{:02X}{:02X}{:02X}{:02X}",
                    r,
                    g,
                    b,
                    (a * 255.0).round() as i32
                ),
                _ => c[0].to_string(),
            }
        });
        if let std::borrow::Cow::Owned(s) = replaced {
            ret = s;
        }
    }
    if ret.contains("rgb(") {
        let replaced = F_RGB_RE.replace_all(&ret, |c: &regex_lite::Captures| {
            match (
                c[1].parse::<i32>(),
                c[2].parse::<i32>(),
                c[3].parse::<i32>(),
            ) {
                (Ok(r), Ok(g), Ok(b)) => format!("#{r:02X}{g:02X}{b:02X}"),
                _ => c[0].to_string(),
            }
        });
        if let std::borrow::Cow::Owned(s) = replaced {
            ret = s;
        }
    }
    // Detect `#` and `0` in a SINGLE byte pass, replacing the two back-to-back
    // full-string `contains('#')` / `contains('0')` scans below. Both booleans
    // gate the same branches as before, so output is byte-identical; the fold
    // just avoids a redundant O(n) traversal on every value (e.g. `14px` used to
    // pay two scans to find neither, `#FF0000` two scans that overlap).
    // Also track `.` in the same byte pass: DOT_ZERO_RE (`(\b|,)-?0\.0+([^\d])`)
    // and F_DOT_RE (`(\b|,)0\.(\d+)`) both syntactically REQUIRE a literal `.` to
    // match, so a dot-free value (`0px`, `#FF0000`, `10px 0`, `translate(0px, 0px)`)
    // can never match either — yet the `has_zero` block used to run both full
    // regex `replace_all` passes on every zero-bearing value. Gate them on
    // `has_dot` so the common no-dot zero values skip two NFA executions. Output
    // is byte-identical: neither regex can alter a string with no `.`.
    let (has_hash, has_zero, has_dot) = ret.bytes().fold((false, false, false), |(h, z, d), b| {
        (h || b == b'#', z || b == b'0', d || b == b'.')
    });
    if has_hash {
        let replaced = COLOR_HASH.replace_all(&ret, |c: &regex_lite::Captures| {
            if c.get(0)
                .is_some_and(|m| in_url(&ret.as_bytes()[..m.start()]))
            {
                c[0].to_string()
            } else {
                optimize_color(&c[1])
            }
        });
        if let std::borrow::Cow::Owned(s) = replaced {
            ret = s;
        }
    }
    if has_zero {
        // DOT_ZERO_RE and F_DOT_RE both require a `.`; keep them first (preserving
        // the original replacement order) but only when a `.` is present.
        // Both read a `0.`, which the first can leave behind, so each probes
        // the value as it is when it runs.
        if has_dot {
            if ret.contains("0.") {
                let replaced = DOT_ZERO_RE.replace_all(&ret, "${1}0${2}");
                if let std::borrow::Cow::Owned(s) = replaced {
                    ret = s;
                }
            }
            if ret.contains("0.") {
                let replaced = F_DOT_RE.replace_all(&ret, "${1}.${2}");
                if let std::borrow::Cow::Owned(s) = replaced {
                    ret = s;
                }
            }
        }
        // Every match is a `0` followed by a unit.
        if zero_before_unit(ret.as_bytes()) {
            let mut math = MathScan::default();
            let replaced = ZERO_RE.replace_all(&ret, |c: &regex_lite::Captures| {
                // A math function takes a length or a percentage and no bare
                // `0` beside it: `calc(1px - var(--a,0))` is not valid.
                let (start, end) = c.get(0).map_or((0, 0), |zero| (zero.start(), zero.end()));
                // The last digit of a decimal such as `1.0px` is no zero
                if c[1].is_empty() && ret[..start].ends_with('.') {
                    return c[0].to_string();
                }
                let unit = if math.holds(ret.as_bytes(), end) {
                    &c[2]
                } else {
                    ""
                };
                format!("{}0{unit}", &c[1])
            });
            if let std::borrow::Cow::Owned(s) = replaced {
                ret = s;
            }
        }

        // Every ZERO_PERCENT_FUNCTION token ends in '(', so a value with no '('
        // can never match. Skip the lowercase allocation and scan entirely on the
        // common no-paren path (colors like #FF0000, plain lengths like `10px 0`).
        // When a '(' is present, allocate the lowercase copy once and let the
        // per-token `lower.match_indices(f)` loop below no-op on non-matching tokens —
        // that loop already performs the definitive scan, so a separate
        // case-insensitive pre-scan (formerly `any(contains_ci)`) would only
        // duplicate the work it does.
        if ret.contains('(') {
            // Lowercase ONCE for case-insensitive function-name matching. The
            // previous version re-lowercased `ret` after every modified token
            // (a full-string heap allocation per math function), which is pure
            // churn on multi-function values like `clamp(...) + min(...)`.
            //
            // Instead, collect every zero position to convert across ALL matched
            // functions against this single immutable `lower`, then apply them to
            // `ret` in one back-to-front pass. This is byte-identical to the old
            // per-token refresh: replacements only ever insert a `%` immediately
            // after a top-level `0`, and a convertible `0` is by construction never
            // digit-adjacent (a `0` next to another digit is skipped), so an
            // inserted `%` can never sit beside another convertible `0` nor change
            // any later depth/zero scan. Applying the collected indices highest-first
            // keeps every earlier (lower) index valid despite the +1 byte growth.
            let lower = ret.to_lowercase();
            let bytes = lower.as_bytes();
            let mut zero_idx: Vec<usize> = Vec::with_capacity(2);
            for f in &ZERO_PERCENT_FUNCTION {
                for (start, _) in lower.match_indices(f) {
                    if start
                        .checked_sub(1)
                        .is_some_and(|before| is_word(bytes[before]))
                    {
                        continue;
                    }
                    let index = start + f.len();
                    let mut depth: i32 = 0;
                    for i in index..bytes.len() {
                        match bytes[i] {
                            b'(' => depth += 1,
                            b')' if depth == 0 => break,
                            b')' => depth -= 1,
                            b'0' if depth == 0
                                && (i == 0 || !bytes[i - 1].is_ascii_digit())
                                // One with a unit is complete as it is
                                && bytes
                                    .get(i + 1)
                                    .is_none_or(|&next| !next.is_ascii_alphanumeric() && next != b'%') =>
                            {
                                zero_idx.push(i);
                            }
                            _ => {}
                        }
                    }
                }
            }
            if !zero_idx.is_empty() {
                // Apply highest-index-first so earlier indices stay valid as each
                // `0` grows to `0%` (+1 byte). Dedup guards against the same top-level
                // `0` being collected by two overlapping function matches.
                zero_idx.sort_unstable();
                zero_idx.dedup();
                for i in zero_idx.iter().rev() {
                    ret.replace_range((*i)..=(*i), "0%");
                }
            }
        }
    }
    // remove ; from dynamic value. Every SEMI_SUFFIXES entry contains `;`, so a
    // value with no `;` can never match — skip the 4 strip_suffix probes entirely.
    // `saw_semi` was folded from the SAME post-wrap byte scan above (no later pass can
    // add a `;`), so this reuses that result instead of a fresh `contains(';')` scan.
    //
    // Do NOT `break` after a match. A template value can arrive carrying BOTH an
    // inner `;` before its closing backtick AND the appended statement terminator —
    // e.g. ``` `${color};`; ```. Entry 0 (`;`) strips the bare terminator, leaving
    // `` `${color};` `` whose inner `;` only the backtick entry can strip. The
    // suffixes are therefore NOT mutually exclusive at the end of such a value, so
    // every entry must get a turn (a premature `break` regressed the
    // `remove_semicolon` case). At most one strip fires per entry, and any strip
    // leaves `ret` ending in `str_symbol`/`)`, so the pass still terminates.
    //
    // A `'` or `"` string never reaches this pass: it is masked, so a `;` inside one
    // is data and only the `;` after it is a terminator.
    if saw_semi {
        for (str_symbol, suffix_without_paren, suffix_with_paren) in SEMI_SUFFIXES {
            if let Some(stripped) = ret.strip_suffix(suffix_without_paren) {
                let base = stripped.trim_end_matches(';');
                let mut new_ret = String::with_capacity(base.len() + str_symbol.len());
                new_ret.push_str(base);
                new_ret.push_str(str_symbol);
                ret = new_ret;
            } else if let Some(stripped) = ret.strip_suffix(suffix_with_paren) {
                let base = stripped.trim_end_matches(';');
                let mut new_ret = String::with_capacity(base.len() + str_symbol.len() + 1);
                new_ret.push_str(base);
                new_ret.push_str(str_symbol);
                new_ret.push(')');
                ret = new_ret;
            }
        }
    }

    // Single pass to detect unbalanced parens: accumulate depth over the whole
    // string while tracking whether any paren was seen. This folds the former
    // two-probe guard (`ret.contains('(') || ret.contains(')')` — up to two full
    // byte scans) into the SAME loop that already scans every byte, so the common
    // no-paren values (`red`, `14px`, `$primary`, `0px`, `#FF0000`) pay exactly
    // one scan instead of two, and the `saw_paren` fast-out preserves the "no
    // paren ⇒ no mutation" behavior. Byte-identical output.
    //
    // `may_have_paren` gates the scan entirely: it was seeded `true` for any value
    // that ever held a `(` or `)` (and only ever set, never cleared), so a `false`
    // flag PROVES `ret` is paren-free and the scan can only ever no-op. The common
    // paren-free values skip this whole-string traversal.
    if may_have_paren {
        let mut depth: i32 = 0;
        let mut saw_paren = false;
        for b in ret.bytes() {
            if b == b'(' {
                depth += 1;
                saw_paren = true;
            } else if b == b')' {
                depth -= 1;
                saw_paren = true;
            }
        }
        if saw_paren {
            if depth < 0 {
                ret.insert_str(0, &"(".repeat(depth.unsigned_abs() as usize));
            } else if depth > 0 {
                for _ in 0..depth {
                    ret.push(')');
                }
            }
        }
    }
    ret
}

/// Whether `byte` is whitespace to a regex: `\s` is ASCII `[\t\n\v\f\r ]`
const fn is_regex_space(byte: u8) -> bool {
    matches!(byte, b'\t' | b'\n' | b'\x0B' | b'\x0C' | b'\r' | b' ')
}

/// Whether whitespace follows a `(` of `bytes` or precedes a `)`
fn pads_parenthesis(bytes: &[u8]) -> bool {
    bytes.windows(2).any(|pair| {
        (pair[0] == b'(' && is_regex_space(pair[1])) || (is_regex_space(pair[0]) && pair[1] == b')')
    })
}

/// Whether whitespace is beside a comma of `bytes`
fn pads_comma(bytes: &[u8]) -> bool {
    bytes.windows(2).any(|pair| {
        (pair[0] == b',' && is_regex_space(pair[1])) || (is_regex_space(pair[0]) && pair[1] == b',')
    })
}

/// Whether the end of `bytes` is in an unquoted `url()`, where a `#` starts the
/// case-sensitive id of `url(#id)` or `url(file.svg#id)` and no color
fn in_url(bytes: &[u8]) -> bool {
    bytes
        .iter()
        .rposition(|byte| matches!(byte, b'(' | b')'))
        .is_some_and(|last| {
            bytes[last] == b'(' && bytes[..last].to_ascii_lowercase().ends_with(b"url")
        })
}

/// Whether `bytes` holds whitespace other than lone spaces
fn uneven_space(bytes: &[u8]) -> bool {
    bytes
        .iter()
        .any(|&byte| is_regex_space(byte) && byte != b' ')
        || bytes
            .windows(2)
            .any(|pair| is_regex_space(pair[0]) && is_regex_space(pair[1]))
}

/// Whether a `0` of `bytes` starts a word and is followed by the first letter
/// of a unit `ZERO_RE` drops (`px`, `em`, `rem`, `vh`, `%`, `dvh`, `mm`, `cm`,
/// `in`, `lh`, ...): whatever comes before its `0`, a match puts it at the
/// start, after a `-`, or after one of `,`, `(`, whitespace or another
/// boundary, none of which is an ASCII word character
fn zero_before_unit(bytes: &[u8]) -> bool {
    bytes.iter().enumerate().any(|(index, &byte)| {
        byte == b'0'
            && bytes
                .get(index + 1)
                .is_some_and(|unit| b"perv%dmcil".contains(unit))
            && index
                .checked_sub(1)
                .is_none_or(|before| !is_word(bytes[before]))
    })
}

/// Follows the parentheses of a value from its start, to tell what is in a math
/// function (`calc()`, `max()`, ...) at any depth, as in the `var()` of one
#[derive(Default)]
struct MathScan {
    /// Where the scan is
    index: usize,
    /// How many parentheses are open there
    depth: usize,
    /// How many were open before the outermost math function that is open there
    math: Option<usize>,
}

impl MathScan {
    /// Whether the end of `bytes[..end]` is in a math function. An `end` is
    /// never before the one of the last call.
    fn holds(&mut self, bytes: &[u8], end: usize) -> bool {
        while self.index < end {
            match bytes[self.index] {
                b'(' => {
                    if self.math.is_none() && opens_math(&bytes[..=self.index]) {
                        self.math = Some(self.depth);
                    }
                    self.depth += 1;
                }
                b')' => {
                    self.depth = self.depth.saturating_sub(1);
                    if self.math == Some(self.depth) {
                        self.math = None;
                    }
                }
                _ => {}
            }
            self.index += 1;
        }
        self.math.is_some()
    }
}

/// Whether `bytes` end in the name of a math function and its `(`, and not in
/// a longer name such as `minmax(`
fn opens_math(bytes: &[u8]) -> bool {
    ZERO_PERCENT_FUNCTION.iter().any(|name| {
        bytes.len().checked_sub(name.len()).is_some_and(|start| {
            bytes[start..].eq_ignore_ascii_case(name.as_bytes())
                && !bytes[..start].last().is_some_and(|&before| is_word(before))
        })
    })
}

/// Whether `byte` is a word character to a regex: `\w` is ASCII `[0-9A-Za-z_]`
const fn is_word(byte: u8) -> bool {
    byte.is_ascii_alphanumeric() || byte == b'_'
}

fn optimize_color(value: &str) -> String {
    // `value` is an ASCII hex capture (`COLOR_HASH` = `#([0-9a-fA-F]+)`), so
    // ASCII-only uppercasing is correct and skips the Unicode-aware casing tables.
    // Build the result in one pass into a fresh buffer seeded with '#', so the
    // collapse branches push the final bytes directly and we avoid both the
    // clear/re-push churn and the front `insert(0, '#')` memmove.
    let bytes = value.as_bytes();
    let mut out = String::with_capacity(value.len() + 1);
    out.push('#');

    // Uppercase a single ASCII hex byte (a-f -> A-F, digits/A-F unchanged).
    let up = |b: u8| b.to_ascii_uppercase();

    match bytes.len() {
        6 if bytes[0].eq_ignore_ascii_case(&bytes[1])
            && bytes[2].eq_ignore_ascii_case(&bytes[3])
            && bytes[4].eq_ignore_ascii_case(&bytes[5]) =>
        {
            out.push(up(bytes[0]) as char);
            out.push(up(bytes[2]) as char);
            out.push(up(bytes[4]) as char);
        }
        8 => {
            // Collapse the two former `len()==8` arms into one, evaluating each
            // pair-equality and the trailing-alpha opacity ONCE. Order is preserved:
            // the nibble-duplication collapse (`#RRGGBBAA→#RGB(A)`) is still tried
            // BEFORE the opaque `#RRGGBBFF→#RRGGBB` collapse, so load-bearing cases
            // like `#ff0000ff → #F00` stay byte-identical. Previously a non-nibble
            // opaque color re-ran the opacity check after the four failed
            // `eq_ignore_ascii_case` comparisons; now `alpha_opaque` is computed once.
            let alpha_opaque = up(bytes[6]) == b'F' && up(bytes[7]) == b'F';
            if bytes[0].eq_ignore_ascii_case(&bytes[1])
                && bytes[2].eq_ignore_ascii_case(&bytes[3])
                && bytes[4].eq_ignore_ascii_case(&bytes[5])
                && bytes[6].eq_ignore_ascii_case(&bytes[7])
            {
                out.push(up(bytes[0]) as char);
                out.push(up(bytes[2]) as char);
                out.push(up(bytes[4]) as char);
                // A trailing `F` alpha pair (fully opaque) collapses away entirely.
                // `bytes[6]==bytes[7]` here, so `alpha_opaque` == `up(bytes[6])=='F'`.
                if !alpha_opaque {
                    out.push(up(bytes[6]) as char);
                }
            } else if alpha_opaque {
                for &b in &bytes[..6] {
                    out.push(up(b) as char);
                }
            } else {
                for &b in bytes {
                    out.push(up(b) as char);
                }
            }
        }
        4 if up(bytes[3]) == b'F' => {
            for &b in &bytes[..3] {
                out.push(up(b) as char);
            }
        }
        _ => {
            for &b in bytes {
                out.push(up(b) as char);
            }
        }
    }

    out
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
    #[case("calc((0px + 10px) * 2)", "calc((0px + 10px) * 2)")]
    #[case("calc(1px - -0px)", "calc(1px - 0px)")]
    #[case("max(0.0px, 1px)", "max(0px,1px)")]
    #[case("max(0%, 1px)", "max(0%,1px)")]
    #[case(
        "rotate(calc(0deg + var(--turn, 0deg)))",
        "rotate(calc(0deg + var(--turn,0deg)))"
    )]
    #[case("calc(0s + 1s)", "calc(0s + 1s)")]
    #[case("calc(-1px * var(--room, 0))", "calc(-1px * var(--room,0))")]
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
    // rgba/rgb fallback paths when channel parsing fails
    // i32 overflow for r/g/b (> i32::MAX = 2_147_483_647) → falls back to original
    #[case("rgba(2147483648,0,0,0.5)", "rgba(2147483648,0,0,.5)")]
    #[case("rgb(2147483648,0,0)", "rgb(2147483648,0,0)")]
    // f32 parse failure for alpha (".") → falls back to original
    #[case("rgba(255,0,0,.)", "rgba(255,0,0,.)")]
    // whitespace other than a space between values
    #[case("10px\t20px", "10px 20px")]
    #[case("1px\n2px", "1px 2px")]
    #[case("1.0px", "1.0px")]
    #[case("10.0%", "10.0%")]
    #[case("1.0rem 2.0em", "1.0rem 2.0em")]
    #[case("calc(1.0px + 0px)", "calc(1.0px + 0px)")]
    #[case("1.0px 0px", "1.0px 0")]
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
    #[case(r"'a\'b' 0.50", r"'a\'b' .50")]
    #[case(r#"("(" 0px"#, r#"("(" 0)"#)]
    fn test_text_around_quoted_strings_is_optimized(#[case] input: &str, #[case] expected: &str) {
        assert_eq!(optimize_value(input), expected);
        assert_eq!(optimize_value(expected), expected);
    }

    /// Values each gate of `rewrite` reads: where a gate is false, its pass must
    /// give the value back unchanged
    const GATED: [&str; 24] = [
        "( 1px )",
        "(1px)",
        "a(b(c)",
        "calc(1px +\t2px)",
        "f(\x0B1)",
        "f(1\x0C)",
        "-0px",
        "0px",
        "1px 2px",
        "1px  2px",
        "1px\x0B2px",
        "1px\r\n2px",
        "a, b",
        "a ,b",
        "a,b",
        "0.0px",
        "0.5",
        "10.5px",
        "0.0.5",
        "10px",
        "0deg 0%",
        "0 0",
        "100ms",
        "rgba(0,0,0,0.5)",
    ];

    #[test]
    fn test_skipped_passes_change_nothing() {
        for value in GATED {
            let bytes = value.as_bytes();
            if !pads_parenthesis(bytes) {
                assert_eq!(INNER_TRIM_RE.replace_all(value, "(${1})"), value);
            }
            if !value.contains("-0") {
                assert_eq!(RM_MINUS_ZERO_RE.replace_all(value, "0${1}"), value);
            }
            if !uneven_space(bytes) {
                assert_eq!(NUM_TRIM_RE.replace_all(value, "${1} ${3}"), value);
            }
            if !pads_comma(bytes) {
                assert_eq!(F_SPACE_RE.replace_all(value, ","), value);
            }
            if !value.contains("0.") {
                assert_eq!(DOT_ZERO_RE.replace_all(value, "${1}0${2}"), value);
                assert_eq!(F_DOT_RE.replace_all(value, "${1}.${2}"), value);
            }
            if !zero_before_unit(bytes) {
                assert_eq!(ZERO_RE.replace_all(value, "${1}0"), value);
            }
        }
    }

    #[rstest]
    #[case("( 1px)", true)]
    #[case("(1px\t)", true)]
    #[case("f(\x0B1)", true)]
    #[case("(1px)", false)]
    #[case("a (b", false)]
    fn test_pads_parenthesis(#[case] value: &str, #[case] expected: bool) {
        assert_eq!(pads_parenthesis(value.as_bytes()), expected);
    }

    #[rstest]
    #[case("a, b", true)]
    #[case("a\r,b", true)]
    #[case("a,b", false)]
    #[case("a b,c", false)]
    fn test_pads_comma(#[case] value: &str, #[case] expected: bool) {
        assert_eq!(pads_comma(value.as_bytes()), expected);
    }

    #[rstest]
    #[case("1px 2px", false)]
    #[case("1px  2px", true)]
    #[case("1px\t2px", true)]
    #[case("1px\x0B2px", true)]
    #[case("1px", false)]
    fn test_uneven_space(#[case] value: &str, #[case] expected: bool) {
        assert_eq!(uneven_space(value.as_bytes()), expected);
    }

    #[rstest]
    #[case("0px", true)]
    #[case("1px -0em", true)]
    #[case("a,0%", true)]
    #[case("é0px", true)]
    #[case("10%", false)]
    #[case("100ms", false)]
    #[case("x_0px", false)]
    #[case("0 0", false)]
    #[case("0", false)]
    fn test_zero_before_unit(#[case] value: &str, #[case] expected: bool) {
        assert_eq!(zero_before_unit(value.as_bytes()), expected);
    }

    #[rstest]
    #[case("( 1px  ,  2px )", "(1px,2px)")]
    #[case("a(b( c )", "a(b( c))")]
    #[case("1px2px", "1px2px")]
    #[case("0.0.5", ".5")]
    #[case("1px , -0px", "1px,0")]
    #[case("f(1)", "f(1)")]
    #[case("1px  2px", "1px 2px")]
    #[case("a ,b", "a,b")]
    #[case("calc( 1px +  -0px )", "calc(1px +  0px)")]
    #[case("rgba( 0 , 0 , 0 , 0.50 )", "#00000080")]
    #[case("0.0px 0.5em", "0 .5em")]
    #[case("translate( 0px, -0% )", "translate(0,0)")]
    fn test_gated_passes_still_run(#[case] input: &str, #[case] expected: &str) {
        assert_eq!(optimize_value(input), expected);
    }
}
