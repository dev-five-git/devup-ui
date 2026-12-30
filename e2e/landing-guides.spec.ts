import { globSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { expect, test } from '@playwright/test'

const root = resolve('apps/landing/src/app/(detail)')
const guides = globSync('docs/**/page*.mdx', { cwd: root })
  .map((file) => ({
    path: file
      .replaceAll('\\', '/')
      .replace(/^(.+)\/page(?:\.(ja|ko))?\.mdx$/u, (_, path, locale) =>
        locale ? `/${locale}/${path}` : `/${path}`,
      ),
    tables: readFileSync(resolve(root, file), 'utf8').match(
      /^\|(?: ?:?-+:? ?\|)+$/gmu,
    )?.length,
  }))
  .filter(({ tables }) => tables)

test('tables written in Markdown are tables', async ({ page }) => {
  expect(guides.length).toBeGreaterThan(0)
  for (const { path, tables } of guides) {
    await page.goto(path)
    await expect(page.locator('main table'), path).toHaveCount(tables!)
    await expect(
      page.locator('main p').filter({ hasText: /\| ?-{3,}/u }),
      path,
    ).toHaveCount(0)
  }
})

test('a cell of a table wraps, and the table scrolls by itself', async ({
  page,
}) => {
  for (const [width, limit] of [
    [360, 280],
    [480, 360],
    [1440, 360],
  ] as const) {
    await page.setViewportSize({ width, height: 900 })
    for (const { path } of guides) {
      await page.goto(path)
      await page.evaluate(() => document.fonts.ready)
      const { cells, fonts, over } = await page.evaluate(() => ({
        cells: [...document.querySelectorAll('main td > div')].map(
          ({ clientWidth, scrollWidth }) => Math.max(clientWidth, scrollWidth),
        ),
        fonts: [...document.querySelectorAll('main th, main td')].map(
          (cell) => getComputedStyle(cell).fontFamily.split(',')[0],
        ),
        over: document.documentElement.scrollWidth - innerWidth,
      }))
      const at = `${path} at ${width}`
      expect(Math.max(...cells), at).toBeLessThanOrEqual(limit)
      expect(new Set(fonts), at).toEqual(
        new Set([
          path.startsWith('/ja/') ? '"Pretendard JP Variable"' : 'Pretendard',
        ]),
      )
      expect(over, at).toBe(0)
    }
  }
})

test('both of a pair of names are on the screen', async ({ page }) => {
  for (const width of [360, 480, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const [path, count] of [
      ['/docs/api/style-props', 30],
      ['/ko/docs/api/style-props', 30],
      ['/docs/api/selector', 2],
      ['/ko/docs/api/selector', 2],
    ] as const) {
      await page.goto(path)
      await page.evaluate(() => document.fonts.ready)
      const tables = await page.locator('main table').evaluateAll((found) =>
        found.map((table) => ({
          over:
            table.parentElement!.scrollWidth - table.parentElement!.clientWidth,
          header: getComputedStyle(table.querySelector('th')!).fontFamily,
        })),
      )
      const at = `${path} at ${width}`
      expect(tables, at).toHaveLength(count)
      expect(
        tables.filter(({ over }) => over > 0),
        at,
      ).toEqual([])
      expect(new Set(tables.map(({ header }) => header)), at).toEqual(
        new Set(['Pretendard']),
      )
    }
  }
})

test('lists and small headings of the guides have their type', async ({
  page,
}) => {
  await page.goto('/ko/docs/figma-and-theme-integration/devup-json')
  const list = page.locator('main ul:not(nav ul)').first()
  await expect(list).toHaveCSS('padding-left', '24px')
  await expect(list.locator('li').first()).toHaveCSS('margin-top', '0px')
  const item = list.locator('li').nth(1)
  await expect(item).toHaveCSS('margin-top', '4px')
  await expect(item).toHaveCSS('font-family', 'Pretendard')
  await expect(item).toHaveCSS('font-size', '16px')

  const heading = page.locator('main h4').first()
  await expect(heading).toHaveCSS('font-family', 'Pretendard')
  await expect(heading).toHaveCSS('font-size', '24px')
  // Bold text in a heading is not bolder than the heading
  await expect(heading).toHaveCSS('font-weight', '600')
  await expect(heading.locator('strong')).toHaveCSS('font-weight', '600')
  await expect(page.locator('main h3 strong').first()).toHaveCSS(
    'font-weight',
    '700',
  )
})

test('the showcase and code beside code stay on the screen', async ({
  page,
}) => {
  for (const [width, columns] of [
    [479, 1],
    [480, 2],
    [767, 2],
    [768, 3],
  ] as const) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/ko/showcase')
    const cards = await page
      .locator('main a[target="_blank"]')
      .evaluateAll((links) =>
        links.map((link) => {
          const { left, right } = link.getBoundingClientRect()
          return { left, right }
        }),
      )
    expect(new Set(cards.map(({ left }) => left)).size, `${width}`).toBe(
      columns,
    )
    expect(Math.max(...cards.map(({ right }) => right))).toBeLessThan(width)

    await page.goto('/ko/docs/core-concepts/nm-base')
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
      `${width}`,
    ).toBe(0)
  }
})

test('names in the showcase are seen in the dark', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/showcase')
  await expect(
    page.locator('main').getByText('Devfive', { exact: true }),
  ).toHaveCSS('color', 'rgb(237, 237, 237)')
})
