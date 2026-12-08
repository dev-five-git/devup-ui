import { describe, expect, it, mock } from 'bun:test'

import {
  type LoopUtilization,
  loopUtilization,
  nextTurn,
  whenQuiet,
} from '../quiet'

/** A loop busy the given share of the time over each check, in turn */
function loop(shares: number[]): LoopUtilization {
  let checks = 0
  return ((current, previous) => {
    if (current === undefined) return { idle: 0, active: 0, utilization: 0 }
    expect(previous).toBeDefined()
    const share = shares[checks++] ?? 0
    return { idle: 1 - share, active: share, utilization: share }
  }) as LoopUtilization
}

/** Resolves once `run` was called, checking every few ms for up to 10s */
const calledSoon = (run: ReturnType<typeof mock>) =>
  new Promise<void>((resolve, reject) => {
    const until = Date.now() + 10_000
    const check = () => {
      if (run.mock.calls.length > 0) resolve()
      else if (Date.now() > until) reject(new Error('never called'))
      else setTimeout(check, 5)
    }
    check()
  })

const turns = (count: number) =>
  new Promise<void>((resolve) => {
    let left = count
    const next = () => (--left > 0 ? setTimeout(next, 15) : resolve())
    setTimeout(next, 15)
  })

describe('whenQuiet', () => {
  it('runs once the loop was quiet over two checks in a row', async () => {
    // Given a loop that is busy, quiet once, busy again, then quiet
    const run = mock()
    // When
    whenQuiet(run, loop([0.9, 0.1, 0.5, 0.2, 0.29]))
    await turns(3)
    // Then it has not been quiet twice in a row yet
    expect(run).not.toHaveBeenCalled()
    await calledSoon(run)
    await turns(2)
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('stops waiting when asked', async () => {
    const run = mock()
    const stop = whenQuiet(run, loop([]))
    stop()
    await turns(4)
    expect(run).not.toHaveBeenCalled()
  })

  it('runs on the next turn where the runtime cannot tell how busy it is', async () => {
    const run = mock()
    expect(loopUtilization({})).toBeNull()
    whenQuiet(run, loopUtilization({}))
    expect(run).not.toHaveBeenCalled()
    await new Promise((resolve) => setImmediate(resolve))
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('measures the loop of the runtime it runs on', async () => {
    const run = mock()
    whenQuiet(run)
    await calledSoon(run)
    await turns(2)
    expect(run).toHaveBeenCalledTimes(1)
  })
})

describe('nextTurn', () => {
  it('runs on the next turn unless stopped', async () => {
    const run = mock()
    const stopped = mock()
    nextTurn(run)
    nextTurn(stopped)()
    await new Promise((resolve) => setImmediate(resolve))
    expect(run).toHaveBeenCalledTimes(1)
    expect(stopped).not.toHaveBeenCalled()
  })
})
