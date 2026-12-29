/** MDX without code blocks, imports, exports and components of more than one line */
function withoutBlocks(mdx: string) {
  return mdx
    .replaceAll('\r\n', '\n')
    .replace(/^ *```[\s\S]*?^ *```$/gmu, '')
    .replace(/^(?:import|export) [\s\S]*?(?=\n\n|$(?![\s\S]))/gmu, '')
    .replace(/^<([A-Z]\w*)[^\n]*\n[\s\S]*?^(?:\/>|<\/\1>)/gmu, '')
}

/** Text without the marks of Markdown. Code in a sentence stays as a word of it */
function plain(markdown: string) {
  const code: string[] = []
  return (
    markdown
      // Tags and marks in code are words of the sentence
      .replace(/(`+)([\s\S]*?[^`])\1(?!`)/gu, (_, _ticks, text: string) => {
        code.push(text.trim())
        return `\0${code.length - 1}\0`
      })
      .replace(/\{\/\*[\s\S]*?\*\/\}/gu, '')
      .replace(/<\/?[a-zA-Z][^>]*>|\{' '\}/gu, ' ')
      .replace(/!?\[([^\]]*)\]\([^)]*\)/gu, '$1')
      .replace(/^ *(?:>|[-*+]|\d+\.) +/gmu, '')
      .replace(/\*\*|__|(?<![\p{L}\p{N}])[*_]|[*_](?![\p{L}\p{N}])/gu, '')
      .replace(/\\([^\w\s])/gu, '$1')
      .replace(/\0(\d+)\0/gu, (_, index: string) => code[Number(index)]!)
      .replace(/\s+/gu, ' ')
      .trim()
  )
}

const withoutLines = (mdx: string) =>
  mdx.replace(/^(?:#{1,6} |\|).*$/gmu, '').replace(/^ *-{3,}$/gmu, '')

/** What is read of a page of MDX: no headings, tables, code blocks or components, and no marks of Markdown */
export function getProse(mdx: string) {
  return plain(withoutLines(withoutBlocks(mdx)))
}

/** The sentences of a page: those of its text, then of its tables, then of the descriptions of props */
export function getSentences(mdx: string) {
  const page = withoutBlocks(mdx)
  const cells = [...page.matchAll(/^\|(.+)\|$/gmu)]
    .flatMap(([, row]) => row!.split(/(?<!\\)\|/u))
    .filter((cell) => !/^[ :-]*$/u.test(cell))
  const descriptions = [
    ...mdx.matchAll(/^ *description:\s*(['"`])((?:\\.|(?!\1)[\s\S])*)\1/gmu),
  ].map(([, , text]) => text!.replace(/\\([\s\S])/gu, '$1'))
  return [
    ...withoutLines(page).split(/\n\s*\n|\n(?= *(?:[-*+]|\d+\.) )/u),
    ...cells,
    ...descriptions,
  ].flatMap((block) =>
    plain(block)
      .split(
        /(?<=[.!?][)"”]?)(?<!\b(?:e\.g|i\.e|vs)\.)\s+|(?<=[。！？])(?![」）])/u,
      )
      .filter(Boolean),
  )
}

/** Kana, which only Japanese has. It has no spaces between its words */
export const isJapanese = (text: string) => /[\u3041-\u30ff]/u.test(text)

/** The start of a text, up to the end of a word */
export function shorten(text: string, length: number) {
  if (text.length <= length) return text
  const end = isJapanese(text)
    ? length
    : Math.max(text.lastIndexOf(' ', length), length / 2)
  return `${text.slice(0, end).replace(/[\s.,、。]+$/u, '')}...`
}
