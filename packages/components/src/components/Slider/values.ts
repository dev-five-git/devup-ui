/** How many digits a number has after its point */
function decimals(value: number): number {
  const [digits, exponent] = String(value).split('e')
  const written = digits.split('.')[1]?.length ?? 0
  return Math.max(written - Number(exponent ?? 0), 0)
}

/** The closest value a slider can have: from `min` to `max`, a whole number of steps from `min` */
export function snap(
  value: number,
  min: number,
  max: number,
  step: number,
): number {
  if (max <= min) return min
  const inside = Math.min(Math.max(value, min), max)
  const steps = Math.round((inside - min) / step)
  // The last step may reach past the end
  const last = Math.floor((max - min) / step + 1e-9)
  const digits = Math.max(decimals(min), decimals(step))
  return Number((min + Math.min(steps, last) * step).toFixed(digits))
}

/** How long the longest value a slider can have is, as it is written */
export function longest(min: number, max: number, step: number): number {
  const digits = Math.max(decimals(min), decimals(step))
  return (
    Math.max(...[min, max].map((end) => Math.trunc(end).toString().length)) +
    (digits ? digits + 1 : 0)
  )
}

/** The number a user typed, with or without commas between its digits; NaN for anything else */
export function typedNumber(text: string): number {
  const digits = text.replaceAll(',', '').trim()
  return digits === '' ? Number.NaN : Number(digits)
}
