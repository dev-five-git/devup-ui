'use client'

import { Box, css } from '@devup-ui/react'
import { clsx } from 'clsx'
import {
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react'

import { slimScrollbar } from '../../utils/scrollbar'
import { Tooltip } from '../Tooltip'

/** Milliseconds a mouse rests on a text that is cut off before all of it is shown, and that it stays for */
const DELAY = 100

/** What there is of the table beyond what is shown of it */
interface Edges {
  /** Whether it is wider than its room */
  over: boolean
  /** Whether it is scrolled sideways, and whether there is more of it to scroll to */
  pushed: boolean
  more: boolean
  /** Whether rows are under the header */
  under: boolean
  /** Whether it scrolls in any way */
  scrolls: boolean
  /** Pixels its scrollbar takes at the end */
  bar: number
}

const NO_EDGES: Edges = {
  bar: 0,
  more: false,
  over: false,
  pushed: false,
  scrolls: false,
  under: false,
}

/** Positions stop a part of a pixel short of the end */
function edgesOf(element: HTMLElement): Edges {
  const { clientHeight, clientWidth, scrollLeft, scrollTop } = element
  const across = element.scrollWidth - clientWidth
  const over = across > 1
  return {
    bar: element.offsetWidth - clientWidth,
    more: across > scrollLeft + 1,
    over,
    pushed: scrollLeft > 1,
    scrolls: over || element.scrollHeight - clientHeight > 1,
    under: scrollTop > 1,
  }
}

const slimAcross = css({
  _media: {
    '(hover: hover) and (pointer: fine)': {
      selectors: { '&::-webkit-scrollbar': { h: '4px' } },
    },
  },
})

interface Tip {
  text: string
  left: number
  top: number
  width: number
  height: number
}

const isCut = (element: HTMLElement) =>
  element.scrollWidth > element.clientWidth

interface TableFrameProps {
  children: ReactNode
  /** Pixels of what stays as it is scrolled sideways */
  frozen: number
  height?: number | string
}

/** The line around the table, which scrolls in it, and the whole of a text that is cut off in it */
export function TableFrame({ children, frozen, height }: TableFrameProps) {
  const frameRef = useRef<HTMLDivElement>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined)
  const cutRef = useRef<HTMLElement>(undefined)
  const [edges, setEdges] = useState(NO_EDGES)
  const [tip, setTip] = useState<Tip>()
  const [tipOpen, setTipOpen] = useState(false)
  const { bar, more, over, pushed, scrolls, under } = edges

  const hide = () => {
    clearTimeout(timerRef.current)
    cutRef.current = undefined
    setTipOpen(false)
  }

  useEffect(() => {
    const scroller = scrollerRef.current!
    const update = () => {
      const next = edgesOf(scroller)
      setEdges((now) =>
        Object.entries(next).every(
          ([name, value]) => now[name as keyof Edges] === value,
        )
          ? now
          : next,
      )
    }
    const handleScroll = () => {
      update()
      hide()
    }
    update()
    scroller.addEventListener('scroll', handleScroll, { passive: true })
    // The table changes size with its rows, and its room with the page
    const observer =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(update)
    for (const element of [scroller, ...scroller.children])
      observer?.observe(element)
    return () => {
      scroller.removeEventListener('scroll', handleScroll)
      observer?.disconnect()
      clearTimeout(timerRef.current)
    }
  }, [])

  const show = (cut: HTMLElement) => {
    const frame = frameRef.current!.getBoundingClientRect()
    const { height, left, top, width } = cut.getBoundingClientRect()
    setTip({
      height,
      left: left - frame.left,
      text: cut.textContent,
      top: top - frame.top,
      width,
    })
    setTipOpen(true)
  }

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return
    const { clientX: x, clientY: y } = event
    // The link of a row is over the texts in it
    const row = (event.target as Element).closest('tr')
    const cut = [
      ...(row?.querySelectorAll<HTMLElement>('[data-table-text]') ?? []),
    ].find((text) => {
      const { bottom, left, right, top } = text.getBoundingClientRect()
      return x >= left && x <= right && y >= top && y <= bottom && isCut(text)
    })
    if (cut === cutRef.current) return
    clearTimeout(timerRef.current)
    cutRef.current = cut
    timerRef.current = setTimeout(cut ? () => show(cut) : hide, DELAY)
  }

  const handleFocus = (event: FocusEvent<HTMLDivElement>) => {
    const { target } = event
    if (!target.matches('[data-table-link]:focus-visible') || !isCut(target))
      return
    clearTimeout(timerRef.current)
    cutRef.current = target
    show(target)
  }

  return (
    <Box pos="relative" styleOrder={1}>
      <Box
        ref={frameRef}
        _after={{
          // Over the rows, which are as wide and as tall as they are without it
          border: '1px solid var(--border, light-dark(#E6E6E9, #43434C))',
          borderRadius: 'inherit',
          content: '""',
          inset: 0,
          pointerEvents: 'none',
          pos: 'absolute',
          zIndex: 5,
        }}
        bg="var(--tableBackground, var(--containerBackground, light-dark(#FFFFFF, #1B1B21)))"
        borderRadius="12px"
        data-table-over={over || undefined}
        data-table-pushed={pushed || undefined}
        data-table-under={under || undefined}
        overflow="hidden"
        pos="relative"
        selectors={{
          '&:has(> [data-table-scroller]:focus-visible)': {
            boxShadow:
              '0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
          },
          '&:has(> [data-table-scroller]:focus-visible)::after': {
            borderColor:
              'var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE)))',
          },
        }}
        styleOrder={1}
      >
        <Box
          ref={scrollerRef}
          className={clsx(slimScrollbar, slimAcross)}
          data-table-scroller
          maxH={typeof height === 'number' ? `${height}px` : height}
          onBlur={hide}
          onFocus={handleFocus}
          onPointerLeave={() => {
            clearTimeout(timerRef.current)
            cutRef.current = undefined
            timerRef.current = setTimeout(hide, DELAY)
          }}
          onPointerMove={handlePointerMove}
          outline="none"
          overflowX="auto"
          overflowY={height === undefined ? 'hidden' : 'auto'}
          overscrollBehaviorX="contain"
          // What gets focus is not under what stays
          scrollPaddingLeft={`${frozen}px`}
          scrollPaddingTop={height === undefined ? undefined : '40px'}
          styleOrder={1}
          // Keys scroll it
          tabIndex={scrolls ? 0 : undefined}
        >
          {children}
        </Box>
        <Box
          aria-hidden="true"
          bg="linear-gradient(to right, transparent, var(--tableBackground, var(--containerBackground, light-dark(#FFFFFF, #1B1B21))))"
          bottom="0"
          hidden={!more}
          pointerEvents="none"
          pos="absolute"
          right={`${bar}px`}
          styleOrder={1}
          top="0"
          w="48px"
          zIndex={4}
        />
      </Box>
      {tip && (
        <Box
          data-table-tip={tipOpen || undefined}
          h={`${tip.height}px`}
          left={`${tip.left}px`}
          onPointerEnter={() => clearTimeout(timerRef.current)}
          onPointerLeave={hide}
          // Its text is pressed through it
          pointerEvents="none"
          pos="absolute"
          styleOrder={1}
          top={`${tip.top}px`}
          w={`${tip.width}px`}
          zIndex={7}
        >
          <Tooltip
            content={tip.text}
            onOpenChange={setTipOpen}
            open={tipOpen}
            style={{ pointerEvents: tipOpen ? 'auto' : undefined }}
          >
            <Box
              aria-hidden="true"
              as="span"
              display="block"
              h={`${tip.height}px`}
              styleOrder={1}
              w={`${tip.width}px`}
            />
          </Tooltip>
        </Box>
      )}
    </Box>
  )
}
