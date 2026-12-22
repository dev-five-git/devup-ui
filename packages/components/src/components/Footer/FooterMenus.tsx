import { Box, Flex } from '@devup-ui/react'
import { type ReactNode, useId, useState } from 'react'

import { Company } from './Company'
import { Fold, FoldButton } from './Fold'
import { Copyright, type FooterPolicy } from './FooterBody'
import type { FooterLink, LinkOf } from './links'
import { TextLink } from './TextLink'

export interface FooterMenu {
  title: string
  items: FooterLink[]
}

interface FooterMenusProps {
  menus: FooterMenu[]
  label: string
  logo?: ReactNode
  company?: ReactNode
  policies: FooterPolicy[]
  copyright?: ReactNode
  link: LinkOf
  /** Whether a row is over them, which has a line at its end */
  under: boolean
  className?: string
  menuClassName?: string
}

/** The pages of a site in columns, which fold where it is narrow, over who the company is */
export function FooterMenus({
  menus,
  label,
  logo,
  company,
  policies,
  copyright,
  link,
  under,
  className,
  menuClassName,
}: FooterMenusProps) {
  const id = useId()
  // Any number of them: one that folds would move what is pressed under it
  const [open, setOpen] = useState<number[]>([])

  return (
    <Flex
      _container={{
        '(min-width: 1280px)': {
          gap: '80px',
          px: 'var(--footerSide)',
          pt: 'var(--footerBlock)',
          pb: 'var(--footerBlock)',
        },
      }}
      className={className}
      flexDirection="column"
      gap="50px"
      pb="30px"
      pt={under ? '0' : '30px'}
      px="0"
      styleOrder={1}
    >
      <Box aria-label={label} as="nav" styleOrder={1}>
        <Box
          _container={{
            '(min-width: 1280px)': { borderTop: 'none', display: 'grid' },
          }}
          borderTop={under ? 'none' : '1px solid var(--white10, #FFFFFF1A)'}
          display="block"
          gap="40px 20px"
          gridTemplateColumns="repeat(auto-fit, minmax(160px, 1fr))"
          styleOrder={1}
        >
          {menus.map(({ title, items }, index) => (
            <Box
              key={title}
              className={menuClassName}
              color="var(--footerNavTitle, #98989D)"
              fontWeight="700"
              minW="0"
              styleOrder={1}
            >
              <Box
                _container={{ '(min-width: 1280px)': { display: 'none' } }}
                borderBottom="1px solid var(--white10, #FFFFFF1A)"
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
                  style={{ paddingBlock: 16 }}
                >
                  {title}
                </FoldButton>
              </Box>
              <Box
                _container={{ '(min-width: 1280px)': { display: 'block' } }}
                display="none"
                fontSize="15px"
                letterSpacing="-0.02em"
                lineHeight="1.3"
                mb="20px"
                styleOrder={1}
              >
                {title}
              </Box>
              <Fold id={`${id}${index}`} open={open.includes(index)} wide>
                <Box
                  _container={{
                    '(min-width: 1280px)': {
                      borderBottom: 'none',
                      // What takes a press over and under the text is in the room around it
                      my: '-7px',
                      py: '0',
                    },
                  }}
                  aria-label={title}
                  as="ul"
                  borderBottom="1px solid var(--white10, #FFFFFF1A)"
                  color="var(--footerBody, #FFFFFF)"
                  display="flex"
                  flexDirection="column"
                  fontSize="14px"
                  fontWeight="500"
                  letterSpacing="-0.02em"
                  lineHeight="1.2"
                  listStyle="none"
                  mx="0"
                  my="0"
                  px="0"
                  py="10px"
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
      </Box>
      <Flex
        _container={{
          '(min-width: 1280px)': {
            alignItems: 'flex-end',
            flexDirection: 'row',
            px: '0',
          },
        }}
        alignItems="center"
        flexDirection="column"
        gap="40px"
        justifyContent="space-between"
        px="16px"
        styleOrder={1}
      >
        <Flex
          _container={{
            '(min-width: 1280px)': { alignItems: 'flex-start' },
            '(min-width: 1520px)': {
              alignItems: 'center',
              flexDirection: 'row',
            },
          }}
          alignItems="center"
          flexDirection="column"
          gap="16px"
          styleOrder={1}
        >
          {logo}
          {policies.length > 0 && (
            <Flex
              _container={{
                '(min-width: 1280px)': { justifyContent: 'flex-start' },
              }}
              as="ul"
              flexWrap="wrap"
              fontSize="14px"
              gap="0 14px"
              justifyContent="center"
              letterSpacing="-0.02em"
              lineHeight="1.2"
              listStyle="none"
              mx="0"
              my="-7px"
              p="0"
              styleOrder={1}
            >
              {policies.map(({ label: name, href, strong }) => (
                <Box
                  key={href}
                  as="li"
                  color={
                    strong
                      ? 'var(--footerBody, #FFFFFF)'
                      : 'var(--footerLink, #B7B5C0)'
                  }
                  fontWeight={strong ? 700 : 500}
                  styleOrder={1}
                >
                  <TextLink {...link(href)}>{name}</TextLink>
                </Box>
              ))}
            </Flex>
          )}
        </Flex>
        {(company || copyright) && (
          <Flex
            _container={{ '(min-width: 1280px)': { textAlign: 'right' } }}
            flexDirection="column"
            gap="10px"
            styleOrder={1}
            textAlign="center"
          >
            {company && <Company>{company}</Company>}
            {copyright && <Copyright>{copyright}</Copyright>}
          </Flex>
        )}
      </Flex>
    </Flex>
  )
}
