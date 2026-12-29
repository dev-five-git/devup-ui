import { Box, Flex, Image, Text, VStack } from '@devup-ui/react'
import { useTranslations } from 'next-intl'

interface ShowcaseCardProps {
  name: string
  image: string
}
export function ShowcaseCard({ name, image }: ShowcaseCardProps) {
  const t = useTranslations('Showcase')
  return (
    <VStack cursor="pointer" data-group gap="8px">
      <Box h="auto" overflow="hidden" w="100%">
        <Image
          _groupHover={{ transform: 'scale(1.1)' }}
          aspectRatio="1.77"
          h="100%"
          src={image}
          transition="transform 0.3s"
          w="100%"
        />
      </Box>
      <Flex alignItems="center" gap="12px">
        <Text
          color="$text"
          flex="1"
          overflow="hidden"
          textOverflow="ellipsis"
          typography="textL"
          whiteSpace="nowrap"
        >
          {name}
        </Text>
        <Flex alignItems="center" gap="4px">
          <Text color="$caption" typography="small">
            {t('visitSite')}
          </Text>
          <Box
            bg="$text"
            boxSize="16px"
            maskImage="url(/icons/link.svg)"
            maskPos="center"
            maskRepeat="no-repeat"
            maskSize="contain"
          />
        </Flex>
      </Flex>
    </VStack>
  )
}
