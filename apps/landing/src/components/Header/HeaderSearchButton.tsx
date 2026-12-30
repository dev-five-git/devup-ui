'use client'
import { Center } from '@devup-ui/react'
import { useRouter } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'

import { usePathname } from '@/i18n/navigation'
import { isRoot } from '@/utils/is-root'
import { openSearch } from '@/utils/search-modal'

/** Stands for the field of the header where the names of the menu leave no room for it */
export function HeaderSearchButton() {
  const t = useTranslations('Header')
  const locale = useLocale()
  const root = isRoot(usePathname())
  const router = useRouter()

  return root ? null : (
    <Center
      _focusVisible={{
        outline: '2px solid $primary',
        outlineOffset: '2px',
      }}
      _media={{ '(hover: hover)': { _hover: { color: '$title' } } }}
      _motionReduce={{ transition: 'none' }}
      aria-label={t('search')}
      as="button"
      bg="$menuHover"
      border="none"
      borderRadius="8px"
      boxSize="40px"
      color="$captionBold"
      cursor="pointer"
      display={
        locale === 'ja'
          ? [null, null, null, null, null, 'none']
          : [null, null, null, null, 'none']
      }
      flexShrink={0}
      onClick={(event) => {
        openSearch(router, event.currentTarget)
      }}
      p="0"
      transition="color 200ms"
      type="button"
    >
      {/* The shape of /search.svg, which has a color of its own */}
      <svg
        aria-hidden="true"
        fill="none"
        height="24"
        viewBox="0 0 24 24"
        width="24"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          clipRule="evenodd"
          d="M14.5006 15.9949C13.445 16.6754 12.1959 17.069 10.8571 17.069C7.07005 17.069 4 13.9195 4 10.0345C4 6.14945 7.07005 3 10.8571 3C14.6442 3 17.7143 6.14945 17.7143 10.0345C17.7143 11.7044 17.1471 13.2384 16.1995 14.4448C16.2121 14.4567 16.2245 14.4688 16.2367 14.4813L19.6653 17.9986C20.1116 18.4564 20.1116 19.1988 19.6653 19.6566C19.2189 20.1145 18.4953 20.1145 18.049 19.6566L14.6204 16.1394C14.5761 16.0938 14.5361 16.0455 14.5006 15.9949ZM16.2143 10.0345C16.2143 13.1274 13.7799 15.569 10.8571 15.569C7.93435 15.569 5.5 13.1274 5.5 10.0345C5.5 6.94154 7.93435 4.5 10.8571 4.5C13.7799 4.5 16.2143 6.94154 16.2143 10.0345Z"
          fill="currentColor"
          fillRule="evenodd"
        />
      </svg>
    </Center>
  )
}
