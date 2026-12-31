import { describe, expect, it } from 'bun:test'

import { clsx } from '../clsx'

describe('clsx', () => {
  it('should join the classes and leave out the missing ones', () => {
    expect(clsx('a', undefined, false, 'b c', null, '')).toBe('a b c')
    expect(clsx(undefined)).toBe('')
  })
})
