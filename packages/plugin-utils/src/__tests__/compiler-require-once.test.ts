import { realpathSync } from 'node:fs'

import { expect, it, spyOn } from 'bun:test'

import { loadCompiler } from '../compiler'

it('asks for its own real path once, however often an engine is selected', () => {
  // Given: the engine was selected before
  const first = loadCompiler('native')
  const realpath = spyOn(realpathSync, 'native')
  try {
    // When: it is selected again, as a loader does for every module
    const again = [loadCompiler('native'), loadCompiler()]
    // Then: the same engine, without another look at the file system
    expect(again).toEqual([first, first])
    expect(realpath).not.toHaveBeenCalled()
  } finally {
    realpath.mockRestore()
  }
})
