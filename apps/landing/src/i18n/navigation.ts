'use client'

import { createNavigation } from 'next-intl/navigation'

import { DEFAULT_LOCALE, LOCALES } from './locales'

// Explicit routes keep English URLs unprefixed on the static host.
export const { Link, usePathname, getPathname } = createNavigation({
  locales: LOCALES,
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: 'as-needed',
  localeCookie: false,
})
