import { Box, Center, Flex, Image, Text, VStack } from '@devup-ui/react'
import type { Locale } from 'next-intl'

export function Footer({ locale }: { locale: Locale }) {
  // The Japanese font has no Korean letters, and a page would get the whole Korean font for these
  const japanese = locale === 'ja'
  return (
    <Box bg="$background" pt={['30px', '60px']}>
      <Center as="footer" bg="$footerBg" px="30px" py="60px">
        <Flex
          flexDir={['column', 'row']}
          gap={['20px', '40px']}
          justifyContent="space-between"
          maxW="1440px"
          w="100%"
        >
          <Image h="43px" objectFit="contain" src="/white-logo.svg" w="205px" />
          <VStack alignItems="flex-end" gap="10px" justifyContent="center">
            <Text
              color="$footerText"
              textAlign="right"
              typography="small"
              wordBreak={japanese ? 'normal' : 'keep-all'}
            >
              {japanese
                ? '商号: 株式会社Devfive | 代表者名: オ・ジョンミン | 事業者登録番号: 868-86-03159'
                : '상호: (주)데브파이브 | 대표자명: 오정민 | 사업자등록번호: 868-86-03159'}
              <Box as="br" display={['none', null, 'initial']} />
              {japanese
                ? '住所: 京畿道高陽市徳陽区マサンロ140番ギル81 4階'
                : '주소: 경기 고양시 덕양구 마상로140번길 81 4층'}
            </Text>
            <Text color="$footerTitle" typography="small">
              Copyright © 2021-2024 {japanese ? 'Devfive' : '데브파이브'}. All
              Rights Reserved.
            </Text>
          </VStack>
        </Flex>
      </Center>
    </Box>
  )
}
