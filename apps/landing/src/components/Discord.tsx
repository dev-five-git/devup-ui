import { css, Flex, Image, Text, VStack } from '@devup-ui/react'
import Link from 'next/link'
import type { Locale } from 'next-intl'
import { getTranslations } from 'next-intl/server'

export async function Discord({ locale = 'en' }: { locale?: Locale }) {
  const t = await getTranslations({ locale, namespace: 'Home' })
  return (
    <VStack
      alignItems="center"
      bgColor="$joinBg"
      // Without the logo of Discord where the text and the buttons would be over it
      bgImage={[
        'url(/discord-bg-small.svg)',
        null,
        null,
        null,
        'url(/discord-bg.svg)',
      ]}
      bgPositionX={['-20vw', null, '-30%', null, '-45%']}
      bgPositionY="bottom"
      bgSize={['contain', null, '70%']}
      borderRadius="40px 40px 0px 40px"
      h={[null, null, '380px']}
      justifyContent={[null, null, 'center']}
      minH="380px"
      pb={[10, null, 0]}
      pt={[10, null, 0]}
    >
      <VStack
        alignItems={['center', null, 'flex-end']}
        gap="50px"
        ml={[null, null, 'auto']}
        pr={[null, null, '100px']}
      >
        <VStack gap="16px" px={5} textAlign={['center', null, 'left']}>
          <Text as="h2" color="$title" m="0" typography="h4">
            {t('communityTitle')}
          </Text>
          <Text
            color="$text"
            typography="textL"
            wordBreak={locale === 'ja' ? 'auto-phrase' : undefined}
          >
            {t('communityDescription')}
          </Text>
        </VStack>
        <Flex flexDirection={['column', null, 'row']} gap="10px">
          <Link
            className={css({
              textDecoration: 'none',
              borderRadius: '100px',
            })}
            href="https://open.kakao.com/o/giONwVAh"
            target="_blank"
          >
            <Flex
              _active={{
                bg: '$kakaoButtonActive',
              }}
              _hover={{
                bg: '$kakaoButtonHover',
              }}
              alignItems="center"
              bg="$kakaoButton"
              borderRadius="100px"
              gap="20px"
              px="40px"
              py="16px"
            >
              <Flex alignItems="center" gap="10px">
                <Text color="#FFF" typography="buttonLbold">
                  {t('openKakaoTalk')}
                </Text>
                <Image boxSize="24px" src="/outlink.svg" />
              </Flex>
            </Flex>
          </Link>
          <Link
            className={css({
              textDecoration: 'none',
              borderRadius: '100px',
            })}
            href="https://discord.gg/8zjcGc7cWh"
            target="_blank"
          >
            <Flex
              _active={{
                bg: '$buttonBlueActive',
              }}
              _hover={{
                bg: '$buttonBlueHover',
              }}
              alignItems="center"
              bg="$buttonBlue"
              borderRadius="100px"
              p="16px 40px"
            >
              <Flex alignItems="center" gap="10px">
                <Text color="#FFF" typography="buttonLbold">
                  {t('joinDiscord')}
                </Text>
                <Image boxSize="24px" src="/outlink.svg" />
              </Flex>
            </Flex>
          </Link>
        </Flex>
      </VStack>
    </VStack>
  )
}
