'use client'

import { Flex, VStack } from '@devup-ui/react'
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
        fontSize="14px"
        fontWeight="600"
        gap="8px"
        letterSpacing="-0.02em"
        lineHeight="20px"
      >
        <Flex alignItems="center" justifyContent="space-between">
          {t('primary')}
          <Flex gap="4px">
            <ExampleColorReset size="md" />
            <ExampleColorPicker width={200} />
          </Flex>
        </Flex>
        <Flex alignItems="center" justifyContent="space-between">
          {t('on')}
          <Flex w="200px">
            <ExampleOnColor />
          </Flex>
        </Flex>
      </VStack>
    </ComponentColors>
  )
}
