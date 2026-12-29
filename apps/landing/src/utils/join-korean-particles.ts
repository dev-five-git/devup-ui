interface Node {
  type: string
  tagName?: string
  value?: string
  children?: Node[]
}

/** U+2060: nothing is seen of it, and no line breaks at it */
const WORD_JOINER = '\u2060'
const INLINE = new Set(['a', 'code', 'del', 'em', 'span', 'strong'])
/** A line may break after these, but at the end of a piece of code */
const SEPARATOR = /[/·–—]/u

/**
 * Korean puts a particle right after a word, as in `css()`를. `word-break: keep-all` keeps the two together after a
 * letter or a number only, so Chromium breaks the line after a bracket or a quote. This joins them.
 */
export default function joinKoreanParticles() {
  return (tree: Node) => {
    let before = ''
    let afterCode = false

    const visit = (node: Node, inCode: boolean) => {
      if (node.type === 'text' && node.value) {
        if (!inCode)
          node.value = node.value.replace(
            /(^|[^\p{L}\p{N}\s])(?=[가-힣])/gu,
            (found) => {
              const last = found || before
              const breaks =
                /^[\p{L}\p{N}\s]?$/u.test(last) ||
                (SEPARATOR.test(last) && (found !== '' || !afterCode))
              return breaks ? found : found + WORD_JOINER
            },
          )
        before = node.value.at(-1)!
        afterCode = inCode
        return
      }
      if (node.tagName === 'pre') return
      const inline =
        node.type === 'mdxJsxTextElement' || INLINE.has(node.tagName ?? '')
      if (!inline) before = ''
      for (const child of node.children ?? [])
        visit(child, inCode || node.tagName === 'code')
      if (!inline) before = ''
    }

    visit(tree, false)
  }
}
