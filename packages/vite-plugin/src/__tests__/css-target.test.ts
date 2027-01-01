import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, describe, expect, it, mock } from 'bun:test'
import type { UserConfig } from 'vite'

import {
  type CssBuildConfig,
  cssTargetKey,
  finishCss,
  lightningTargets,
  requireFromVite,
} from '../css-target'

const load = requireFromVite(import.meta.dir)
const MASK = '.a{mask-size:contain}'
const PREFIXED = '.a{-webkit-mask-size:contain;mask-size:contain}'

const finish = (css: string, config: CssBuildConfig, isRolldown = true) =>
  finishCss(css, config, load, isRolldown)

describe('finishCss', () => {
  it.each([true, 'lightningcss'] as const)(
    'prefixes for the target where Vite minifies with Lightning CSS (%p)',
    (cssMinify) => {
      expect(
        finish(MASK, { build: { cssMinify, cssTarget: ['chrome111'] } }),
      ).toBe(PREFIXED)
      expect(
        finish(MASK, { build: { cssMinify, cssTarget: ['chrome130'] } }),
      ).toBe(MASK)
    },
  )

  it.each([
    ['esbuild', true],
    [true, false],
  ] as const)(
    'hands the target to esbuild where Vite does (%p, Rolldown %p)',
    (cssMinify, isRolldown) => {
      const transformSync = mock(() => ({ code: PREFIXED }))
      const stub = mock((_name: string) => ({ transformSync }))
      const build = { cssMinify, cssTarget: 'chrome111' }
      expect(finishCss(MASK, { build }, stub, isRolldown)).toBe(PREFIXED)
      expect(stub).toHaveBeenCalledWith('esbuild')
      expect(transformSync).toHaveBeenCalledWith(MASK, {
        loader: 'css',
        minify: true,
        target: 'chrome111',
      })
      finishCss(
        MASK,
        { build: { cssMinify, cssTarget: false } },
        stub,
        isRolldown,
      )
      expect(transformSync).toHaveBeenLastCalledWith(MASK, {
        loader: 'css',
        minify: true,
        target: undefined,
      })
    },
  )

  it.each([
    ['without a config', MASK, undefined],
    ['where Vite does not minify', MASK, { build: { cssMinify: false } }],
    ['that is empty', '', { build: { cssMinify: true } }],
  ] as [string, string, CssBuildConfig | undefined][])(
    'leaves a sheet %s alone',
    (_, css, config) => {
      expect(finishCss(css, config, load, true)).toBe(css)
    },
  )

  it('keeps light-dark() unless it is asked for, and the license banner', () => {
    const build = { cssMinify: true, cssTarget: ['chrome111'] }
    const css = '/*! banner */.a{color:light-dark(red,#000)}'
    expect(finish(css, { build })).toBe(
      '/*! banner */\n.a{color:light-dark(red,#000)}',
    )
    const include = (
      load('lightningcss') as { Features: { LightDark: number } }
    ).Features.LightDark
    expect(
      finish(css, { build, css: { lightningcss: { include } } }),
    ).toContain('--lightningcss-light')
  })
})

describe('lightningTargets', () => {
  it('takes the lowest version of each browser', () => {
    expect(
      lightningTargets(['chrome120', 'es2020', 'ios16.4', 'safari13.1']),
    ).toEqual({
      chrome: 80 << 16,
      edge: 80 << 16,
      safari: (13 << 16) | (1 << 8),
      ios_saf: (14 << 16) | (5 << 8),
      firefox: 80 << 16,
      opera: 67 << 16,
    })
    expect(lightningTargets('es6')).toEqual(lightningTargets('es2015'))
  })

  it.each([undefined, false, 'esnext', ['node20'], 'es1999'])(
    'has no browsers for %p',
    (target) => {
      expect(lightningTargets(target)).toBeUndefined()
    },
  )
})

describe('cssTargetKey', () => {
  it('changes with what the sheet ships as', () => {
    const key = (cssTarget: string, include?: number) =>
      cssTargetKey({
        build: { cssMinify: true, cssTarget },
        css: { lightningcss: { include } },
      })
    expect(
      new Set([key('chrome111'), key('chrome130'), key('chrome111', 1)]).size,
    ).toBe(3)
    expect(cssTargetKey({ build: { cssTarget: 'chrome111' } })).toBe('')
    expect(cssTargetKey(undefined)).toBe('')
  })
})

describe('requireFromVite', () => {
  it('tells why a tool cannot be loaded', () => {
    expect(() => load('no-such-tool')).toThrow('no-such-tool')
  })
})

describe('vite build', () => {
  const dirs: string[] = []
  afterEach(() => {
    for (const dir of dirs.splice(0))
      rmSync(dir, { recursive: true, force: true })
  })

  function build(config: UserConfig): string {
    const root = mkdtempSync(join(tmpdir(), 'devup-ui-css-target-'))
    dirs.push(root)
    const result = spawnSync(
      process.execPath,
      [
        join(import.meta.dir, 'css-target-build.ts'),
        root,
        JSON.stringify(config),
      ],
      { encoding: 'utf8' },
    )
    expect(result.stderr).toBe('')
    return result.stdout
  }

  it('prefixes the emitted sheets for build.cssTarget', () => {
    const css = build({ build: { cssTarget: ['chrome111'] } })
    expect(css).toContain('-webkit-mask-size:contain;mask-size:contain')
    expect(css).toContain('light-dark(')
    expect(css).toStartWith('/*! devup-ui v')
  })

  it('adds no prefix the target does not need', () => {
    expect(build({ build: { cssTarget: ['chrome130'] } })).not.toContain(
      '-webkit-',
    )
  })
})
