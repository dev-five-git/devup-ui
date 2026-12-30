import { Box, Flex } from '@devup-ui/react'
import type { ReactNode } from 'react'

import { IconGlobe } from '../../utils/icons'
import { pageFont } from '../../utils/pageFont'
import { FooterPopup, PopupItem } from './FooterPopup'
import { elsewhere, type FooterLink, type LinkOf } from './links'
import { SOCIAL_NAMES, SocialIcon, type SocialType } from './SocialIcon'
import { TextLink } from './TextLink'

export interface FooterPolicy extends FooterLink {
  /** Whether it stands out, as the privacy policy has to in Korea */
  strong?: boolean
}

export interface FooterLanguage {
  value: string
  label: string
}

/** A place of the company elsewhere, with an icon that is known or one of its own */
export type FooterSocial =
  | { type: SocialType; href: string; label?: string; icon?: undefined }
  | { icon: ReactNode; href: string; label: string; type?: undefined }

export interface FooterBarProps {
  policies: FooterPolicy[]
  copyright?: ReactNode
  languages: FooterLanguage[]
  language?: string
  onLanguageChange?: (value: string) => void
  languageLabel: string
  social: FooterSocial[]
  familySites: FooterLink[]
  familySitesLabel: string
  link: LinkOf
  className?: string
}

/** What the company promises, and other places and languages of it */
export function FooterBar({
  policies,
  copyright,
  languages,
  language,
  onLanguageChange,
  languageLabel,
  social,
  familySites,
  familySitesLabel,
  link,
  className,
}: FooterBarProps) {
  const picks = languages.length > 0 || familySites.length > 0

  return (
    <Flex
      _container={{
        '(min-width: 1280px)': { alignItems: 'center', flexDirection: 'row' },
      }}
      className={className}
      flexDirection="column"
      gap="24px"
      justifyContent="space-between"
      styleOrder={1}
    >
      {(policies.length > 0 || copyright) && (
        <Flex flexDirection="column" gap="12px" minW="0" styleOrder={1}>
          {policies.length > 0 && (
            <Flex
              as="ul"
              flexWrap="wrap"
              fontSize="14px"
              gap="12px 16px"
              letterSpacing="-0.02em"
              lineHeight="20px"
              listStyle="none"
              m="0"
              p="0"
              selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
              styleOrder={1}
            >
              {policies.map(({ label, href, strong }) => (
                <Box
                  key={href}
                  as="li"
                  color={
                    strong
                      ? 'var(--footerTitle, #FFFFFF)'
                      : 'var(--footerLink, var(--footerBody, #D4D4D9))'
                  }
                  fontWeight={strong ? 600 : 400}
                  styleOrder={1}
                >
                  <TextLink {...link(href)}>{label}</TextLink>
                </Box>
              ))}
            </Flex>
          )}
          {copyright && (
            <Box
              color="var(--footerCaption, #D4D4D9)"
              fontSize="12px"
              fontWeight="400"
              letterSpacing="-0.01em"
              lineHeight="16px"
              selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
              styleOrder={1}
            >
              {copyright}
            </Box>
          )}
        </Flex>
      )}
      {(social.length > 0 || picks) && (
        <Flex
          _container={{
            '(min-width: 1280px)': {
              alignItems: 'center',
              flexDirection: 'row',
              flexShrink: 0,
              gap: '24px',
              ml: 'auto',
            },
          }}
          flexDirection="column"
          gap="16px"
          styleOrder={1}
        >
          {social.length > 0 && (
            <Flex
              // The icons start where the text over them does, not the room around them
              _container={{ '(min-width: 1280px)': { ml: '0' } }}
              as="ul"
              flexWrap="wrap"
              gap="4px"
              listStyle="none"
              m="0"
              ml="-6px"
              p="0"
              styleOrder={1}
            >
              {social.map(({ type, icon, href, label }) => (
                <li key={href}>
                  <Box
                    _focusVisible={{
                      outline: '2px solid var(--primaryFocus, #7B6CFE)',
                      outlineOffset: '-2px',
                    }}
                    _media={{ '(hover: hover)': { _hover: { opacity: 0.5 } } }}
                    {...elsewhere}
                    aria-label={label ?? (type && SOCIAL_NAMES[type])}
                    as="a"
                    borderRadius="8px"
                    boxSize="40px"
                    color="var(--footerBody, #D4D4D9)"
                    display="grid"
                    href={href}
                    placeItems="center"
                    styleOrder={1}
                  >
                    {type ? <SocialIcon type={type} /> : icon}
                  </Box>
                </li>
              ))}
            </Flex>
          )}
          {picks && (
            <Flex flexWrap="wrap" gap="8px" styleOrder={1}>
              {languages.length > 0 && (
                <FooterPopup
                  icon={<IconGlobe />}
                  label={languageLabel}
                  text={
                    languages.find(({ value }) => value === language)?.label
                  }
                  width={160}
                >
                  {languages.map(({ value, label }) => (
                    <li key={value} lang={value}>
                      <PopupItem
                        aria-current={value === language ? 'true' : undefined}
                        as="button"
                        chosen={value === language}
                        className={pageFont}
                        onClick={() => {
                          if (value !== language) onLanguageChange?.(value)
                        }}
                        type="button"
                      >
                        {label}
                      </PopupItem>
                    </li>
                  ))}
                </FooterPopup>
              )}
              {familySites.length > 0 && (
                <FooterPopup label={familySitesLabel} width={200}>
                  {familySites.map(({ label, href }) => (
                    <li key={href}>
                      <PopupItem {...elsewhere} as="a" href={href}>
                        {label}
                      </PopupItem>
                    </li>
                  ))}
                </FooterPopup>
              )}
            </Flex>
          )}
        </Flex>
      )}
    </Flex>
  )
}
