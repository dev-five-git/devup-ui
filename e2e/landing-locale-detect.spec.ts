import { expect, type Page, test } from '@playwright/test'

import { getTranslatedRoutes, getUntranslatedRoutes } from './exported-routes'
import { chooseLanguage } from './language-menu'

// The redirect runs while the English document's <head> is parsed, so wait for
// the commit only and let the URL assertion follow the replacement.
async function visit(page: Page, path: string) {
  await page.goto(path, { waitUntil: 'commit' })
  await page.waitForLoadState('domcontentloaded')
}

test.describe('a browser preferring Korean', () => {
  test.use({ locale: 'ko-KR' })

  test('opens the Korean page of a translated English URL', async ({
    page,
  }) => {
    await visit(page, '/docs/overview?example=1')
    await expect(page).toHaveURL(/\/ko\/docs\/overview\?example=1$/u)
    await expect(page.locator('html')).toHaveAttribute('lang', 'ko')
    await expect(
      page.getByRole('heading', { name: 'Devup UI란?', exact: true }),
    ).toBeVisible()

    await visit(page, '/')
    await expect(page).toHaveURL('http://localhost:3099/ko')
    await expect(page.locator('html')).toHaveAttribute('lang', 'ko')
  })

  test('opens every translated route in Korean', async ({ page }) => {
    for (const route of getTranslatedRoutes()) {
      await visit(page, route.slice('/ko'.length) || '/')
      await expect(page).toHaveURL(`http://localhost:3099${route}`)
    }
  })

  test('stays on English pages without a translation', async ({ page }) => {
    const untranslated = getUntranslatedRoutes()
    test.skip(untranslated.length === 0, 'Every page is translated')
    for (const route of untranslated) {
      const english = route.slice('/ko'.length)
      await visit(page, english)
      await expect(page).toHaveURL(`http://localhost:3099${english}`)
      await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    }
  })

  test('remembers choosing English with the language switcher', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1920, height: 1080 })
    await visit(page, '/docs/overview')
    await expect(page).toHaveURL(/\/ko\/docs\/overview$/u)
    await chooseLanguage(page, 'ko', 'en')
    await expect(page).toHaveURL(/\/docs\/overview$/u)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')

    // A later visit from outside the site keeps the choice.
    await visit(page, '/docs/installation')
    await expect(page).toHaveURL(/\/docs\/installation$/u)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    expect(
      await page.evaluate(() => localStorage.getItem('devup-ui-locale')),
    ).toBe('en')
  })

  test('stays on English pages reached from this site', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 })
    await visit(page, '/ko/docs/overview')
    // The switcher stores the choice; clear it to test the referrer alone.
    await page.evaluate(() => localStorage.clear())
    await page.goto('/docs/overview', {
      referer: 'http://localhost:3099/ko/docs/overview',
      waitUntil: 'commit',
    })
    await page.waitForLoadState('domcontentloaded')
    await expect(page).toHaveURL(/\/docs\/overview$/u)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  })

  test('keeps English first when the browser ranks it first', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'languages', {
        get: () => ['en-US', 'ko-KR'],
      })
    })
    await visit(page, '/docs/overview')
    await expect(page).toHaveURL(/\/docs\/overview$/u)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  })

  test('does not redirect crawlers', async ({ browser }) => {
    const context = await browser.newContext({
      locale: 'ko-KR',
      userAgent:
        'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    })
    const page = await context.newPage()
    await visit(page, '/docs/overview')
    await expect(page).toHaveURL(/\/docs\/overview$/u)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await context.close()
  })
})

test('an English browser stays on English pages', async ({ page }) => {
  await visit(page, '/docs/overview')
  await expect(page).toHaveURL(/\/docs\/overview$/u)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
})

test('Korean pages carry no redirect', async ({ page }) => {
  await visit(page, '/docs/overview')
  await expect(
    page.locator('script[data-preferred-locale-redirect]'),
  ).toHaveCount(1)
  await visit(page, '/ko/docs/overview')
  await expect(
    page.locator('script[data-preferred-locale-redirect]'),
  ).toHaveCount(0)
})
