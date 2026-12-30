import { expect, type Page } from '@playwright/test'

const BUTTON = { en: 'Language', ja: '言語', ko: '언어' } as const
const LANGUAGE = { en: 'English', ja: '日本語', ko: '한국어' } as const

type Language = keyof typeof LANGUAGE

/** The button in the header of a page in `language` that opens the languages */
export const languageButton = (page: Page, language: Language) =>
  page
    .locator('header')
    .getByRole('button', { name: BUTTON[language], exact: true })
    .locator('visible=true')

export const languageOption = (page: Page, language: Language) =>
  page
    .locator('header')
    .getByRole('option', { name: LANGUAGE[language], exact: true })

/** Opens the languages, also where the page is there before React listens to the button */
export async function openLanguages(page: Page, language: Language) {
  const button = languageButton(page, language)
  await expect(async () => {
    if ((await button.getAttribute('aria-expanded')) !== 'true')
      await button.click()
    await expect(languageOption(page, language)).toBeVisible({ timeout: 1000 })
  }).toPass()
}

export async function chooseLanguage(page: Page, from: Language, to: Language) {
  await openLanguages(page, from)
  await languageOption(page, to).click()
}
