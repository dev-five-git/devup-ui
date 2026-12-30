import { Box } from '@devup-ui/react'
import { useId, useState } from 'react'

import { Fold, FoldButton } from './Fold'
import type { FooterLink, LinkOf } from './links'
import { TextLink } from './TextLink'

export interface FooterMenu {
  title: string
  items: FooterLink[]
}

interface FooterMenusProps {
  menus: FooterMenu[]
  label: string
  link: LinkOf
  menuClassName?: string
}

/** The pages of a site in columns, which fold where it is narrow */
export function FooterMenus({
  menus,
  label,
  link,
  menuClassName,
}: FooterMenusProps) {
  const id = useId()
  // Any number of them: one that folds would move what is pressed under it
  const [open, setOpen] = useState<number[]>([])

  return (
    <Box
      _container={{
        '(min-width: 1280px)': {
          borderTop: 'none',
          display: 'flex',
          flexShrink: 0,
          flexWrap: 'wrap',
          gap: '32px 24px',
          // The company goes to more lines first, as far as 240px
          maxW: 'calc(100% - 304px)',
          ml: 'auto',
        },
      }}
      aria-label={label}
      as="nav"
      borderTop="1px solid var(--white10, #2A2A32)"
      display="block"
      minW="0"
      styleOrder={1}
    >
      {menus.map(({ title, items }, index) => (
        <Box
          key={title}
          _container={{ '(min-width: 1280px)': { borderBottom: 'none' } }}
          borderBottom="1px solid var(--white10, #2A2A32)"
          className={menuClassName}
          color="var(--footerNavTitle, #FFFFFF)"
          minW="140px"
          styleOrder={1}
        >
          <Box
            _container={{ '(min-width: 1280px)': { display: 'none' } }}
            display="block"
            styleOrder={1}
          >
            <FoldButton
              aria-controls={`${id}${index}`}
              onClick={() =>
                setOpen(
                  open.includes(index)
                    ? open.filter((other) => other !== index)
                    : [...open, index],
                )
              }
              open={open.includes(index)}
            >
              {title}
            </FoldButton>
          </Box>
          <Box
            _container={{ '(min-width: 1280px)': { display: 'block' } }}
            display="none"
            fontSize="14px"
            fontWeight="600"
            letterSpacing="-0.02em"
            lineHeight="20px"
            mb="12px"
            selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
            styleOrder={1}
          >
            {title}
          </Box>
          <Fold id={`${id}${index}`} open={open.includes(index)} wide>
            <Box
              _container={{ '(min-width: 1280px)': { gap: '12px', pb: '0' } }}
              aria-label={title}
              as="ul"
              color="var(--footerBody, #D4D4D9)"
              display="flex"
              flexDirection="column"
              fontSize="14px"
              fontWeight="400"
              gap="0"
              letterSpacing="-0.02em"
              lineHeight="20px"
              listStyle="none"
              m="0"
              pb="8px"
              pt="0"
              px="0"
              selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
              styleOrder={1}
            >
              {items.map(({ label: name, href }) => (
                <li key={href}>
                  <TextLink {...link(href)} press="row">
                    {name}
                  </TextLink>
                </li>
              ))}
            </Box>
          </Fold>
        </Box>
      ))}
    </Box>
  )
}
