import { Box, css, keyframes } from '@devup-ui/react'
import { type Ref, useState } from 'react'

import {
  IconCircleAlert,
  IconFileText,
  IconImage,
  IconX,
} from '../../utils/icons'
import { pageFont } from '../../utils/pageFont'
import { Button } from '../Button'
import { hasPicture, noteOf } from './files'
import { Name } from './Name'
import { Picture } from './Picture'
import { Ring } from './Ring'
import type { UploaderFile } from './useFiles'

const appear = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } })
const vanish = keyframes({ from: { opacity: 1 }, to: { opacity: 0 } })

/** As tall as one by itself is where there is a mouse and room for it */
const tallButton = css({
  styleOrder: 2,
  _media: {
    '(hover: hover) and (pointer: fine)': {
      _container: { '(min-width: 480px)': { h: '40px', px: '15px' } },
    },
  },
})

interface UploaderSingleProps {
  /** Of its first button */
  id: string
  cardRef: Ref<HTMLDivElement>
  image: boolean
  tall: boolean
  /** Whether something else is shown over it. It keeps its room, and the focus in it */
  covered: boolean
  file: UploaderFile
  isNew: boolean
  leaving: boolean
  disabled: boolean
  describedBy?: string
  labels: {
    download: string
    replace: string
    remove: string
    removeName: string
    cancel: string
    uploading: (percent?: number) => string
  }
  className?: string
  onReplace: () => void
  onRemove: () => void
}

/** The only file of an uploader, in the place of where it was dropped */
export function UploaderSingle({
  id,
  cardRef,
  image,
  tall,
  covered,
  file,
  isNew,
  leaving,
  disabled,
  describedBy,
  labels,
  className,
  onReplace,
  onRemove,
}: UploaderSingleProps) {
  const { name, error, href, progress } = file
  const sending = progress !== undefined && !error
  // Another picture gets another chance
  const [missing, setMissing] = useState<string>()
  const drawn = image && hasPicture(file) && missing !== (file.src ?? file.id)
  const note = noteOf(file, labels.uploading)

  return (
    <Box
      ref={cardRef}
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
      _motionReduce={{ animation: 'none' }}
      alignItems="center"
      animation={
        leaving
          ? `${vanish} 100ms ease-in forwards`
          : isNew
            ? `${appear} 150ms ease-out`
            : 'none'
      }
      bg="var(--containerBackground, light-dark(#FFFFFF, #1B1B21))"
      border="1px solid"
      borderColor={
        error
          ? 'var(--error, light-dark(#DB0F50, #FA6F84))'
          : 'var(--border, light-dark(#E6E6E9, #43434C))'
      }
      borderRadius="12px"
      boxSizing="border-box"
      className={className}
      data-leaving={leaving || undefined}
      display="flex"
      gap="12px"
      gridArea="1 / 1"
      minH="72px"
      opacity={covered ? 0 : 1}
      overflow="hidden"
      p="15px 11px 15px 15px"
      pointerEvents={leaving || covered ? 'none' : 'auto'}
      pos="relative"
      styleOrder={1}
    >
      {drawn ? (
        <Box
          _media={{
            '(hover: hover) and (pointer: fine)': {
              _container: {
                '(min-width: 480px)': tall && {
                  borderRadius: '0',
                  boxSize: '100%',
                  inset: '0',
                  pos: 'absolute',
                },
              },
            },
          }}
          as="span"
          borderRadius="8px"
          boxSize="40px"
          flexShrink="0"
          overflow="hidden"
          styleOrder={1}
        >
          <Picture
            key={file.src ?? file.id}
            file={file.file}
            onMissing={() => setMissing(file.src ?? file.id)}
            src={file.src}
          />
        </Box>
      ) : error ? (
        <IconCircleAlert
          className={css({
            color: 'var(--error, light-dark(#DB0F50, #FA6F84))',
          })}
          size={24}
        />
      ) : sending ? (
        <Ring name={name} progress={progress} size={24} />
      ) : image ? (
        <IconImage
          className={css({
            color: disabled
              ? 'var(--inputDisabledText, light-dark(#93939B, #595963))'
              : 'var(--inputIcon, light-dark(#75757F, #93939B))',
          })}
          size={24}
        />
      ) : (
        <IconFileText
          className={css({
            color: disabled
              ? 'var(--inputDisabledText, light-dark(#93939B, #595963))'
              : 'var(--inputIcon, light-dark(#75757F, #93939B))',
          })}
          size={24}
        />
      )}
      <Box
        _media={{
          '(hover: hover) and (pointer: fine)': {
            _container: {
              '(min-width: 480px)': tall && {
                alignItems: 'center',
                // The picture is all there is to see, and its name is read out
                clipPath: drawn ? 'inset(50%)' : 'none',
                flex: 'none',
                gap: '4px',
                maxW: '100%',
                pos: drawn ? 'absolute' : 'static',
                textAlign: 'center',
              },
            },
          },
        }}
        display="flex"
        flex="1"
        flexDirection="column"
        minW="0"
        styleOrder={1}
      >
        <Box
          color={
            disabled
              ? 'var(--inputDisabledText, light-dark(#93939B, #595963))'
              : 'var(--text, light-dark(#1B1B21, #FAFAFB))'
          }
          fontSize="14px"
          fontWeight="600"
          letterSpacing="-0.02em"
          lineHeight="20px"
          maxW="100%"
          selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
          styleOrder={1}
        >
          <Name
            href={error || sending ? undefined : href}
            label={labels.download}
            name={name}
          />
        </Box>
        {note && (
          <Box
            color={
              error
                ? 'var(--error, light-dark(#DB0F50, #FA6F84))'
                : disabled
                  ? 'var(--inputDisabledText, light-dark(#93939B, #595963))'
                  : 'var(--caption, light-dark(#595963, #D4D4D9))'
            }
            fontSize="12px"
            letterSpacing="-0.01em"
            lineHeight="16px"
            overflowWrap="anywhere"
            role={error ? 'alert' : undefined}
            selectors={{
              '&:lang(ja)': { letterSpacing: '0', wordBreak: 'normal' },
            }}
            styleOrder={1}
            wordBreak="keep-all"
          >
            {note}
          </Box>
        )}
      </Box>
      {!disabled && (
        <Box
          _media={{
            '(hover: hover) and (pointer: fine)': {
              _container: {
                '(min-width: 480px)': tall && {
                  bottom: drawn ? '11px' : 'auto',
                  gap: '8px',
                  pos: drawn ? 'absolute' : 'static',
                  right: drawn ? '11px' : 'auto',
                },
              },
            },
          }}
          alignItems="center"
          display="flex"
          flexShrink="0"
          gap="4px"
          styleOrder={1}
        >
          {!sending && (
            <Button
              aria-describedby={describedBy}
              aria-label={`${labels.replace} ${name}`}
              className={tall ? tallButton : undefined}
              id={id}
              onClick={onReplace}
              size="sm"
            >
              {labels.replace}
            </Button>
          )}
          {/* A cross in a low one, and as the button beside it in a tall one */}
          <Box
            _active={{
              bg: 'var(--containerPush, light-dark(#E6E6E9, #595963))',
            }}
            _focusVisible={{
              boxShadow:
                'inset 0 0 0 1px var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))), 0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
              // Shadows are not drawn in forced colors, where this one is
              outline: '2px solid transparent',
            }}
            _media={{
              '(hover: hover)': {
                selectors: {
                  '&:hover:not(:active)': {
                    bg: 'var(--containerHover, light-dark(#F4F4F6, #43434C))',
                  },
                },
              },
              '(hover: hover) and (pointer: fine)': {
                _container: {
                  '(min-width: 480px)': tall && {
                    bg: 'var(--inputBackground, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))',
                    borderColor: 'var(--border, light-dark(#D4D4D9, #595963))',
                    color: 'var(--text, light-dark(#1B1B21, #FAFAFB))',
                    h: '40px',
                    px: '15px',
                    w: 'auto',
                  },
                },
              },
            }}
            alignItems="center"
            aria-label={
              sending ? `${labels.cancel} ${name}` : labels.removeName
            }
            as="button"
            bg="transparent"
            border="1px solid transparent"
            borderRadius="8px"
            boxSizing="border-box"
            className={pageFont}
            color="var(--inputIcon, light-dark(#75757F, #93939B))"
            cursor="pointer"
            display="flex"
            fontSize="14px"
            fontWeight="600"
            h="32px"
            id={sending ? id : undefined}
            justifyContent="center"
            letterSpacing="-0.02em"
            lineHeight="20px"
            onClick={onRemove}
            p="0"
            selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
            styleOrder={1}
            type="button"
            w="32px"
          >
            <Box
              _media={{
                '(hover: hover) and (pointer: fine)': {
                  _container: {
                    '(min-width: 480px)': tall && { display: 'none' },
                  },
                },
              }}
              as="span"
              display="flex"
              styleOrder={1}
            >
              <IconX />
            </Box>
            <Box
              _media={{
                '(hover: hover) and (pointer: fine)': {
                  _container: {
                    '(min-width: 480px)': tall && { display: 'inline' },
                  },
                },
              }}
              as="span"
              display="none"
              styleOrder={1}
            >
              {sending ? labels.cancel : labels.remove}
            </Box>
          </Box>
        </Box>
      )}
    </Box>
  )
}
