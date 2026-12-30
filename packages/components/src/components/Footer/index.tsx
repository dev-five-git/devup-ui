'use client'

import { Box, Flex } from '@devup-ui/react'
import {
  type ComponentProps,
  type ElementType,
  forwardRef,
  type MouseEvent,
  type ReactNode,
} from 'react'

import {
  FooterBar,
  type FooterLanguage,
  type FooterPolicy,
  type FooterSocial,
} from './FooterBar'
import { type FooterAward, FooterBody, type FooterContact } from './FooterBody'
import { FooterLinks } from './FooterLinks'
import { type FooterMenu, FooterMenus } from './FooterMenus'
import type { FooterLink, LinkOf } from './links'

export type { FooterLanguage, FooterPolicy, FooterSocial } from './FooterBar'
export type { FooterAward, FooterContact } from './FooterBody'
export type { FooterMenu } from './FooterMenus'
export type { FooterLink } from './links'

interface FooterCommonProps extends ComponentProps<'footer'> {
  logo?: ReactNode
  /**
   * The company: its name, number and address. Lines of a string stay lines, and break where a "|" is
   */
  children?: ReactNode
  policies?: FooterPolicy[]
  copyright?: ReactNode
  /** Links in a row over everything, which folds under `labels.links` where they do not fit */
  links?: FooterLink[]
  linksDivider?: 'none' | 'line' | 'dot'
  languages?: FooterLanguage[]
  /** The value of the language the site is in */
  language?: string
  /** Called with the value of another language that is chosen */
  onLanguageChange?: (value: string) => void
  /** Other places of the company, which open in a new tab */
  social?: FooterSocial[]
  /** Other sites of the company, which open in a new tab */
  familySites?: FooterLink[]
  /** What draws a link of the site, such as the one of a router */
  linkAs?: ElementType
  /**
   * Called with the `href` of a link of the site that is pressed to go there, and not to open it in
   * a new tab. `event.preventDefault()` keeps the browser from going there by itself
   */
  onNavigate?: (href: string, event: MouseEvent<HTMLAnchorElement>) => void
  labels?: {
    links?: string
    menus?: string
    language?: string
    familySites?: string
    /** Over the awards */
    awards?: string
    /** @deprecated Has no effect: the hours are there alone */
    hours?: string
    /** Before the number and the address, for screen readers */
    tel?: string
    email?: string
  }
  classNames?: {
    links?: string
    bar?: string
    body?: string
    menu?: string
  }
  colors?: {
    background?: string
    title?: string
    text?: string
    caption?: string
    link?: string
    menuTitle?: string
    award?: string
    line?: string
    /** Around the languages and the other sites, and between `links` */
    field?: string
    /** Behind the lists of languages and other sites, and an item under the mouse */
    familySite?: string
    familySiteHover?: string
    familySiteText?: string
    primaryFocus?: string
  }
}

export type FooterProps = FooterCommonProps &
  (
    | {
        menus?: undefined
        /** Under the logo, such as where to write to */
        highlight?: ReactNode
        contact?: FooterContact
        /** From the oldest to the newest, of which the last six show */
        awards?: FooterAward[]
      }
    | {
        /** The pages of the site in columns, in place of `highlight`, `contact` and `awards` */
        menus: FooterMenu[]
        highlight?: undefined
        contact?: undefined
        awards?: undefined
      }
  )

/** The end of a site: the company, how to reach it, and links. It is as dark in the light theme as in the dark one */
export const Footer = forwardRef<HTMLElement, FooterProps>(function Footer(
  {
    logo,
    highlight,
    children,
    policies = [],
    copyright,
    contact,
    awards = [],
    menus,
    links = [],
    linksDivider = 'none',
    languages = [],
    language,
    onLanguageChange,
    social = [],
    familySites = [],
    linkAs = 'a',
    onNavigate,
    labels,
    classNames,
    colors,
    ...props
  },
  ref,
) {
  const link: LinkOf = (href) => ({
    as: linkAs,
    href,
    onClick: (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return
      onNavigate?.(href, event)
    },
  })
  const hasBody =
    !!(logo || highlight || children || contact || menus) || awards.length > 0
  const hasBar =
    !!copyright ||
    [policies, languages, social, familySites].some(({ length }) => length > 0)

  return (
    <Box
      ref={ref}
      as="footer"
      bg="var(--footerBackground, #101015)"
      color="var(--footerTitle, #FFFFFF)"
      containerType="inline-size"
      overflowWrap="anywhere"
      selectors={{
        '&, & *': { boxSizing: 'border-box' },
        '&:lang(ja)': { wordBreak: 'normal' },
      }}
      styleOrder={1}
      styleVars={{
        footerBackground: colors?.background,
        footerTitle: colors?.title,
        footerBody: colors?.text,
        footerCaption: colors?.caption,
        footerLink: colors?.link,
        footerNavTitle: colors?.menuTitle,
        footerAward: colors?.award,
        white10: colors?.line,
        footerField: colors?.field,
        familysiteBg: colors?.familySite,
        familyHover: colors?.familySiteHover,
        familysiteTxt: colors?.familySiteText,
        primaryFocus: colors?.primaryFocus,
        // From where it is 1520px wide up to 1920px
        footerSide: 'clamp(40px, calc(40px + (100cqw - 1520px) / 2.5), 200px)',
      }}
      // Korean goes to the next line between words. Japanese has no spaces, and does between letters
      wordBreak="keep-all"
      {...props}
    >
      <Flex
        _container={{
          '(min-width: 1280px)': {
            gap: '48px',
            pb: '48px',
            pt: links.length > 0 ? '0' : '48px',
            px: 'var(--footerSide)',
          },
        }}
        flexDirection="column"
        gap="32px"
        pb="32px"
        pt={links.length > 0 ? '0' : '32px'}
        px="16px"
        styleOrder={1}
      >
        {links.length > 0 && (
          <FooterLinks
            className={classNames?.links}
            divider={linksDivider}
            items={links}
            link={link}
            title={labels?.links ?? 'Policies and information'}
          />
        )}
        {hasBody && (
          <FooterBody
            awards={awards}
            className={classNames?.body}
            company={children}
            contact={contact}
            highlight={highlight}
            labels={{
              awards: labels?.awards ?? 'Awards',
              email: labels?.email ?? 'E-mail',
              tel: labels?.tel ?? 'Tel',
            }}
            logo={logo}
            menus={
              menus && (
                <FooterMenus
                  label={labels?.menus ?? 'Site map'}
                  link={link}
                  menuClassName={classNames?.menu}
                  menus={menus}
                />
              )
            }
          />
        )}
        {hasBody && hasBar && (
          <Box
            _container={{ '(min-width: 1280px)': { display: 'block' } }}
            bg="var(--white10, #2A2A32)"
            // Menus that fold have a line at their end
            display={menus ? 'none' : 'block'}
            h="1px"
            styleOrder={1}
          />
        )}
        {hasBar && (
          <FooterBar
            className={classNames?.bar}
            copyright={copyright}
            familySites={familySites}
            familySitesLabel={labels?.familySites ?? 'Family sites'}
            language={language}
            languageLabel={labels?.language ?? 'Language'}
            languages={languages}
            link={link}
            onLanguageChange={onLanguageChange}
            policies={policies}
            social={social}
          />
        )}
      </Flex>
    </Box>
  )
})
