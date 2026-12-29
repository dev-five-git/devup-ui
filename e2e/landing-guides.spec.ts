import { globSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { expect, test } from '@playwright/test'

const root = resolve('apps/landing/src/app/(detail)')
const guides = globSync('docs/**/page*.mdx', { cwd: root })
  .map((file) => ({
    path: file
      .replaceAll('\\', '/')
      .replace(/^(.+)\/page(?:\.(ko))?\.mdx$/u, (_, path, locale) =>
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
          (cell) => getComputedStyle(cell).fontFamily,
        ),
        over: document.documentElement.scrollWidth - innerWidth,
      }))
      const at = `${path} at ${width}`
      expect(Math.max(...cells), at).toBeLessThanOrEqual(limit)
      expect(new Set(fonts), at).toEqual(new Set(['Pretendard']))
      expect(over, at).toBe(0)
    }
  }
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
