/**
 * Settle the lines rustc records nothing for in a Cobertura report.
 *
 * Since 1.100, rustc records no count for the line that opens a block, such as
 * the head of a match arm, and for a few more. LLVM's own report leaves such a
 * line blank, but cargo-tarpaulin takes it from the source and reports it as
 * never run. Whether it ran still shows in the line that can only run after it,
 * so a line counts here only when that one ran. Any other line stays uncovered.
 */

const indentOf = (line) => line.length - line.trimStart().length

/** The hits proving that `number`, recorded with none, ran */
function provenHits(source, hits, number) {
  const line = source[number - 1]
  const next = source[number] ?? ''
  const following = hits.get(number + 1) ?? 0
  // The inside of what the line opens runs only once the line did
  if (/[{(]$/.test(line.trimEnd())) {
    for (let at = number + 1; at <= source.length; at++) {
      if (source[at - 1].trim() && indentOf(source[at - 1]) <= indentOf(line))
        return 0
      if (hits.has(at)) return hits.get(at)
    }
    return 0
  }
  // A guard is read once its pattern matched
  if (/^if\b/.test(next.trim())) return following
  // What follows a call in a chain runs once the call returned
  if (line.trim().startsWith('.') && !/^[)\]}]/.test(next.trim()))
    return following
  return 0
}

const rateOf = (lines) =>
  lines.length ? lines.filter((count) => count > 0).length / lines.length : 0

const withRate = (tag, lines) =>
  tag.replace(/line-rate="[^"]*"/, `line-rate="${rateOf(lines)}"`)

export function settle(xml, read) {
  const uncovered = []
  const total = []
  const settledXml = xml.replace(
    /(<package [^>]*>)(.*?)(<\/package>)/gs,
    (_, open, classes, close) => {
      const inPackage = []
      const body = classes.replace(
        /(<class [^>]*filename="([^"]*)"[^>]*>)(.*?)(<\/class>)/gs,
        (_, tag, file, lines, end) => {
          const source = read(file).split('\n')
          const hits = new Map(
            [...lines.matchAll(/<line number="(\d+)" hits="(\d+)"/g)].map(
              ([, number, count]) => [Number(number), Number(count)],
            ),
          )
          // From the bottom, so what a line opens is settled before the line
          for (const number of [...hits.keys()].sort((a, b) => b - a))
            if (!hits.get(number))
              hits.set(number, provenHits(source, hits, number))
          for (const [line, count] of hits)
            if (!count)
              uncovered.push({ file, line, text: source[line - 1].trim() })
          inPackage.push(...hits.values())
          return (
            withRate(tag, [...hits.values()]) +
            lines.replace(
              /<line number="(\d+)" hits="\d+"/g,
              (_, number) =>
                `<line number="${number}" hits="${hits.get(Number(number))}"`,
            ) +
            end
          )
        },
      )
      total.push(...inPackage)
      return withRate(open, inPackage) + body + close
    },
  )
  return {
    uncovered,
    xml: settledXml.replace(/<coverage [^>]*>/, (tag) =>
      withRate(tag, total).replace(
        /lines-covered="\d+"/,
        `lines-covered="${total.filter((count) => count > 0).length}"`,
      ),
    ),
  }
}
