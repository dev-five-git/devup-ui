import { expect, test } from '@playwright/test'

import { waitForStyleSettle } from './helpers'

test.describe('Landing Page - Header & Navigation', () => {
  test.describe('Header visibility', () => {
    test('header is visible on home page', async ({ page }) => {
      await page.goto('/')
      await page.waitForLoadState('networkidle')

      const logoLink = page.locator('a[href="/"]').first()
      await expect(logoLink).toBeVisible()
    })

    test('header contains logo image', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/')
      await page.waitForLoadState('networkidle')

      const logoImg = page.locator('img[src="/logo.svg"]').first()
      await expect(logoImg).toBeVisible()
    })

    test('header contains all navigation links on desktop', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/')
      await page.waitForLoadState('networkidle')

      await expect(
        page.locator('a[href="/docs/overview"]').filter({ hasText: 'Docs' }),
      ).toBeVisible()
      await expect(
        page
          .locator('a[href="/components/overview"]')
          .filter({ hasText: 'Components' }),
      ).toBeVisible()
      await expect(
        page.locator('a[href="/team"]').filter({ hasText: 'Team' }),
      ).toBeVisible()
      await expect(
        page
          .locator('a[href="/storybook/index.html"]')
          .filter({ hasText: 'Storybook' }),
      ).toBeVisible()
    })

    test('navigation links are hidden on mobile', async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 })
      await page.goto('/')
      await page.waitForLoadState('networkidle')

      const docsLink = page
        .locator('a[href="/docs/overview"]')
        .filter({ hasText: 'Docs' })
      const isVisible = await docsLink.isVisible().catch(() => false)
      expect(isVisible).toBeFalsy()
    })
  })

  test.describe('Menu', () => {
    for (const { locale, prefix, search } of [
      { locale: 'en-US', prefix: '', search: 'Search documentation' },
      { locale: 'ko-KR', prefix: '/ko', search: '문서 검색' },
    ]) {
      test.describe(locale, () => {
        test.use({ locale })

        test('fits on one line', async ({ page }) => {
          for (const width of [992, 1024, 1279, 1280, 1440]) {
            await page.setViewportSize({ width, height: 900 })
            await page.goto(`${prefix}/docs/overview`)
            await page.evaluate(() => document.fonts.ready)
            // As narrow as with a scroll bar that takes room
            await page.locator('body').evaluate((body) => {
              body.style.width = `${innerWidth - 15}px`
            })
            const { lines, over, touches } = await page
              .locator('header nav')
              .evaluate((nav) => {
                const inner = nav.parentElement!.getBoundingClientRect()
                const { left, right } = nav.getBoundingClientRect()
                const logo = [...nav.parentElement!.querySelectorAll('a')].find(
                  (link) => link.getBoundingClientRect().width,
                )!
                return {
                  lines: [...nav.querySelectorAll('a > span')].map(
                    (name) => name.getClientRects().length,
                  ),
                  over: Math.max(0, right - inner.right),
                  touches: logo.getBoundingClientRect().right > left,
                }
              })
            const label = `${width}`
            expect(new Set(lines), label).toEqual(new Set([1]))
            expect(over, label).toBe(0)
            expect(touches, label).toBe(false)

            const button = page.getByRole('button', {
              name: search,
              exact: true,
            })
            const field = page.locator('header nav input')
            if (width < 1280) {
              await expect(button).toBeVisible()
              await expect(field).toBeHidden()
              const box = await button.boundingBox()
              expect(box && [box.width, box.height]).toEqual([40, 40])
            } else {
              await expect(button).toBeHidden()
              await expect(field).toBeVisible()
            }
          }
        })

        test('search gives the focus back to what opened it', async ({
          page,
        }) => {
          for (const width of [1024, 1280]) {
            await page.setViewportSize({ width, height: 900 })
            await page.goto(`${prefix}/docs/overview`)
            await page.waitForLoadState('networkidle')
            const opener =
              width < 1280
                ? page.getByRole('button', { name: search, exact: true })
                : page.locator('header nav input')
            // The ring of the field is on its box
            const box = width < 1280 ? opener : opener.locator('..')
            const field = page.locator('input:not([readonly])')
            await expect(box).toHaveCSS('cursor', 'pointer')

            await opener.focus()
            await page.keyboard.press('Enter')
            await expect(field).toBeFocused()
            await page.keyboard.press('Escape')
            await expect(field).toHaveCount(0)
            await expect(opener).toBeFocused()
            await expect(box).toHaveCSS('outline-style', 'solid')
            await expect(box).toHaveCSS('outline-width', '2px')
            await expect(box).toHaveCSS('outline-offset', '2px')

            await page.evaluate(() => scrollTo(0, 300))
            await expect.poll(() => page.evaluate(() => scrollY)).toBe(300)
            await opener.click()
            await expect(field).toBeFocused()
            await page.mouse.click(10, 890)
            await expect(field).toHaveCount(0)
            await expect(opener).toBeFocused()
            expect(await page.evaluate(() => scrollY)).toBe(300)
          }
        })
      })
    }
  })

  test.describe('Logo', () => {
    test('logo links to home page', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/')
      await page.waitForLoadState('networkidle')

      const logoLink = page.locator('a[href="/"]').first()
      await expect(logoLink).toHaveAttribute('href', '/')
    })

    test('logo uses the approved wordmark in both themes', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/')
      await page.waitForLoadState('networkidle')

      const logoLink = page.locator('a[href="/"]').first()
      const wordmark = logoLink.locator('svg[viewBox="0 0 121 28"]')
      await expect(wordmark).toBeVisible()
      await expect(wordmark.locator('path')).toHaveCount(7)

      const logoBox = await logoLink.boundingBox()
      const wordmarkBox = await wordmark.boundingBox()
      expect(logoBox && [logoBox.width, logoBox.height]).toEqual([175, 42])
      expect(wordmarkBox && [wordmarkBox.width, wordmarkBox.height]).toEqual([
        121, 28,
      ])

      const lightColor = await wordmark.evaluate((element) => {
        document.documentElement.setAttribute('data-theme', 'light')
        return getComputedStyle(element).color
      })
      expect(lightColor).toBe('rgb(47, 47, 47)')

      await page.evaluate(() =>
        document.documentElement.setAttribute('data-theme', 'dark'),
      )
      await waitForStyleSettle(page)
      await expect(wordmark).toHaveCSS('color', 'rgb(237, 237, 237)')
    })
  })

  test.describe('External links', () => {
    test('GitHub link is present', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/')
      await page.waitForLoadState('networkidle')

      const githubLink = page
        .locator('a[href="https://github.com/dev-five-git/devup-ui"]')
        .first()
      await expect(githubLink).toBeVisible()
    })

    test('Discord link is present in header', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/')
      await page.waitForLoadState('networkidle')

      const discordLink = page
        .locator('a[href="https://discord.gg/8zjcGc7cWh"]')
        .first()
      await expect(discordLink).toBeVisible()
    })

    test('KakaoTalk link is present in header', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/')
      await page.waitForLoadState('networkidle')

      const kakaoLink = page
        .locator('a[href="https://open.kakao.com/o/giONwVAh"]')
        .first()
      await expect(kakaoLink).toBeVisible()
    })
  })

  test.describe('Header stickiness', () => {
    test('header stays visible when scrolling on home page', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/')
      await page.waitForLoadState('networkidle')

      const logoLink = page.locator('a[href="/"]').first()
      await expect(logoLink).toBeVisible()

      // Scroll down significantly
      await page.evaluate(() => window.scrollBy(0, 1000))
      await waitForStyleSettle(page)

      // Logo should still be visible because header is fixed/sticky
      await expect(logoLink).toBeVisible()

      const headerState = await page.locator('header').evaluate((element) => {
        const rect = element.getBoundingClientRect()
        return {
          position: getComputedStyle(element).position,
          top: rect.top,
        }
      })
      expect(headerState.position).toBe('fixed')
      expect(headerState.top).toBe(0)
    })
  })

  test.describe('Theme switch', () => {
    test('theme switch button toggles dark/light', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/')
      await page.waitForLoadState('networkidle')

      const initialTheme = await page.evaluate(() =>
        document.documentElement.getAttribute('data-theme'),
      )

      await page
        .getByRole('button', { name: /^Switch to (dark|light) mode$/u })
        .click()

      await waitForStyleSettle(page)

      const newTheme = await page.evaluate(() =>
        document.documentElement.getAttribute('data-theme'),
      )

      expect(newTheme).not.toBe(initialTheme)
    })

    test('theme persists in data-theme attribute', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/')
      await page.waitForLoadState('networkidle')

      const theme = await page.evaluate(() =>
        document.documentElement.getAttribute('data-theme'),
      )

      // data-theme should be either 'light' or 'dark'
      expect(['light', 'dark']).toContain(theme)
    })
  })

  test.describe('Mobile menu', () => {
    test('hamburger menu appears on mobile', async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 })
      await page.goto('/')
      await page.waitForLoadState('networkidle')

      const menuButton = page.getByRole('button', { name: 'Menu Button' })
      await expect(menuButton).toBeVisible()
    })

    test('hamburger menu is hidden on desktop', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/')
      await page.waitForLoadState('networkidle')

      const menuButton = page.getByRole('button', { name: 'Menu Button' })
      const isVisible = await menuButton.isVisible().catch(() => false)
      expect(isVisible).toBeFalsy()
    })

    test('hamburger menu opens on click', async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 })
      await page.goto('/')
      await page.waitForLoadState('networkidle')

      const menuButton = page.getByRole('button', { name: 'Menu Button' })
      await expect(menuButton).toBeVisible()

      await menuButton.click()
      await expect(page).toHaveURL(/\?menu=1$/)
      await expect
        .poll(() =>
          page.evaluate(() => getComputedStyle(document.body).overflow),
        )
        .toBe('hidden')

      await page.getByRole('button', { name: 'Menu Button' }).click()
      await expect(page).toHaveURL(/\?menu=0$/)
      await expect
        .poll(() =>
          page.evaluate(() => getComputedStyle(document.body).overflow),
        )
        .not.toBe('hidden')
    })
  })

  test.describe('Search', () => {
    test('search input is visible on desktop', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/')
      await page.waitForLoadState('networkidle')

      const searchInput = page.locator('input[readonly]').first()

      if ((await searchInput.count()) > 0) {
        await expect(searchInput).toBeVisible()
      }
    })

    test('search input has placeholder text', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/')
      await page.waitForLoadState('networkidle')

      const searchInput = page.locator('input[readonly]').first()

      if ((await searchInput.count()) > 0) {
        const placeholder = await searchInput.getAttribute('placeholder')
        expect(placeholder).toBeTruthy()
        expect(placeholder).toContain('Search')
      }
    })

    test('search modal opens on input click', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/')
      await page.waitForLoadState('networkidle')

      const searchInput = page.locator('input[readonly]').first()

      if ((await searchInput.count()) > 0) {
        await searchInput.click()
        await waitForStyleSettle(page)

        const url = page.url()
        const hasSearchParam = url.includes('search=')
        const hasModalVisible =
          (await page.locator('input:not([readonly])').count()) > 0

        expect(hasSearchParam || hasModalVisible).toBeTruthy()
      }
    })
  })

  test.describe('Footer', () => {
    test('footer is visible', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/')
      await page.waitForLoadState('networkidle')

      const footer = page.locator('footer').first()
      await footer.scrollIntoViewIfNeeded()
      await expect(footer).toBeVisible()
    })

    test('footer has copyright text', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/')
      await page.waitForLoadState('networkidle')

      const copyright = page.getByText('Copyright').first()
      await copyright.scrollIntoViewIfNeeded()
      await expect(copyright).toBeVisible()
    })

    test('footer has white logo', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/')
      await page.waitForLoadState('networkidle')

      const footerLogo = page.locator('img[src="/white-logo.svg"]').first()
      await footerLogo.scrollIntoViewIfNeeded()
      await expect(footerLogo).toBeVisible()
    })
  })
})
