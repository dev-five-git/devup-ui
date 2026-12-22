import { Box } from '@devup-ui/react'
import {
  type ComponentProps,
  type ElementType,
  useId,
  useRef,
  useState,
} from 'react'

import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'
import { type Fit, fitLinks, MANY } from './fit'
import { Fold, FoldButton } from './Fold'
import type { FooterLink, LinkOf } from './links'

export interface FooterLinksProps {
  items: FooterLink[]
  title: string
  divider: 'none' | 'line' | 'dot'
  link: LinkOf
  className?: string
}

/** Links over the rest, in one row where they fit and folded where they do not */
export function FooterLinks({
  items,
  title,
  divider,
  link,
  className,
}: FooterLinksProps) {
  const id = useId()
  const listRef = useRef<HTMLUListElement>(null)
  const [fit, setFit] = useState<Fit>({ gap: 20, alike: true, fits: true })
  const { gap, alike, fits } = fit
  const [open, setOpen] = useState(false)
  const many = items.length >= MANY

  useBrowserLayoutEffect(() => {
    const list = listRef.current
    if (!list || typeof ResizeObserver === 'undefined') return
    const links = [...list.querySelectorAll('a')]
    const measure = () => {
      // Not there in a narrow footer
      if (!list.offsetWidth) return
      const next = fitLinks(
        list.clientWidth,
        links.map((element) => element.getBoundingClientRect().width),
      )
      setFit((last) =>
        last.gap === next.gap &&
        last.alike === next.alike &&
        last.fits === next.fits
          ? last
          : next,
      )
    }
    measure()
    const observer = new ResizeObserver(measure)
    for (const element of [list, ...links]) observer.observe(element)
    return () => observer.disconnect()
  }, [items])

  return (
    <Box
      aria-label={title}
      as="nav"
      borderBottom="1px solid var(--white10, #FFFFFF1A)"
      className={className}
      color="#FFFFFF"
      fontSize="15px"
      fontWeight="500"
      letterSpacing="-0.02em"
      lineHeight="1.3"
      styleOrder={1}
    >
      <Box
        _container={{ '(min-width: 1280px)': { display: 'block' } }}
        display="none"
        // Without room it is only there to be measured
        h={fits ? '49px' : '0'}
        overflow={fits ? 'visible' : 'hidden'}
        px="var(--footerSide)"
        styleOrder={1}
        visibility={fits ? 'visible' : 'hidden'}
      >
        <Box
          ref={listRef}
          as="ul"
          display="flex"
          gap="var(--footerGap)"
          h="100%"
          listStyle="none"
          m="0"
          p="0"
          styleOrder={1}
          styleVars={{ footerGap: `${gap}px` }}
        >
          {items.map(({ label, href }, index) => (
            <Box
              key={href}
              _after={{
                bg: 'var(--white10, #FFFFFF1A)',
                content:
                  divider === 'line' && index === items.length - 1
                    ? '""'
                    : 'none',
                h: '20px',
                pos: 'absolute',
                right: '0',
                w: '1px',
              }}
              _before={{
                bg: 'var(--white10, #FFFFFF1A)',
                borderRadius: divider === 'dot' ? '50%' : '0',
                content:
                  divider === 'line' || (divider === 'dot' && index > 0)
                    ? '""'
                    : 'none',
                h: divider === 'dot' ? '4px' : '20px',
                // In the middle of the room between two of them
                left:
                  index > 0
                    ? divider === 'dot'
                      ? 'calc(var(--footerGap) / -2 - 2px)'
                      : 'calc(var(--footerGap) / -2)'
                    : '0',
                pos: 'absolute',
                w: divider === 'dot' ? '4px' : '1px',
              }}
              alignItems="center"
              as="li"
              display="flex"
              flex={many ? (alike ? '1 1 0' : '1 0 auto') : '0 0 auto'}
              justifyContent="center"
              minW={many ? 'max-content' : '120px'}
              pos="relative"
              styleOrder={1}
            >
              <NavLink {...link(href)} row>
                {label}
              </NavLink>
            </Box>
          ))}
        </Box>
      </Box>
      <Box
        _container={{
          '(min-width: 1280px)': { display: fits ? 'none' : 'block' },
        }}
        display="block"
        py="8px"
        styleOrder={1}
      >
        <FoldButton
          aria-controls={id}
          onClick={() => setOpen(!open)}
          open={open}
        >
          {title}
        </FoldButton>
        <Fold id={id} open={open}>
          <Box
            alignItems="flex-start"
            as="ul"
            display="flex"
            flexDirection="column"
            gap="16px"
            listStyle="none"
            m="0"
            p="16px 10px 8px"
            styleOrder={1}
          >
            {items.map(({ label, href }) => (
              <li key={href}>
                <NavLink {...link(href)}>{label}</NavLink>
              </li>
            ))}
          </Box>
        </Fold>
      </Box>
    </Box>
  )
}

interface NavLinkProps extends ComponentProps<'a'> {
  as: ElementType
  /** Whether it is one of a row, where its name does not wrap */
  row?: boolean
}

function NavLink({ as, row = false, ...props }: NavLinkProps) {
  return (
    <Box
      _focusVisible={{
        outline: '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
        outlineOffset: '-2px',
      }}
      _media={{
        '(hover: hover)': {
          _hover: { textDecoration: 'underline 1px #FFFFFF' },
        },
      }}
      as={as}
      borderRadius="8px"
      color="inherit"
      display="block"
      overflowWrap="anywhere"
      px="16px"
      py="10px"
      styleOrder={1}
      textDecoration="none"
      textUnderlineOffset="4px"
      whiteSpace={row ? 'nowrap' : 'normal'}
      {...props}
    />
  )
}
