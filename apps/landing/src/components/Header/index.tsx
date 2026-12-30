import { ThemeButton } from '@devup-ui/components'
import { Box, Center, css, Flex } from '@devup-ui/react'
import type { Locale } from 'next-intl'
import { getTranslations } from 'next-intl/server'
import { Suspense } from 'react'

import { Link } from '@/i18n/navigation'

import { Logo } from '../Logo'
import { Discord } from './Discord'
import { Github } from './Github'
import { HeaderInput } from './HeaderInput'
import { HeaderInputWrap } from './HeaderInputWrap'
import { HeaderSearchButton } from './HeaderSearchButton'
import { HeaderWrap } from './HeaderWrap'
import { Kakao } from './Kakao'
import { LanguageSwitcher } from './LanguageSwitcher'
import { Menu } from './Menu'
import { MobMenu } from './MobMenu'
import { MobMenuButton } from './MobMenuButton'
import { MobMenuWrapper } from './MobMenuWrapper'
function HeaderIconWrap({ children }: { children: React.ReactNode }) {
  return (
    <Center
      _active={{
        transform: 'translateY(5px)',
      }}
      _hover={{
        scale: 1.05,
      }}
      transition="all 0.2s"
    >
      {children}
    </Center>
  )
}

export async function Header({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: 'Header' })
  const top = (align: 'left' | 'right') => (
    <Flex alignItems="center">
      <LanguageSwitcher align={align} />
      <Flex alignItems="center" px={['10px', null, null, '6px', '10px']}>
        <Link
          className={css({
            textDecoration: 'none',
          })}
          href="https://github.com/dev-five-git/devup-ui"
          target="_blank"
        >
          <HeaderIconWrap>
            <Github />
          </HeaderIconWrap>
        </Link>
      </Flex>
      <Flex alignItems="center" px={['10px', null, null, '6px', '10px']}>
        <HeaderIconWrap>
          <Discord />
        </HeaderIconWrap>
      </Flex>
      <Flex alignItems="center" px={['10px', null, null, '6px', '10px']}>
        <HeaderIconWrap>
          <Kakao />
        </HeaderIconWrap>
      </Flex>
      <Flex alignItems="center" px={['10px', null, null, '6px', '10px']}>
        <ThemeButton
          colors={{ text: 'var(--title)' }}
          labels={{ dark: t('toDark'), light: t('toLight') }}
          variant="filled"
        />
      </Flex>
    </Flex>
  )
  return (
    <HeaderWrap>
      <Flex alignItems="center" gap="16px">
        <Box display={['none', null, null, 'contents']}>
          <Link
            className={css({
              textDecoration: 'none',
              ml: 4,
            })}
            href="/"
          >
            <Logo />
          </Link>
        </Box>
        <Box display={['contents', null, null, 'none']}>
          <Suspense
            fallback={
              <Link
                className={css({
                  textDecoration: 'none',
                  ml: 4,
                })}
                href="/"
              >
                <Logo />
              </Link>
            }
          >
            <MobMenuWrapper openChildren={top('left')}>
              <Link
                className={css({
                  textDecoration: 'none',
                  ml: 4,
                })}
                href="/"
              >
                <Logo />
              </Link>
            </MobMenuWrapper>
          </Suspense>
        </Box>
      </Flex>
      <Flex
        alignItems="center"
        aria-label={t('primaryNavigation')}
        as="nav"
        display={['none', null, null, 'flex']}
        gap={[null, null, null, '4px', '10px']}
      >
        <Flex
          alignItems="center"
          flexShrink={0}
          px={[null, null, null, '6px', '12px']}
        >
          <Link
            className={css({
              textDecoration: 'none',
            })}
            href="/docs/overview"
          >
            <Menu keyword="docs">{t('docs')}</Menu>
          </Link>
        </Flex>
        <Flex
          alignItems="center"
          flexShrink={0}
          px={[null, null, null, '6px', '12px']}
        >
          <Link
            className={css({
              textDecoration: 'none',
            })}
            href="/components/overview"
          >
            <Menu keyword="components">{t('components')}</Menu>
          </Link>
        </Flex>
        <Flex
          alignItems="center"
          flexShrink={0}
          px={[null, null, null, '6px', '12px']}
        >
          <Link
            className={css({
              textDecoration: 'none',
            })}
            href="/showcase"
          >
            <Menu keyword="showcase">{t('showcase')}</Menu>
          </Link>
        </Flex>
        <Flex
          alignItems="center"
          flexShrink={0}
          px={[null, null, null, '6px', '12px']}
        >
          <Link
            className={css({
              textDecoration: 'none',
            })}
            href="/team"
          >
            <Menu keyword="team">{t('team')}</Menu>
          </Link>
        </Flex>
        <Flex
          alignItems="center"
          flexShrink={0}
          px={[null, null, null, '6px', '12px']}
        >
          <a
            className={css({
              textDecoration: 'none',
              display: 'flex',
              gap: '4px',
              alignItems: 'center',
            })}
            data-group
            href="/storybook/index.html"
          >
            <Menu keyword="storybook">Storybook</Menu>
            <Box
              _groupActive={{
                opacity: '1',
                bg: '$primary',
              }}
              _groupHover={{
                opacity: '1',
              }}
              bg="$text"
              boxSize="24px"
              maskImage="url(/outlink.svg)"
              maskPosition="center"
              maskRepeat="no-repeat"
              maskSize="contain"
              opacity="0.6"
            />
          </a>
        </Flex>
        <HeaderSearchButton />
        {/* A field without a width is half as wide again in Safari */}
        <Box
          display={
            locale === 'ja'
              ? ['none', null, null, null, null, 'block']
              : ['none', null, null, null, 'block']
          }
          w="207px"
        >
          <HeaderInputWrap>
            <HeaderInput readOnly />
          </HeaderInputWrap>
        </Box>
        {top('right')}
      </Flex>
      <Flex alignItems="center" display={['flex', null, null, 'none']}>
        <Suspense>
          <MobMenuButton>
            <MobMenu locale={locale} />
          </MobMenuButton>
        </Suspense>
      </Flex>
    </HeaderWrap>
  )
}
