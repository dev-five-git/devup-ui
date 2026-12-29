'use client'
import { Box, Center, css, Flex, Text, VStack } from '@devup-ui/react'
import { useLocale, useTranslations } from 'next-intl'
import { Fragment, useEffect, useState } from 'react'

import { DEFAULT_LOCALE } from '@/i18n/locales'
import { Link } from '@/i18n/navigation'
import { getKind, type SearchPage, searchPages } from '@/utils/search-pages'
import { useQueryParam } from '@/utils/use-query-param'

function getHighlightedParts(text: string, query: string) {
  const parts: { highlighted: boolean; start: number; text: string }[] = []
  const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')
  const matches = text.matchAll(new RegExp(escapedQuery, 'giu'))
  let start = 0

  for (const match of matches) {
    const matchStart = match.index
    if (matchStart > start) {
      parts.push({
        highlighted: false,
        start,
        text: text.slice(start, matchStart),
      })
    }

    const matchEnd = matchStart + match[0].length
    parts.push({
      highlighted: true,
      start: matchStart,
      text: text.slice(matchStart, matchEnd),
    })
    start = matchEnd
  }

  if (start < text.length || parts.length === 0) {
    parts.push({ highlighted: false, start, text: text.slice(start) })
  }

  return parts
}

export function SearchContent() {
  const query = useQueryParam('query')
  const locale = useLocale()
  const t = useTranslations('Search')
  const [data, setData] = useState<SearchPage[]>()
  useEffect(() => {
    if (!query) return

    const controller = new AbortController()

    void fetch(
      locale === DEFAULT_LOCALE ? '/search.json' : `/search.${locale}.json`,
      {
        signal: controller.signal,
      },
    )
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Search index request failed with ${response.status}`)
        }
        return response.json() as Promise<SearchPage[]>
      })
      .then((pages) => {
        setData(searchPages(pages, query))
      })
      .catch(() => {
        if (!controller.signal.aborted) setData([])
      })

    return () => controller.abort()
  }, [query, locale])
  if (!query) return
  const inner = data ? (
    <>
      {data.length ? (
        data.map((item, idx) => (
          <Fragment key={item.url}>
            <Link
              className={css({
                textDecoration: 'none',
                color: '$text',
                outline: 'none',
                // Inside of the row, as the list cuts off what is around it
                selectors: {
                  '&:focus-visible > div': {
                    outline: '2px solid $primary',
                    outlineOffset: '-2px',
                  },
                },
              })}
              href={item.url}
            >
              <VStack
                _hover={{
                  bg: '$menuHover',
                }}
                borderRadius="6px"
                gap="4px"
                justifyContent="center"
                p="10px"
              >
                <Flex alignItems="baseline" gap="8px">
                  <Text flex="1" typography="textSbold">
                    {item.title}
                  </Text>
                  <Text typography="caption" whiteSpace="nowrap">
                    {t(`kinds.${getKind(item)}`)}
                  </Text>
                </Flex>
                <Text typography="caption">
                  {getHighlightedParts(item.description, query.trim()).map(
                    (part) =>
                      part.highlighted ? (
                        <Text
                          key={part.start}
                          color="$search"
                          fontWeight="bold"
                        >
                          {part.text}
                        </Text>
                      ) : (
                        <Text key={part.start} as="span">
                          {part.text}
                        </Text>
                      ),
                  )}
                </Text>
              </VStack>
            </Link>

            {idx !== data.length - 1 && <Box bg="$border" minH="1px" />}
          </Fragment>
        ))
      ) : (
        <Center gap="10px" py="40px">
          <Text
            color="$caption"
            flex="1"
            textAlign="center"
            typography="caption"
          >
            {t('noResults')}
          </Text>
        </Center>
      )}
    </>
  ) : (
    <h3>{t('loading')}</h3>
  )

  return (
    <>
      <Box bg="$border" minH="1px" w="100%" />
      <Flex flex="1" gap="10px" overflowY="auto">
        <VStack gap="10px" w="100%">
          {inner}
        </VStack>
      </Flex>
    </>
  )
}
