import { Box, Flex } from '@devup-ui/react'
import type { ReactNode } from 'react'

import { Company } from './Company'
import type { FooterLink, LinkOf } from './links'
import { TextLink } from './TextLink'

/** The most awards that show, of which the first are the oldest */
const MOST = 6
/** Awards in one column of a wide footer */
const COLUMN = 3

export interface FooterPolicy extends FooterLink {
  /** Whether it stands out, as the privacy policy has to in Korea */
  strong?: boolean
}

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
  hours: string
  tel: string
  email: string
}

export const Copyright = ({ children }: { children: ReactNode }) => (
  <Box
    color="var(--footerCaption, #CACACA)"
    fontSize="12px"
    fontWeight="300"
    letterSpacing="-0.02em"
    lineHeight="1.2"
    styleOrder={1}
  >
    {children}
  </Box>
)

interface FooterBodyProps {
  logo?: ReactNode
  highlight?: ReactNode
  company?: ReactNode
  policies: FooterPolicy[]
  copyright?: ReactNode
  contact?: FooterContact
  awards: FooterAward[]
  labels: FooterLabels
  link: LinkOf
  className?: string
}

/** Who the company is, how to reach it and what it was given, side by side where it is wide */
export function FooterBody({
  logo,
  highlight,
  company,
  policies,
  copyright,
  contact,
  awards,
  labels,
  link,
  className,
}: FooterBodyProps) {
  const row = !contact && awards.length <= COLUMN

  return (
    <Flex
      _container={{
        '(min-width: 1280px)': {
          flexDirection: 'row',
          gap: '30px',
          px: 'var(--footerSide)',
          py: '60px',
        },
      }}
      className={className}
      flexDirection="column"
      gap="40px"
      justifyContent="space-between"
      px="16px"
      py="40px"
      styleOrder={1}
    >
      <Flex
        _container={{ '(min-width: 1280px)': { flex: '1 1 0' } }}
        flex="none"
        flexDirection="column"
        gap="20px"
        minW="0"
        styleOrder={1}
      >
        {(logo || highlight) && (
          <Flex
            _container={{ '(min-width: 1280px)': { gap: '10px' } }}
            alignItems="flex-start"
            flexDirection="column"
            gap="6px"
            styleOrder={1}
          >
            {logo}
            {highlight && (
              <Box
                _container={{
                  '(min-width: 1280px)': {
                    fontSize: '14px',
                    fontWeight: 500,
                    letterSpacing: '-0.02em',
                  },
                }}
                color="var(--footerTitle, #F2F2F2)"
                fontSize="13px"
                fontWeight={600}
                letterSpacing="-0.01em"
                lineHeight="18px"
                styleOrder={1}
              >
                {highlight}
              </Box>
            )}
          </Flex>
        )}
        {(company || policies.length > 0) && (
          <Flex
            _container={{ '(min-width: 1280px)': { gap: '10px' } }}
            flexDirection="column"
            gap="20px"
            styleOrder={1}
          >
            {company && <Company>{company}</Company>}
            {policies.length > 0 && (
              <Flex
                as="ul"
                flexWrap="wrap"
                fontSize="13px"
                fontWeight="600"
                gap="0 16px"
                letterSpacing="-0.01em"
                lineHeight="18px"
                listStyle="none"
                // What takes a press over and under the text is in the room around it
                mx="0"
                my="-7px"
                p="0"
                styleOrder={1}
              >
                {policies.map(({ label, href, strong }) => (
                  <Box
                    key={href}
                    as="li"
                    color={
                      strong
                        ? 'var(--footerBody, #FFFFFF)'
                        : 'var(--familyHover, #A0A1A5)'
                    }
                    styleOrder={1}
                  >
                    <TextLink {...link(href)}>{label}</TextLink>
                  </Box>
                ))}
              </Flex>
            )}
          </Flex>
        )}
        {copyright && <Copyright>{copyright}</Copyright>}
      </Flex>
      {contact && <Contact {...contact} labels={labels} />}
      {awards.length > 0 && (
        <Box
          _container={{
            '(min-width: 1280px)': {
              flex: contact ? '1 1 0' : 'none',
              gap: '20px',
              gridAutoColumns: '200px',
              gridAutoFlow: 'column',
              gridTemplateColumns: 'none',
              gridTemplateRows: row ? 'none' : 'repeat(3, min-content)',
              justifyContent: 'end',
            },
          }}
          as="ul"
          display="grid"
          flex="none"
          gap="18px 20px"
          gridAutoColumns="auto"
          gridAutoFlow="row"
          // Two on a phone, and more where there is room
          gridTemplateColumns="repeat(auto-fill, minmax(min(200px, calc(50% - 10px)), 1fr))"
          gridTemplateRows="none"
          justifyContent="stretch"
          listStyle="none"
          m="0"
          p="0"
          styleOrder={1}
        >
          {Object.entries(awards.slice(-MOST)).map(([place, award]) => (
            <Award key={place} {...award} />
          ))}
        </Box>
      )}
    </Flex>
  )
}

const Award = ({ image, label }: FooterAward) => (
  <Flex
    _container={{ '(min-width: 1280px)': { gap: '10px' } }}
    alignItems="center"
    as="li"
    gap="6px"
    styleOrder={1}
  >
    <Box
      _container={{ '(min-width: 1280px)': { boxSize: '58px' } }}
      boxSize="40px"
      display="grid"
      flexShrink="0"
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
      color="var(--footerAward, #EAEAED)"
      fontSize="12px"
      fontWeight="300"
      letterSpacing="-0.02em"
      lineHeight="1.2"
      minW="0"
      selectors={{ '& strong': { fontWeight: 600 } }}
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
      _container={{ '(min-width: 1280px)': { gap: '16px' } }}
      color="var(--footerTitle, #F2F2F2)"
      flexDirection="column"
      flexShrink="0"
      fontSize="14px"
      fontWeight="500"
      gap="8px"
      letterSpacing="-0.02em"
      lineHeight="1.3"
      styleOrder={1}
    >
      {(title || hours || note) && (
        <Flex flexDirection="column" gap="2px" styleOrder={1}>
          {title && (
            <Box fontSize="15px" fontWeight="700" styleOrder={1}>
              {title}
            </Box>
          )}
          {hours && (
            <div>
              {labels.hours} :{' '}
              <Box as="span" fontSize="15px" fontWeight="700" styleOrder={1}>
                {hours}
              </Box>
            </div>
          )}
          {note && (
            <Box
              color="var(--footerCaption, #CACACA)"
              fontSize="13px"
              fontWeight="300"
              letterSpacing="-0.01em"
              lineHeight="18px"
              styleOrder={1}
            >
              {note}
            </Box>
          )}
        </Flex>
      )}
      {ways.length > 0 && (
        <Flex
          _container={{ '(min-width: 1280px)': { gap: '2px', my: '0' } }}
          flexDirection="column"
          gap="0"
          // What takes a press over and under the text is in the room around it
          my="-7px"
          styleOrder={1}
        >
          {ways.map(([name, value, href]) => (
            <div key={href}>
              {name} :{' '}
              <Box
                as="span"
                color="var(--footerLink, #B7B5C0)"
                fontSize="13px"
                fontWeight="600"
                letterSpacing="-0.01em"
                lineHeight="18px"
                styleOrder={1}
              >
                <TextLink href={href} press="touch">
                  {value}
                </TextLink>
              </Box>
            </div>
          ))}
        </Flex>
      )}
    </Flex>
  )
}
