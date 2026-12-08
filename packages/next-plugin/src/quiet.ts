import { performance } from 'node:perf_hooks'

/** How busy the event loop may be over one check and still count as quiet */
const QUIET_UTILIZATION = 0.3
/** Checks in a row the event loop has to be quiet for */
const QUIET_CHECKS = 2
/** The time between two checks */
const CHECK_MS = 10

/** `performance.eventLoopUtilization` */
export type LoopUtilization = (
  current?: ReturnType<typeof performance.eventLoopUtilization>,
  previous?: ReturnType<typeof performance.eventLoopUtilization>,
) => ReturnType<typeof performance.eventLoopUtilization>

/** How busy the event loop is, as `perf` measures it, or `null` where it cannot */
export function loopUtilization(
  perf: Partial<Pick<typeof performance, 'eventLoopUtilization'>> = performance,
): LoopUtilization | null {
  return typeof perf.eventLoopUtilization === 'function'
    ? perf.eventLoopUtilization.bind(perf)
    : null
}

/** Run `run` on the event loop's next turn. Returns a function that stops waiting. */
export function nextTurn(run: () => void): () => void {
  const immediate = setImmediate(run)
  return () => clearImmediate(immediate)
}

/**
 * Run `run` once the event loop has gone quiet: once it was busy for less
 * than a third of the time over two checks in a row. Where the runtime cannot
 * tell how busy it is, `run` runs on the loop's next turn. Returns a function
 * that stops waiting.
 */
export function whenQuiet(
  run: () => void,
  utilization: LoopUtilization | null = loopUtilization(),
): () => void {
  if (!utilization) return nextTurn(run)
  let last = utilization()
  let quiet = 0
  let timer: NodeJS.Timeout
  const check = () => {
    const now = utilization()
    quiet =
      utilization(now, last).utilization < QUIET_UTILIZATION ? quiet + 1 : 0
    last = now
    if (quiet >= QUIET_CHECKS) run()
    else timer = setTimeout(check, CHECK_MS)
  }
  timer = setTimeout(check, CHECK_MS)
  return () => clearTimeout(timer)
}
