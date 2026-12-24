'use client'

import { Box, Flex } from '@devup-ui/react'
import {
  type ComponentProps,
  type ElementType,
  forwardRef,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react'

import { IconMenu } from '../../utils/icons'
import { prefersReducedMotion } from '../../utils/prefersReducedMotion'
import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'
import { ThemeButton } from '../ThemeButton'
import { HeaderBar } from './HeaderBar'
import { HeaderPanel } from './HeaderPanel'
import type { HeaderItem, HeaderPart } from './links'

export type { HeaderItem, HeaderLink } from './links'

export interface HeaderProps extends Omit<
  ComponentProps<'header'>,
  'children'
> {
  /** At the start, in the color of the text where it takes one */
  logo: ReactNode
  /** In place of `logo` while there is no background, for a logo that is a picture */
  overlayLogo?: ReactNode
  items: HeaderItem[]
  /** The `href` of the page the user is on */
  current?: string
  /** What draws a link, such as the one of a router */
  linkAs?: ElementType
  /**
   * Called with the `href` of a link that is pressed to go there, and not to open it in a new tab.
   * `event.preventDefault()` keeps the browser from going there by itself
   */
  onNavigate?: (href: string, event: MouseEvent<HTMLAnchorElement>) => void
  /** Whether there is a button for the light and the dark theme */
  themeButton?: boolean
  /** More at the end of the bar, before the theme button. It has room for buttons 40px tall */
  end?: ReactNode
  /** How much of the page its background covers, from 80 to 100 percent, which is all of it */
  opacity?: number
  /** Whether it lies over the top of the page, with white text and no background until the page scrolls */
  overlay?: boolean
  labels?: {
    /** Names the navigation */
    menu?: string
    open?: string
    close?: string
    /** What the theme button does in the light theme */
    dark?: string
    /** What the theme button does in the dark theme */
    light?: string
  }
  classNames?: {
    bar?: string
    item?: string
    subItem?: string
    panel?: string
  }
  colors?: {
    primary?: string
    /** `primary` where it is text or an icon, which is lighter in the dark theme. `primary` without it */
    primaryText?: string
    primaryFocus?: string
    /** Under the page the user is on, among those under an item */
    active?: string
    /** Under the mouse */
    primaryBackground?: string
    text?: string
    /** Behind the bar */
    background?: string
    /** Behind the panel, and the pages under an item */
    panelBackground?: string
    /** Under the bar, and around the pages under an item */
    border?: string
  }
}

/** Pixels between the logo and the items, and the least between them and what is at the end */
const GAP = 32
/** Milliseconds after which its background comes and goes with a motion, and not with the page */
const SETTLE = 100
/** Milliseconds that takes, with all colors on it */
const MOTION = 200

const widthOf = (element: Element | null) =>
  element?.getBoundingClientRect().width ?? 0

/** The top of a site, which stays there as the page scrolls: a logo, its pages and a button for the theme */
export const Header = forwardRef<HTMLElement, HeaderProps>(function Header(
  {
    logo,
    overlayLogo = logo,
    items,
    current,
    linkAs = 'a',
    onNavigate,
    themeButton = true,
    end,
    opacity = 100,
    overlay = false,
    labels,
    classNames,
    colors,
    ...props
  },
  ref,
) {
  const topRef = useRef<HTMLDivElement>(null)
  const rowRef = useRef<HTMLDivElement>(null)
  const logoRef = useRef<HTMLDivElement>(null)
  const toolsRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const [fits, setFits] = useState(true)
  const [scrolled, setScrolled] = useState(false)
  const [settled, setSettled] = useState(false)
  const [openKey, setOpenKey] = useState<string>()
  const barOpen = openKey !== undefined
  const [panelOpen, setPanelOpen] = useState(false)
  const clear = overlay && !scrolled && !barOpen
  const menuLabel = labels?.menu ?? 'Main'

  // Colors change at once but for then, such as those of another theme
  const [wasClear, setWasClear] = useState(clear)
  const [moving, setMoving] = useState(false)
  if (wasClear !== clear) {
    setWasClear(clear)
    setMoving(settled && !prefersReducedMotion())
  }
  useEffect(() => {
    if (!moving) return
    const timer = setTimeout(() => setMoving(false), MOTION)
    return () => clearTimeout(timer)
  }, [clear, moving])

  // What is at the top of the page tells whether it is there, whatever scrolls it
  useBrowserLayoutEffect(() => {
    const top = topRef.current
    if (!overlay || !top || typeof IntersectionObserver === 'undefined') return
    setScrolled(top.getBoundingClientRect().bottom < 0)
    const observer = new IntersectionObserver(([entry]) =>
      setScrolled(!entry?.isIntersecting),
    )
    observer.observe(top)
    return () => observer.disconnect()
  }, [overlay])
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), SETTLE)
    return () => clearTimeout(timer)
  }, [])

  // Items go to the panel where there is no room for all of them
  useBrowserLayoutEffect(() => {
    const row = rowRef.current
    const list = listRef.current
    if (!row || !list || typeof ResizeObserver === 'undefined') return
    const measure = () => {
      // Not there on a narrow screen
      if (!list.offsetWidth) return
      const { paddingLeft, paddingRight } = getComputedStyle(row)
      const taken =
        Number.parseFloat(paddingLeft) +
        Number.parseFloat(paddingRight) +
        [logoRef, listRef, toolsRef].reduce(
          (sum, { current }) => sum + widthOf(current),
          0,
        ) +
        2 * GAP
      const next = taken <= row.clientWidth
      setFits(next)
      // The bar is back
      if (next) setPanelOpen(false)
    }
    measure()
    const observer = new ResizeObserver(measure)
    for (const element of [row, list, logoRef.current, toolsRef.current]) {
      if (element) observer.observe(element)
    }
    return () => observer.disconnect()
  }, [items, themeButton])

  const part: HeaderPart = {
    current,
    itemClassName: classNames?.item,
    items,
    link: (href) => ({
      'aria-current': href === current ? 'page' : undefined,
      as: linkAs,
      href,
      onClick: (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
          return
        onNavigate?.(href, event)
        setOpenKey(undefined)
        setPanelOpen(false)
      },
    }),
    subItemClassName: classNames?.subItem,
  }
  const themeLabels = { dark: labels?.dark, light: labels?.light }

  return (
    <>
      {overlay && (
        <Box ref={topRef} aria-hidden h="1px" mb="-1px" styleOrder={1} />
      )}
      <Box
        ref={ref}
        as="header"
        backdropFilter={clear || opacity >= 100 ? 'none' : 'blur(10px)'}
        bg={
          clear
            ? 'transparent'
            : 'color-mix(in srgb, var(--headerBackground, light-dark(#FFFFFF, #1B1B21)) var(--headerOpacity), transparent)'
        }
        // Inside, where it takes no room from the bar
        boxShadow={
          clear
            ? 'inset 0 -1px 0 transparent'
            : 'inset 0 -1px 0 var(--border, light-dark(#E6E6E9, #43434C))'
        }
        // Not the text of what opens from it, which has a background of its own
        color="var(--headerColor)"
        data-clear={clear || undefined}
        mb={overlay ? ['-56px', null, null, null, '-64px'] : '0'}
        pos="sticky"
        styleOrder={1}
        styleVars={{
          primary: colors?.primary,
          onPrimary: colors?.primary && 'initial',
          primaryLine: colors?.primary && 'initial',
          primaryText: colors?.primaryText ?? colors?.primary,
          // Those of the theme belong to its own `primary`
          primaryBg: colors?.primary && 'initial',
          primaryFocus: colors?.primaryFocus ?? (colors?.primary && 'initial'),
          text: colors?.text,
          border: colors?.border,
          containerBackground: colors?.panelBackground,
          containerHover: colors?.primaryBackground,
          headerActive: colors?.active,
          headerBackground: colors?.background,
          headerColor: clear
            ? '#FFFFFF'
            : 'var(--text, light-dark(#1B1B21, #FAFAFB))',
          headerHover: clear ? '0.7' : undefined,
          headerHoverBg: clear
            ? 'transparent'
            : 'var(--containerHover, light-dark(#F4F4F6, #43434C))',
          headerMotion: moving ? `${MOTION}ms` : '0s',
          headerOpacity: `${Math.min(Math.max(opacity, 80), 100)}%`,
          headerPrimary: clear ? '#FFFFFF' : undefined,
          headerRing: clear ? '#FFFFFF66' : undefined,
        }}
        top="0"
        transition="backdrop-filter var(--headerMotion), background-color var(--headerMotion), box-shadow var(--headerMotion), color var(--headerMotion)"
        zIndex={10}
        {...props}
      >
        <Flex
          ref={rowRef}
          alignItems="center"
          className={classNames?.bar}
          gap="16px"
          h={['56px', null, null, null, '64px']}
          justifyContent="space-between"
          pl={[
            '16px',
            null,
            null,
            null,
            'clamp(40px, calc(40px + (100vw - 1520px) / 2.5), 200px)',
          ]}
          pr={[
            '8px',
            null,
            null,
            null,
            'clamp(40px, calc(40px + (100vw - 1520px) / 2.5), 200px)',
          ]}
          styleOrder={1}
        >
          <Flex alignItems="center" gap="32px" h="100%" styleOrder={1}>
            <Flex
              ref={logoRef}
              alignItems="center"
              flexShrink="0"
              styleOrder={1}
            >
              {clear ? overlayLogo : logo}
            </Flex>
            <HeaderBar
              {...part}
              fits={fits}
              label={menuLabel}
              listRef={listRef}
              openKey={openKey}
              setOpenKey={setOpenKey}
            />
          </Flex>
          <Flex
            alignItems="center"
            flexShrink="0"
            gap={['0', null, null, null, '4px']}
            styleOrder={1}
          >
            {(end || themeButton) && (
              <Flex
                ref={toolsRef}
                alignItems="center"
                flexShrink="0"
                gap="4px"
                styleOrder={1}
              >
                {end}
                {themeButton && (
                  <Flex
                    _media={{
                      '(hover: hover)': {
                        _hover: { opacity: 'var(--headerHover, 1)' },
                      },
                    }}
                    styleOrder={1}
                    styleVars={{
                      containerHover: 'var(--headerHoverBg)',
                      primary: clear ? '#FFFFFF' : undefined,
                    }}
                  >
                    <ThemeButton
                      colors={
                        clear
                          ? { primaryFocus: '#FFFFFF66', text: '#FFFFFF' }
                          : undefined
                      }
                      labels={themeLabels}
                      style={{
                        transition:
                          'background-color 0.15s, color var(--headerMotion)',
                      }}
                    />
                  </Flex>
                )}
              </Flex>
            )}
            <Box
              _focusVisible={{
                boxShadow:
                  'inset 0 0 0 1px var(--headerPrimary, var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE)))), 0 0 0 3px var(--headerRing, var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent))))',
                // Shadows are not drawn in forced colors, where this one is
                outline: '2px solid transparent',
              }}
              _media={{
                '(hover: hover)': {
                  _hover: {
                    bg: 'var(--headerHoverBg)',
                    opacity: 'var(--headerHover, 1)',
                  },
                },
              }}
              alignItems="center"
              aria-expanded={panelOpen}
              aria-haspopup="dialog"
              aria-label={labels?.open ?? 'Open the menu'}
              as="button"
              bg="transparent"
              border="none"
              borderRadius="8px"
              boxSize="40px"
              color="var(--headerPrimary, var(--text, light-dark(#43434C, #E6E6E9)))"
              cursor="pointer"
              display={fits ? ['flex', null, null, null, 'none'] : 'flex'}
              flexShrink="0"
              justifyContent="center"
              onClick={() => setPanelOpen(true)}
              p="0"
              styleOrder={1}
              type="button"
            >
              <IconMenu size={20} />
            </Box>
          </Flex>
        </Flex>
        <HeaderPanel
          {...part}
          className={classNames?.panel}
          closeLabel={labels?.close ?? 'Close the menu'}
          label={menuLabel}
          logo={logo}
          onClose={() => setPanelOpen(false)}
          open={panelOpen}
          themeButton={themeButton && <ThemeButton labels={themeLabels} />}
        />
      </Box>
    </>
  )
})
