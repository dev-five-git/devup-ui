import { expect, type Locator, type Page, test } from '@playwright/test'

import { waitForFontsReady } from './helpers'

/** The table of an example, by its name */
const tableOf = (page: Page, name: string) =>
  page.getByRole('table', { exact: true, name })

const boxOf = async (locator: Locator) => (await locator.boundingBox())!

test.describe('Table', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/components/table')
    await waitForFontsReady(page)
  })

  test('a row is pressed anywhere, and sorts by its headers', async ({
    page,
  }) => {
    const table = tableOf(page, 'Orders')
    const first = table.getByRole('row').nth(1)
    await first.scrollIntoViewIfNeeded()
    expect((await boxOf(first)).height).toBe(48)

    // What is under the mouse at the end of a cell is the link of the row
    const buyer = await boxOf(first.getByRole('cell').first())
    const href = await page.evaluate(
      ([x, y]) =>
        document.elementFromPoint(x, y)?.closest('a')?.getAttribute('href'),
      [buyer.x + buyer.width - 4, buyer.y + buyer.height / 2],
    )
    expect(href).toBe('/orders/1025')

    await table.getByRole('button', { name: 'Amount' }).click()
    await expect(table.getByRole('rowheader').first()).toHaveText(
      'Denim pants and 1 more',
    )
  })

  test('the list of a menu is not cut off by the table', async ({ page }) => {
    const table = tableOf(page, 'Orders')
    await table.getByRole('button', { name: 'More of Canvas bag' }).click()
    const list = await boxOf(page.getByRole('listbox'))
    const shown = await page.evaluate(
      ([x, y]) => !!document.elementFromPoint(x, y)?.closest('[role=listbox]'),
      [list.x + 20, list.y + list.height - 12],
    )
    expect(shown).toBe(true)
    await page.getByRole('option', { name: 'Copy its number' }).click()
    await expect(page).toHaveURL(/\/components\/table$/u)
  })

  test('a filter counts once it is done', async ({ page }) => {
    const table = tableOf(page, 'Stock')
    const rows = table.getByRole('rowheader')
    await expect(rows).toHaveCount(2)
    await table.getByRole('button', { name: /^Kind/u }).click()
    await page.getByRole('option', { name: 'Shoes' }).click()
    await expect(rows).toHaveCount(2)
    await page.getByRole('button', { name: 'Done' }).click()
    await expect(rows).toHaveCount(3)
  })

  test('it is cards in less than 640px of room', async ({ page }) => {
    const table = tableOf(page, 'Orders')
    const room = table.locator('xpath=../../../..')
    const head = table.locator('thead')
    await room.evaluate((element) => {
      element.style.width = '640px'
    })
    await expect.poll(async () => (await boxOf(head)).height).toBe(40)
    await room.evaluate((element) => {
      element.style.width = '639px'
    })
    await expect
      .poll(async () => (await boxOf(head)).height)
      .toBeLessThanOrEqual(1)
  })

  for (const [path, name] of [
    ['/components/table', 'Table'],
    ['/ko/components/table', 'Table'],
    ['/components/tab', 'Tab'],
  ])
    test(`only its own page is the current one in the menu of ${path}`, async ({
      page,
    }) => {
      await page.goto(path)
      const current = page
        .getByRole('link')
        .and(page.locator('[aria-current=page]'))
        .filter({ hasText: /^(?:Tab|Table)$/u })
      await expect(current).toHaveText([name])
    })

  test('its first column stays as it scrolls sideways', async ({ page }) => {
    const table = tableOf(page, 'Plans side by side')
    const first = table.getByRole('rowheader').first()
    await first.scrollIntoViewIfNeeded()
    const { x } = await boxOf(first)
    await table.locator('..').evaluate((element) => {
      element.scrollLeft = 80
    })
    await expect(table.locator('xpath=../..')).toHaveAttribute(
      'data-table-pushed',
      'true',
    )
    expect((await boxOf(first)).x).toBeCloseTo(x, 0)
  })
})
