import { expect, test } from '@playwright/test'

import { LOCALES } from '../apps/landing/src/i18n/locales'
import {
  chooseLanguage,
  languageButton,
  languageOption,
  openLanguages,
} from './language-menu'

const prefixOf = (locale: string) => (locale === 'en' ? '' : `/${locale}`)

test('every language goes to every other, on the same page', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/components/button?example=1#api')
  for (const [from, to] of [
    ['en', 'ko'],
    ['ko', 'ja'],
    ['ja', 'en'],
    ['en', 'ja'],
    ['ja', 'ko'],
    ['ko', 'en'],
  ] as const) {
    await openLanguages(page, from)
    await expect(page.locator('header [role=option]')).toHaveText([
      'English',
      '한국어',
      '日本語',
    ])
    await expect(page.locator('header [aria-selected=true]')).toHaveCount(1)
    await expect(languageOption(page, from)).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await languageOption(page, to).click()
    await expect(page).toHaveURL(
      `http://localhost:3099${prefixOf(to)}/components/button?example=1#api`,
    )
    await expect(page.locator('html')).toHaveAttribute('lang', to)
    expect(
      await page.evaluate(() => localStorage.getItem('devup-ui-locale')),
    ).toBe(to)
  }
})

test('the language of the page only closes the list', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/ja/docs/overview')
  await page.evaluate(() => Object.assign(window, { stayed: true }))
  await chooseLanguage(page, 'ja', 'ja')
  await expect(languageOption(page, 'ja')).toHaveCount(0)
  await expect(languageButton(page, 'ja')).toBeFocused()
  expect(await page.evaluate(() => 'stayed' in window)).toBe(true)
  await expect(page).toHaveURL(/\/ja\/docs\/overview$/u)
})

test('the languages are chosen with the keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/ko/docs/overview')
  await openLanguages(page, 'ko')
  await expect(languageOption(page, 'ko')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(languageOption(page, 'ko')).toHaveCount(0)
  const button = languageButton(page, 'ko')
  await expect(button).toBeFocused()
  await expect(button).toHaveCSS('outline-style', 'solid')
  await expect(button).toHaveCSS('outline-width', '2px')
  await expect(button).toHaveCSS('outline-offset', '2px')

  await page.keyboard.press('Enter')
  await expect(languageOption(page, 'ko')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(languageOption(page, 'ja')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/ja\/docs\/overview$/u)
})

test('the list is in line with its button, over the menu of small screens', async ({
  page,
}) => {
  for (const locale of LOCALES)
    for (const [width, side, apart] of [
      [360, 'left', 44],
      [768, 'left', 44],
      [991, 'left', 44],
      [992, 'right', 36],
      [1280, 'right', 44],
    ] as const) {
      const at = `${locale} at ${width}`
      await page.setViewportSize({ width, height: 900 })
      await page.goto(
        `${prefixOf(locale)}/docs/overview${width < 992 ? '?menu=1' : ''}`,
      )
      await openLanguages(page, locale)
      const button = (await languageButton(page, locale).boundingBox())!
      const list = (await page
        .locator('header [data-select-box]')
        .boundingBox())!
      expect(button.width, at).toBe(40)
      expect(button.height, at).toBe(40)
      expect(list.width, at).toBe(160)
      expect(list.y - button.y - button.height, at).toBeCloseTo(4, 0)
      const inLine =
        side === 'left'
          ? list.x - button.x
          : list.x + list.width - button.x - button.width
      expect(Math.abs(inLine), at).toBeLessThan(1)

      const icon = (await page
        .locator(
          'header a[href="https://github.com/dev-five-git/devup-ui"] svg',
        )
        .locator('visible=true')
        .boundingBox())!
      expect(
        icon.x + icon.width / 2 - button.x - button.width / 2,
        at,
      ).toBeCloseTo(apart, 0)

      // Nothing of the page is over it
      const seen = await page
        .locator('header [role=option]')
        .evaluateAll((options) =>
          options.map((option) => {
            const { x, y, width, height } = option.getBoundingClientRect()
            return option.contains(
              document.elementFromPoint(x + width / 2, y + height / 2),
            )
          }),
        )
      expect(seen, at).toEqual([true, true, true])
    }
})

test('the names of the languages take parts of a font, and as the list opens', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const fonts = new Set<string>()
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (pathname.endsWith('.woff2')) fonts.add(pathname)
  })
  for (const [locale, folder, parts] of [
    ['ko', '/fonts/pretendard-jp/', 3],
    ['ja', '/fonts/pretendard-ko/', 2],
  ] as const) {
    await page.goto(`/${locale}/docs/overview`)
    await page.evaluate(() => document.fonts.ready)
    expect([...fonts].filter((font) => font.startsWith(folder))).toEqual([])
    fonts.clear()
    await openLanguages(page, locale)
    await expect
      .poll(() => [...fonts].filter((font) => font.startsWith(folder)).length)
      .toBe(parts)
    expect([...fonts].filter((font) => !font.startsWith(folder))).toEqual([])
    fonts.clear()
  }
})

test('the menu of a tablet has the icons in place of the logo', async ({
  page,
}) => {
  for (const width of [768, 991]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/ko/docs/overview')
    const logo = page.locator('header a[href="/ko"]').locator('visible=true')
    const theme = page
      .locator('header')
      .getByRole('button', { name: /^(다크|라이트) 모드로 바꾸기$/u })
      .locator('visible=true')
    await expect(logo).toHaveCount(1)
    await expect(languageButton(page, 'ko')).toHaveCount(0)

    await expect(async () => {
      await page.getByRole('button', { name: '메뉴 버튼' }).click()
      await expect(page).toHaveURL(/\?menu=1$/u, { timeout: 1000 })
    }).toPass()
    await expect(languageButton(page, 'ko')).toBeVisible()
    await expect(theme).toBeVisible()
    await expect(logo).toHaveCount(0)

    await chooseLanguage(page, 'ko', 'ja')
    await expect(page).toHaveURL(/\/ja\/docs\/overview\?menu=1$/u)
    await expect(languageButton(page, 'ja')).toBeVisible()
  }
})
