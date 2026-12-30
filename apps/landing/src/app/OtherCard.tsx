import { css, Flex, Text, VStack } from '@devup-ui/react'
import Link from 'next/link'
import type { Locale } from 'next-intl'
import { getTranslations } from 'next-intl/server'

interface OtherCardProps {
  title: string
  version: string
  buildTime: string
  buildSize: string
  url: string
  locale?: Locale
}
export async function OtherCard({
  title,
  version,
  buildTime,
  buildSize,
  url,
  locale = 'en',
}: OtherCardProps) {
  const t = await getTranslations({ locale, namespace: 'Home' })
  return (
    <Flex
      aspectRatio={[null, null, null, null, '1']}
      bg="$cardBg"
      borderRadius="20px"
      flex="1"
      flexDir={['row', null, 'column']}
      gap={['20px', null, '40px']}
      h={[null, null, null, null, '318px']}
      justifyContent="space-between"
      maxW={[null, null, null, null, '300px']}
      minW={[null, null, '240px', null, 'none']}
      p={[6, null, '30px']}
    >
      <VStack gap="8px">
        <Link
          className={css({
            textDecoration: 'none',
          })}
          href={url}
          target="_blank"
        >
          <Text color="$captionBold" typography="h6" whiteSpace="nowrap">
            {title}
          </Text>
        </Link>
        <Text color="$captionBold" typography="textL">
          {version}
        </Text>
      </VStack>
      <VStack alignItems="flex-end" gap="20px">
        <VStack alignItems="flex-end" gap="6px" justifyContent="center">
          <Text color="$captionBold" typography="textSbold" whiteSpace="nowrap">
            {t('buildTime')}
          </Text>
          <Text color="$caption" typography="h5">
            {buildTime}
          </Text>
        </VStack>
        <VStack alignItems="flex-end" gap="6px" justifyContent="center">
          <Text color="$captionBold" typography="textSbold" whiteSpace="nowrap">
            {t('buildSize')}
          </Text>
          <Text color="$caption" typography="h5">
            {buildSize}
          </Text>
        </VStack>
      </VStack>
    </Flex>
  )
}
