pub const CALLS: [&str; 34] = [
    "css(wheat, azure)",
    "css(azure, wheat)",
    "css({ color: 'green' }, wheat)",
    "css(wheat, { color: 'green' })",
    "css([wheat, azure])",
    "css(...[wheat, azure])",
    "css(wheat, null, undefined, false, azure)",
    "css(wheat, on && azure)",
    "css(on ? wheat : azure)",
    "css(wheat, on ? { color: 'pink' } : null)",
    "css(wheat, { color: on ? 'pink' : 'teal' })",
    "css(wheat, ext, azure)",
    "css(wheat, on ? 'plain' : azure)",
    "css(azure, wide)",
    "css(wide, { color: [null, 'x2'] })",
    "css(wheat, ordered)",
    "css(heading, body)",
    "css(chained, { color: 'gold' })",
    "css(wheat, { color: { a: 'red', b: 'blue' }[size] })",
    "css(wheat, on ? { color: { a: 'red' }[size] } : null)",
    "css(wheat, on || azure)",
    "css(wheat, ext ?? azure)",
    "css(wheat, null ?? azure)",
    "css(wheat, false ?? azure)",
    "css(azure || wheat)",
    "css(wheat, on || 'plain')",
    "css(wheat, { color: on ? 'a' : 'b', m: [1, 2], styleOrder: 2 })",
    "css(wheat, { color: { a: 'x' }[size], styleOrder: 2 })",
    "css(wheat, on ? { color: other ? 'a' : 'b' } : null)",
    "css(wheat, fade)",
    "css(wheat, { color: ['x', 'y'][idx], styleOrder: 2 })",
    "css(wheat, { color: 'pink' } || azure)",
    "css(wheat, undefined ?? azure)",
    "css(wheat, false ?? azure)",
];

pub fn source(case: usize) -> String {
    let call = CALLS[case - 1];
    format!(
        "import {{css, keyframes}} from '@devup-ui/core'
const wheat = css({{ color: 'wheat', _hover: {{ color: 'red' }} }})
const azure = css({{ color: 'azure', bg: 'bisque' }})
const wide = css({{ color: ['a1', 'b1'] }})
const ordered = css({{ color: 'navy', styleOrder: 3 }})
const heading = css({{ typography: 'heading' }})
const body = css({{ typography: 'body' }})
const chained = css(wheat, azure)
const fade = keyframes({{ from: {{ opacity: 0 }} }})
export const result = {call}
"
    )
}

pub const IMPORTED_BASE: &str = "import { css } from '@devup-ui/react';
const brand = 'teal';
export const base = css({ color: brand, _hover: { color: 'red' } });
export const danger = css({ color: 'crimson' });";

pub const IMPORTED_APP: &str = "import { css } from '@devup-ui/react';
import { base, danger } from './styles.ts';
export const a = css(base, danger);
export const b = css(danger, base, { m: 1 });";

pub const INLINE: &str = "import { css } from '@emotion/react';\nconst base = css({ color: 'green', margin: 4 });\nexport const a = (cond) => css(cond && css({ color: 'red' }), base);";
pub const TEXT: &str = "import { css } from '@emotion/react';\nconst mixin = css({ color: 'red', margin: 1 });\nexport const a = css`color: green; ${mixin}; padding: 2px;`;";
