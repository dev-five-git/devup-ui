import { Box } from '@devup-ui/react'
import { useId, useRef, useState } from 'react'

import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'
import { Fold, FoldButton } from './Fold'
import type { FooterLink, LinkOf } from './links'
import { TextLink } from './TextLink'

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
  const rowRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const [fits, setFits] = useState(true)
  const [open, setOpen] = useState(false)

  useBrowserLayoutEffect(() => {
    const row = rowRef.current
    const list = listRef.current
    if (!row || !list || typeof ResizeObserver === 'undefined') return
    const measure = () => {
      // Not there in a narrow footer
      if (!list.offsetWidth) return
      setFits(list.getBoundingClientRect().width <= row.clientWidth)
    }
    measure()
    const observer = new ResizeObserver(measure)
    for (const element of [row, list]) observer.observe(element)
    return () => observer.disconnect()
  }, [items])

  return (
    <Box
      aria-label={title}
      as="nav"
      borderBottom="1px solid var(--white10, #2A2A32)"
      className={className}
      color="var(--footerBody, #D4D4D9)"
      fontSize="14px"
      fontWeight="400"
      letterSpacing="-0.02em"
      lineHeight="20px"
      selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
      styleOrder={1}
    >
      <Box
        ref={rowRef}
        _container={{ '(min-width: 1280px)': { display: 'block' } }}
        display="none"
        // Without room it is only there to be measured
        h={fits ? '56px' : '0'}
        overflow={fits ? 'visible' : 'hidden'}
        styleOrder={1}
        visibility={fits ? 'visible' : 'hidden'}
      >
        <Box
          ref={listRef}
          alignItems="center"
          as="ul"
          display="flex"
          gap={divider === 'none' ? '24px' : '12px'}
          h="100%"
          listStyle="none"
          m="0"
          p="0"
          styleOrder={1}
          w="max-content"
        >
          {items.map(({ label, href }, index) => (
            <Box
              key={href}
              _before={{
                bg: 'var(--footerField, #43434C)',
                borderRadius: divider === 'dot' ? '50%' : '0',
                content: divider !== 'none' && index > 0 ? '""' : 'none',
                h: divider === 'dot' ? '4px' : '12px',
                w: divider === 'dot' ? '4px' : '1px',
              }}
              alignItems="center"
              as="li"
              display="flex"
              flexShrink="0"
              gap="12px"
              styleOrder={1}
              whiteSpace="nowrap"
            >
              <TextLink {...link(href)}>{label}</TextLink>
            </Box>
          ))}
        </Box>
      </Box>
      <Box
        _container={{
          '(min-width: 1280px)': { display: fits ? 'none' : 'block' },
        }}
        color="var(--footerTitle, #FFFFFF)"
        display="block"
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
            as="ul"
            color="var(--footerBody, #D4D4D9)"
            listStyle="none"
            m="0"
            p="0 0 8px"
            styleOrder={1}
          >
            {items.map(({ label, href }) => (
              <li key={href}>
                <Box
                  {...link(href)}
                  _focusVisible={{
                    outline: '2px solid var(--primaryFocus, #7B6CFE)',
                    outlineOffset: '-2px',
                  }}
                  _media={{
                    '(hover: hover)': {
                      _hover: { textDecoration: 'underline 1px currentColor' },
                    },
                  }}
                  borderRadius="4px"
                  color="inherit"
                  display="block"
                  py="10px"
                  styleOrder={1}
                  textDecoration="none"
                  textUnderlineOffset="4px"
                >
                  {label}
                </Box>
              </li>
            ))}
          </Box>
        </Fold>
      </Box>
    </Box>
  )
}
