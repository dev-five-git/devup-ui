'use client'

import { Box, Text } from '@devup-ui/react'
import { clsx } from 'clsx'
import {
  type ComponentProps,
  type ElementType,
  forwardRef,
  type MouseEvent,
  type ReactNode,
  useId,
  useState,
} from 'react'

import { IconChevronDown } from '../../utils/icons'
import { pageFont } from '../../utils/pageFont'

export interface MenuLink {
  label: ReactNode
  /** Where it goes, which also tells it from the others */
  href: string
}

/** A page of the menu */
export interface MenuPage extends MenuLink {
  /** 24px high and wide, in the color of the text */
  icon?: ReactNode
  /** How many there are of something on the page: `99+` from 100, and nothing for 0 */
  badge?: number
  items?: undefined
}

/** Pages under one name, which unfold under it */
export interface MenuBranch {
  label: ReactNode
  /** 24px high and wide, in the color of the text */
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
    /** Under the current page, and under the mouse */
    primaryBackground?: string
    primaryFocus?: string
    /** Under a badge */
    primary20?: string
    /** Under what is pressed */
    pressed?: string
    text?: string
    /** Titles and arrows */
    caption?: string
    /** Beside what is unfolded, `border` when left out */
    line?: string
    border?: string
    background?: string
  }
}

interface RowProps extends ComponentProps<'a'> {
  as: ElementType
  /** Whether it is the current page, or has it in it */
  chosen: boolean
  /** Whether it is under another one */
  sub?: boolean
}

/** What can be pressed in the menu */
function Row({ as, chosen, sub = false, ...props }: RowProps) {
  return (
    <Box
      _active={{
        bg: 'var(--menuPressed, var(--secondary, light-dark(color-mix(in srgb, var(--primary, #634AF8) 11%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 28%, transparent))))',
      }}
      _focusVisible={{
        outline: '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
      }}
      _media={{
        '(hover: hover)': {
          _hover: {
            bg: 'var(--primaryBackground, var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent))))',
          },
          _active: {
            bg: 'var(--menuPressed, var(--secondary, light-dark(color-mix(in srgb, var(--primary, #634AF8) 11%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 28%, transparent))))',
          },
        },
      }}
      alignItems="center"
      as={as}
      bg={
        chosen && as !== 'button'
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
      fontWeight="600"
      gap="10px"
      letterSpacing="-0.03em"
      lineHeight="1.2"
      minH={sub ? '37px' : '44px'}
      px={sub ? '12px' : '10px'}
      py={sub ? '10px' : '12px'}
      styleOrder={1}
      textAlign="left"
      textDecoration="none"
      w="100%"
      {...props}
    />
  )
}

/** The icon and the name of an item, which take the room an arrow or a badge leaves */
function Name({ icon, label }: Pick<MenuPage, 'icon' | 'label'>) {
  return (
    <Box
      alignItems="center"
      as="span"
      display="flex"
      flex="1"
      gap="6px"
      minW="0"
      styleOrder={1}
    >
      {icon && (
        <Box
          aria-hidden
          as="span"
          boxSize="24px"
          display="flex"
          flexShrink="0"
          styleOrder={1}
        >
          {icon}
        </Box>
      )}
      <Box as="span" minW="0" overflowWrap="anywhere" styleOrder={1}>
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
        <Name icon={icon} label={label} />
        <Box
          _motionReduce={{ transition: 'none' }}
          as="span"
          color={
            here ? 'inherit' : 'var(--caption, light-dark(#595963, #D4D4D9))'
          }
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
        {/* Cut above and below alone, for the ring around a focused link */}
        <Box minH="0" overflowX="visible" overflowY="clip" styleOrder={1}>
          <Box
            aria-labelledby={id}
            as="ul"
            borderLeft="1px solid var(--menuLine, var(--border, light-dark(#E6E6E9, #43434C)))"
            display="flex"
            flexDirection="column"
            gap="4px"
            id={`${id}-items`}
            listStyle="none"
            m="0"
            ml={icon ? '26px' : '16px'}
            mt="4px"
            p="0"
            pl="8px"
            py="4px"
            styleOrder={1}
          >
            {items.map((item) => (
              <li key={item.href}>
                <Row {...link(item.href)} className={classNames?.subItem} sub>
                  <Box
                    as="span"
                    minW="0"
                    overflowWrap="anywhere"
                    styleOrder={1}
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
  return (
    <Row {...link(href)} className={classNames?.item}>
      <Name icon={icon} label={label} />
      {!!badge && (
        <Box
          alignItems="center"
          as="span"
          bg="var(--primary20, light-dark(#634AF833, #766EFF66))"
          borderRadius="4px"
          boxSizing="border-box"
          className={classNames?.badge}
          color="var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))"
          display="flex"
          flexShrink="0"
          fontSize="12px"
          fontWeight="900"
          h="20px"
          justifyContent="center"
          minW="20px"
          px="4px"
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
      gap="4px"
      styleOrder={1}
    >
      {title && (
        <Text
          as="div"
          className={classNames?.title}
          color="var(--caption, light-dark(#595963, #D4D4D9))"
          fontSize="13px"
          fontWeight="700"
          id={id}
          letterSpacing="-0.03em"
          lineHeight="16px"
          overflowWrap="anywhere"
          px="6px"
          py="4px"
          styleOrder={1}
        >
          {title}
        </Text>
      )}
      <Box
        aria-labelledby={title ? id : undefined}
        as="ul"
        display="flex"
        flexDirection="column"
        gap="4px"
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
      boxSizing="border-box"
      display="flex"
      flexDirection="column"
      gap="10px"
      p="8px"
      styleOrder={1}
      styleVars={{
        primary: colors?.primary,
        primaryText: colors?.primaryText ?? colors?.primary,
        primaryBackground: colors?.primaryBackground,
        primaryFocus: colors?.primaryFocus,
        primary20: colors?.primary20,
        menuPressed: colors?.pressed,
        text: colors?.text,
        caption: colors?.caption,
        menuLine: colors?.line,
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
