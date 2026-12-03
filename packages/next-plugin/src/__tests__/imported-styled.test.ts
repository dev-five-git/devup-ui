import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

import * as wasm from '@devup-ui/wasm'
import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test'

import { withModuleResolver } from '../wasm'
import { assertImportedStyledRendering } from './imported-styled-render'

describe('styled components another module defines', () => {
  let root: string
  let cwd: ReturnType<typeof spyOn>

  const write = (path: string, code: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), code)
  }

  const extract = (file: string) =>
    wasm.codeExtractWithoutSourceMap(
      file,
      readFileSync(join(root, file), 'utf8'),
      '@devup-ui/react',
      '@devup-ui/react',
      true,
      false,
      false,
      { '@emotion/react': null, '@emotion/styled': 'styled' },
    )

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'devup-ui-imported-styled-'))
    write(
      'tsconfig.json',
      JSON.stringify({
        compilerOptions: { baseUrl: '.', paths: { '@/*': ['src/*'] } },
      }),
    )
    write(
      'src/Base.tsx',
      "import styled from '@emotion/styled'\nexport const Base = styled.div`color: red; padding: 4px;`\nexport const Dyn = styled.button`font-size: ${(p) => (p.big ? '20px' : '10px')};`\n",
    )
    write(
      'node_modules/@acme/ui/package.json',
      JSON.stringify({ name: '@acme/ui', exports: { '.': './src/index.js' } }),
    )
    write(
      'node_modules/@acme/ui/src/index.js',
      "import styled from '@emotion/styled'\nexport const Card = styled.section`border: 13px solid;`\n",
    )
    // The Next resolver names files relative to the project cwd; point it at
    // the fixture without changing the directory of the whole test process.
    cwd = spyOn(process, 'cwd').mockReturnValue(root)
    withModuleResolver(wasm)
  })

  afterEach(() => {
    cwd.mockRestore()
    rmSync(root, { recursive: true, force: true })
  })

  it('composes under the styles of the component using it', async () => {
    write(
      'src/App.tsx',
      "import styled from '@emotion/styled'\nimport { Base, Dyn } from '@/Base'\nimport { Card } from '@acme/ui'\nexport const A = styled(Base).attrs({ role: 'note' })`color: blue;`\nexport const B = styled(Dyn)`margin: 0;`\nexport const C = styled(Card)`border: 17px dotted;`\nexport const W = Base.withComponent('section')\n",
    )
    const app = extract('src/App.tsx')
    expect(app.code).not.toContain('DevupAs = Base')
    expect(app.code).not.toContain('() => Base')
    expect(app.code).not.toContain('DevupAs = Dyn')
    expect(app.code).not.toContain('() => Dyn')
    expect(app.code).not.toContain('DevupAs = Card')
    expect(app.code).not.toContain('() => Card')
    expect(app.code).toContain('DevupAs = "div"')
    expect(app.code).toContain('__devupStyledComponent("section"')
    expect(app.code).toContain('role="note"')
    expect([...app.dependencies].sort()).toEqual([
      'node_modules/@acme/ui/src/index.js',
      'src/Base.tsx',
    ])
    const css = wasm.getCss(null, false)
    expect(css).toContain('color:blue')
    expect(css).toContain('padding:4px')
    expect(css).toContain('border:17px dotted')
    expect(css).not.toContain('border:13px solid')
    const base = extract('src/Base.tsx')
    const card = extract('node_modules/@acme/ui/src/index.js')
    await assertImportedStyledRendering(
      { app: app.code, base: base.code, card: card.code },
      wasm.getCss(null, false),
    )
  })

  it('follows the definition when its module changes', () => {
    write(
      'src/App.tsx',
      "import styled from '@emotion/styled'\nimport { Base } from './Base'\nexport const A = styled(Base)`margin: 0;`\n",
    )
    const before = extract('src/App.tsx')
    write(
      'src/Base.tsx',
      "import styled from '@emotion/styled'\nexport const Base = styled.main`color: green;`\n",
    )
    const after = extract('src/App.tsx')
    expect(before.dependencies).toEqual(['src/Base.tsx'])
    expect(after.dependencies).toEqual(['src/Base.tsx'])
    expect(before.code).toContain('__devupStyledComponent("div"')
    expect(after.code).toContain('__devupStyledComponent("main"')
    expect(wasm.getCss(null, false)).toContain('color:green')
  })

  for (const singleCss of [false, true]) {
    for (const trigger of ['', "import { styled } from '@devup-ui/react'\n"]) {
      it.each([
        ["import { Dyn } from '@/Base'", 'Dyn', 'Dyn'],
        ["import * as UI from '@/Base'", 'UI', 'UI.Dyn'],
        [
          "import * as UI from '@/Base'",
          'UI',
          "((UI['Dyn'] as typeof UI.Dyn)!)",
        ],
      ])(
        `retargets an imported dynamic component with a shadow (${singleCss}, ${!!trigger}, %s)`,
        async (imported, shadow, receiver) => {
          // Given the same origin and resolver as the composing consumer.
          const source = `${trigger}${imported}\nexport function untouched(${shadow}) { return ${receiver}.withComponent('section') }\nexport const Retargeted = ${receiver}.withComponent('a')\n`
          const relevant = wasm.hasDevupUI(
            'src/Retargeted.tsx',
            source,
            '@devup-ui/react',
            { '@emotion/react': null, '@emotion/styled': 'styled' },
          )
          const compile = (file: string, code: string) =>
            wasm.codeExtractWithoutSourceMap(
              file,
              code,
              '@devup-ui/react',
              '@devup-ui/react',
              singleCss,
              false,
              false,
              { '@emotion/react': null, '@emotion/styled': 'styled' },
            )
          const transpiler = new Bun.Transpiler({
            loader: 'tsx',
            tsconfig: { compilerOptions: { jsx: 'react' } },
          })
          const preload = createRequire(import.meta.url).resolve(
            'bun-test-env-dom',
          )
          const testing = createRequire(preload).resolve(
            '@testing-library/react',
          )
          const react = pathToFileURL(
            createRequire(testing).resolve('react'),
          ).href
          const jsxRuntime = pathToFileURL(
            createRequire(testing).resolve('react/jsx-runtime'),
          ).href
          // The emitted modules are written under `dist`, which the coverage
          // of the packages ignores, as they are output and not their source
          const moduleUrl = (code: string) => {
            const javascript = transpiler
              .transformSync(
                code.replace(/^import ["'][^"']+\.css["'];?\s*$/gm, ''),
              )
              .replace(/from ["']react["']/g, `from ${JSON.stringify(react)}`)
              .replace(
                /from ["']react\/jsx-runtime["']/g,
                `from ${JSON.stringify(jsxRuntime)}`,
              )
              .replace(
                /from ["']@devup-ui\/react\/styled-component["']/g,
                () => `from ${JSON.stringify(styledComponent())}`,
              )
            const path = `dist/emitted-${code.length}-${Bun.hash(code)}.mjs`
            write(
              path,
              `import * as React from ${JSON.stringify(react)};\n${javascript}`,
            )
            return pathToFileURL(join(root, path)).href
          }
          // The styled component the emitted modules import, as the package
          // publishes it, reading the same React
          const styledComponent = () =>
            moduleUrl(
              readFileSync(
                join(import.meta.dir, '../../../react/src/styled-component.ts'),
                'utf8',
              ),
            )
          const origin = compile(
            'src/Base.tsx',
            readFileSync(join(root, 'src/Base.tsx'), 'utf8'),
          )
          const base = moduleUrl(origin.code)
          const original = await import(base)

          // When the complete emitted consumer module is evaluated and rendered.
          const emitted = compile('src/Retargeted.tsx', source)
          const compiled = await import(
            moduleUrl(
              emitted.code.replace(
                /from ["']@\/Base["']/g,
                `from ${JSON.stringify(base)}`,
              ),
            )
          )
          expect(emitted.dependencies).toEqual(['src/Base.tsx'])
          expect(emitted.code.match(/\.withComponent\(/g)).toHaveLength(1)
          const calls: string[] = []
          const sentinel = {
            withComponent: (tag: string) => {
              calls.push(tag)
              return 'shadow-result'
            },
          }
          expect(
            compiled.untouched(shadow === 'Dyn' ? sentinel : { Dyn: sentinel }),
          ).toBe('shadow-result')
          expect(calls).toEqual(['section'])
          const React = await import(react)
          const { render } = await import(pathToFileURL(testing).href)
          const css = [origin.cssFile, emitted.cssFile]
            .map((file) => {
              const number = /devup-ui-(\d+)\.css$/.exec(file ?? '')?.[1]
              return wasm.getCss(number ? Number(number) : null, false)
            })
            .join('\n')
          const ref = { current: null }
          for (const [Component, tag, big] of [
            [original.Base, 'DIV', undefined],
            [original.Dyn, 'BUTTON', false],
            [original.Dyn, 'BUTTON', true],
            [compiled.Retargeted, 'A', false],
            [compiled.Retargeted, 'A', true],
          ] as const) {
            const rendered = render(
              React.createElement(
                Component,
                {
                  ...(big === undefined ? {} : { big }),
                  ref,
                  className: 'caller',
                  style: { opacity: 0.5 },
                },
                'child',
              ),
            )
            try {
              // Then real React reaches the final host through origin-owned stages.
              const element = rendered.container.firstElementChild
              expect(element.tagName).toBe(tag)
              expect(ref.current).toBe(element)
              expect(element.textContent).toBe('child')
              expect(
                element.className
                  .split(' ')
                  .filter((name: string) => name === 'caller'),
              ).toHaveLength(1)
              expect(element.style.opacity).toBe('0.5')
              const declarations = element.className
                .split(' ')
                .flatMap((name: string) =>
                  [
                    ...css.matchAll(new RegExp(`\\.${name}\\{([^}]+)\\}`, 'g')),
                  ].map((match) => match[1]),
                )
                .join(';')
              const fontSize = /font-size:([^;}]+)/
                .exec(declarations)?.[1]
                ?.replace(
                  /var\((--[\w-]+)\)/g,
                  (_match: string, variable: string) =>
                    element.style.getPropertyValue(variable),
                )
              if (big === undefined) {
                expect(declarations).toMatch(/(?:^|;)color:red(?:;|$)/)
                expect(declarations).toMatch(/(?:^|;)padding:4px(?:;|$)/)
              } else {
                expect(fontSize).toBe(big ? '20px' : '10px')
              }
            } finally {
              rendered.unmount()
            }
          }
          expect(relevant).toBe(true)
        },
      )
    }
  }

  it('selects a component by the class its own module gives it', () => {
    write(
      'src/App.tsx',
      "import styled from '@emotion/styled'\nimport { Base } from './Base'\nexport const P = styled.div`${Base} { margin: 7123px; }`\n",
    )
    extract('src/App.tsx')
    const base = extract('src/Base.tsx')
    const selector = /\.[\w-]+ \.([\w-]+)\{margin:7123px/.exec(
      wasm.getCss(null, false),
    )
    const marker = selector?.[1]
    expect(marker).toBeDefined()
    expect(base.code).toContain(marker as string)
  })

  it('keeps a component it cannot read a runtime component', () => {
    write(
      'src/Link.tsx',
      "import styled from '@emotion/styled'\nimport Link from 'next/link'\nexport const Nav = styled(Link)`color: red;`\n",
    )
    write(
      'src/App.tsx',
      "import styled from '@emotion/styled'\nimport { Nav } from './Link'\nexport const A = styled(Nav)`color: blue;`\n",
    )
    const app = extract('src/App.tsx')
    expect(app.code).toContain('__devupStyledComponent(() => Nav, ')
    expect(app.dependencies).toEqual(['src/Link.tsx'])
  })
})
