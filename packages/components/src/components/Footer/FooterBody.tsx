import { Box, Flex } from '@devup-ui/react'
import type { ReactNode } from 'react'

import { Company } from './Company'
import { TextLink } from './TextLink'

/** The most awards that show, of which the first are the oldest */
const MOST = 6
/** Awards in one column of a wide footer */
const COLUMN = 3

export interface FooterContact {
  /** Such as "Customer center" */
  title?: ReactNode
  hours?: string
  /** Such as the days it is closed */
  note?: ReactNode
  tel?: string
  email?: string
}

export interface FooterAward {
  /** The address of a picture, or an element that draws it */
  image: ReactNode
  /** What it is for, with `<strong>` around what stands out */
  label: ReactNode
}

export interface FooterLabels {
  awards: string
  tel: string
  email: string
}

interface FooterBodyProps {
  logo?: ReactNode
  highlight?: ReactNode
  company?: ReactNode
  contact?: FooterContact
  awards: FooterAward[]
  /** The pages of the site, in place of `contact` and `awards` */
  menus?: ReactNode
  labels: FooterLabels
  className?: string
}

/** Who the company is, and beside it how to reach it and what it was given, or the pages of the site */
export function FooterBody({
  logo,
  highlight,
  company,
  contact,
  awards,
  menus,
  labels,
  className,
}: FooterBodyProps) {
  return (
    <Flex
      _container={{
        '(min-width: 1280px)': { flexDirection: 'row', gap: '64px' },
      }}
      className={className}
      flexDirection="column"
      gap="32px"
      justifyContent="space-between"
      styleOrder={1}
    >
      {(logo || highlight || company) && (
        <Flex
          alignItems="flex-start"
          flexDirection="column"
          gap="12px"
          minW="0"
          styleOrder={1}
        >
          {logo}
          {highlight && (
            <Box
              color="var(--footerTitle, #FFFFFF)"
              fontSize="16px"
              fontWeight="600"
              letterSpacing="-0.02em"
              lineHeight="24px"
              selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
              styleOrder={1}
            >
              {highlight}
            </Box>
          )}
          {company && <Company>{company}</Company>}
        </Flex>
      )}
      {menus}
      {(contact || awards.length > 0) && (
        <Flex
          _container={{
            '(min-width: 1280px)': {
              flexDirection: 'row',
              flexShrink: 0,
              gap: '64px',
              ml: 'auto',
            },
          }}
          flexDirection="column"
          gap="32px"
          styleOrder={1}
        >
          {contact && <Contact {...contact} labels={labels} />}
          {awards.length > 0 && (
            <Flex flexDirection="column" gap="12px" styleOrder={1}>
              <Title>{labels.awards}</Title>
              <Box
                _container={{
                  '(min-width: 1280px)': {
                    gap: '16px 24px',
                    gridAutoColumns: '200px',
                    gridAutoFlow: 'column',
                    gridTemplateColumns: 'none',
                    gridTemplateRows:
                      !contact && awards.length <= COLUMN
                        ? 'none'
                        : 'repeat(3, min-content)',
                  },
                }}
                as="ul"
                display="grid"
                gap="16px 8px"
                gridAutoColumns="auto"
                gridAutoFlow="row"
                // Two on a phone, and more where there is room
                gridTemplateColumns="repeat(auto-fill, minmax(min(200px, calc(50% - 4px)), 1fr))"
                gridTemplateRows="none"
                listStyle="none"
                m="0"
                p="0"
                styleOrder={1}
              >
                {Object.entries(awards.slice(-MOST)).map(([place, award]) => (
                  <Award key={place} {...award} />
                ))}
              </Box>
            </Flex>
          )}
        </Flex>
      )}
    </Flex>
  )
}

const Title = ({ children }: { children: ReactNode }) => (
  <Box
    color="var(--footerTitle, #FFFFFF)"
    fontSize="14px"
    fontWeight="600"
    letterSpacing="-0.02em"
    lineHeight="20px"
    selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
    styleOrder={1}
  >
    {children}
  </Box>
)

const Award = ({ image, label }: FooterAward) => (
  <Flex
    _container={{ '(min-width: 1280px)': { gap: '12px' } }}
    alignItems="center"
    as="li"
    gap="8px"
    styleOrder={1}
  >
    <Box
      _container={{ '(min-width: 1280px)': { boxSize: '40px' } }}
      boxSize="32px"
      display="grid"
      flexShrink="0"
      // As large as it is, whatever is in it
      gridTemplateColumns="100%"
      gridTemplateRows="100%"
      placeItems="center"
      selectors={{
        '& > *': { maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' },
      }}
      styleOrder={1}
    >
      {/* What is beside it says what it is */}
      {typeof image === 'string' ? <img alt="" src={image} /> : image}
    </Box>
    <Box
      color="var(--footerAward, #D4D4D9)"
      fontSize="12px"
      fontWeight="400"
      letterSpacing="-0.01em"
      lineHeight="16px"
      minW="0"
      selectors={{
        '& strong': { color: 'var(--footerTitle, #FFFFFF)', fontWeight: 600 },
        '&:lang(ja)': { letterSpacing: '0' },
      }}
      styleOrder={1}
    >
      {label}
    </Box>
  </Flex>
)

function Contact({
  title,
  hours,
  note,
  tel,
  email,
  labels,
}: FooterContact & { labels: FooterLabels }) {
  const ways = [
    [labels.tel, tel, `tel:${tel?.replace(/[^+\d]/g, '')}`],
    [labels.email, email, `mailto:${email}`],
  ].filter(([, value]) => value)

  return (
    <Flex
      color="var(--footerBody, #D4D4D9)"
      flexDirection="column"
      flexShrink="0"
      fontSize="14px"
      fontWeight="400"
      gap="12px"
      letterSpacing="-0.02em"
      lineHeight="20px"
      selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
      styleOrder={1}
    >
      {title && <Title>{title}</Title>}
      <div>
        {hours && <div>{hours}</div>}
        {note && <div>{note}</div>}
        {ways.map(([name, value, href]) => (
          <Box
            key={href}
            color="var(--footerLink, var(--footerBody, #D4D4D9))"
            styleOrder={1}
          >
            {/* What it does is only told by its look */}
            <TextLink aria-label={`${name} ${value}`} href={href} press="line">
              {value}
            </TextLink>
          </Box>
        ))}
      </div>
    </Flex>
  )
}
