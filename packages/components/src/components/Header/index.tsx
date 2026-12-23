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
import { fitItems } from './fit'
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
  /** More at the end of the bar, before the theme button */
  end?: ReactNode
  /** How much of the page its background covers, from 80 to 100 percent; all of it while pages under an item show */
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
    /** Under the page the user is on in the panel, and under the mouse in the bar */
    active?: string
    /** Under the mouse in the panel */
    primaryBackground?: string
    text?: string
    /** Behind the bar, which shows the page through it, and the pages under an item */
    background?: string
    /** Behind the panel */
    panelBackground?: string
  }
}

/** Pixels between the logo and the items, and what is at the end and the theme button, and of that button */
const GAP = 20
const THEME = 24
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
    opacity = 80,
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
  const endRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const [fit, setFit] = useState({ side: 50, fits: true })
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

  // Items take less room as there are more of them, and go to the panel where even that is too much
  useBrowserLayoutEffect(() => {
    const row = rowRef.current
    const list = listRef.current
    if (!row || !list || typeof ResizeObserver === 'undefined') return
    const measure = () => {
      // Not there on a narrow screen
      if (!list.offsetWidth) return
      const names = [...list.children].map((item) => {
        const { paddingLeft } = getComputedStyle(item.firstElementChild!)
        return widthOf(item) - 2 * Number.parseFloat(paddingLeft)
      })
      const { paddingLeft, paddingRight } = getComputedStyle(row)
      const taken =
        Number.parseFloat(paddingLeft) +
        Number.parseFloat(paddingRight) +
        widthOf(logoRef.current) +
        GAP +
        widthOf(endRef.current) +
        (themeButton ? THEME : 0) +
        (endRef.current ? (themeButton ? 2 : 1) * GAP : 0)
      const next = fitItems(
        row.clientWidth - taken,
        names.reduce((sum, name) => sum + name, 0),
        names.length,
      )
      setFit((last) =>
        last.side === next.side && last.fits === next.fits ? last : next,
      )
      // The bar is back
      if (next.fits) setPanelOpen(false)
    }
    measure()
    const observer = new ResizeObserver(measure)
    for (const element of [row, list, logoRef.current, endRef.current]) {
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
        backdropFilter={clear ? 'none' : 'blur(10px)'}
        bg={
          clear
            ? 'transparent'
            : 'color-mix(in srgb, var(--headerBackground, light-dark(#FFFFFF, #1B1B21)) var(--headerOpacity), transparent)'
        }
        boxShadow={
          clear
            ? '0 2px 15px transparent'
            : '0 2px 15px light-dark(#0000001A, #FFFFFF1A)'
        }
        // Not the text of what opens from it, which has a background of its own
        color="var(--headerColor)"
        data-clear={clear || undefined}
        mb={overlay ? ['-60px', null, null, null, '-80px'] : '0'}
        pos="sticky"
        styleOrder={1}
        styleVars={{
          primary: colors?.primary,
          primaryText: colors?.primaryText ?? colors?.primary,
          primaryBackground: colors?.primaryBackground,
          primaryFocus: colors?.primaryFocus,
          text: colors?.text,
          containerBackground: colors?.panelBackground,
          headerActive: colors?.active,
          headerBackground: colors?.background,
          headerColor: clear
            ? '#FFFFFF'
            : 'var(--text, light-dark(#1B1B21, #FAFAFB))',
          headerHover: clear ? '0.7' : undefined,
          headerMotion: moving ? `${MOTION}ms` : '0s',
          // One with the pages under an item while they show
          headerOpacity: `${barOpen ? 100 : Math.min(Math.max(opacity, 80), 100)}%`,
          headerPrimary: clear ? '#FFFFFF' : undefined,
          headerSide: `${fit.side}px`,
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
          gap="20px"
          h={['60px', null, null, null, '80px']}
          justifyContent="space-between"
          px={[
            '10px',
            null,
            null,
            null,
            'clamp(40px, calc(40px + (100vw - 1520px) / 2.5), 200px)',
          ]}
          styleOrder={1}
        >
          <Flex ref={logoRef} alignItems="center" flexShrink="0" styleOrder={1}>
            {clear ? overlayLogo : logo}
          </Flex>
          <Flex alignItems="center" styleOrder={1}>
            <HeaderBar
              {...part}
              fits={fit.fits}
              label={menuLabel}
              listRef={listRef}
              openKey={openKey}
              setOpenKey={setOpenKey}
            />
            {end && (
              <Flex
                ref={endRef}
                alignItems="center"
                flexShrink="0"
                ml={fit.fits ? ['0', null, null, null, '20px'] : '0'}
                styleOrder={1}
              >
                {end}
              </Flex>
            )}
            {themeButton && (
              <Box
                display={fit.fits ? ['none', null, null, null, 'flex'] : 'none'}
                flexShrink="0"
                ml={end ? '20px' : '0'}
                styleOrder={1}
              >
                <ThemeButton
                  colors={
                    clear
                      ? { primaryFocus: '#FFFFFF', text: '#FFFFFF' }
                      : undefined
                  }
                  labels={themeLabels}
                  style={{ transition: 'color var(--headerMotion)' }}
                />
              </Box>
            )}
            <Box
              _focusVisible={{
                outline:
                  '2px solid var(--headerPrimary, var(--primaryFocus, light-dark(#9385D3, #927CE4)))',
              }}
              _media={{
                '(hover: hover)': {
                  _hover: { opacity: 'var(--headerHover, 1)' },
                },
              }}
              aria-expanded={panelOpen}
              aria-haspopup="dialog"
              aria-label={labels?.open ?? 'Open the menu'}
              as="button"
              bg="transparent"
              border="none"
              borderRadius="4px"
              boxSize="32px"
              color="inherit"
              cursor="pointer"
              display={fit.fits ? ['block', null, null, null, 'none'] : 'block'}
              flexShrink="0"
              ml={end ? '10px' : '0'}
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
          onClose={() => setPanelOpen(false)}
          open={panelOpen}
          start={themeButton && <ThemeButton labels={themeLabels} size="lg" />}
        />
      </Box>
    </>
  )
})
