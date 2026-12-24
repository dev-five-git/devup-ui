'use client'

import { Flex, Text, VStack } from '@devup-ui/react'
import { useTranslations } from 'next-intl'

import { ComponentColors } from './ComponentColors'
import { ExampleColorPicker } from './ExampleColorPicker'
import { ExampleColorReset } from './ExampleColorReset'
import { ExampleOnColor } from './ExampleOnColor'

/** The color of the examples, over them where there is no bar beside the page */
export function ExampleColorRows() {
  const t = useTranslations('ExampleColor')
  return (
    <ComponentColors>
      <VStack
        color="light-dark(#1B1B21, #FAFAFB)"
        fontFamily="Pretendard"
        fontSize="14px"
        gap="8px"
        letterSpacing="-0.02em"
        lineHeight="20px"
      >
        <Flex alignItems="center" justifyContent="space-between">
          <Text fontWeight="600">{t('primary')}</Text>
          <Flex gap="4px">
            <ExampleColorReset size="md" />
            <ExampleColorPicker width={200} />
          </Flex>
        </Flex>
        <Flex alignItems="center" justifyContent="space-between">
          <Text fontWeight="600">{t('on')}</Text>
          <Flex w="200px">
            <ExampleOnColor />
          </Flex>
        </Flex>
      </VStack>
    </ComponentColors>
  )
}
