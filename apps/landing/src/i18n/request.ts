import { getRequestConfig } from 'next-intl/server'

import { DEFAULT_LOCALE, isSiteLocale } from './locales'
import { getLocaleMessages } from './messages'

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale
  const locale = isSiteLocale(requested) ? requested : DEFAULT_LOCALE
  return {
    locale,
    messages: getLocaleMessages(locale),
    timeZone: 'UTC',
  }
})
