import { readFileSync } from 'node:fs'

import { expect, test } from '@playwright/test'

import {
  type SearchPage,
  searchPages,
} from '../apps/landing/src/utils/search-pages'

test('pages are named and described in words', async ({ request }) => {
  for (const file of ['/search.json', '/search.ja.json', '/search.ko.json']) {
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

for (const locale of ['ja', 'ko'])
  test(`a component is found by what it is called in ${locale}`, async ({
    request,
  }) => {
    const names = JSON.parse(
      readFileSync(
        `apps/landing/src/i18n/component-names.${locale}.json`,
        'utf8',
      ),
    ) as Record<string, string[]>
    const pages = (await (
      await request.get(`/search.${locale}.json`)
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
      .locator('div:has(> div > div > input:not([readonly]))')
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
          .locator('div:has(> div > div > input:not([readonly]))')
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

test('a page that mentions the query shows where', async ({ request }) => {
  for (const [file, query, url, description] of [
    [
      '/search.json',
      'aria-label',
      '/components/pagination',
      /^Name it with aria-label/u,
    ],
    [
      '/search.ko.json',
      'label',
      '/components/dropdown',
      '항목의 label과 keywords에서 찾습니다',
    ],
  ] as const) {
    const pages = (await (await request.get(file)).json()) as SearchPage[]
    const found = searchPages(pages, query)
    expect(found.find((page) => page.url === url)?.description).toEqual(
      typeof description === 'string'
        ? description
        : expect.stringMatching(description),
    )
    // In the names of its props only, a page is told by what it is about
    expect(
      searchPages(pages, 'errorMessage').find((page) =>
        page.url.endsWith('/textbox'),
      )?.description,
    ).toBe(pages.find((page) => page.url.endsWith('/textbox'))!.description)
    for (const page of found) expect(page.description.length).toBeLessThan(110)
  }
})

test('the field of the search stays where it is', async ({ page }) => {
  for (const [width, height, top] of [
    // Beside its button, which is 2 taller
    [390, 800, 33],
    [1280, 390, 55],
    [1280, 650, 81],
  ] as const) {
    await page.setViewportSize({ width, height })
    await page.goto('/ko/docs/overview?search=1')
    const field = page.locator('input:not([readonly])')
    const box = field.locator('..')
    for (const query of ['', '라', '라벨', 'button']) {
      await field.fill(query)
      if (query) await expect(page).toHaveURL(/query=/u)
      expect((await box.boundingBox())?.y, `${width} ${height}`).toBe(top)
    }
    const last = page
      .locator('div:has(> div > div > input:not([readonly]))')
      .getByRole('link')
      .last()
    await last.scrollIntoViewIfNeeded()
    await expect(last).toBeInViewport({ ratio: 0.99 })
  }
})

test('the search of small screens is closed by its button', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/ko/docs/overview')
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: '메뉴 버튼' }).click()
  await page.locator('header input:visible').click()
  const close = page.getByRole('button', { name: '검색 닫기', exact: true })
  const box = await close.boundingBox()
  expect(box && [box.width, box.height]).toEqual([40, 40])
  await close.click()
  await expect(close).toHaveCount(0)
  await expect(page.getByRole('button', { name: '메뉴 버튼' })).toBeFocused()

  await page.setViewportSize({ width: 768, height: 800 })
  await page.goto('/ko/docs/overview?search=1')
  await expect(page.locator('input:not([readonly])')).toBeFocused()
  await expect(close).toBeHidden()
})

test('typing fast is not more than Safari takes', async ({ page }) => {
  await page.addInitScript(() => {
    const changes = { count: 0 }
    Object.assign(window, { changes })
    const { replaceState } = history
    history.replaceState = (...change) => {
      changes.count++
      replaceState.apply(history, change)
    }
  })
  await page.goto('/ko/docs/overview?search=1')
  await page.waitForLoadState('networkidle')
  const field = page.locator('input:not([readonly])')
  await expect(field).toBeFocused()
  const started = Date.now()
  for (let count = 0; count < 12; count++)
    await page.keyboard.type('label', { delay: 30 })
  await expect(page).toHaveURL(new RegExp(`query=(?:label){12}$`, 'u'))
  await expect(field).toHaveValue('label'.repeat(12))
  const seconds = (Date.now() - started) / 1000
  const count = await page.evaluate(
    () => (window as unknown as { changes: { count: number } }).changes.count,
  )
  // Safari fails at 100 in 10 seconds. A few are of the page as it loads
  expect(count).toBeLessThan(seconds * 8 + 6)

  // What was typed last does not open the search again
  await field.fill('a&b#c')
  await expect(page).toHaveURL(/query=a%26b%23c$/u)
  await page.keyboard.type('de')
  await page.keyboard.press('Escape')
  await expect(field).toHaveCount(0)
  await page.waitForTimeout(500)
  await expect(field).toHaveCount(0)
})

test('the search tells when its list did not load', async ({ page }) => {
  await page.route('**/search.ko.json', (route) => route.abort())
  await page.goto('/ko/docs/overview?search=1&query=label')
  const failed = page.getByText('검색 목록을 불러오지 못했습니다.')
  await expect(failed).toBeVisible()
  await page.unroute('**/search.ko.json')
  await page.locator('input:not([readonly])').fill('labe')
  await expect(failed).toHaveCount(0)
  await page.locator('input:not([readonly])').fill('zzzz')
  await expect(page.getByText('검색 결과가 없습니다')).toBeVisible()
})

test.describe('on touch devices', () => {
  test.use({ hasTouch: true, isMobile: true })

  test('the field is not small enough for Safari to enlarge the page', async ({
    page,
  }) => {
    await page.goto('/ko/docs/overview?search=1')
    await expect(page.locator('input:not([readonly])')).toHaveCSS(
      'font-size',
      '16px',
    )
  })
})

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
