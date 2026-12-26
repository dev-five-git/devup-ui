import { Box, css, Flex } from '@devup-ui/react'
import { clsx } from 'clsx'
import { useState } from 'react'

import { IconChevronDown } from '../../utils/icons'
import { iosText } from '../../utils/iosText'
import { pageFont } from '../../utils/pageFont'
import { hexOf, type Hsva, hsvOf, overWhite, readHex, rgbOf } from './color'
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

/** Squares of so many pixels behind what is not opaque */
const checksOf = (size: number) =>
  `repeating-conic-gradient(#D4D4D9 0 25%, #FFF 0 50%) 0 0 / ${size * 2}px ${size * 2}px`
/** From the middle of the handle at one end to that at the other */
const HUES =
  'linear-gradient(to right, #F00 8px, #FF0, #0F0, #0FF, #00F, #F0F, #F00 calc(100% - 8px))'

/** A color over squares, or squares alone where there is none */
export const overChecks = (value: string) =>
  value ? `linear-gradient(${value}, ${value}), ${checksOf(6)}` : checksOf(6)

interface ColorPanelProps {
  value: string
  /** The color it shows where there is none */
  start: string
  /** Whether a color can be transparent */
  alpha: boolean
  touch: boolean
  /** Whether the color is shown beside its code */
  swatch: boolean
  swatchClassName?: string
  labels: ColorPanelLabels
  onChange: (value: string) => void
}

/** Everything to pick a color with: an area and bars to drag over, and its code */
export function ColorPanel({
  value,
  start,
  alpha,
  touch,
  swatch,
  swatchClassName,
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
      gap="16px"
      letterSpacing="-0.02em"
      // The line around a popup is a part of the 16px. A dialog has room of its own
      p={touch ? '0' : '15px'}
      styleOrder={1}
    >
      <ColorArea
        brightnessLabel={labels.brightness}
        color={color}
        label={labels.area}
        onPick={pick}
        saturationLabel={labels.saturation}
      />
      <Flex flexDirection="column" gap="8px" styleOrder={1}>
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
            fill={overWhite(rgbOf(color))}
            label={labels.alpha}
            max={100}
            onPick={(a) => pick({ ...color, a: a / 100 })}
            text={`${percent}%`}
            touch={touch}
            track={`linear-gradient(to right, transparent 8px, ${opaque} calc(100% - 8px)), ${checksOf(4)}`}
            value={percent}
          />
        )}
      </Flex>
      <Flex gap="8px" styleOrder={1}>
        <Flex
          _focusWithin={{
            borderColor:
              'var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE)))',
            boxShadow:
              '0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
          }}
          // A touch leaves hover behind
          _media={{
            '(hover: hover)': {
              selectors: {
                '&:hover:not(:focus-within)': {
                  borderColor:
                    'var(--borderBold, light-dark(#93939B, #75757F))',
                },
              },
            },
          }}
          // Its text is larger there
          _supports={{ '(-webkit-touch-callout: none)': { w: '68px' } }}
          border="1px solid var(--border, light-dark(#D4D4D9, #595963))"
          borderRadius="8px"
          boxSizing="border-box"
          flexShrink="0"
          h="32px"
          pos="relative"
          styleOrder={1}
          w="62px"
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
            pr="27px"
            py="0"
            styleOrder={1}
            value={format}
            w="100%"
          >
            {FORMATS.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </Box>
          <IconChevronDown
            className={css({
              color: 'var(--inputIcon, light-dark(#75757F, #93939B))',
              pointerEvents: 'none',
              pos: 'absolute',
              right: '7px',
              top: '7px',
            })}
          />
        </Flex>
        <Flex
          _focusWithin={{
            borderColor:
              'var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE)))',
            boxShadow:
              '0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
          }}
          // A touch leaves hover behind
          _media={{
            '(hover: hover)': {
              selectors: {
                '&:hover:not(:focus-within)': {
                  borderColor:
                    'var(--borderBold, light-dark(#93939B, #75757F))',
                },
              },
            },
          }}
          alignItems="center"
          border="1px solid var(--border, light-dark(#D4D4D9, #595963))"
          borderRadius="8px"
          boxSizing="border-box"
          flex="1"
          h="32px"
          minW="0"
          px="7px"
          styleOrder={1}
        >
          {swatch && (
            <Box
              aria-hidden
              borderRadius="4px"
              boxShadow="inset 0 0 0 1px var(--border, light-dark(#E6E6E9, #43434C))"
              boxSize="18px"
              className={swatchClassName}
              flexShrink="0"
              mr="6px"
              style={{
                background: alpha ? overChecks(textOf(color)) : opaque,
              }}
              styleOrder={1}
            />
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
            value={write(format, color, alpha)}
          />
        </Flex>
      </Flex>
    </Flex>
  )
}
