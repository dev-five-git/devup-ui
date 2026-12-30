import { Box, css, keyframes } from '@devup-ui/react'
import { useState } from 'react'

import {
  IconCircleAlert,
  IconFileText,
  IconImage,
  IconX,
} from '../../utils/icons'
import { hasPicture, noteOf } from './files'
import { Name } from './Name'
import { Picture } from './Picture'
import { Ring } from './Ring'
import type { UploaderFile } from './useFiles'

const appear = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } })
const vanish = keyframes({ from: { opacity: 1 }, to: { opacity: 0 } })

interface UploaderItemProps {
  type: 'file' | 'image'
  file: UploaderFile
  /** Whether it comes in now, rather than with the page */
  isNew: boolean
  /** Whether it is on its way out */
  leaving: boolean
  className?: string
  downloadLabel: string
  removeLabel: string
  /** Tells how much of it is sent */
  uploading: (percent?: number) => string
  /** Not there where files cannot be removed */
  onRemove?: (item: Element | null) => void
}

/** One of the files of an uploader: a row, or a picture with its name under it */
export function UploaderItem({
  type,
  file,
  isNew,
  leaving,
  className,
  downloadLabel,
  removeLabel,
  uploading,
  onRemove,
}: UploaderItemProps) {
  const { name, error, href, progress } = file
  const image = type === 'image'
  // Another picture gets another chance
  const [missing, setMissing] = useState<string>()
  const drawn = image && hasPicture(file) && missing !== (file.src ?? '')
  const note = noteOf(file, uploading)

  const text = (
    <Box
      as="span"
      display="block"
      flex={image ? 'none' : '1'}
      minW="0"
      styleOrder={1}
    >
      <Box
        as="span"
        color="var(--text, light-dark(#1B1B21, #FAFAFB))"
        display="block"
        fontSize={image ? '12px' : '14px'}
        letterSpacing={image ? '-0.01em' : '-0.02em'}
        lineHeight={image ? '16px' : '20px'}
        selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
        styleOrder={1}
      >
        <Name
          href={error || progress !== undefined ? undefined : href}
          label={downloadLabel}
          name={name}
        />
      </Box>
      {note && (
        <Box
          as="span"
          color={
            error
              ? 'var(--error, light-dark(#DB0F50, #FA6F84))'
              : 'var(--caption, light-dark(#595963, #D4D4D9))'
          }
          display="block"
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
  )

  return (
    <Box
      _container={{ '(min-width: 480px)': { w: image ? '104px' : '100%' } }}
      _motionReduce={{ animation: 'none' }}
      alignItems={image ? 'stretch' : 'center'}
      animation={
        leaving
          ? `${vanish} 100ms ease-in forwards`
          : isNew
            ? `${appear} 150ms ease-out`
            : 'none'
      }
      as="li"
      bg={
        image
          ? 'transparent'
          : 'var(--containerBackground, light-dark(#FFFFFF, #1B1B21))'
      }
      border={image ? 'none' : '1px solid'}
      borderColor={
        error
          ? 'var(--error, light-dark(#DB0F50, #FA6F84))'
          : 'var(--border, light-dark(#E6E6E9, #43434C))'
      }
      borderRadius={image ? '0' : '8px'}
      boxSizing="border-box"
      className={className}
      data-leaving={leaving || undefined}
      display="flex"
      flexDirection={image ? 'column' : 'row'}
      flexShrink="0"
      gap={image ? '4px' : '12px'}
      minH={image ? '0' : '48px'}
      p={image ? '0' : '5px 7px 5px 11px'}
      pointerEvents={leaving ? 'none' : 'auto'}
      styleOrder={1}
      w={image ? '88px' : '100%'}
    >
      {image ? (
        <>
          <Box
            _container={{ '(min-width: 480px)': { h: '104px' } }}
            alignItems="center"
            as="span"
            bg={
              error
                ? 'light-dark(#FEF3F3, #F138632E)'
                : 'var(--uploaderBackground, light-dark(#F4F4F6, #101015))'
            }
            border="1px solid"
            borderColor={
              error
                ? 'var(--error, light-dark(#DB0F50, #FA6F84))'
                : 'var(--border, light-dark(#E6E6E9, #43434C))'
            }
            borderRadius="8px"
            boxSizing="border-box"
            color={
              error
                ? 'var(--error, light-dark(#DB0F50, #FA6F84))'
                : 'var(--inputIcon, light-dark(#75757F, #93939B))'
            }
            display="flex"
            h="88px"
            justifyContent="center"
            pos="relative"
            styleOrder={1}
          >
            {progress !== undefined && !error ? (
              <Ring name={name} progress={progress} size={24} />
            ) : drawn ? (
              <Box
                as="span"
                borderRadius="7px"
                boxSize="100%"
                overflow="hidden"
                styleOrder={1}
              >
                <Picture
                  key={file.src}
                  file={file.file}
                  onMissing={() => setMissing(file.src ?? '')}
                  src={file.src}
                />
              </Box>
            ) : (
              <IconImage size={24} />
            )}
            {onRemove && (
              <Box
                // Larger to press than it looks
                _before={{ content: '""', inset: '-4px', pos: 'absolute' }}
                _focusVisible={{
                  // It is seen on any picture
                  boxShadow: '0 0 0 2px #FFF',
                  outline:
                    '2px solid var(--primaryFocus, var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))))',
                  outlineOffset: '2px',
                }}
                alignItems="center"
                aria-label={removeLabel}
                as="button"
                bg="var(--snackBg, light-dark(#1B1B21, #43434C))"
                border="none"
                borderRadius="50%"
                boxSize="24px"
                color="#FFF"
                cursor="pointer"
                display="flex"
                justifyContent="center"
                onClick={(event) => onRemove(event.currentTarget.closest('li'))}
                onFocus={({ currentTarget }) => {
                  // The browser is content with the button, at the end of the picture
                  if (currentTarget.matches(':focus-visible'))
                    currentTarget
                      .closest('li')
                      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
                }}
                p="0"
                pos="absolute"
                right="3px"
                styleOrder={1}
                top="3px"
                type="button"
              >
                <IconX />
              </Box>
            )}
          </Box>
          {text}
        </>
      ) : (
        <>
          {error ? (
            <IconCircleAlert
              className={css({
                color: 'var(--error, light-dark(#DB0F50, #FA6F84))',
              })}
            />
          ) : progress === undefined ? (
            <IconFileText
              className={css({
                color: 'var(--inputIcon, light-dark(#75757F, #93939B))',
              })}
            />
          ) : (
            <Ring name={name} progress={progress} size={16} />
          )}
          {text}
          {onRemove && (
            <Box
              _focusVisible={{
                boxShadow:
                  'inset 0 0 0 1px var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))), 0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
                // Shadows are not drawn in forced colors, where this one is
                outline: '2px solid transparent',
              }}
              _media={{
                '(hover: hover)': {
                  _hover: {
                    bg: 'var(--containerHover, light-dark(#F4F4F6, #43434C))',
                  },
                },
              }}
              alignItems="center"
              aria-label={removeLabel}
              as="button"
              bg="transparent"
              border="none"
              borderRadius="8px"
              boxSize="32px"
              color="var(--inputIcon, light-dark(#75757F, #93939B))"
              cursor="pointer"
              display="flex"
              flexShrink="0"
              justifyContent="center"
              onClick={(event) => onRemove(event.currentTarget.closest('li'))}
              p="0"
              styleOrder={1}
              type="button"
            >
              <IconX />
            </Box>
          )}
        </>
      )}
    </Box>
  )
}
