'use client'

import { Flex, Grid, Text } from '@devup-ui/react'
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
      {/* The names stay in one line, and what is beside them gets narrower on the smallest phones */}
      <Grid
        alignItems="center"
        color="light-dark(#1B1B21, #FAFAFB)"
        columnGap="4px"
        fontFamily="Pretendard"
        fontSize="14px"
        gridTemplateColumns="1fr minmax(0, 200px)"
        letterSpacing="-0.02em"
        lineHeight="20px"
        rowGap="8px"
        selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
      >
        <Flex alignItems="center" gap="4px" justifyContent="space-between">
          <Text fontWeight="600" pr="4px" whiteSpace="nowrap">
            {t('primary')}
          </Text>
          <ExampleColorReset size="md" />
        </Flex>
        <ExampleColorPicker width="100%" />
        <Text fontWeight="600" pr="4px" whiteSpace="nowrap">
          {t('on')}
        </Text>
        <Flex>
          <ExampleOnColor />
        </Flex>
      </Grid>
    </ComponentColors>
  )
}
