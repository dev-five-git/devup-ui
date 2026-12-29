import { expect, test } from '@playwright/test'

interface Entry {
  title: string
  description: string
  url: string
}

test('pages are named and described in words', async ({ request }) => {
  for (const file of ['/search.json', '/search.ko.json']) {
    const entries = (await (await request.get(file)).json()) as Entry[]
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
