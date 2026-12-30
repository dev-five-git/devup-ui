import { expect, test } from '@playwright/test'

import { waitForStyleSettle } from './helpers'

test.describe('Landing Page - Responsive Layout', () => {
  test.describe('Mobile viewport (375px)', () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 })
      await page.goto('/')
      await page.waitForLoadState('networkidle')
    })

    test('feature grid is single column on mobile', async ({ page }) => {
      // The Feature section uses Grid with gridTemplateColumns=['1fr', null, '1fr 1fr']
      // On mobile (375px), it should be 1fr (single column)
      const gridColumns = await page.evaluate(() => {
        // Find the grid element by looking for the container with "Zero Runtime" card
        const grids = Array.from(document.querySelectorAll('*'))
        for (const el of grids) {
          const style = getComputedStyle(el)
          if (style.display === 'grid') {
            // Check if this grid contains feature cards
            if (el.textContent?.includes('Zero Runtime')) {
              return style.gridTemplateColumns
            }
          }
        }
        return ''
      })

      // On mobile, should be a single column (one value in gridTemplateColumns)
      const columnCount = gridColumns
        .trim()
        .split(/\s+/)
        .filter((v) => v.length > 0).length
      expect(
        columnCount,
        `Expected 1 column on mobile, got gridTemplateColumns="${gridColumns}"`,
      ).toBe(1)
    })

    test('Discord buttons stack vertically on mobile', async ({ page }) => {
      // The Discord section has flexDirection={['column', null, 'row']}
      const flexDir = await page.evaluate(() => {
        // Find container of KakaoTalk / Discord buttons
        const links = Array.from(document.querySelectorAll('a'))
        const kakaoLink = links.find((a) =>
          a.textContent?.includes('Open KakaoTalk'),
        )
        if (!kakaoLink) return ''
        const parent = kakaoLink.parentElement
        if (!parent) return ''
        return getComputedStyle(parent).flexDirection
      })

      expect(flexDir, 'Discord buttons should stack vertically on mobile').toBe(
        'column',
      )
    })
  })

  test.describe('Desktop viewport (1440px)', () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/')
      await page.waitForLoadState('networkidle')
    })

    test('feature grid is two columns on desktop', async ({ page }) => {
      const gridColumns = await page.evaluate(() => {
        const grids = Array.from(document.querySelectorAll('*'))
        for (const el of grids) {
          const style = getComputedStyle(el)
          if (style.display === 'grid') {
            if (el.textContent?.includes('Zero Runtime')) {
              return style.gridTemplateColumns
            }
          }
        }
        return ''
      })

      // On desktop, gridTemplateColumns should produce 2 columns ('1fr 1fr')
      const columnCount = gridColumns
        .trim()
        .split(/\s+/)
        .filter((v) => v.length > 0).length
      expect(
        columnCount,
        `Expected 2 columns on desktop, got gridTemplateColumns="${gridColumns}"`,
      ).toBe(2)
    })

    test('Discord buttons are in a row on desktop', async ({ page }) => {
      const flexDir = await page.evaluate(() => {
        const links = Array.from(document.querySelectorAll('a'))
        const kakaoLink = links.find((a) =>
          a.textContent?.includes('Open KakaoTalk'),
        )
        if (!kakaoLink) return ''
        const parent = kakaoLink.parentElement
        if (!parent) return ''
        return getComputedStyle(parent).flexDirection
      })

      expect(flexDir, 'Discord buttons should be in a row on desktop').toBe(
        'row',
      )
    })

    test('footer content is in a row on desktop', async ({ page }) => {
      const flexDir = await page.evaluate(() => {
        const footer = document.querySelector('footer')
        if (!footer) return ''
        // Footer's direct flex child
        const flexChild = footer.querySelector('div')
        if (!flexChild) return ''
        return getComputedStyle(flexChild).flexDirection
      })

      expect(flexDir, 'Footer flex should be row on desktop').toBe('row')
    })
  })

  test.describe('Viewport transition', () => {
    test('feature grid changes columns when resizing', async ({ page }) => {
      // Start mobile
      await page.setViewportSize({ width: 375, height: 812 })
      await page.goto('/')
      await page.waitForLoadState('networkidle')

      const mobileColumns = await page.evaluate(() => {
        const grids = Array.from(document.querySelectorAll('*'))
        for (const el of grids) {
          const style = getComputedStyle(el)
          if (
            style.display === 'grid' &&
            el.textContent?.includes('Zero Runtime')
          ) {
            return style.gridTemplateColumns
              .trim()
              .split(/\s+/)
              .filter((v) => v.length > 0).length
          }
        }
        return 0
      })

      // Resize to desktop
      await page.setViewportSize({ width: 1440, height: 900 })
      // Allow CSS to recompute
      await waitForStyleSettle(page)

      const desktopColumns = await page.evaluate(() => {
        const grids = Array.from(document.querySelectorAll('*'))
        for (const el of grids) {
          const style = getComputedStyle(el)
          if (
            style.display === 'grid' &&
            el.textContent?.includes('Zero Runtime')
          ) {
            return style.gridTemplateColumns
              .trim()
              .split(/\s+/)
              .filter((v) => v.length > 0).length
          }
        }
        return 0
      })

      expect(mobileColumns, 'Mobile should have 1 column').toBe(1)
      expect(desktopColumns, 'Desktop should have 2 columns').toBe(2)
    })
  })
})

test('the Devup UI card has its name in one line and its numbers in line', async ({
  page,
}) => {
  for (const width of [320, 360, 390, 768])
    for (const path of ['/', '/ko', '/ja']) {
      const at = `${path} at ${width}`
      await page.setViewportSize({ width, height: 900 })
      await page.goto(path)
      await page.evaluate(() => document.fonts.ready)
      const card = await page
        .locator('[data-benchmark-source]')
        .evaluate((section) => {
          const texts = [...section.querySelectorAll('*')].filter(
            (element) =>
              element.checkVisibility() &&
              !element.children.length &&
              element.textContent.trim(),
          )
          const name = texts.find(
            (element) => element.textContent.trim() === 'Devup UI',
          )!
          let box = name
          while (getComputedStyle(box).borderRadius !== '20px')
            box = box.parentElement!
          const linesOf = (element: Element) => {
            const range = document.createRange()
            range.selectNodeContents(element)
            return [...range.getClientRects()]
          }
          const time = texts.find(
            (element) =>
              box.contains(element) &&
              element.textContent.includes('single\u00a0CSS'),
          )!
          const numbers = texts.filter(
            (element) =>
              box.contains(element) &&
              /^[\d.]+(?:s|MB)$/u.test(element.textContent.trim()),
          )
          // The numbers of the site. The size in the frozen data is wider, and 320 has no room for it
          for (const number of numbers)
            number.textContent = number.textContent.endsWith('s')
              ? '5.69s'
              : '1.72MB'
          const { right } = box.getBoundingClientRect()
          return {
            lines: linesOf(name).length,
            rights: [time, ...numbers].flatMap((element) =>
              linesOf(element).map((line) => right - line.right),
            ),
          }
        })
      expect(card.lines, at).toBe(1)
      expect(card.rights.length, at).toBeGreaterThanOrEqual(3)
      // Of its padding, and the line around it
      const room = width < 768 ? 25 : 31
      for (const right of card.rights)
        expect(Math.abs(right - room), at).toBeLessThan(1)
    }
})

test('the banner of the community has room under its buttons, and no logo behind them', async ({
  page,
}) => {
  for (const width of [320, 390, 768, 1279, 1280])
    for (const path of ['/', '/ko', '/ja']) {
      const at = `${path} at ${width}`
      await page.setViewportSize({ width, height: 900 })
      await page.goto(path)
      await page.evaluate(() => document.fonts.ready)
      const banner = await page
        .locator('a[href^="https://discord.gg"]')
        .locator('visible=true')
        .last()
        .evaluate((link) => {
          let box: Element = link
          while (!getComputedStyle(box).backgroundImage.includes('discord-bg'))
            box = box.parentElement!
          return {
            image: getComputedStyle(box).backgroundImage,
            room:
              box.getBoundingClientRect().bottom -
              link.firstElementChild!.getBoundingClientRect().bottom,
          }
        })
      expect(banner.image, at).toContain(
        width < 1280 ? '/discord-bg-small.svg' : '/discord-bg.svg',
      )
      expect(banner.room, at).toBeGreaterThanOrEqual(39.5)
    }
})
