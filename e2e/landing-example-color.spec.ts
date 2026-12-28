import { expect, type Page, test } from '@playwright/test'

import {
  contrast,
  exampleVars,
  FIRST,
  shadesOf,
} from '../apps/landing/src/utils/example-color'
import { EXAMPLE_COLOR_VARS } from '../apps/landing/src/utils/restore-example-color'

const GREEN = 'rgb(18, 164, 107)'
const PURPLE = 'rgb(99, 74, 248)'

/** The first main button among the examples */
const button = (page: Page) =>
  page.locator('main button', { hasText: 'Primary md' }).first()
const settings = (page: Page) =>
  page.getByRole('group', { name: 'Primary color' }).locator('visible=true')
const write = async (page: Page, color: string) => {
  const field = settings(page).getByRole('textbox')
  // A page takes nothing until its scripts have run, and is on the screen before that
  await expect(async () => {
    await field.fill(color)
    await field.press('Enter')
    await expect(page.locator('html')).toHaveAttribute(
      'style',
      new RegExp(`--examplePrimary:[^;]*${color}`, 'iu'),
      { timeout: 1000 },
    )
  }).toPass()
}

test('a color that is chosen is read wherever it is', () => {
  const steps = [0, 32, 64, 96, 128, 160, 192, 224, 255]
  const hex = (value: number) => value.toString(16).padStart(2, '0')
  const poor: string[] = []
  for (const r of steps)
    for (const g of steps)
      for (const b of steps)
        for (const dark of [false, true]) {
          const primary = `#${hex(r)}${hex(g)}${hex(b)}`
          const shades = shadesOf({ on: 'auto', primary }, dark)
          const surface = dark ? '#1B1B21' : '#FFFFFF'
          const read =
            [shades.solid, shades.hover, shades.pressed].every(
              (color) => contrast(shades.on, color) >= 4.5,
            ) &&
            [surface, shades.selected, shades.range].every(
              (color) => contrast(shades.text, color) >= 4.5,
            ) &&
            contrast(shades.line, surface) >= 3
          if (!read) poor.push(`${primary} ${dark}`)
        }
  expect(poor).toEqual([])
})

test('the first color keeps the shades it was designed with', () => {
  expect(exampleVars(FIRST)).toEqual({})
  expect(Object.keys(exampleVars({ ...FIRST, on: 'black' }))).toEqual([
    '--exampleActive',
    '--exampleHover',
    '--exampleOn',
  ])
  expect(
    Object.keys(exampleVars({ on: 'white', primary: '#12A46B' })).sort(),
  ).toEqual([...EXAMPLE_COLOR_VARS])
})

test('a SegmentedControl that goes by the main color takes the one that is chosen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/components/segmented-control')
  const control = page.getByRole('radiogroup', { name: 'Unit' })
  const thumb = control.locator('> [aria-hidden]')
  await expect(thumb).toHaveCSS('background-color', PURPLE)
  await write(page, '#12A46B')
  await expect(thumb).toHaveCSS('background-color', GREEN)
  await expect(control.getByText('°C')).toHaveCSS('color', 'rgb(0, 0, 0)')

  // Under the mouse is as much of the color again as there is behind the options
  const other = control.locator('label', { hasText: '°F' })
  await other.hover()
  await expect(other.locator('> span')).toHaveCSS(
    'background-color',
    await control.evaluate((e) => getComputedStyle(e).backgroundColor),
  )
})

for (const [component, part] of [
  ['footer', 'footer[style*="--footerBackground"]'],
  ['snackbar', '[style*="--snackBg"]'],
  ['tooltip', '[style*="--tooltipBackground"]'],
])
  test(`the Colors example of ${component} takes the color that is chosen`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto(`/components/${component}`)
    const colored = page.locator(`main ${part}`).first()
    await expect(colored).toHaveCSS('background-color', PURPLE)
    await write(page, '#12A46B')
    await expect(colored).toHaveCSS('background-color', GREEN)
  })

for (const component of ['label', 'theme-button'])
  test(`the Colors example of ${component} goes by the color that is chosen`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto(`/components/${component}`)
    const icon = page.locator('main [style*="var(--primaryLine"] svg').first()
    const colorOf = () => icon.evaluate((svg) => getComputedStyle(svg).color)
    const first = await colorOf()
    await write(page, '#12A46B')
    await expect.poll(colorOf).not.toBe(first)
  })

test('the color of the examples is chosen beside them, and stays', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/components/button')
  await expect(button(page)).toHaveCSS('background-color', PURPLE)
  const back = page.getByRole('button', { name: 'Back to the first color' })
  await expect(back).toHaveCount(0)

  await write(page, '#12A46B')
  await expect(button(page)).toHaveCSS('background-color', GREEN)
  await expect(button(page)).toHaveCSS('color', 'rgb(0, 0, 0)')

  const fold = page.getByRole('button', { name: /^Text color/ })
  await expect(fold).toHaveAttribute('aria-expanded', 'false')
  await fold.click()
  await page.getByText('White', { exact: true }).locator('visible=true').click()
  await expect(button(page)).toHaveCSS('color', 'rgb(255, 255, 255)')
  await expect(fold).toHaveText('Text colorWhite')

  // On another page, whose bar is the same one
  await page.locator('a[href="/components/checkbox"]').first().click()
  await expect(page).toHaveURL(/checkbox/)
  await expect(fold).toHaveAttribute('aria-expanded', 'true')
  await expect(settings(page).getByRole('textbox')).toHaveValue('#12A46B')

  await back.click()
  await expect(back).toHaveCount(0)
  await expect(settings(page).getByRole('textbox')).toHaveValue('#634AF8')
  await page.goto('/components/button')
  await expect(button(page)).toHaveCSS('background-color', PURPLE)
})

for (const [language, prefix, names] of [
  ['English', '', { on: /^Text color/, picker: 'Primary color' }],
  ['Korean', '/ko', { on: /^글자 색/, picker: 'Primary 색' }],
] as const)
  test(`the bar beside a page stays from page to page in ${language}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 700 })
    await page.goto(`${prefix}/components/button`)
    const fold = page.getByRole('button', { name: names.on })
    await expect(fold).toHaveCSS('font-family', 'Pretendard')
    await fold.click()
    const picker = page
      .getByRole('group', { name: names.picker })
      .locator('visible=true')
    const link = (name: string) =>
      page.locator(`a[href="${prefix}/components/${name}"]`).first()
    await link('uploader').scrollIntoViewIfNeeded()
    // One that is made again has not been marked, and is seen as it goes
    const list = await link('uploader').evaluateHandle((element) => {
      let at: Element = element
      while (!/auto/.test(getComputedStyle(at).overflowY))
        at = at.parentElement!
      return at
    })
    const scrolled = await list.evaluate((element) => element.scrollTop)
    expect(scrolled).toBeGreaterThan(0)
    await picker.evaluate((element) => {
      element.setAttribute('data-marked', '')
      const state = window as unknown as { gone: number }
      state.gone = 0
      const watch = () => {
        const { height } = element.getBoundingClientRect()
        if (!element.isConnected || !height) state.gone++
        requestAnimationFrame(watch)
      }
      watch()
    })

    await link('uploader').click()
    await expect(page).toHaveURL(/uploader/)
    await expect(page.locator('main h1')).toHaveText('Uploader')
    await expect(picker).toHaveAttribute('data-marked')
    await expect(fold).toHaveAttribute('aria-expanded', 'true')
    expect(await list.evaluate((element) => element.scrollTop)).toBe(scrolled)
    expect(
      await page.evaluate(() => (window as unknown as { gone: number }).gone),
    ).toBe(0)
  })

test('a page that is opened again has the color before its scripts run', async ({
  browser,
}) => {
  const context = await browser.newContext()
  const first = await context.newPage()
  await first.goto('/components/button')
  await write(first, '#12A46B')
  await expect(button(first)).toHaveCSS('background-color', GREEN)

  const page = await context.newPage()
  await page.route(/\.js(\?|$)/, (route) => route.abort())
  await page.goto('/components/button', { waitUntil: 'commit' })
  await expect(button(page)).toHaveCSS('background-color', GREEN)
  await context.close()
})

test('the color of the examples is over them on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/components/button')
  await write(page, '#12A46B')
  await expect(button(page)).toHaveCSS('background-color', GREEN)
  await expect(page.getByRole('button', { name: /^Text color/ })).toBeHidden()
  await page.getByText('White', { exact: true }).locator('visible=true').click()
  await expect(button(page)).toHaveCSS('color', 'rgb(255, 255, 255)')
  // The site has its own colors
  await expect(page.locator('main strong').first()).toHaveCSS(
    'color',
    'rgb(90, 68, 255)',
  )
})
