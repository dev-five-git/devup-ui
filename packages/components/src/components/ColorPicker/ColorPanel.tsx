import { Box, Flex } from '@devup-ui/react'
import { clsx } from 'clsx'
import { useState } from 'react'

import { iosText } from '../../utils/iosText'
import { pageFont } from '../../utils/pageFont'
import { hexOf, type Hsva, hsvOf, readHex, rgbOf } from './color'
import { ColorArea } from './ColorArea'
import { ColorBar } from './ColorBar'
import { ColorText } from './ColorText'
import { type Format, FORMATS, isFull, read, write } from './formats'

export interface ColorPanelLabels {
  area: string
  saturation: string
  brightness: string
  hue: string
  alpha: string
  format: string
  code: string
}

/** Squares behind what is not opaque */
const CHECKS =
  'repeating-conic-gradient(#E4E4E4 0 25%, #FFF 0 50%) 0 0 / 8px 8px'
const HUES =
  'linear-gradient(to right, #F00 6px, #FF0, #0F0, #0FF, #00F, #F0F, #F00 calc(100% - 6px))'

/** A color over squares, or squares alone where there is none */
export const overChecks = (value: string) =>
  value ? `linear-gradient(${value}, ${value}), ${CHECKS}` : CHECKS

interface ColorPanelProps {
  value: string
  /** The color it shows where there is none */
  start: string
  /** Whether a color can be transparent */
  alpha: boolean
  touch: boolean
  labels: ColorPanelLabels
  onChange: (value: string) => void
}

/** Everything to pick a color with: an area and bars to drag over, and its code */
export function ColorPanel({
  value,
  start,
  alpha,
  touch,
  labels,
  onChange,
}: ColorPanelProps) {
  const [format, setFormat] = useState<Format>('HEX')
  const [color, setColor] = useState(() => hsvOf(readHex(value || start)!))
  const textOf = (of: Hsva) => `#${hexOf(rgbOf(of), alpha)}`
  // Another one of its owner. The hue of a gray is kept, which its code does not tell
  const [lastValue, setLastValue] = useState(value)
  if (value !== lastValue) {
    setLastValue(value)
    const next = readHex(value)
    if (next && value !== textOf(color)) setColor(hsvOf(next, color))
  }

  const pick = (next: Hsva) => {
    setColor(next)
    const text = textOf(next)
    if (text !== value) onChange(text)
  }
  const percent = Math.round(color.a * 100)
  const opaque = `#${hexOf(rgbOf(color))}`

  return (
    <Flex
      color="var(--text, light-dark(#1B1B21, #FAFAFB))"
      flexDirection="column"
      fontSize="14px"
      gap="10px"
      letterSpacing="-0.02em"
      p="10px"
      styleOrder={1}
    >
      <ColorArea
        brightnessLabel={labels.brightness}
        color={color}
        label={labels.area}
        onPick={pick}
        saturationLabel={labels.saturation}
      />
      <Flex alignItems="center" gap="10px" styleOrder={1}>
        <Box flex="1" minW="0" my={touch ? '0' : '-4px'} styleOrder={1}>
          <ColorBar
            fill={`hsl(${color.h} 100% 50%)`}
            label={labels.hue}
            max={360}
            onPick={(h) => pick({ ...color, h })}
            text={`${Math.round(color.h)}°`}
            touch={touch}
            track={HUES}
            value={Math.round(color.h)}
          />
          {alpha && (
            <ColorBar
              fill={opaque}
              label={labels.alpha}
              max={100}
              onPick={(a) => pick({ ...color, a: a / 100 })}
              text={`${percent}%`}
              touch={touch}
              track={`linear-gradient(to right, transparent 6px, ${opaque} calc(100% - 6px)), ${CHECKS}`}
              value={percent}
            />
          )}
        </Box>
        <Box
          aria-hidden
          borderRadius="4px"
          boxSize="24px"
          flexShrink="0"
          style={{ background: overChecks(textOf(color)) }}
          styleOrder={1}
        />
      </Flex>
      <Flex gap="4px" styleOrder={1}>
        <Flex
          _focusWithin={{
            borderColor: 'var(--primary, light-dark(#634AF8, #7B6CFE))',
          }}
          // Its text is larger there
          _supports={{ '(-webkit-touch-callout: none)': { w: '64px' } }}
          bg="var(--inputBackground, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))"
          border="1px solid var(--popupBorder, var(--border, light-dark(#E6E6E9, #43434C)))"
          borderRadius="4px"
          boxSizing="border-box"
          flexShrink="0"
          h="27px"
          pos="relative"
          styleOrder={1}
          w="58px"
        >
          <Box
            appearance="none"
            aria-label={labels.format}
            as="select"
            bg="transparent"
            border="none"
            className={clsx(pageFont, iosText)}
            color="inherit"
            cursor="pointer"
            fontSize="inherit"
            letterSpacing="inherit"
            onChange={(event: { target: { value: string } }) =>
              setFormat(event.target.value as Format)
            }
            outline="none"
            pl="7px"
            pr="20px"
            py="0"
            styleOrder={1}
            value={format}
            w="100%"
          >
            {FORMATS.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </Box>
          <Box
            aria-hidden
            as="svg"
            color="var(--caption, light-dark(#595963, #D4D4D9))"
            pointerEvents="none"
            pos="absolute"
            props={{
              fill: 'none',
              height: 16,
              viewBox: '0 0 16 16',
              width: 16,
            }}
            right="3px"
            styleOrder={1}
            top="4.5px"
          >
            <path
              d="M5 6.5L8 9.5L11 6.5"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Box>
        </Flex>
        <Flex
          _focusWithin={{
            borderColor: 'var(--primary, light-dark(#634AF8, #7B6CFE))',
          }}
          alignItems="center"
          bg="var(--inputBackground, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))"
          border="1px solid var(--popupBorder, var(--border, light-dark(#E6E6E9, #43434C)))"
          borderRadius="4px"
          boxSizing="border-box"
          flex="1"
          gap="4px"
          h="27px"
          minW="0"
          px="7px"
          styleOrder={1}
        >
          {format === 'HEX' && (
            <Box
              aria-hidden
              as="span"
              color="var(--caption, light-dark(#595963, #D4D4D9))"
              styleOrder={1}
            >
              #
            </Box>
          )}
          <ColorText
            key={format}
            aria-label={labels.code}
            onText={(text, done) => {
              if (!done && (format !== 'HEX' || !isFull(text, alpha))) {
                return false
              }
              const next = read(format, text, color)
              if (next) pick(alpha ? next : { ...next, a: 1 })
              return !!next
            }}
            value={write(format, color)}
          />
        </Flex>
        {alpha && (
          <Flex
            _focusWithin={{
              borderColor: 'var(--primary, light-dark(#634AF8, #7B6CFE))',
            }}
            alignItems="center"
            bg="var(--inputBackground, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))"
            border="1px solid var(--popupBorder, var(--border, light-dark(#E6E6E9, #43434C)))"
            borderRadius="4px"
            boxSizing="border-box"
            flexShrink="0"
            h="27px"
            px="5px"
            styleOrder={1}
            w="51px"
          >
            <ColorText
              aria-label={labels.alpha}
              centered
              inputMode="numeric"
              onText={(text, done) => {
                const share = Number.parseInt(text, 10)
                if (!done || Number.isNaN(share)) return false
                pick({ ...color, a: Math.min(Math.max(share, 0), 100) / 100 })
                return true
              }}
              value={`${percent}%`}
            />
          </Flex>
        )}
      </Flex>
    </Flex>
  )
}
