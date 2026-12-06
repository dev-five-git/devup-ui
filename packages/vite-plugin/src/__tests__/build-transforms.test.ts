import { describe, expect, it } from 'bun:test'

import { createBuildTransforms } from '../build-transforms'

describe('createBuildTransforms', () => {
  const key = { code: 'a', config: 1, reservation: 2 }
  const transform = { result: { code: 'out' }, dependencies: ['/dep.ts'] }

  it('returns a transform for the same id under the same key', () => {
    const transforms = createBuildTransforms<{ code: string }>()
    transforms.set('/a.tsx', key, transform)
    expect(transforms.get('/a.tsx', { ...key })).toEqual(transform)
    expect(transforms.get('/b.tsx', key)).toBeUndefined()
  })

  it.each([
    ['code', { code: 'b' }],
    ['config', { config: 3 }],
    ['reservation', { reservation: 4 }],
  ])('misses once the %s changes', (_, change) => {
    const transforms = createBuildTransforms<{ code: string }>()
    transforms.set('/a.tsx', key, transform)
    expect(transforms.get('/a.tsx', { ...key, ...change })).toBeUndefined()
  })

  it('keeps its own copy of the dependencies', () => {
    const transforms = createBuildTransforms<{ code: string }>()
    const dependencies = ['/dep.ts']
    transforms.set('/a.tsx', key, { result: { code: 'out' }, dependencies })
    dependencies.push('/later.ts')
    expect(transforms.get('/a.tsx', key)?.dependencies).toEqual(['/dep.ts'])
  })

  it('forgets every transform once cleared', () => {
    const transforms = createBuildTransforms<{ code: string }>()
    transforms.set('/a.tsx', key, transform)
    transforms.clear()
    expect(transforms.get('/a.tsx', key)).toBeUndefined()
  })
})
