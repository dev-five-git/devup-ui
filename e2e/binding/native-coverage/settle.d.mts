export interface UncoveredLine {
  file: string
  line: number
  text: string
}

export function settle(
  xml: string,
  read: (file: string) => string,
): { uncovered: UncoveredLine[]; xml: string }
