'use client'

import { Box, css, Flex, Text, VStack } from '@devup-ui/react'
import { useTranslations } from 'next-intl'
import { useId, useReducer } from 'react'

import { useExampleColor } from '@/hooks/use-example-color'

import { ComponentColors } from './ComponentColors'
import { ExampleColorPicker } from './ExampleColorPicker'
import { ExampleColorReset } from './ExampleColorReset'
import { ExampleOnColor } from './ExampleOnColor'

/** The color of the examples, at the end of the bar beside the page. That of text is folded, as few change it */
export function ExampleColorBar() {
  const t = useTranslations('ExampleColor')
  const { color } = useExampleColor()
  const id = useId()
  const [open, toggle] = useReducer((state) => !state, false)
  return (
    <ComponentColors>
      <VStack
        borderTop="1px solid light-dark(#E0E0E0, #333)"
        color="light-dark(#1B1B21, #FAFAFB)"
        fontFamily="Pretendard"
        fontSize="14px"
        gap="4px"
        letterSpacing="-0.02em"
        lineHeight="20px"
        // The line over it is a part of the 12px
        p="11px 16px 20px"
        selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
      >
        <Flex alignItems="center" h="32px" justifyContent="space-between">
          <Text fontWeight="600">{t('primary')}</Text>
          <ExampleColorReset size="sm" />
        </Flex>
        <ExampleColorPicker width="100%" />
        <Box pt="8px">
          <Box
            _focusVisible={{
              boxShadow:
                'inset 0 0 0 1px light-dark(#634AF8, #7B6CFE), 0 0 0 3px light-dark(#634AF833, #766EFF66)',
              outline: '2px solid transparent',
            }}
            _media={{
              '(hover: hover)': {
                _hover: { bg: 'light-dark(#F4F4F6, #43434C)' },
              },
            }}
            alignItems="center"
            aria-controls={id}
            aria-expanded={open}
            as="button"
            bg="transparent"
            border="none"
            borderRadius="8px"
            color="inherit"
            cursor="pointer"
            display="flex"
            fontFamily="inherit"
            fontSize="inherit"
            fontWeight="400"
            h="32px"
            justifyContent="space-between"
            letterSpacing="inherit"
            lineHeight="inherit"
            // What is in it starts where the rest does, and its background around it
            mx="-8px"
            onClick={toggle}
            px="8px"
            py="0"
            type="button"
            w="calc(100% + 16px)"
          >
            <Text fontWeight="600">{t('on')}</Text>
            <Flex
              alignItems="center"
              color="light-dark(#595963, #D4D4D9)"
              fontWeight="400"
              gap="4px"
            >
              {t(color.on)}
              <svg
                aria-hidden="true"
                className={css({
                  color: 'light-dark(#75757F, #93939B)',
                  transform: open ? 'rotate(180deg)' : 'none',
                })}
                fill="none"
                height="16"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2.25"
                viewBox="0 0 24 24"
                width="16"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </Flex>
          </Box>
          <Box
            _motionReduce={{ transition: 'none' }}
            display="grid"
            gridTemplateRows={open ? '1fr' : '0fr'}
            id={id}
            transition={
              open
                ? 'grid-template-rows 200ms ease-out, visibility 200ms'
                : 'grid-template-rows 150ms ease-in, visibility 150ms'
            }
            visibility={open ? 'visible' : 'hidden'}
          >
            <Box minH="0" overflow="hidden">
              <Box pt="4px">
                <ExampleOnColor />
              </Box>
            </Box>
          </Box>
        </Box>
      </VStack>
    </ComponentColors>
  )
}
