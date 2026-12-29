import { Box, css, Flex, Text } from '@devup-ui/react'
import type { Locale } from 'next-intl'
import { getTranslations } from 'next-intl/server'

import { Link } from '@/i18n/navigation'

import { LeftMenu as LeftMenuComponents } from '../../app/(detail)/components/LeftMenu'
import { LeftMenu as LeftMenuDocs } from '../../app/(detail)/docs/LeftMenu'
import { HeaderInput } from './HeaderInput'
import { HeaderInputWrap } from './HeaderInputWrap'
import { MENU_BUTTON_ID } from './MobMenuButton'
import { MobMenuWrap } from './MobMenuWrap'

export async function MobMenu({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: 'Header' })
  return (
    <MobMenuWrap>
      <Box px={4} py={2.5}>
        <HeaderInputWrap returnTo={MENU_BUTTON_ID}>
          <HeaderInput readOnly />
        </HeaderInputWrap>
      </Box>
      <Box overflowY="auto" px={4}>
        <Link
          className={css({
            textDecoration: 'none',
          })}
          href="/docs/overview"
        >
          <Flex alignItems="center" py="10px">
            <Text color="$title" textAlign="right" typography="buttonM">
              {t('docs')}
            </Text>
          </Flex>
        </Link>
        <LeftMenuDocs />
        <Link
          className={css({
            textDecoration: 'none',
          })}
          href="/components/overview"
        >
          <Flex alignItems="center" py="10px">
            <Text color="$title" textAlign="right" typography="buttonM">
              {t('components')}
            </Text>
          </Flex>
        </Link>
        <LeftMenuComponents />
        <Link
          className={css({
            textDecoration: 'none',
          })}
          href="/team"
        >
          <Flex alignItems="center" py="10px">
            <Text color="$title" textAlign="right" typography="buttonM">
              {t('team')}
            </Text>
          </Flex>
        </Link>
        <a
          className={css({
            textDecoration: 'none',
          })}
          href="/storybook/index.html"
        >
          <Flex alignItems="center" gap="4px" py="10px">
            <Text color="$title" textAlign="right" typography="buttonM">
              Storybook
            </Text>
            <Box
              _groupActive={{
                bg: '$primary',
              }}
              bg="$text"
              boxSize="20px"
              maskImage="url(/outlink.svg)"
              maskPosition="center"
              maskRepeat="no-repeat"
              maskSize="contain"
            />
          </Flex>
        </a>
        <Box h="100px" />
      </Box>
    </MobMenuWrap>
  )
}
