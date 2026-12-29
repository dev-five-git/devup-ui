import { expect, type Page, test as base } from '@playwright/test'

import { getUntranslatedRoutes } from './exported-routes'

const test = base.extend<{ browserErrors: string[] }>({
  browserErrors: [
    async ({ page }, use, testInfo) => {
      const errors: string[] = []
      page.on('console', (message) => {
        if (message.type() === 'error') {
          errors.push(`${page.url()}: ${message.text()}`)
        }
      })
      page.on('pageerror', (error) => {
        errors.push(`${page.url()}: ${error.stack ?? error.message}`)
      })
      await use(errors)
      await testInfo.attach('browser-errors', {
        body: JSON.stringify(errors, null, 2),
        contentType: 'application/json',
      })
      expect(errors, 'Browser console and page errors').toEqual([])
    },
    { auto: true },
  ],
})

test.beforeEach(async ({ page }) => {
  await page.route('**/api.github.com/repos/dev-five-git/devup-ui', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ stargazers_count: 1234 }),
    }),
  )
})

const routes = [
  ['/', '/'],
  ['/ko', '/ko'],
  ['/docs/overview', '/docs/overview'],
  ['/ko/docs/overview', '/ko/docs/overview'],
  ['/ko/docs/features', '/ko/docs/features'],
  ['/ja/docs/overview', '/ja/docs/overview'],
  ['/team', '/team'],
  ['/components/button', '/components/button'],
  ['/ko/components/button', '/ko/components/button'],
  ['/ja/components/button', '/ja/components/button'],
  // Any page still untranslated covers the English fallback; none once every
  // page has a Korean translation.
  ...getUntranslatedRoutes()
    .slice(0, 1)
    .map((route) => [route, route.slice('/ko'.length) || '/'] as const),
] as const

/**
 * An untranslated localized route answers with an HTML refresh to the English
 * page. The refresh replaces the localized document while it is still loading
 * its dev modules, and Chromium never reports some of the requests it aborts as
 * finished, so Playwright counts them against the English document and
 * networkidle never fires there. Follow the refresh, then settle the target in
 * a fresh document. The refresh can also abort the localized document before it
 * loads, which fails `waitForURL`, so poll the URL instead.
 */
async function open(page: Page, route: string, target: string) {
  if (route === target) {
    return page.goto(route, { waitUntil: 'networkidle' })
  }
  const response = await page.goto(route, { waitUntil: 'commit' })
  await expect(page).toHaveURL(`http://localhost:3098${target}`, {
    timeout: 60_000,
  })
  await page.goto('about:blank')
  await page.goto(target, { waitUntil: 'networkidle' })
  return response
}

for (const [route, target] of routes) {
  test(`renders ${route} without a dev overlay or lazy import failure`, async ({
    page,
  }) => {
    const response = await open(page, route, target)

    expect(response?.status()).toBe(200)
    await expect(page).toHaveURL(`http://localhost:3098${target}`)
    await expect(page.locator('main')).toBeVisible()
    await expect(page.locator('main')).not.toBeEmpty()
    await expect(
      page.locator('vite-error-overlay, nextjs-portal [data-nextjs-dialog]'),
    ).toHaveCount(0)
    // The first one is in the header of the site, and pages may show more
    const theme = page
      .getByRole('button', {
        name: target.startsWith('/ko')
          ? /^(다크|라이트) 모드로 바꾸기$/u
          : target.startsWith('/ja')
            ? /^(ダーク|ライト)モードに切り替える$/u
            : /^Switch to (dark|light) mode$/u,
      })
      .first()
    // Icons and labels are visible before React attaches the click handler.
    // Wait for the client layout that wraps the header to mount.
    const root = page.locator('html')
    await expect(root).toHaveClass(/(?:^|\s)lenis(?:\s|$)/u, {
      timeout: 30_000,
    })
    await expect(root).toHaveAttribute('data-theme', /^(?:light|dark)$/u)
    const initialTheme = await root.getAttribute('data-theme')
    await theme.click()
    await expect(root).toHaveAttribute(
      'data-theme',
      initialTheme === 'dark' ? 'light' : 'dark',
    )
  })
}

test('header links and browser back retain a rendered page', async ({
  page,
}) => {
  await page.goto('/', { waitUntil: 'networkidle' })
  const navigation = page.getByRole('navigation', {
    name: 'Primary navigation',
  })

  await navigation.getByRole('link', { name: 'Docs', exact: true }).click()
  await expect(page).toHaveURL(/\/docs\/overview$/u)
  await navigation
    .getByRole('link', { name: 'Components', exact: true })
    .click()
  await expect(page).toHaveURL(/\/components\/overview$/u)
  await navigation.getByRole('link', { name: 'Team', exact: true }).click()
  await expect(page).toHaveURL(/\/team$/u)
  await expect(page.locator('main')).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/\/components\/overview$/u)
  await expect(page.locator('main')).toBeVisible()
})

test('language switcher works in both directions after client navigation', async ({
  page,
}) => {
  await page.goto('/', { waitUntil: 'networkidle' })
  await page
    .getByRole('navigation', { name: 'Primary navigation' })
    .getByRole('link', { name: 'Docs', exact: true })
    .click()
  await expect(page).toHaveURL(/\/docs\/overview$/u)
  await expect(
    page.getByRole('heading', { name: 'What is Devup UI?', exact: true }),
  ).toBeVisible()

  await page.getByRole('link', { name: 'Switch to Korean' }).click()
  await expect(page).toHaveURL(/\/ko\/docs\/overview$/u)
  await expect(page.locator('html')).toHaveAttribute('lang', 'ko')
  await expect(
    page.getByRole('heading', { name: 'Devup UI란?', exact: true }),
  ).toBeVisible()
  await page.getByRole('link', { name: 'Switch to English' }).click()
  await expect(page).toHaveURL(/(?<!ko)\/docs\/overview$/u)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
})

for (const locale of ['en', 'ko'] as const) {
  const prefix = locale === 'ko' ? '/ko' : ''

  test(`${locale} docs navigation and back preserve translated or fallback content`, async ({
    page,
  }) => {
    await page.goto(`${prefix}/docs/overview`, { waitUntil: 'networkidle' })

    await page
      .getByRole('link', {
        name: locale === 'ko' ? '기능' : 'Features',
        exact: true,
      })
      .first()
      .click()
    await expect(page).toHaveURL(`http://localhost:3098${prefix}/docs/features`)
    await expect(page.locator('main')).toBeVisible()
    await page.goBack()
    await expect(page).toHaveURL(`http://localhost:3098${prefix}/docs/overview`)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
  })

  test(`${locale} search opens, updates its query and navigates to a result`, async ({
    page,
  }) => {
    await page.goto(`${prefix}/docs/overview`, { waitUntil: 'networkidle' })

    await page.locator('input[readonly]').click()
    const input = page.locator('input:not([readonly])')
    await expect(input).toBeVisible()
    await input.fill(locale === 'ko' ? '전처리기' : 'What is Devup UI?')
    const result = page
      .locator(`a[href="${prefix}/docs/overview"]`)
      .filter({
        hasText: locale === 'ko' ? 'Devup UI란?' : 'What is Devup UI?',
      })
      .last()
    await expect(result).toBeVisible()
    await result.click()
    await expect(page).toHaveURL(`http://localhost:3098${prefix}/docs/overview`)
    await expect(input).toHaveCount(0)
    await expect(page.locator('html')).toHaveAttribute('lang', locale)
  })
}
