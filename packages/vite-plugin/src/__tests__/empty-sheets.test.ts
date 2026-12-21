import { describe, expect, it } from 'bun:test'

import { dropEmptySheets } from '../empty-sheets'

describe('dropEmptySheets', () => {
  it('takes the empty sheets and their imports out of the bundle', () => {
    const chunk = {
      viteMetadata: { importedCss: new Set(['empty.css', 'base.css']) },
    }
    const bundle = {
      'empty.css': {},
      'base.css': {},
      'page.js': chunk,
      'plain.js': {},
      'no-css.js': { viteMetadata: {} },
    }

    dropEmptySheets(bundle, new Set(['empty.css']))

    expect(Object.keys(bundle)).toEqual([
      'base.css',
      'page.js',
      'plain.js',
      'no-css.js',
    ])
    expect([...chunk.viteMetadata.importedCss]).toEqual(['base.css'])
  })

  it('leaves a bundle without empty sheets as it is', () => {
    const imported = new Set(['base.css'])
    const bundle = {
      'base.css': {},
      'page.js': { viteMetadata: { importedCss: imported } },
    }

    dropEmptySheets(bundle, new Set())

    expect(Object.keys(bundle)).toEqual(['base.css', 'page.js'])
    expect([...imported]).toEqual(['base.css'])
  })
})
