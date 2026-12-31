import { Box, css, Flex } from '@devup-ui/react'
import { useState } from 'react'

import { clsx } from '../../utils/clsx'
import { IconChevronDown } from '../../utils/icons'
import { iosText } from '../../utils/iosText'
import { pageFont } from '../../utils/pageFont'
import { hexOf, type Hsva, hsvOf, overWhite, readHex, rgbOf } from './color'
import { ColorArea } from './ColorArea'
import { ColorBar } from './ColorBar'
import { ColorNumber } from './ColorNumber'
import { ColorNumbers, type ColorNumbersLabels } from './ColorNumbers'
import { ColorText } from './ColorText'
import {
  type Code,
  colorOf,
  type Format,
  FORMATS,
  isFull,
  numbersOf,
  readCode,
} from './formats'
import { frame } from './frame'

export interface ColorPanelLabels extends ColorNumbersLabels {
  area: string
  brightness: string
  alpha: string
  format: string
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

  // The numbers as they are typed, which not every color tells: there is no saturation in white
  const [typed, setTyped] = useState<Code & { of: Hsva }>()
  const isTyped =
    typed?.format === format &&
    typed.of.h === color.h &&
    typed.of.s === color.s &&
    typed.of.v === color.v
  const take = (code: Code) => {
    const next = colorOf(code.format, code.numbers, {
      ...color,
      a: (alpha ? code.a : undefined) ?? color.a,
    })
    setTyped({ ...code, of: next })
    pick(next)
  }
  const takeCode = (text: string) => {
    const code = readCode(format === 'HEX' ? 'RGB' : format, text)
    if (code) take(code)
  }

  return (
    <Flex
      color="var(--text, light-dark(#1B1B21, #FAFAFB))"
      flexDirection="column"
      fontSize="14px"
      gap="16px"
      letterSpacing="-0.02em"
      // The line around a popup is a part of the 16px. A dialog has room of its own
      p={touch ? '0' : '15px'}
      selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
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
          <Flex alignItems="center" gap="8px" styleOrder={1}>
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
            <ColorNumber
              beside
              label={labels.alpha}
              most={100}
              onCode={takeCode}
              onNumber={(a) => pick({ ...color, a: a / 100 })}
              percent
              value={percent}
            />
          </Flex>
        )}
      </Flex>
      <Flex gap="8px" styleOrder={1}>
        <Flex
          // Its text is larger there
          _supports={{ '(-webkit-touch-callout: none)': { w: '68px' } }}
          className={frame}
          flexShrink="0"
          pos="relative"
          styleOrder={1}
          w="64px"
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
        {format === 'HEX' ? (
          <Flex
            alignItems="center"
            className={frame}
            flex="1"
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
              aria-label={labels.code}
              onText={(text, done) => {
                if (!done && !isFull(text, alpha)) return false
                const code = readHex(text)
                if (code) pick(hsvOf(alpha ? code : { ...code, a: 1 }, color))
                return !!code
              }}
              value={textOf(color)}
            />
          </Flex>
        ) : (
          <ColorNumbers
            format={format}
            labels={labels}
            onCode={takeCode}
            onNumbers={(numbers) => take({ format, numbers })}
            value={isTyped ? typed.numbers : numbersOf(format, color)}
          />
        )}
      </Flex>
    </Flex>
  )
}
