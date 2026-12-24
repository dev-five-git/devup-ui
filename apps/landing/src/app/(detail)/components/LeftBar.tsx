'use client'

import { Box, VStack } from '@devup-ui/react'
import { useEffect, useRef } from 'react'

import { usePathname } from '@/i18n/navigation'

import { ExampleColorBar } from './ExampleColorBar'
import { LeftMenu } from './LeftMenu'

/** The components there are, which scroll by themselves over the color of their examples */
export function LeftBar() {
  const path = usePathname()
  const listRef = useRef<HTMLDivElement>(null)

  // The page that is open may be one the list is too long to show
  useEffect(() => {
    const list = listRef.current
    const link = list?.querySelector(`a[href$="${path}"]`)
    if (!list || !link) return
    const [area, item] = [list, link].map((of) => of.getBoundingClientRect())
    if (item!.top < area!.top || item!.bottom > area!.bottom) {
      list.scrollTop +=
        item!.top - area!.top - (area!.height - item!.height) / 2
    }
  }, [path])

  return (
    <VStack
      h="calc(100dvh - 70px)"
      pos="sticky"
      top="70px"
      w="220px"
      zIndex={1}
    >
      <Box
        ref={listRef}
        _media={{
          '(hover: hover) and (pointer: fine)': {
            selectors: {
              '&::-webkit-scrollbar': { w: '4px' },
              '&::-webkit-scrollbar-thumb': {
                bg: 'light-dark(#93939B, #75757F)',
                borderRadius: '2px',
                forcedColorAdjust: 'none',
              },
              '&::-webkit-scrollbar-track': { bg: 'transparent' },
            },
          },
        }}
        // Where a scrollbar has no parts to draw
        _supports={{
          'not selector(::-webkit-scrollbar)': {
            scrollbarColor: 'light-dark(#93939B, #75757F) transparent',
            scrollbarWidth: 'thin',
          },
        }}
        flex="1"
        minH="0"
        overflowY="auto"
        overscrollBehavior="contain"
        p="20px 16px"
      >
        <LeftMenu />
      </Box>
      {/* There are no examples in the overview */}
      {path !== '/components/overview' && <ExampleColorBar />}
    </VStack>
  )
}
