import { Box, css, keyframes } from '@devup-ui/react'
import { type ReactNode, useEffect, useRef, useState } from 'react'

import { splitName } from './files'
import { Icon } from './Icon'
import type { UploaderFile } from './useFiles'

const appear = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } })
const vanish = keyframes({ from: { opacity: 1 }, to: { opacity: 0 } })
const turn = keyframes({
  from: { transform: 'rotate(0deg)' },
  to: { transform: 'rotate(360deg)' },
})

/** A ring that fills from the top as a file is sent, and turns while there is no telling how far it is */
function Ring({
  name,
  progress,
}: {
  name: string
  progress: number | 'unknown'
}) {
  const known = progress !== 'unknown'
  const share = known ? Math.min(Math.max(progress, 0), 1) : 0.3
  return (
    <Box
      animation={known ? 'none' : `${turn} 1s linear infinite`}
      aria-label={name}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={known ? Math.round(share * 100) : undefined}
      as="span"
      boxSize="18px"
      display="flex"
      flexShrink="0"
      role="progressbar"
      styleOrder={1}
    >
      <svg aria-hidden fill="none" height="18" viewBox="0 0 18 18" width="18">
        <circle
          className={css({
            stroke:
              'var(--uploaderBorder, var(--border, light-dark(#E6E6E9, #43434C)))',
            styleOrder: 1,
          })}
          cx="9"
          cy="9"
          r="6.75"
          strokeWidth="4.5"
        />
        <circle
          className={css({
            _motionReduce: { transition: 'none' },
            stroke:
              'var(--primaryText, var(--primary, light-dark(#5235DC, #9E95FF)))',
            styleOrder: 1,
            transition: 'stroke-dashoffset 200ms ease-out',
          })}
          cx="9"
          cy="9"
          pathLength={1}
          r="6.75"
          strokeDasharray="1"
          strokeWidth="4.5"
          style={{ strokeDashoffset: 1 - share }}
          transform="rotate(-90 9 9)"
        />
      </svg>
    </Box>
  )
}

/** The name of a file in one row, cut short before its extension */
function Name({ name }: { name: string }) {
  const [start, end] = splitName(name)
  return (
    <Box as="span" display="flex" minW="0" styleOrder={1} title={name}>
      <Box
        aria-hidden
        as="span"
        minW="0"
        overflow="hidden"
        styleOrder={1}
        textOverflow="ellipsis"
        whiteSpace="pre"
      >
        {start}
      </Box>
      <Box
        aria-hidden
        as="span"
        flexShrink="0"
        maxW="100%"
        overflow="hidden"
        styleOrder={1}
        textOverflow="ellipsis"
        whiteSpace="pre"
      >
        {end}
      </Box>
      {/* Two parts would be read as two words */}
      <Box
        as="span"
        clipPath="inset(50%)"
        h="1px"
        overflow="hidden"
        pos="absolute"
        styleOrder={1}
        w="1px"
        whiteSpace="nowrap"
      >
        {name}
      </Box>
    </Box>
  )
}

/** The picture of a file, or a gray box where there is none to show */
function Picture({ file, src, error }: UploaderFile) {
  const pictureRef = useRef<HTMLImageElement>(null)
  const [failed, setFailed] = useState(false)
  const empty = !!error || failed || (!src && !file)

  useEffect(() => {
    if (empty || src || !file || !pictureRef.current) return
    const url = URL.createObjectURL(file)
    pictureRef.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [empty, file, src])

  return empty ? (
    <Box
      alignItems="center"
      as="span"
      bg="var(--uploaderBorder, var(--border, light-dark(#E6E6E9, #43434C)))"
      boxSize="100%"
      color="var(--inputIcon, light-dark(#75757F, #93939B))"
      display="flex"
      justifyContent="center"
      styleOrder={1}
    >
      <Icon of="image" />
    </Box>
  ) : (
    <Box
      ref={pictureRef}
      alt=""
      as="img"
      boxSize="100%"
      display="block"
      objectFit="cover"
      onError={() => setFailed(true)}
      src={src}
      styleOrder={1}
    />
  )
}

interface UploaderItemProps {
  type: 'file' | 'image'
  file: UploaderFile
  /** Whether it comes in now, rather than with the page */
  isNew: boolean
  /** Whether it is on its way out */
  leaving: boolean
  className?: string
  removeLabel: string
  /** Not there where files cannot be removed */
  onRemove?: (item: Element | null) => void
}

/** A file of an uploader: its name in a pill, or under its picture */
export function UploaderItem({
  type,
  file,
  isNew,
  leaving,
  className,
  removeLabel,
  onRemove,
}: UploaderItemProps) {
  const { name, error, progress } = file
  const image = type === 'image'
  const mark: ReactNode = error ? (
    <Box
      as="span"
      display="flex"
      flexShrink="0"
      // 4px from the name, and not 6px as a ring
      mr="-2px"
      styleOrder={1}
    >
      <Icon of="caution" />
    </Box>
  ) : (
    progress !== undefined && <Ring name={name} progress={progress} />
  )
  const removeButton = onRemove && (
    <Box
      _before={{ content: '""', inset: '-6px', pos: 'absolute' }}
      _focusVisible={{
        outline: '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
      }}
      alignItems="center"
      aria-label={removeLabel}
      as="button"
      bg="var(--black50, #00000080)"
      border="none"
      borderRadius="50%"
      boxSize="20px"
      color="#FFF"
      cursor="pointer"
      display="flex"
      flexShrink="0"
      justifyContent="center"
      onClick={(event) => onRemove(event.currentTarget.closest('li'))}
      p="0"
      pos={image ? 'absolute' : 'relative'}
      right={image ? '5px' : 'auto'}
      styleOrder={1}
      top={image ? '6px' : 'auto'}
      type="button"
    >
      <Icon of="close" />
    </Box>
  )
  const label = (
    <Box
      alignItems="center"
      as="span"
      color={
        error
          ? 'var(--error, light-dark(#DB0F50, #FA6F84))'
          : 'var(--text, light-dark(#1B1B21, #FAFAFB))'
      }
      display="flex"
      gap="6px"
      h="18px"
      maxW="100%"
      minW="0"
      px={image || mark ? '0' : '10px'}
      styleOrder={1}
    >
      {mark}
      <Name name={name} />
    </Box>
  )

  return (
    <Box
      _media={{
        '(hover: hover) and (pointer: fine)': {
          _container: {
            '(min-width: 480px)': {
              fontSize: '15px',
              letterSpacing: '-0.03em',
              maxW: image ? '180px' : '240px',
              w: image ? '180px' : 'auto',
            },
          },
        },
      }}
      _motionReduce={{ animation: 'none' }}
      alignItems={image ? 'flex-start' : 'center'}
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
          : 'var(--containerBackground, light-dark(#FFFFFF, #2A2A32))'
      }
      border={image ? 'none' : '1px solid'}
      borderColor={
        error
          ? 'var(--error, light-dark(#DB0F50, #FA6F84))'
          : 'var(--inputIcon, light-dark(#75757F, #93939B))'
      }
      borderRadius={image ? '0' : '100px'}
      boxSizing="border-box"
      className={className}
      data-leaving={leaving || undefined}
      display="flex"
      flexDirection={image ? 'column' : 'row'}
      flexShrink="0"
      fontSize="14px"
      gap={image ? '4px' : '20px'}
      h={image ? 'auto' : '40px'}
      justifyContent="space-between"
      letterSpacing="-0.02em"
      lineHeight="1.2"
      maxW="100%"
      p={image ? '0' : '9px'}
      pointerEvents={leaving ? 'none' : 'auto'}
      pos="relative"
      styleOrder={1}
      w={image ? '160px' : '100%'}
    >
      {image ? (
        <>
          <Box
            _media={{
              '(hover: hover) and (pointer: fine)': {
                _container: { '(min-width: 480px)': { h: '140px' } },
              },
            }}
            as="span"
            bg="var(--containerBackground, light-dark(#FFFFFF, #2A2A32))"
            border="1px solid"
            borderColor={
              error
                ? 'var(--error, light-dark(#DB0F50, #FA6F84))'
                : 'var(--text, light-dark(#1B1B21, #FAFAFB))'
            }
            borderRadius="4px"
            boxSizing="border-box"
            display="block"
            h="120px"
            p="3px"
            pos="relative"
            styleOrder={1}
            w="100%"
          >
            {/* Another picture gets another chance */}
            <Picture key={file.src} {...file} />
            {removeButton}
          </Box>
          {label}
        </>
      ) : (
        <>
          {label}
          {removeButton}
        </>
      )}
    </Box>
  )
}
