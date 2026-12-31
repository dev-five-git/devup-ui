'use client'

import { Box, Text } from '@devup-ui/react'
import {
  type ComponentProps,
  type ElementType,
  forwardRef,
  type MouseEvent,
  type ReactNode,
  useId,
  useState,
} from 'react'

import { clsx } from '../../utils/clsx'
import { IconChevronDown } from '../../utils/icons'
import { pageFont } from '../../utils/pageFont'

export interface MenuLink {
  label: ReactNode
  /** Where it goes, which also tells it from the others */
  href: string
}

/** A page of the menu */
export interface MenuPage extends MenuLink {
  /** 16px high and wide, in `currentColor` */
  icon?: ReactNode
  /** How many there are of something on the page: `99+` from 100, and nothing for 0 */
  badge?: number
  items?: undefined
}

/** Pages under one name, which unfold under it */
export interface MenuBranch {
  label: ReactNode
  /** 16px high and wide, in `currentColor` */
  icon?: ReactNode
  items: MenuLink[]
  /** Whether it starts unfolded, as the one with the current page does */
  defaultOpen?: boolean
}

export type MenuItem = MenuPage | MenuBranch

export interface MenuGroup {
  title?: ReactNode
  items: MenuItem[]
}

interface MenuClassNames {
  group?: string
  title?: string
  item?: string
  badge?: string
  subItem?: string
}

export interface MenuProps extends Omit<ComponentProps<'nav'>, 'children'> {
  groups: MenuGroup[]
  /** The `href` of the page the user is on */
  current?: string
  /** What draws a link, such as the one of a router */
  linkAs?: ElementType
  /**
   * Called with the `href` of a link that is pressed to go there, and not to open it in a new tab.
   * `event.preventDefault()` keeps the browser from going there by itself
   */
  onNavigate?: (href: string, event: MouseEvent<HTMLAnchorElement>) => void
  classNames?: MenuClassNames
  colors?: {
    primary?: string
    /** `primary` where it is text or an icon, which is lighter in the dark theme. `primary` without it */
    primaryText?: string
    /** Under the current page */
    primaryBackground?: string
    primaryFocus?: string
    /** Under a badge */
    badge?: string
    /** @deprecated Has no effect: use `badge` */
    primary20?: string
    /** Under the mouse */
    hover?: string
    /** Under what is pressed */
    pressed?: string
    text?: string
    /** Titles */
    caption?: string
    /** Icons and arrows */
    icon?: string
    /** @deprecated Has no effect: there is no line beside what is unfolded */
    line?: string
    border?: string
    background?: string
  }
}

interface RowProps extends ComponentProps<'a'> {
  as: ElementType
  /** Whether it is the current page, or has it in it */
  chosen: boolean
}

/** What can be pressed in the menu */
function Row({ as, chosen, ...props }: RowProps) {
  // The name of the page the user is on stands out under its branch, and the branch itself only by its text
  const here = chosen && as !== 'button'
  return (
    <Box
      _active={{
        bg: 'var(--menuPressed, var(--containerPush, light-dark(#E6E6E9, #595963)))',
      }}
      _focusVisible={{
        boxShadow:
          'inset 0 0 0 1px var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))), 0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
        // Shadows are not drawn in forced colors, where this one is
        outline: '2px solid transparent',
        // Over the background of the one after it
        zIndex: 1,
      }}
      // A touch leaves hover behind
      _media={{
        '(hover: hover)': {
          selectors: {
            '&:hover:not(:active)': !here && {
              bg: 'var(--menuItemHover, var(--containerHover, light-dark(#F4F4F6, #43434C)))',
            },
          },
        },
      }}
      alignItems="center"
      as={as}
      bg={
        here
          ? 'var(--primaryBackground, var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent))))'
          : 'transparent'
      }
      border="none"
      borderRadius="8px"
      boxSizing="border-box"
      color={
        chosen
          ? 'var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))'
          : 'var(--text, light-dark(#1B1B21, #FAFAFB))'
      }
      cursor="pointer"
      display="flex"
      fontSize="14px"
      fontWeight={chosen ? 600 : 400}
      gap="12px"
      letterSpacing="-0.02em"
      lineHeight="20px"
      minH="40px"
      pos="relative"
      px="12px"
      py="10px"
      selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
      styleOrder={1}
      textAlign="left"
      textDecoration="none"
      w="100%"
      {...props}
    />
  )
}

/** The icon and the name of an item, which take the room an arrow or a badge leaves */
function Name({
  icon,
  label,
  chosen,
}: Pick<MenuPage, 'icon' | 'label'> & Pick<RowProps, 'chosen'>) {
  return (
    <Box
      alignItems="center"
      as="span"
      display="flex"
      flex="1"
      gap="12px"
      minW="0"
      styleOrder={1}
    >
      {icon && (
        <Box
          aria-hidden
          as="span"
          boxSize="16px"
          color={
            chosen
              ? 'light-dark(var(--primaryLine, var(--primary, #634AF8)), var(--primaryText, var(--primary, #9E95FF)))'
              : 'var(--inputIcon, light-dark(#75757F, #93939B))'
          }
          display="flex"
          flexShrink="0"
          // One that is drawn larger is made to fit
          selectors={{ '& > svg': { h: '100%', w: '100%' } }}
          styleOrder={1}
        >
          {icon}
        </Box>
      )}
      <Box
        as="span"
        minW="0"
        overflowWrap="anywhere"
        selectors={{ '&:lang(ja)': { wordBreak: 'normal' } }}
        styleOrder={1}
        wordBreak="keep-all"
      >
        {label}
      </Box>
    </Box>
  )
}

function keyOf(item: MenuItem | undefined) {
  return item?.items ? `items ${item.items[0]?.href}` : item?.href
}

interface PartProps extends Pick<MenuProps, 'current' | 'classNames'> {
  link: (
    href: string,
  ) => Pick<RowProps, 'as' | 'aria-current' | 'chosen' | 'href' | 'onClick'>
}

/** The name of some pages and an arrow, which fold and unfold them */
function Branch({
  label,
  icon,
  items,
  defaultOpen = false,
  current,
  classNames,
  link,
}: MenuBranch & PartProps) {
  const id = useId()
  const here = items.find(({ href }) => href === current)?.href
  const [open, setOpen] = useState(defaultOpen || !!here)
  // Unfolds for a page of its own the user goes to
  const [lastHere, setLastHere] = useState(here)
  if (here !== lastHere) {
    setLastHere(here)
    if (here) setOpen(true)
  }

  return (
    <>
      <Row
        aria-controls={`${id}-items`}
        aria-current={here ? 'true' : undefined}
        aria-expanded={open}
        as="button"
        chosen={!!here}
        className={clsx(pageFont, classNames?.item)}
        id={id}
        onClick={() => setOpen(!open)}
        type="button"
      >
        <Name chosen={!!here} icon={icon} label={label} />
        <Box
          _motionReduce={{ transition: 'none' }}
          as="span"
          color="var(--inputIcon, light-dark(#75757F, #93939B))"
          display="flex"
          flexShrink="0"
          styleOrder={1}
          transform={open ? 'rotate(180deg)' : 'none'}
          transition={
            open ? 'transform 200ms ease-out' : 'transform 150ms ease-in'
          }
        >
          <IconChevronDown />
        </Box>
      </Row>
      <Box
        _motionReduce={{ transition: 'none' }}
        display="grid"
        gridTemplateColumns="minmax(0, 1fr)"
        gridTemplateRows={open ? '1fr' : '0fr'}
        styleOrder={1}
        transition={
          open
            ? 'grid-template-rows 200ms ease-out, visibility 200ms'
            : 'grid-template-rows 150ms ease-in, visibility 150ms'
        }
        // Keeps what is folded from keys and screen readers
        visibility={open ? 'visible' : 'hidden'}
      >
        {/* Cut above and below alone, for the ring around a focused link. That of the last one has 3px under it */}
        <Box minH="0" overflowX="visible" overflowY="clip" styleOrder={1}>
          <Box
            aria-labelledby={id}
            as="ul"
            id={`${id}-items`}
            listStyle="none"
            m="0"
            p="0"
            // Under the name, which is after an icon
            pl={icon ? '32px' : '12px'}
            styleOrder={1}
          >
            {items.map((item) => (
              <li key={item.href}>
                <Row {...link(item.href)} className={classNames?.subItem}>
                  <Box
                    as="span"
                    minW="0"
                    overflowWrap="anywhere"
                    selectors={{ '&:lang(ja)': { wordBreak: 'normal' } }}
                    styleOrder={1}
                    wordBreak="keep-all"
                  >
                    {item.label}
                  </Box>
                </Row>
              </li>
            ))}
          </Box>
        </Box>
      </Box>
    </>
  )
}

function Page({
  label,
  icon,
  badge,
  href,
  classNames,
  link,
}: MenuPage & PartProps) {
  const row = link(href)
  return (
    <Row {...row} className={classNames?.item}>
      <Name chosen={row.chosen} icon={icon} label={label} />
      {!!badge && (
        <Box
          alignItems="center"
          as="span"
          bg="var(--menuBadge, var(--errorSolid, var(--error, #DB0F50)))"
          borderRadius="100px"
          boxSizing="border-box"
          className={classNames?.badge}
          color="#FFFFFF"
          display="flex"
          flexShrink="0"
          fontSize="12px"
          fontWeight="600"
          h="20px"
          justifyContent="center"
          letterSpacing="-0.01em"
          lineHeight="16px"
          minW="24px"
          px="8px"
          selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
          styleOrder={1}
        >
          {badge > 99 ? '99+' : badge}
        </Box>
      )}
    </Row>
  )
}

function Group({ title, items, ...part }: MenuGroup & PartProps) {
  const id = useId()
  const { classNames } = part

  return (
    <Box
      className={classNames?.group}
      display="flex"
      flexDirection="column"
      styleOrder={1}
    >
      {title && (
        <Text
          as="div"
          className={classNames?.title}
          color="var(--caption, light-dark(#595963, #D4D4D9))"
          fontSize="12px"
          fontWeight="600"
          id={id}
          letterSpacing="-0.01em"
          lineHeight="16px"
          overflowWrap="anywhere"
          px="12px"
          py="8px"
          selectors={{
            '&:lang(ja)': { letterSpacing: '0', wordBreak: 'normal' },
          }}
          styleOrder={1}
          wordBreak="keep-all"
        >
          {title}
        </Text>
      )}
      <Box
        aria-labelledby={title ? id : undefined}
        as="ul"
        display="flex"
        flexDirection="column"
        listStyle="none"
        m="0"
        p="0"
        styleOrder={1}
      >
        {items.map((item) =>
          item.items ? (
            <li key={`items ${item.items[0]?.href}`}>
              <Branch {...item} {...part} />
            </li>
          ) : (
            <li key={item.href}>
              <Page {...item} {...part} />
            </li>
          ),
        )}
      </Box>
    </Box>
  )
}

/** The pages of a site in groups, for the side of a screen. Those with pages under them unfold */
export const Menu = forwardRef<HTMLElement, MenuProps>(function Menu(
  { groups, current, linkAs = 'a', onNavigate, classNames, colors, ...props },
  ref,
) {
  const link: PartProps['link'] = (href) => ({
    'aria-current': href === current ? 'page' : undefined,
    as: linkAs,
    chosen: href === current,
    href,
    onClick: (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return
      onNavigate?.(href, event)
    },
  })

  return (
    <Box
      ref={ref}
      as="nav"
      bg="var(--containerBackground, light-dark(#FFFFFF, #1B1B21))"
      border="1px solid var(--border, light-dark(#E6E6E9, #43434C))"
      borderRadius="12px"
      boxSizing="border-box"
      display="flex"
      flexDirection="column"
      gap="16px"
      p="7px"
      styleOrder={1}
      styleVars={{
        primary: colors?.primary,
        onPrimary: colors?.primary && 'initial',
        primaryLine: colors?.primary && 'initial',
        primaryText: colors?.primaryText ?? colors?.primary,
        primaryBackground: colors?.primaryBackground,
        // Those of the theme belong to its own `primary`
        primaryBg: colors?.primary && 'initial',
        primaryFocus: colors?.primaryFocus ?? (colors?.primary && 'initial'),
        menuBadge: colors?.badge,
        menuItemHover: colors?.hover,
        menuPressed: colors?.pressed,
        text: colors?.text,
        caption: colors?.caption,
        inputIcon: colors?.icon,
        border: colors?.border,
        containerBackground: colors?.background,
      }}
      w="100%"
      {...props}
    >
      {groups.map((group) => (
        <Group
          key={keyOf(group.items[0])}
          {...group}
          classNames={classNames}
          current={current}
          link={link}
        />
      ))}
    </Box>
  )
})
