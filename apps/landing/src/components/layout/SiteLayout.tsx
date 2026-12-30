import { Box, css, globalCss, ThemeScript } from '@devup-ui/react'
import { resetCss } from '@devup-ui/reset-css'
import ReactLenis from 'lenis/react'
import { type Locale, NextIntlClientProvider } from 'next-intl'
import { getMessages, setRequestLocale } from 'next-intl/server'

import { AnchorScroll } from '@/components/AnchorScroll'
import { Footer } from '@/components/Footer'
import { Header } from '@/components/Header'
import { SearchModal } from '@/components/SearchModal'
import { TRANSLATED_LOCALES } from '@/i18n/locales'
import { getTranslatedPaths } from '@/i18n/translated-paths'
import { disableLinkAutoPrefetch } from '@/utils/disable-link-auto-prefetch'
import {
  LOCALE_CHOICE_STORAGE_KEY,
  redirectToPreferredLocale,
} from '@/utils/redirect-to-preferred-locale'
import {
  EXAMPLE_COLOR_STORAGE_KEY,
  EXAMPLE_COLOR_VARS,
  restoreExampleColor,
} from '@/utils/restore-example-color'

import { japanese, JAPANESE_FONT } from './japanese'

function escapeScriptClosingTag(script: string) {
  return script.replace(/<\/script/giu, '\\u003c/script')
}

const linkAutoPrefetchPolicy = escapeScriptClosingTag(
  `(${disableLinkAutoPrefetch.toString()})()`,
)

const translatedPathsByLocale = Object.fromEntries(
  TRANSLATED_LOCALES.map((locale) => [locale, getTranslatedPaths(locale)]),
)

const exampleColor = escapeScriptClosingTag(
  `(${restoreExampleColor.toString()})(${JSON.stringify(EXAMPLE_COLOR_STORAGE_KEY)},${JSON.stringify(EXAMPLE_COLOR_VARS)})`,
)

// English documents only: a translated document never redirects, so the two
// can never bounce a visitor between each other.
const preferredLocaleRedirect = escapeScriptClosingTag(
  `(${redirectToPreferredLocale.toString()})(${JSON.stringify(LOCALE_CHOICE_STORAGE_KEY)},${JSON.stringify(translatedPathsByLocale)})`,
)

// vinext's static export already maps every RSC navigation to the `.txt`
// payload it writes, so the static host needs no fetch transport. Only
// vinext's automatic link prefetching is held back; the CI-only Next build
// has no vinext runtime to configure.
const needsLinkAutoPrefetchPolicy =
  process.env.NODE_ENV === 'production' &&
  process.env.LANDING_BUILD_MODE !== 'next'

const googleTagManagerScript = escapeScriptClosingTag(`(function(w,d,s,l,i){
if(w.location.hostname!=='devup-ui.com')return;
w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});
var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';
j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;
f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','GTM-PSRKC4QZ')`)

export const metadata = {
  title: 'Devup UI',
  description: 'Zero Config, Zero FOUC, Zero Runtime, CSS in JS Preprocessor',
  alternates: { canonical: 'https://devup-ui.com' },
  metadataBase: new URL('https://devup-ui.com'),
  openGraph: {
    title: 'Devup UI',
    description: 'Zero Config, Zero FOUC, Zero Runtime, CSS in JS Preprocessor',
    images: ['https://devup-ui.com/og-image.png'],
    siteName: 'Devup UI',
    type: 'website',
    url: 'https://devup-ui.com',
  },
}

resetCss()

globalCss({
  pre: {
    borderRadius: '10px',
  },
  fontFaces: [
    {
      fontFamily: 'Pretendard',
      src: 'url(/fonts/Pretendard-ExtraBold.woff2) format("woff2")',
      fontWeight: 800,
      fontStyle: 'normal',
    },
    {
      fontFamily: 'Pretendard',
      src: 'url(/fonts/Pretendard-Bold.woff2) format("woff2")',
      fontWeight: 700,
      fontStyle: 'normal',
    },
    {
      fontFamily: 'Pretendard',
      src: 'url(/fonts/Pretendard-SemiBold.woff2) format("woff2")',
      fontWeight: 600,
      fontStyle: 'normal',
    },
    {
      fontFamily: 'Pretendard',
      src: 'url(/fonts/Pretendard-Medium.woff2) format("woff2")',
      fontWeight: 500,
      fontStyle: 'normal',
    },
    {
      fontFamily: 'Pretendard',
      src: 'url(/fonts/Pretendard-Regular.woff2) format("woff2")',
      fontWeight: 400,
      fontStyle: 'normal',
    },
    {
      fontFamily: 'Pretendard',
      src: 'url(/fonts/Pretendard-Light.woff2) format("woff2")',
      fontWeight: 300,
      fontStyle: 'normal',
    },
    {
      fontFamily: 'Pretendard',
      src: 'url(/fonts/Pretendard-Thin.woff2) format("woff2")',
      fontWeight: 100,
      fontStyle: 'normal',
    },
    // 日本語 and 한국어 in the menu of languages, where the font of the page lacks their letters
    {
      fontFamily: 'Pretendard',
      src: 'url(/fonts/pretendard-jp/woff2-dynamic-subset/PretendardJPVariable.subset.117.woff2) format("woff2")',
      fontWeight: 400,
      fontDisplay: 'swap',
      unicodeRange: 'U+65E5',
    },
    {
      fontFamily: 'Pretendard',
      src: 'url(/fonts/pretendard-jp/woff2-dynamic-subset/PretendardJPVariable.subset.116.woff2) format("woff2")',
      fontWeight: 400,
      fontDisplay: 'swap',
      unicodeRange: 'U+672C',
    },
    {
      fontFamily: 'Pretendard',
      src: 'url(/fonts/pretendard-jp/woff2-dynamic-subset/PretendardJPVariable.subset.112.woff2) format("woff2")',
      fontWeight: 400,
      fontDisplay: 'swap',
      unicodeRange: 'U+8A9E',
    },
    {
      fontFamily: 'Pretendard',
      src: 'url(/fonts/pretendard-jp/woff2-dynamic-subset/PretendardJPVariable.subset.117.woff2) format("woff2")',
      fontWeight: 600,
      fontDisplay: 'swap',
      unicodeRange: 'U+65E5',
    },
    {
      fontFamily: 'Pretendard',
      src: 'url(/fonts/pretendard-jp/woff2-dynamic-subset/PretendardJPVariable.subset.116.woff2) format("woff2")',
      fontWeight: 600,
      fontDisplay: 'swap',
      unicodeRange: 'U+672C',
    },
    {
      fontFamily: 'Pretendard',
      src: 'url(/fonts/pretendard-jp/woff2-dynamic-subset/PretendardJPVariable.subset.112.woff2) format("woff2")',
      fontWeight: 600,
      fontDisplay: 'swap',
      unicodeRange: 'U+8A9E',
    },
    {
      fontFamily: 'Pretendard JP Variable',
      src: 'url(/fonts/pretendard-ko/PretendardVariable.subset.89.woff2) format("woff2")',
      fontWeight: '45 920',
      fontDisplay: 'swap',
      unicodeRange: 'U+AD6D',
    },
    {
      fontFamily: 'Pretendard JP Variable',
      src: 'url(/fonts/pretendard-ko/PretendardVariable.subset.90.woff2) format("woff2")',
      fontWeight: '45 920',
      fontDisplay: 'swap',
      unicodeRange: 'U+C5B4, U+D55C',
    },
    {
      fontFamily: 'D2Coding',
      src: 'url(/fonts/D2Coding.woff) format("woff")',
      fontWeight: 400,
      fontDisplay: 'swap',
    },
  ],
  code: {
    fontFamily: 'D2Coding',
    fontSize: ['13px', '15px'],
    fontStyle: 'normal',
    fontWeight: 700,
    lineHeight: '1.5',
    letterSpacing: '-0.03em',
  },
})

export async function SiteLayout({
  children,
  locale = 'en',
}: Readonly<{
  children: React.ReactNode
  locale?: Locale
}>) {
  setRequestLocale(locale)
  const messages = await getMessages({ locale })
  return (
    <html
      className={locale === 'ja' ? japanese : undefined}
      lang={locale}
      suppressHydrationWarning
    >
      <head>
        {locale === 'en' && (
          <script data-preferred-locale-redirect="">
            {preferredLocaleRedirect}
          </script>
        )}
        {needsLinkAutoPrefetchPolicy && (
          <script data-vinext-link-prefetch-policy="">
            {linkAutoPrefetchPolicy}
          </script>
        )}
        <script>{googleTagManagerScript}</script>
        {/* Prioritize the hero and body. CSS loads the remaining faces on demand. */}
        {locale === 'ja' ? (
          <link href={JAPANESE_FONT} rel="stylesheet" />
        ) : (
          ['ExtraBold', 'Medium'].map((font) => (
            <link
              key={font}
              as="font"
              crossOrigin="anonymous"
              href={`/fonts/Pretendard-${font}.woff2`}
              rel="preload"
              type="font/woff2"
            />
          ))
        )}
        <ThemeScript auto />
        <script data-example-color="">{exampleColor}</script>
        <meta content="width=device-width, initial-scale=1.0" name="viewport" />
        <link href="/favicon.ico" rel="shortcut icon" />
      </head>
      <body
        className={css({
          bg: '$footerBg',
          color: '$text',
        })}
      >
        <noscript>
          <span data-javascript-disabled="" hidden />
        </noscript>
        <NextIntlClientProvider locale={locale} messages={messages}>
          <ReactLenis options={{ duration: 1.4, allowNestedScroll: true }} root>
            <AnchorScroll />
            <SearchModal locale={locale} />
            <Box bg="$background">
              <Header locale={locale} />
              {/* Korean breaks between words. Japanese has no spaces between them, and breaks between letters */}
              <Box
                as="main"
                wordBreak={locale === 'ja' ? 'normal' : 'keep-all'}
              >
                {children}
              </Box>
            </Box>
            <Footer locale={locale} />
          </ReactLenis>
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
