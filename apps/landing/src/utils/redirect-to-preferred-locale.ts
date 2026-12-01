/** Where the language switcher remembers an explicit language choice. */
export const LOCALE_CHOICE_STORAGE_KEY = 'devup-ui-locale'

/**
 * Send a first-time visitor of an English URL to the translation their browser
 * prefers.
 *
 * The site is a static export, so there is no middleware to negotiate
 * `Accept-Language`. The English root layout inlines this function (through
 * `toString()`, so it must stay self-contained) at the top of `<head>`, where
 * `location.replace` runs before the English page paints.
 *
 * Nothing happens when the visitor:
 * - chose a language with the switcher (or storage is unavailable, so a choice
 *   could not be remembered),
 * - is a crawler, which must index the English URL as English,
 * - arrived from another page of this site, which is navigation and not a
 *   first visit,
 * - ranks English above every translated language, or
 * - is on a page without a translation in the preferred language.
 *
 * @param storageKey `LOCALE_CHOICE_STORAGE_KEY`
 * @param translatedPaths English paths with a translation, by locale.
 */
export function redirectToPreferredLocale(
  storageKey: string,
  translatedPaths: Readonly<Record<string, readonly string[]>>,
): void {
  try {
    if (window.localStorage.getItem(storageKey) !== null) return
  } catch {
    return
  }
  if (
    /bot|crawl|spider|slurp|facebookexternalhit|lighthouse|headless/iu.test(
      navigator.userAgent,
    )
  )
    return
  try {
    if (new URL(document.referrer).origin === location.origin) return
  } catch {
    // No referrer, or not a URL: an outside entry.
  }
  const path =
    location.pathname.replace(/(?:\/index)?(?:\.html)?\/?$/u, '') || '/'
  const languages = navigator.languages?.length
    ? navigator.languages
    : [navigator.language]
  for (const language of languages) {
    const locale = language.toLowerCase().split('-')[0]
    if (locale === 'en') return
    if (translatedPaths[locale]?.includes(path)) {
      location.replace(
        `/${locale}${path === '/' ? '' : path}${location.search}${location.hash}`,
      )
      return
    }
  }
}
