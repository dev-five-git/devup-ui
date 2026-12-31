import { Box, css } from '@devup-ui/react'
import { type ReactNode, type Ref } from 'react'

import { clsx } from '../../utils/clsx'
import {
  IconCircleAlert,
  IconCloudUpload,
  IconImagePlus,
} from '../../utils/icons'
import { Button } from '../Button'

/** Of what is there where files can be dropped with a mouse, and there is room for it */
const withMouse = css({
  display: 'none',
  styleOrder: 1,
  _media: {
    '(hover: hover) and (pointer: fine)': {
      _container: { '(min-width: 480px)': { display: 'inline' } },
    },
  },
})
const withoutMouse = css({
  styleOrder: 1,
  _media: {
    '(hover: hover) and (pointer: fine)': {
      _container: { '(min-width: 480px)': { display: 'none' } },
    },
  },
})

const button = css({ flexShrink: 0, maxW: '100%', styleOrder: 2 })
/** Of no use in a low one that is full, where the words need the room */
const fullButton = css({ display: 'none', styleOrder: 2 })
const tallFullButton = css({
  display: 'none',
  styleOrder: 2,
  _media: {
    '(hover: hover) and (pointer: fine)': {
      _container: { '(min-width: 480px)': { display: 'inline-block' } },
    },
  },
})
/** As tall as one by itself is where there is a mouse and room for it */
const tallButton = css({
  styleOrder: 2,
  _media: {
    '(hover: hover) and (pointer: fine)': {
      _container: { '(min-width: 480px)': { h: '40px', px: '15px' } },
    },
  },
})

interface UploaderZoneProps {
  /** Of its button */
  id?: string
  buttonRef?: Ref<HTMLButtonElement>
  image: boolean
  /** Whether it is 200px tall where there is a mouse and room for it */
  tall: boolean
  /** What is over it: files, or those of which none can be taken */
  over?: 'files' | 'refused'
  full?: boolean
  disabled?: boolean
  title: {
    drop?: string
    upload?: string
    over: string
    refused: string
    full?: string
  }
  /** Tells what can be picked, or what to do where there is no room for more */
  hint: ReactNode
  hintId?: string
  describedBy?: string
  /** On its button, which is not there without it */
  pick?: string
  className?: string
  buttonClassName?: string
  onPick?: () => void
}

/** Where files are dropped, with a button to pick them */
export function UploaderZone({
  id,
  buttonRef,
  image,
  tall,
  over,
  full = false,
  disabled = false,
  title,
  hint,
  hintId,
  describedBy,
  pick,
  className,
  buttonClassName,
  onPick,
}: UploaderZoneProps) {
  const off = disabled || full
  const refused = over === 'refused'
  const Icon = refused
    ? IconCircleAlert
    : image
      ? IconImagePlus
      : IconCloudUpload
  return (
    <Box
      _media={{
        '(hover: hover) and (pointer: fine)': {
          _container: {
            '(min-width: 480px)': tall && {
              flexDirection: 'column',
              gap: '16px',
              justifyContent: 'center',
              minH: '200px',
              p: '31px',
            },
          },
        },
      }}
      _motionReduce={{ transition: 'none' }}
      alignItems="center"
      bg={
        off
          ? 'var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32))'
          : refused
            ? 'light-dark(#FEF3F3, #F138632E)'
            : over
              ? 'var(--primaryBg, light-dark(color-mix(in srgb, var(--primary, #634AF8) 6%, #FFF), color-mix(in srgb, var(--primary, #766EFF) 22%, transparent)))'
              : 'var(--uploaderBackground, light-dark(#F4F4F6, #101015))'
      }
      border="1px dashed"
      borderColor={
        off
          ? 'var(--border, light-dark(#E6E6E9, #43434C))'
          : refused
            ? 'var(--error, light-dark(#DB0F50, #FA6F84))'
            : over
              ? 'var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE)))'
              : 'var(--uploaderBorder, var(--borderBold, light-dark(#93939B, #75757F)))'
      }
      borderRadius="12px"
      boxSizing="border-box"
      className={className}
      data-over={over}
      display="flex"
      gap="12px"
      gridArea="1 / 1"
      minH="72px"
      p="15px"
      styleOrder={1}
      transition="background-color 0.15s, border-color 0.15s"
    >
      <Icon
        className={css({
          color: off
            ? 'var(--inputDisabledText, light-dark(#93939B, #595963))'
            : refused
              ? 'var(--error, light-dark(#DB0F50, #FA6F84))'
              : over
                ? 'light-dark(var(--primaryLine, var(--primary, #634AF8)), var(--primaryText, var(--primary, #9E95FF)))'
                : 'var(--inputIcon, light-dark(#75757F, #93939B))',
        })}
        size={24}
      />
      <Box
        _media={{
          '(hover: hover) and (pointer: fine)': {
            _container: {
              '(min-width: 480px)': tall && {
                flex: 'none',
                maxW: '100%',
                textAlign: 'center',
              },
            },
          },
        }}
        flex="1"
        minW="0"
        overflowWrap="anywhere"
        selectors={{ '&:lang(ja)': { wordBreak: 'normal' } }}
        styleOrder={1}
        wordBreak="keep-all"
      >
        <Box
          color={
            disabled
              ? 'var(--inputDisabledText, light-dark(#93939B, #595963))'
              : refused
                ? 'var(--error, light-dark(#DB0F50, #FA6F84))'
                : over
                  ? 'var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))'
                  : 'var(--text, light-dark(#1B1B21, #FAFAFB))'
          }
          fontSize="14px"
          fontWeight="600"
          letterSpacing="-0.02em"
          lineHeight="20px"
          selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
          styleOrder={1}
        >
          {full ? (
            title.full
          ) : over ? (
            refused ? (
              title.refused
            ) : (
              title.over
            )
          ) : (
            <>
              <span className={withMouse}>{title.drop}</span>
              <span className={withoutMouse}>{title.upload}</span>
            </>
          )}
        </Box>
        {hint && (
          <Box
            color={
              disabled
                ? 'var(--inputDisabledText, light-dark(#93939B, #595963))'
                : 'var(--caption, light-dark(#595963, #D4D4D9))'
            }
            fontSize="12px"
            id={hintId}
            letterSpacing="-0.01em"
            lineHeight="16px"
            mt="4px"
            selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
            styleOrder={1}
          >
            {hint}
          </Box>
        )}
      </Box>
      {pick && (
        <Button
          ref={buttonRef}
          aria-describedby={describedBy}
          className={clsx(
            button,
            tall && tallButton,
            full && (tall ? tallFullButton : fullButton),
            buttonClassName,
          )}
          disabled={off}
          id={id}
          onClick={onPick}
          size="sm"
        >
          {pick}
        </Button>
      )}
    </Box>
  )
}
