import { Box, Flex } from '@devup-ui/react'
import type { ReactNode } from 'react'

import { pageFont } from '../../utils/pageFont'
import { IconArrow } from '../Menu/IconArrow'
import { FooterPopup, type PopupButtonProps, PopupItem } from './FooterPopup'
import { IconGlobe } from './IconGlobe'
import { elsewhere, type FooterLink } from './links'
import { SOCIAL_NAMES, SocialIcon, type SocialType } from './SocialIcon'

export interface FooterLanguage {
  value: string
  label: string
}

/** A place of the company elsewhere, with an icon that is known or one of its own */
export type FooterSocial =
  | { type: SocialType; href: string; label?: string; icon?: undefined }
  | { icon: ReactNode; href: string; label: string; type?: undefined }

export interface FooterBarProps {
  languages: FooterLanguage[]
  language?: string
  onLanguageChange?: (value: string) => void
  languageLabel: string
  social: FooterSocial[]
  familySites: FooterLink[]
  familySitesLabel: string
  className?: string
}

/** Languages, other places of the company and its other sites, in one row */
export function FooterBar({
  languages,
  language,
  onLanguageChange,
  languageLabel,
  social,
  familySites,
  familySitesLabel,
  className,
}: FooterBarProps) {
  const sites = familySites.length > 0
  const all = sites && languages.length > 0 && social.length > 0

  return (
    <Flex
      _container={{
        '(min-width: 1280px)': {
          flexWrap: 'nowrap',
          px: 'var(--footerSide)',
        },
      }}
      alignItems="center"
      borderBottom="1px solid var(--white10, #FFFFFF1A)"
      className={className}
      flexWrap={all ? 'wrap' : 'nowrap'}
      gap="20px"
      justifyContent="space-between"
      px="16px"
      py="20px"
      styleOrder={1}
    >
      {(languages.length > 0 || social.length > 0) && (
        <Flex
          _container={{
            '(min-width: 1280px)': {
              flex: '1 1 0',
              gap: '40px',
              justifyContent: sites ? 'flex-start' : 'space-between',
            },
          }}
          alignItems="center"
          flex={all ? '1 0 100%' : '1 1 0'}
          gap="20px"
          justifyContent={sites ? 'space-between' : 'space-between'}
          minW="0"
          styleOrder={1}
        >
          {languages.length > 0 && (
            <FooterPopup
              background="light-dark(#FFFFFF, #000000)"
              button={LanguageButton}
              label={languageLabel}
              width={120}
            >
              {languages.map(({ value, label }) => (
                <Box
                  key={value}
                  as="li"
                  color={
                    value === language
                      ? 'var(--primary, light-dark(#674DC7, #8163E1))'
                      : 'var(--text, light-dark(#272727, #F6F6F6))'
                  }
                  lang={value}
                  styleOrder={1}
                  styleVars={{
                    footerItemHover:
                      'var(--negative10, light-dark(#0000001A, #FFFFFF1A))',
                  }}
                >
                  <PopupItem
                    aria-current={value === language ? 'true' : undefined}
                    as="button"
                    center
                    chosen={value === language}
                    className={pageFont}
                    onClick={() => {
                      if (value !== language) onLanguageChange?.(value)
                    }}
                    type="button"
                  >
                    {label}
                  </PopupItem>
                </Box>
              ))}
            </FooterPopup>
          )}
          {social.length > 0 && (
            <Flex
              as="ul"
              flexWrap="wrap"
              gap="8px"
              listStyle="none"
              m="0"
              p="0"
              styleOrder={1}
            >
              {social.map(({ type, icon, href, label }) => (
                <li key={href}>
                  <Box
                    _focusVisible={{
                      outline:
                        '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
                    }}
                    _media={{ '(hover: hover)': { _hover: { opacity: 0.5 } } }}
                    {...elsewhere}
                    aria-label={label ?? (type && SOCIAL_NAMES[type])}
                    as="a"
                    borderRadius="8px"
                    boxSize="32px"
                    color="#FFFFFF"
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
        </Flex>
      )}
      {sites && (
        <Flex
          _container={{
            '(min-width: 1280px)': { flex: '0 0 auto' },
          }}
          flex={all ? '1 0 100%' : '0 0 auto'}
          justifyContent="flex-end"
          ml="auto"
          styleOrder={1}
        >
          <FooterPopup
            background="var(--familysiteBg, #828389)"
            button={FamilyButton}
            label={familySitesLabel}
            width="field"
          >
            {familySites.map(({ label, href }) => (
              <Box
                key={href}
                as="li"
                color="var(--familysiteTxt, #272727)"
                styleOrder={1}
                styleVars={{ footerItemHover: 'var(--familyHover, #A0A1A5)' }}
              >
                <PopupItem {...elsewhere} as="a" href={href}>
                  {label}
                </PopupItem>
              </Box>
            ))}
          </FooterPopup>
        </Flex>
      )}
    </Flex>
  )
}

function LanguageButton({ label, open, ...props }: PopupButtonProps) {
  return (
    <Box
      _container={{ '(min-width: 1280px)': { gap: '8px', px: '8px' } }}
      _focusVisible={{
        outline: '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
      }}
      _media={{ '(hover: hover)': { _hover: { opacity: 0.5 } } }}
      alignItems="center"
      aria-label={label}
      as="button"
      bg="transparent"
      border="none"
      borderRadius="8px"
      className={pageFont}
      color="#FFFFFF"
      cursor="pointer"
      display="flex"
      fontSize="14px"
      fontWeight="500"
      gap="4px"
      h="32px"
      letterSpacing="-0.02em"
      lineHeight="1.3"
      px="0"
      py="0"
      styleOrder={1}
      type="button"
      {...props}
    >
      <Box
        _container={{ '(min-width: 1280px)': { boxSize: '24px' } }}
        as="span"
        boxSize="32px"
        display="block"
        styleOrder={1}
      >
        <IconGlobe />
      </Box>
      <Box
        _container={{ '(min-width: 1280px)': { display: 'block' } }}
        as="span"
        display="none"
        styleOrder={1}
        whiteSpace="nowrap"
      >
        {label}
      </Box>
      <Box
        _motionReduce={{ transition: 'none' }}
        as="span"
        display="flex"
        styleOrder={1}
        transform={open ? 'rotate(180deg)' : 'none'}
        transition={
          open ? 'transform 200ms ease-out' : 'transform 150ms ease-in'
        }
      >
        <IconArrow />
      </Box>
    </Box>
  )
}

function FamilyButton({ label, open, ...props }: PopupButtonProps) {
  return (
    <Box
      _container={{ '(min-width: 1280px)': { h: '30px', w: '180px' } }}
      _focusVisible={{
        outline: '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
        outlineOffset: '2px',
      }}
      alignItems="center"
      as="button"
      bg="var(--familysiteBg, #828389)"
      border="none"
      borderRadius="2px"
      className={pageFont}
      color="var(--familysiteTxt, #272727)"
      cursor="pointer"
      display="flex"
      fontSize="14px"
      fontWeight="500"
      gap="10px"
      h="34px"
      justifyContent="space-between"
      letterSpacing="-0.02em"
      lineHeight="1.3"
      px="10px"
      py="0"
      styleOrder={1}
      type="button"
      w="200px"
      {...props}
    >
      {label}
      <Box
        _motionReduce={{ transition: 'none' }}
        as="span"
        display="flex"
        flexShrink="0"
        styleOrder={1}
        transform={open ? 'rotate(180deg)' : 'none'}
        transition={
          open ? 'transform 200ms ease-out' : 'transform 150ms ease-in'
        }
      >
        <svg
          aria-hidden
          fill="currentColor"
          height="6"
          viewBox="0 0 8 6"
          width="8"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path d="M0 0H8L4 6Z" />
        </svg>
      </Box>
    </Box>
  )
}
