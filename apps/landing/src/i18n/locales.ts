/**
 * Every language the site serves. English is the default and keeps the
 * unprefixed URLs; every other locale is served under `/<locale>`.
 *
 * Adding a language starts here; apps/landing/README.md lists the rest.
 */
export const LOCALES = ['en', 'ja', 'ko'] as const

export type SiteLocale = (typeof LOCALES)[number]

export const DEFAULT_LOCALE = 'en' satisfies SiteLocale

export type TranslatedLocale = Exclude<SiteLocale, typeof DEFAULT_LOCALE>

/** The locales with `/<locale>` routes and `page.<locale>.*` translations. */
export const TRANSLATED_LOCALES = LOCALES.filter(
  (locale): locale is TranslatedLocale => locale !== DEFAULT_LOCALE,
)

export function isSiteLocale(value: unknown): value is SiteLocale {
  return LOCALES.includes(value as SiteLocale)
}
