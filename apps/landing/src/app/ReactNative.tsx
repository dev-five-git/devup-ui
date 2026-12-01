import { css, Flex, Grid, Image, Text, VStack } from '@devup-ui/react'
import type { Locale } from 'next-intl'
import { getTranslations } from 'next-intl/server'

import { Link } from '@/i18n/navigation'

const POINTS = ['metro', 'styleSheet', 'runtime'] as const

export async function ReactNative({ locale = 'en' }: { locale?: Locale }) {
  const t = await getTranslations({ locale, namespace: 'Home' })
  return (
    <VStack alignItems="center" py={['30px', null, '50px']} w="100%">
      <VStack gap="40px" maxW="1440px" px={['16px', null, '40px']} w="100%">
        <VStack gap="16px">
          <Text as="h2" color="$title" m="0" typography="h4">
            {t('reactNativeTitle')}
          </Text>
          <Text color="$text" typography="textL">
            {t('reactNativeDescription')}
          </Text>
        </VStack>
        <Grid gap="16px" gridTemplateColumns={['1fr', null, 'repeat(3, 1fr)']}>
          {POINTS.map((key) => (
            <VStack
              key={key}
              bg="$containerBackground"
              border="1px solid $border"
              borderRadius="20px"
              boxShadow="0 4px 12px 0 rgba(135, 135, 135, 0.06)"
              gap="10px"
              h="100%"
              p={['20px', null, '30px']}
            >
              <Text as="h3" color="$title" m="0" typography="h6">
                {t(`reactNative.${key}.title`)}
              </Text>
              <Text color="$text" typography="body">
                {t(`reactNative.${key}.description`)}
              </Text>
            </VStack>
          ))}
        </Grid>
        <Link
          className={css({ textDecoration: 'none', w: 'fit-content' })}
          href="/docs/react-native"
        >
          <Flex
            _active={{ bg: '$menuActive' }}
            _hover={{ bg: '$menuHover' }}
            alignItems="center"
            borderRadius="8px"
            gap="10px"
            ml="-8px"
            p="8px"
            transition="background-color 0.2s ease"
          >
            <Text color="$primary" typography="buttonL">
              {t('reactNativeDocs')}
            </Text>
            <Image bg="$primary" boxSize="24px" maskImage="url(/arrow.svg)" />
          </Flex>
        </Link>
      </VStack>
    </VStack>
  )
}
