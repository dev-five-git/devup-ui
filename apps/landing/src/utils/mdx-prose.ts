/** What is read of a page of MDX: no headings, tables, code blocks or components, and no marks of Markdown */
export function getProse(mdx: string) {
  const code: string[] = []
  return (
    mdx
      .replaceAll('\r\n', '\n')
      .replace(/^ *```[\s\S]*?^ *```$/gmu, '')
      .replace(/^(?:import|export) [\s\S]*?(?=\n\n|$(?![\s\S]))/gmu, '')
      .replace(/^<([A-Z]\w*)[^\n]*\n[\s\S]*?^(?:\/>|<\/\1>)/gmu, '')
      .replace(/^(?:#{1,6} |\|).*$/gmu, '')
      .replace(/^ *-{3,}$/gmu, '')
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

/** The start of a text, up to the end of a word */
export function shorten(text: string, length: number) {
  if (text.length <= length) return text
  const end = Math.max(text.lastIndexOf(' ', length), length / 2)
  return `${text.slice(0, end).replace(/[\s.,]+$/u, '')}...`
}
