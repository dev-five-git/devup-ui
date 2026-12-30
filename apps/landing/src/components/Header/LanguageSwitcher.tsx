'use client'

import {
  Select,
  SelectContainer,
  SelectOption,
  SelectTrigger,
} from '@devup-ui/components'
import { css } from '@devup-ui/react'
import { useLocale, useTranslations } from 'next-intl'

import type { SiteLocale } from '@/i18n/locales'
import { getPathname, usePathname } from '@/i18n/navigation'
import { LOCALE_CHOICE_STORAGE_KEY } from '@/utils/redirect-to-preferred-locale'

/** Each language in its own words, for those who read no other */
const LANGUAGES: [SiteLocale, string][] = [
  ['en', 'English'],
  ['ko', '한국어'],
  ['ja', '日本語'],
]

const WIDTH = 160
const BUTTON = 40

interface LanguageSwitcherProps {
  /** The side of the button that the list is in line with */
  align: 'left' | 'right'
}

export function LanguageSwitcher({ align }: LanguageSwitcherProps) {
  const locale = useLocale()
  const pathname = usePathname()
  const t = useTranslations('Header')

  const choose = (chosen: string) => {
    if (chosen === locale) return
    // An explicit choice turns the browser-language redirect off for good.
    try {
      window.localStorage.setItem(LOCALE_CHOICE_STORAGE_KEY, chosen)
    } catch {
      // Storage is unavailable; the redirect then never runs either.
    }
    // Not the router: the root layouts differ, and the language of the document with them
    const path = getPathname({ href: pathname, locale: chosen as SiteLocale })
    window.location.assign(
      `${path}${window.location.search}${window.location.hash}`,
    )
  }

  return (
    <Select
      className={css({
        fontFamily: 'Pretendard',
        // The button is wider than the icons beside it are apart
        mx: ['2px', null, null, '-2px', '2px'],
      })}
      // The purple of the theme is too dark for a text in the list of the dark one
      colors={{ primaryText: 'var(--title)' }}
      onChange={choose}
      type="radio"
      value={locale}
    >
      <SelectTrigger asChild>
        <button
          aria-label={t('language')}
          className={css({
            alignItems: 'center',
            bg: 'transparent',
            border: 'none',
            borderRadius: '8px',
            boxSize: '40px',
            color: '$title',
            cursor: 'pointer',
            display: 'flex',
            justifyContent: 'center',
            p: '0',
            _focusVisible: {
              outline: '2px solid $primary',
              outlineOffset: '2px',
            },
            _media: { '(hover: hover)': { _hover: { bg: '$menuHover' } } },
            selectors: { '&[aria-expanded=true]': { bg: '$menuHover' } },
          })}
          type="button"
        >
          <svg
            aria-hidden="true"
            fill="none"
            height="24"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.5"
            viewBox="0 0 24 24"
            width="24"
            xmlns="http://www.w3.org/2000/svg"
          >
            <circle cx="12" cy="12" r="10" />
            <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
            <path d="M2 12h20" />
          </svg>
        </button>
      </SelectTrigger>
      <SelectContainer
        className={css({
          minW: '160px',
          w: '160px',
          // Over the menu of small screens
          zIndex: 101,
          // The list has the color of that menu
          _themeDark: { borderColor: '#4D4C53' },
        })}
        x={align === 'right' ? BUTTON - WIDTH : 0}
      >
        {LANGUAGES.map(([language, name]) => (
          <SelectOption key={language} lang={language} value={language}>
            {name}
          </SelectOption>
        ))}
      </SelectContainer>
    </Select>
  )
}
