'use client'

import {
  Box,
  Button as DevupButton,
  Center,
  css,
  type DevupThemeTypography,
  Flex,
} from '@devup-ui/react'
import { forwardRef, useEffect, useRef } from 'react'

import { announce } from '../../utils/announce'
import { clsx } from '../../utils/clsx'
import { mergeRefs } from '../../utils/dom'
import { pageFont } from '../../utils/pageFont'
import { IconSpinner } from './IconSpinner'

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  /** `ghost` has no line around it, and nothing behind it until it is under the mouse */
  variant?: 'primary' | 'default' | 'ghost'
  colors?: {
    primary?: string
    error?: string
    /** `error` where it is the background of a dangerous button. `error` without it */
    errorSolid?: string
    text?: string
    border?: string
    inputBackground?: string
    primaryFocus?: string
    /** The icon of a `ghost` one without text */
    icon?: string
  }
  typography?: keyof DevupThemeTypography
  /** Filled with red, for what cannot be undone. It is so in any variant */
  danger?: boolean
  /** 32px, 40px and 48px tall. `xl` is as large as `lg` */
  size?: 'sm' | 'md' | 'lg' | 'xl'
  /** Beside the text, or in the middle of a square without it, which needs an `aria-label` */
  icon?: React.ReactNode
  ellipsis?: boolean
  loading?: boolean
  loadingSpinner?: 'whole' | 'partial'
  /** Whether a loading button is disabled, so it cannot be activated twice. Defaults to true. */
  disableWhileLoading?: boolean
  /** What assistive technology announces while the button is loading */
  loadingLabel?: string
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      variant = 'default',
      type = 'button',
      colors,
      danger = false,
      children,
      size = 'md',
      className,
      icon,
      ellipsis = false,
      typography,
      disabled,
      loading = false,
      loadingSpinner = 'whole',
      disableWhileLoading = true,
      loadingLabel = 'Loading',
      ...props
    },
    ref,
  ) {
    const blocked = !!disabled || (loading && disableWhileLoading)
    // It keeps its colors while it waits, unless it is disabled anyway
    const waiting = loading && blocked && !disabled
    const look = danger ? 'danger' : variant
    const large = size === 'lg' || size === 'xl'
    const square = !!icon && (children === undefined || children === null)
    const buttonRef = useRef<HTMLButtonElement>(null)
    useEffect(() => {
      if (loading) return announce(buttonRef.current!, loadingLabel)
    }, [loading, loadingLabel])
    return (
      <DevupButton
        ref={mergeRefs(ref, buttonRef)}
        // A browser takes one that is disabled as pressed as well
        _active={
          !blocked && {
            bg: {
              primary:
                'var(--primaryActive, hsl(from var(--primary, #634AF8) calc(h + 2) calc(s * 0.674) calc(l * 0.677)))',
              default: 'var(--containerPush, light-dark(#E6E6E9, #595963))',
              ghost: 'var(--containerPush, light-dark(#E6E6E9, #595963))',
              danger:
                'hsl(from var(--errorSolid, var(--error, #DB0F50)) calc(h + 1) calc(s * 0.981) calc(l * 0.71))',
            }[look],
          }
        }
        // A fieldset disables it as well, which its props do not tell
        _disabled={{
          bg:
            !waiting &&
            (look === 'ghost'
              ? 'transparent'
              : 'var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32))'),
          borderColor:
            !waiting &&
            {
              primary: 'transparent',
              default: 'var(--border, light-dark(#E6E6E9, #43434C))',
              ghost: 'transparent',
              danger: 'transparent',
            }[look],
          color:
            !waiting &&
            'var(--inputDisabledText, light-dark(#93939B, #595963))',
          // It can be pressed again once it is done
          cursor: waiting ? 'wait' : 'not-allowed',
        }}
        _focusVisible={
          look === 'default' || look === 'ghost'
            ? {
                borderColor:
                  'var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE)))',
                boxShadow:
                  '0 0 0 3px var(--primaryFocus, light-dark(color-mix(in srgb, var(--primaryLine, var(--primary, #634AF8)) 20%, transparent), color-mix(in srgb, var(--primaryLine, var(--primary, #766EFF)) 40%, transparent)))',
                // Shadows are not drawn in forced colors, where this one is
                outline: '2px solid transparent',
              }
            : {
                // Its own color hides one that is next to it
                outline: danger
                  ? '2px solid var(--error, light-dark(#DB0F50, #FA6F84))'
                  : '2px solid var(--primaryFocus, var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))))',
                outlineOffset: '2px',
              }
        }
        // A touch leaves hover behind
        _media={{
          '(hover: hover)': {
            selectors: {
              '&:hover:not(:active, :disabled)': {
                bg: {
                  primary:
                    'var(--primaryHover, hsl(from var(--primary, #634AF8) calc(h + 2) calc(s * 0.761) calc(l * 0.848)))',
                  default:
                    'var(--containerHover, light-dark(#F4F4F6, #43434C))',
                  ghost: 'var(--containerHover, light-dark(#F4F4F6, #43434C))',
                  danger:
                    'hsl(from var(--errorSolid, var(--error, #DB0F50)) calc(h - 1) calc(s * 1.1) calc(l * 0.816))',
                }[look],
              },
            },
          },
        }}
        _motionReduce={{ transition: 'none' }}
        aria-busy={loading || undefined}
        aria-disabled={blocked || undefined}
        bg={
          {
            primary: 'var(--primary, #634AF8)',
            default:
              'var(--inputBackground, var(--inputBg, light-dark(#FFFFFF, #1B1B21)))',
            ghost: 'transparent',
            danger: 'var(--errorSolid, var(--error, #DB0F50))',
          }[look]
        }
        borderColor={
          {
            primary: 'transparent',
            default: 'var(--border, light-dark(#D4D4D9, #595963))',
            ghost: 'transparent',
            danger: 'transparent',
          }[look]
        }
        borderRadius="8px"
        borderStyle="solid"
        borderWidth="1px"
        boxSizing="border-box"
        className={clsx(pageFont, className)}
        color={
          {
            primary: 'var(--onPrimary, #FFF)',
            default: 'var(--text, light-dark(#1B1B21, #FAFAFB))',
            ghost: square
              ? 'var(--buttonIcon, var(--inputIcon, light-dark(#75757F, #93939B)))'
              : 'var(--text, light-dark(#1B1B21, #FAFAFB))',
            danger: '#FFF',
          }[look]
        }
        cursor="pointer"
        disabled={blocked}
        fontSize={large ? '16px' : '14px'}
        fontWeight="600"
        letterSpacing="-0.02em"
        lineHeight={large ? '24px' : '20px'}
        // With its lines, it is 32px, 40px or 48px tall. A height that is given can be smaller
        // An icon has less room beside it than text, which has some of its own
        pl={
          square
            ? { sm: '7px', md: '9px', lg: '11px', xl: '11px' }[size]
            : icon || loading
              ? { sm: '7px', md: '11px', lg: '19px', xl: '19px' }[size]
              : { sm: '11px', md: '15px', lg: '23px', xl: '23px' }[size]
        }
        pos="relative"
        pr={
          square
            ? { sm: '7px', md: '9px', lg: '11px', xl: '11px' }[size]
            : { sm: '11px', md: '15px', lg: '23px', xl: '23px' }[size]
        }
        py={
          square
            ? { sm: '7px', md: '9px', lg: '11px', xl: '11px' }[size]
            : { sm: '5px', md: '9px', lg: '11px', xl: '11px' }[size]
        }
        selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
        styleOrder={1}
        styleVars={{
          primary: colors?.primary,
          onPrimary: colors?.primary && 'initial',
          primaryLine: colors?.primary && 'initial',
          error: colors?.error,
          errorSolid: colors?.errorSolid ?? colors?.error,
          text: colors?.text,
          border: colors?.border,
          inputBackground: colors?.inputBackground,
          primaryFocus: colors?.primaryFocus ?? (colors?.primary && 'initial'),
          buttonIcon: colors?.icon,
          // Those of the theme belong to its own `primary`
          primaryActive: colors?.primary && 'initial',
          primaryHover: colors?.primary && 'initial',
        }}
        transition="background-color 0.25s, border-color 0.25s, box-shadow 0.25s"
        type={type}
        typography={typography}
        {...props}
      >
        <Flex
          alignItems="center"
          gap="8px"
          justifyContent="center"
          maxW="100%"
          mx="auto"
          styleOrder={1}
          w="fit-content"
        >
          {(icon || loading) && (
            <Center
              aria-hidden={loading || undefined}
              boxSize={
                square
                  ? { sm: '16px', md: '20px', lg: '24px', xl: '24px' }[size]
                  : large
                    ? '20px'
                    : '16px'
              }
              color={
                loading && (look === 'default' || look === 'ghost')
                  ? 'var(--primaryLine, var(--primary, light-dark(#634AF8, #9E95FF)))'
                  : 'inherit'
              }
              flexShrink="0"
              role="presentation"
              // One that is drawn for another size is as large as the others
              selectors={{ '&>svg': { boxSize: '100%', color: 'inherit' } }}
              styleOrder={1}
            >
              {loading ? <IconSpinner type={loadingSpinner} /> : icon}
            </Center>
          )}
          {!square && (
            <Box
              className={
                ellipsis
                  ? css({
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    })
                  : undefined
              }
              minH="1lh"
              minW="0"
              styleOrder={1}
            >
              {children}
            </Box>
          )}
        </Flex>
      </DevupButton>
    )
  },
)
