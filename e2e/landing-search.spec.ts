import { readFileSync } from 'node:fs'

import { expect, test } from '@playwright/test'

import {
  type SearchPage,
  searchPages,
} from '../apps/landing/src/utils/search-pages'

test('pages are named and described in words', async ({ request }) => {
  for (const file of ['/search.json', '/search.ko.json']) {
    const entries = (await (await request.get(file)).json()) as SearchPage[]
    expect(entries.length, file).toBeGreaterThan(50)
    expect(
      entries.filter(
        ({ title, description }) =>
          title === 'API' ||
          !description ||
          // Marks of Markdown, tags and code
          /^#|#{2}|[`|]|\*\*|\]\(|<\/?[A-Z]|^import /u.test(description),
      ),
      file,
    ).toEqual([])
  }
})

test('a component is found by what it is called in Korean', async ({
  request,
}) => {
  const names = JSON.parse(
    readFileSync('apps/landing/src/i18n/component-names.ko.json', 'utf8'),
  ) as Record<string, string[]>
  const pages = (await (
    await request.get('/search.ko.json')
  ).json()) as SearchPage[]
  const components = pages
    .map(({ url }) => /^\/components\/(.+)$/u.exec(url)?.[1])
    .filter((component) => component !== undefined)
  expect(Object.keys(names).sort()).toEqual(components.sort())
  for (const [component, words] of Object.entries(names))
    for (const word of words)
      expect(searchPages(pages, word)[0]?.url, word).toBe(
        `/components/${component}`,
      )
})

test('a result tells its kind, and has its ring inside', async ({ page }) => {
  for (const [path, kinds] of [
    ['/docs/overview', ['Component', 'API']],
    ['/ko/docs/overview', ['컴포넌트', 'API']],
  ] as const) {
    await page.goto(`${path}?search=1&query=button`)
    const results = page
      .locator('div:has(> div > input:not([readonly]))')
      .getByRole('link')
    for (const [index, kind] of kinds.entries())
      await expect(
        results.nth(index).getByText(kind, { exact: true }),
      ).toBeVisible()

    await expect(page.locator('input:not([readonly])')).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(results.first()).toBeFocused()
    const row = results.first().locator('> div')
    await expect(row).toHaveCSS('outline-style', 'solid')
    await expect(row).toHaveCSS('outline-offset', '-2px')
  }
})

for (const { locale, prefix, names } of [
  {
    locale: 'en-US',
    prefix: '',
    names: [
      ['label', 'Label', '/components/label'],
      ['datepicker', 'Date Picker', '/components/date-picker'],
      ['install', 'Installation', '/docs/installation'],
    ],
  },
  {
    locale: 'ko-KR',
    prefix: '/ko',
    names: [
      ['label', 'Label', '/components/label'],
      ['타이포', '타이포그래피', '/docs/devup/typography'],
      // By its English name as well
      ['typography', '타이포그래피', '/docs/devup/typography'],
    ],
  },
] as const) {
  test.describe(locale, () => {
    test.use({ locale })

    test('a page of the name comes before those that mention it', async ({
      page,
    }) => {
      for (const [query, title, url] of names) {
        await page.goto(`${prefix}/docs/overview?search=1&query=${query}`)
        const results = page
          .locator('div:has(> div > input:not([readonly]))')
          .getByRole('link')
        await expect(results.first(), query).toHaveAttribute(
          'href',
          `${prefix}${url}`,
        )
        await expect(results.first(), query).toContainText(title)
        expect(await results.count(), query).toBeGreaterThan(0)
      }
    })
  })
}

test('the menu of small screens opens with the keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/docs/overview')
  await page.waitForLoadState('networkidle')
  const button = page.getByRole('button', { name: 'Menu Button' })
  const box = await button.boundingBox()
  expect(box && [box.width, box.height]).toEqual([52, 52])
  await expect(button).toHaveAttribute('aria-expanded', 'false')

  await button.focus()
  await page.keyboard.press('Enter')
  await expect(button).toHaveAttribute('aria-expanded', 'true')
  await expect(button.locator('> span')).toHaveCSS('outline-style', 'solid')

  // The field is gone with the menu, so the focus goes to the button
  await page.locator('header input:visible').focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('input:not([readonly])')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(button).toBeFocused()
  await expect(button).toHaveAttribute('aria-expanded', 'false')
})
