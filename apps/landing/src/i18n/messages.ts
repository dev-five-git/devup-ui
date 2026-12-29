import type { Locale } from 'next-intl'

import { DEFAULT_LOCALE, type TranslatedLocale } from './locales'
import en from './messages/en.json'
import ja from './messages/ja.json'
import ko from './messages/ko.json'

type Messages = typeof en
type MessageOverrides = {
  [Namespace in keyof Messages]?: Partial<Messages[Namespace]>
}

// One catalog per translated locale; the type requires an entry for each.
const overrides: Record<TranslatedLocale, MessageOverrides> = { ja, ko }

/** English supplies every key; a translation replaces the keys it translates. */
function mergeMessages(override: MessageOverrides): Messages {
  return Object.fromEntries(
    Object.entries(en).map(([namespace, messages]) => [
      namespace,
      { ...messages, ...override[namespace as keyof Messages] },
    ]),
  ) as Messages
}

const translatedMessages = Object.fromEntries(
  Object.entries(overrides).map(([locale, override]) => [
    locale,
    mergeMessages(override),
  ]),
) as Record<TranslatedLocale, Messages>

export function getLocaleMessages(locale: Locale): Messages {
  return locale === DEFAULT_LOCALE ? en : translatedMessages[locale]
}
