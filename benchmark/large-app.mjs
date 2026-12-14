// Writes the generated source of the large-app benchmark fixtures.
//
// The other fixtures are one page, which hides what grows with an app: import
// resolution, barrels, constants read across modules, and the work done once per
// module. This app has ROUTES pages, each rendering COMPONENTS_PER_ROUTE of the
// COMPONENTS components through one barrel, all reading shared tokens.
//
//   node ../large-app.mjs   (from a fixture directory; files already up to date are left alone)
//   node ../large-app.mjs --styled
//   node ../large-app.mjs --tailwind
//   node ../large-app.mjs --tailwind --styled
//
// `--styled` writes the same app with one `styled(Link)` per component, where
// `Link` (next/link) is itself a component, so a fixture tracks how
// `styled(Component)` compiles. Without the flag the output is unchanged, so the
// history and baselines of the existing large fixtures stay comparable.
//
// `--tailwind` writes the same pages, components and styles with Tailwind
// utility classes: the control the large Devup UI apps are compared with. The
// shared tokens become `@theme` colors in global.css. Devup UI scales a number
// by 4 into pixels, which is the Tailwind spacing scale, so `p={8}` is `p-8`
// (32px) and the gap is `gap-*`; the radius and font size, which have no
// matching Tailwind scale, are arbitrary pixel values, and the second Devup UI
// breakpoint (480px) is `min-[480px]:`, as in the small Tailwind fixture.
//
// `--tailwind --styled` is the Tailwind twin of `--styled`: each component also
// renders one `next/link`, colored and without the underline as the styled
// app's `styled(Link)` is, so the styled app is compared with an app that
// renders the same links.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const ROUTES = 30
const COMPONENTS = 300
const COMPONENTS_PER_ROUTE = 10
const TONES = 20
const STYLED = process.argv.includes('--styled')
const TAILWIND = process.argv.includes('--tailwind')
const SPACE = { s: 4, m: 8, l: 16 }

const pad = (value, width) => String(value).padStart(width, '0')
const component = (index) => `C${pad(index, 3)}`
const tone = (index) =>
  `#${pad(((index * 0x0b3d17) % 0xffffff).toString(16), 6)}`

/** The values the styles of component `index` are made of */
function styles(index) {
  return {
    radius: 4 + (index % 8),
    gap: 2 + (index % 12),
    opacity: ((index % 9) + 1) / 10,
    tone: index % TONES,
    space: ['s', 'm', 'l'][index % 3],
    fontSize: 12 + (index % 10),
  }
}

function write(path, content) {
  const target = join(process.cwd(), 'src', path)
  if (existsSync(target) && readFileSync(target, 'utf8') === content) return
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, content)
}

const routes = Array.from({ length: ROUTES }, (_, route) => ({
  path: `r${pad(route, 2)}`,
  names: Array.from({ length: COMPONENTS_PER_ROUTE }, (_, offset) =>
    component((route * COMPONENTS_PER_ROUTE + offset) % COMPONENTS),
  ),
}))

function writeDevupUi() {
  const tones = Array.from(
    { length: TONES },
    (_, index) => `  t${index}: '${tone(index)}',`,
  )
  write(
    'tokens.ts',
    `export const tones = {\n${tones.join('\n')}\n} as const\n\nexport const space = { s: ${SPACE.s}, m: ${SPACE.m}, l: ${SPACE.l} } as const\n`,
  )

  for (let index = 0; index < COMPONENTS; index++) {
    const name = component(index)
    const style = styles(index)
    const link = STYLED ? `import Link from 'next/link'\n` : ''
    const anchor = STYLED
      ? `
const Anchor = styled(Link)({
  color: tones.t${(index + 1) % TONES},
  textDecoration: 'none',
})
`
      : ''
    const anchorElement = STYLED
      ? `          <Anchor href="/">link ${index}</Anchor>\n`
      : ''
    write(
      `components/${name}.tsx`,
      `import { Box, css, Flex, styled, Text } from '@devup-ui/react'
${link}
import { space, tones } from '../tokens'

const Frame = styled('section', {
  borderRadius: ${style.radius},
  p: space.m,
})
${anchor}
export function ${name}({ active }: { active?: boolean }) {
  return (
    <Frame>
      <Flex className={css({ gap: ${style.gap} })} flexDir={['column', 'row']}>
        <Box
          _hover={{ opacity: ${style.opacity} }}
          bg={tones.t${style.tone}}
          color={active ? '$text' : 'gray'}
          p={space.${style.space}}
        >
          <Text fontSize={[12, ${style.fontSize}]}>item ${index}</Text>
${anchorElement}        </Box>
      </Flex>
    </Frame>
  )
}
`,
    )
  }

  writePages(
    `import { Box } from '@devup-ui/react'`,
    (links) => `    <Box as="nav" p={4}>
${links}
    </Box>`,
  )
}

function writeTailwind() {
  write(
    'app/global.css',
    `@layer theme, base, components, utilities;
@import 'tailwindcss/theme.css' layer(theme);
@import 'tailwindcss/utilities.css' layer(utilities);

/* The generated sources are gitignored, which Tailwind skips unless they are named */
@source '../components';
@source './page.tsx';

@theme {
${Array.from({ length: TONES }, (_, index) => `  --color-t${index}: ${tone(index)};`).join('\n')}
}
`,
  )

  for (let index = 0; index < COMPONENTS; index++) {
    const name = component(index)
    const style = styles(index)
    const link = STYLED ? `import Link from 'next/link'\n\n` : ''
    const anchor = STYLED
      ? `          <Link className="text-t${(index + 1) % TONES} no-underline" href="/">link ${index}</Link>\n`
      : ''
    write(
      `components/${name}.tsx`,
      `${link}export function ${name}({ active }: { active?: boolean }) {
  return (
    <section className="rounded-[${style.radius * 4}px] p-${SPACE.m}">
      <div className="flex flex-col gap-${style.gap} min-[480px]:flex-row">
        <div
          className={\`bg-t${style.tone} p-${SPACE[style.space]} hover:opacity-${Math.round(style.opacity * 100)} \${active ? 'text-(--text)' : 'text-[gray]'}\`}
        >
          <span className="text-[48px] min-[480px]:text-[${style.fontSize * 4}px]">
            item ${index}
          </span>
${anchor}        </div>
      </div>
    </section>
  )
}
`,
    )
  }

  writePages(
    null,
    (links) => `    <nav className="p-4">
${links}
    </nav>`,
  )
}

/** The component barrel, one page per route and the index page linking them */
function writePages(indexImport, nav) {
  write(
    'components/index.ts',
    Array.from(
      { length: COMPONENTS },
      (_, index) =>
        `export { ${component(index)} } from './${component(index)}'`,
    ).join('\n') + '\n',
  )

  for (const { path, names } of routes) {
    write(
      `app/${path}/page.tsx`,
      `import { ${names.join(', ')} } from '@/components'

export default function Page() {
  return (
    <main>
${names.map((name, offset) => `      <${name} active={${offset % 2 === 0}} />`).join('\n')}
    </main>
  )
}
`,
    )
  }

  write(
    'app/page.tsx',
    `${indexImport ? `${indexImport}\n\n` : ''}export default function Page() {
  return (
${nav(routes.map(({ path }) => `      <a href="/${path}">${path}</a>`).join('\n'))}
  )
}
`,
  )
}

if (TAILWIND) writeTailwind()
else writeDevupUi()
