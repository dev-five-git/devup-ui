import { existsSync, globSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { expect, type Page, test } from '@playwright/test'

import { getTranslatedRoutes, getUntranslatedRoutes } from './exported-routes'

const root = resolve('apps/landing/src')

/** What stays Korean: a language in its own name, and the button `Select` has by itself */
const KOREAN = /'한국어'|'완료'/gu

const styleOf = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((element) => {
      const { fontFamily, fontSize, letterSpacing, lineHeight, wordBreak } =
        getComputedStyle(element)
      return {
        font: fontFamily.split(',')[0]!.replaceAll(/["']/gu, ''),
        letterSpacing,
        lines: Math.round((parseFloat(lineHeight) / parseFloat(fontSize)) * 10),
        wordBreak,
      }
    })

test('every page is in Japanese', () => {
  expect(getUntranslatedRoutes('ja')).toEqual([])
  expect(getTranslatedRoutes('ja').map((route) => route.slice(3))).toEqual(
    getTranslatedRoutes('ko').map((route) => route.slice(3)),
  )

  const korean = globSync('**/*.ko.{mdx,md,tsx,json}', { cwd: root })
  expect(korean.length).toBeGreaterThan(0)
  const wrong = korean.filter((file) => {
    const japanese = resolve(root, file.replace('.ko.', '.ja.'))
    return (
      !existsSync(japanese) ||
      /[가-힣]/u.test(readFileSync(japanese, 'utf8').replaceAll(KOREAN, ''))
    )
  })
  expect(wrong).toEqual([])
  // It is Web in every page
  expect(
    globSync('**/*.ja.{mdx,md,tsx,json}', { cwd: root })
      .concat('i18n/messages/ja.json')
      .filter((file) =>
        readFileSync(resolve(root, file), 'utf8').includes('ウェブ'),
      ),
  ).toEqual([])
})

test('the overview is in Japanese and tells its other languages', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.goto('/ja/docs/overview')
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja')
  await expect(
    page
      .getByRole('navigation', { name: 'メインメニュー' })
      .getByText('ドキュメント'),
  ).toBeVisible()
  await expect(page.getByPlaceholder('ドキュメントを検索...')).toBeVisible()
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    'https://devup-ui.com/ja/docs/overview',
  )
  for (const [language, path] of [
    ['en', ''],
    ['ja', '/ja'],
    ['ko', '/ko'],
  ] as const)
    await expect(
      page.locator(`link[rel="alternate"][hreflang="${language}"]`),
    ).toHaveAttribute('href', `https://devup-ui.com${path}/docs/overview`)
})

test('Japanese sharing and edit links point to the localized document and source', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.goto('/ja/docs/api/custom-shorthands')
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
    'content',
    'https://devup-ui.com/ja/docs/api/custom-shorthands',
  )
  const edit = page.getByRole('link', { name: 'このページを編集' })
  const repo = 'https://github.com/dev-five-git/devup-ui'
  const source = 'main/apps/landing/src/app/(detail)'
  await expect(edit).toHaveAttribute(
    'href',
    `${repo}/blob/${source}/docs/api/custom-shorthands/page.ja.mdx`,
  )
  await page.goto('/ja/components/button')
  await expect(edit).toHaveAttribute(
    'href',
    `${repo}/tree/${source}/components/[component]/button/`,
  )
  await page.goto('/ja/components/overview')
  await expect(edit).toHaveAttribute(
    'href',
    `${repo}/tree/${source}/components/overview/`,
  )
})

test.describe('a browser preferring Japanese', () => {
  test.use({ locale: 'ja-JP' })

  test('opens the Japanese page', async ({ page }) => {
    await page.goto('/components/button', { waitUntil: 'commit' })
    await expect(page).toHaveURL(/\/ja\/components\/button$/u)
    await expect(page.getByText('コードを見る').first()).toBeVisible()
  })
})

test('a component is found by its Japanese name', async ({ page }) => {
  for (const [name, component] of [
    ['ボタン', 'button'],
    ['カレンダー', 'date-picker'],
    ['スイッチ', 'toggle'],
  ] as const) {
    await page.goto(`/ja/docs/overview?search=1&query=${name}`)
    await expect(
      page
        .locator('div:has(> div > div > input:not([readonly]))')
        .getByRole('link')
        .first(),
    ).toHaveAttribute('href', new RegExp(`^/ja/components/${component}`, 'u'))
  }
})

test('only Japanese pages get the Japanese font, in parts', async ({
  page,
}) => {
  const fonts: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/fonts/'))
      fonts.push(new URL(request.url()).pathname)
  })
  const open = async (path: string) => {
    fonts.length = 0
    await page.goto(path)
    await page.evaluate(() => document.fonts.ready)
    return fonts.filter((font) => font.endsWith('.woff2'))
  }

  const japanese = await open('/ja/docs/overview')
  expect(japanese.length).toBeGreaterThan(0)
  expect(
    japanese.filter((font) => !font.startsWith('/fonts/pretendard-jp/')),
  ).toEqual([])

  for (const path of ['/docs/overview', '/ko/docs/overview']) {
    const others = await open(path)
    expect(others.length).toBeGreaterThan(0)
    expect(others.filter((font) => font.includes('pretendard-jp'))).toEqual([])
  }
})

test('Japanese has room between its letters and lines', async ({ page }) => {
  await page.goto('/ja/components/checkbox')
  const text = { font: 'Pretendard JP Variable', letterSpacing: 'normal' }
  expect(await styleOf(page, 'main p.typo-bodyReg')).toEqual({
    ...text,
    lines: 17,
    wordBreak: 'normal',
  })
  expect(await styleOf(page, 'main h1')).toMatchObject({ ...text, lines: 14 })
  expect(await styleOf(page, 'main .typo-caption')).toMatchObject({
    ...text,
    lines: 15,
  })
  // The words of a component as well
  const breakOf = (text: string) =>
    page
      .locator('main label')
      .filter({ hasText: text })
      .first()
      .evaluate((element) => getComputedStyle(element).wordBreak)
  expect(await breakOf('利用規約に同意します')).toBe('normal')
  await page.goto('/ko/components/checkbox')
  expect(await breakOf('이용약관에 동의합니다')).toBe('keep-all')
})

test('components take no space from between Japanese letters', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const spacings = () =>
    page.locator('main').evaluate((main) => {
      const found = new Set<string>()
      const texts = document.createTreeWalker(main, NodeFilter.SHOW_TEXT)
      while (texts.nextNode()) {
        const element = texts.currentNode.parentElement!
        if (texts.currentNode.nodeValue!.trim() && !element.closest('pre'))
          found.add(getComputedStyle(element).letterSpacing)
      }
      for (const field of main.querySelectorAll('input, textarea'))
        for (const part of [undefined, '::placeholder'])
          found.add(getComputedStyle(field, part).letterSpacing)
      return [...found]
    })
  for (const component of [
    'button',
    'checkbox',
    'date-picker',
    'footer',
    'header',
    'menu',
    'pagination',
    'select',
    'table',
    'textarea',
    'textbox',
    'uploader',
  ]) {
    await page.goto(`/ja/components/${component}`)
    expect(await spacings(), component).toEqual(['normal'])
  }
  await page.goto('/ko/components/textbox')
  expect(await spacings()).toContain('-0.28px')
})

test('short names stay in one line beside Japanese letters', async ({
  page,
}) => {
  const linesOf = (text: string) =>
    page
      .locator('main')
      .getByText(text, { exact: true })
      .locator('visible=true')
      .first()
      .evaluate((element) => {
        const range = document.createRange()
        range.selectNodeContents(element.firstChild ?? element)
        return range.getClientRects().length
      })
  // 15 less is what a scrollbar takes
  for (const width of [305, 320]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/ja/components/button')
    await page.evaluate(() => document.fonts.ready)
    expect(await linesOf('Primaryカラー'), `${width}`).toBe(1)
    // What is beside it gets narrower, and stays on the page
    const colors = await page
      .locator('main')
      .getByRole('radiogroup')
      .locator('visible=true')
      .first()
      .boundingBox()
    expect(colors!.x + colors!.width, `${width}`).toBeLessThanOrEqual(
      width - 16,
    )
  }
  await page.setViewportSize({ width: 360, height: 900 })
  for (const [component, texts] of [
    ['table', ['sato@example.jp', 'ken@example.jp', 'yui@example.jp']],
    ['snackbar', ['新バージョンを公開しました']],
    ['progress-bar', ['ファイルをアップロード中']],
  ] as const) {
    await page.goto(`/ja/components/${component}`)
    await page.evaluate(() => document.fonts.ready)
    for (const text of texts) expect(await linesOf(text), text).toBe(1)
  }
  await page.setViewportSize({ width: 768, height: 900 })
  await page.goto('/ja/components/tooltip')
  await page.evaluate(() => document.fonts.ready)
  expect(await linesOf('bottom-start')).toBe(1)
})

test('the Japanese header fits', async ({ page }) => {
  for (const [width, field] of [
    [992, false],
    [1279, false],
    [1280, false],
    [1599, false],
    [1600, true],
  ] as const) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/ja/docs/overview')
    await page.evaluate(() => document.fonts.ready)
    const { free, over } = await page.locator('header').evaluate((header) => {
      const logo = header.querySelector('a')!.getBoundingClientRect()
      const nav = header.querySelector('nav')!.getBoundingClientRect()
      return {
        free: nav.left - logo.right,
        over: document.documentElement.scrollWidth - innerWidth,
      }
    })
    expect(over, `${width}`).toBeLessThanOrEqual(0)
    expect(free, `${width}`).toBeGreaterThan(0)
    await expect(page.getByPlaceholder('ドキュメントを検索...')).toBeVisible({
      visible: field,
    })
    await expect(
      page.getByRole('button', { name: 'ドキュメントを検索' }),
    ).toBeVisible({ visible: !field })
  }
})

test('short Japanese words stay in one line on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 900 })
  for (const [path, words] of [
    ['/ja', ['ビルド時間', 'ビルドサイズ']],
    ['/ja/showcase', ['すべて', 'Webサイト', 'モバイル']],
  ] as const) {
    await page.goto(path)
    await page.evaluate(() => document.fonts.ready)
    for (const word of words) {
      const lines = await page
        .locator('main')
        .getByText(word, { exact: true })
        .locator('visible=true')
        .evaluateAll((elements) =>
          elements.map((element) => {
            const range = document.createRange()
            range.selectNodeContents(element)
            return range.getClientRects().length
          }),
        )
      expect(lines.length, word).toBeGreaterThan(0)
      expect(new Set(lines), word).toEqual(new Set([1]))
    }
  }
  const over = () =>
    page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    )
  expect(await over()).toBe(0)
})

test('only Japanese keeps letters from being alone in a last line', async ({
  page,
}) => {
  for (const [path, wrap] of [
    ['/ja/docs/overview', 'pretty'],
    ['/ko/docs/overview', 'auto'],
    ['/docs/overview', 'auto'],
  ] as const) {
    await page.goto(path)
    const text = page.locator('main p').first()
    await expect(text).toHaveCSS('text-wrap-style', wrap)
  }
})
