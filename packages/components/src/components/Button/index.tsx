'use client'

import {
  Box,
  Button as DevupButton,
  Center,
  css,
  type DevupThemeTypography,
  Flex,
} from '@devup-ui/react'
import { clsx } from 'clsx'
import { forwardRef, useEffect, useRef } from 'react'

import { announce } from '../../utils/announce'
import { mergeRefs } from '../../utils/dom'
import { pageFont } from '../../utils/pageFont'
import { IconSpinner } from './IconSpinner'

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'default'
  colors?: {
    primary?: string
    error?: string
    text?: string
    border?: string
    inputBackground?: string
    primaryFocus?: string
  }
  typography?: keyof DevupThemeTypography
  danger?: boolean
  /** `xl` is the large one of a form, as to sign in */
  size?: 'sm' | 'md' | 'lg' | 'xl'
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
    const buttonRef = useRef<HTMLButtonElement>(null)
    useEffect(() => {
      if (loading) return announce(buttonRef.current!, loadingLabel)
    }, [loading, loadingLabel])
    return (
      <DevupButton
        ref={mergeRefs(ref, buttonRef)}
        // A color of `primary` that is given has a hover of its own. That of the design comes out of its `primary`
        _active={
          {
            primary: {
              bg: 'light-dark(hsl(from var(--primary, #674DC7) calc(h - 1) calc(s * 0.9) calc(l * 0.728)), hsl(from var(--primary, #8163E1) calc(h - 2) calc(s * 0.67) calc(l * 0.722)))',
            },
            default: {
              bg: {
                true: 'var(--error, light-dark(#DB0F50, #FA6F84))',
                false:
                  'light-dark(var(--buttonActive, var(--secondary, light-dark(#EEE9FF, #766EFF47))), var(--primary, #8163E1))',
              }[danger.toString()],
              borderColor: {
                true: 'var(--error, light-dark(#DB0F50, #FA6F84))',
                false: 'var(--primary, light-dark(#634AF8, #7B6CFE))',
              }[danger.toString()],
              color: {
                true: 'light-dark(#FFF, #272727)',
                false: 'var(--text, light-dark(#1B1B21, #FAFAFB))',
              }[danger.toString()],
            },
          }[variant]
        }
        // A fieldset disables it as well, which its props do not tell
        _disabled={{
          bg:
            !waiting && 'var(--inputDisabledBg, light-dark(#F4F4F6, #2A2A32))',
          borderColor:
            !waiting && 'var(--border, light-dark(#E6E6E9, #43434C))',
          color:
            !waiting &&
            'var(--inputDisabledText, light-dark(#93939B, #595963))',
          cursor: 'not-allowed',
        }}
        _focusVisible={{
          outline: '2px solid',
          outlineColor: {
            primary: 'var(--primaryFocus, light-dark(#9385D3, #927CE4))',
            default: {
              true: 'var(--error, light-dark(#DB0F50, #FA6F84))',
              false: 'var(--primaryFocus, light-dark(#9385D3, #927CE4))',
            }[danger.toString()],
          }[variant],
        }}
        // A touch leaves hover behind
        _media={{
          '(hover: hover)': {
            selectors: {
              '&:hover:not(:active, :disabled)': {
                primary: {
                  bg: 'light-dark(hsl(from var(--primary, #674DC7) calc(h - 2) calc(s * 0.985) calc(l * 0.834)), hsl(from var(--primary, #8163E1) calc(h - 11) calc(s * 0.535) calc(l * 0.917)))',
                },
                default: {
                  borderColor: {
                    true: 'var(--error, light-dark(#DB0F50, #FA6F84))',
                    false: 'var(--primary, light-dark(#634AF8, #7B6CFE))',
                  }[danger.toString()],
                  // Not that of the theme in dark, through which what is behind it would show
                  bg:
                    !danger &&
                    'light-dark(var(--buttonHover, var(--primaryBg, light-dark(#F6F4FE, #766EFF38))), color-mix(in srgb, var(--primary, #8163E1) 10%, var(--inputBackground, var(--inputBg, light-dark(#FFFFFF, #1B1B21))) 90%))',
                },
              }[variant],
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
          }[variant]
        }
        borderColor="var(--border, light-dark(#E6E6E9, #43434C))"
        borderRadius={
          {
            primary: '8px',
            default: '10px',
          }[variant]
        }
        borderStyle="solid"
        borderWidth={
          {
            primary: '0',
            default: '1px',
          }[variant]
        }
        boxSizing="border-box"
        className={clsx(pageFont, className)}
        color={
          {
            primary: '#FFF',
            default: {
              true: 'var(--error, light-dark(#DB0F50, #FA6F84))',
              false: 'var(--text, light-dark(#1B1B21, #FAFAFB))',
            }[danger.toString()],
          }[variant]
        }
        cursor="pointer"
        disabled={blocked}
        fontSize={
          size === 'xl'
            ? ['16px', null, null, null, '18px']
            : {
                default: ['14px', null, null, null, '15px'],
                primary: ['15px', null, null, null, '16px'],
              }[variant]
        }
        fontWeight={{ default: 600, primary: 700 }[variant]}
        letterSpacing={
          {
            default: ['-0.02em', null, null, null, '-0.03em'],
            primary: ['0px', null, null, null, '-0.01em'],
          }[variant]
        }
        opacity={waiting && 0.5}
        outlineOffset="2px"
        pl={
          icon && !loading
            ? { sm: '4px', md: '8px', lg: '12px', xl: '16px' }[size]
            : { sm: '12px', md: '16px', lg: '20px', xl: '24px' }[size]
        }
        pos="relative"
        pr={
          icon && !loading
            ? { sm: '16px', md: '20px', lg: '24px', xl: '28px' }[size]
            : { sm: '12px', md: '16px', lg: '20px', xl: '24px' }[size]
        }
        py={
          size === 'xl'
            ? {
                default: ['14px', null, null, null, '15px'],
                primary: ['15px', null, null, null, '16px'],
              }[variant]
            : { sm: '8px', md: '10px', lg: '12px' }[size]
        }
        styleOrder={1}
        styleVars={{
          primary: colors?.primary,
          error: colors?.error,
          text: colors?.text,
          border: colors?.border,
          inputBackground: colors?.inputBackground,
          primaryFocus: colors?.primaryFocus,
          // Those of the theme belong to its own `primary`
          buttonHover:
            colors?.primary &&
            'color-mix(in srgb, var(--primary) 7%, #FFF 93%)',
          buttonActive:
            colors?.primary &&
            'color-mix(in srgb, var(--primary) 18%, #FFF 82%)',
        }}
        transition=".25s"
        type={type}
        typography={typography}
        {...props}
      >
        <Flex
          alignItems="center"
          gap={loading ? '8px' : { default: '4px', primary: '6px' }[variant]}
          justifyContent="center"
          maxW="100%"
          // As tall on a narrow screen, where its text is smaller. A height that is given wins
          minH={
            size === 'xl'
              ? ['20px', null, null, null, '22px']
              : variant === 'default' && '18px'
          }
          mx="auto"
          styleOrder={1}
          w="fit-content"
        >
          {(icon || loading) && (
            <Center
              aria-hidden={loading || undefined}
              boxSize={loading ? '20px' : '24px'}
              flexShrink="0"
              // The text says how tall the button is
              my="-4px"
              role="presentation"
              selectors={{ '&>svg': { color: 'inherit' } }}
              styleOrder={1}
              // Its spinner would have the color of its background
              styleVars={{
                primary:
                  loading && variant === 'primary' ? '#FFFFFF' : undefined,
              }}
            >
              {loading ? <IconSpinner type={loadingSpinner} /> : icon}
            </Center>
          )}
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
            lineHeight="1.2"
            minH="1.2em"
            minW="0"
            styleOrder={1}
          >
            {children}
          </Box>
        </Flex>
      </DevupButton>
    )
  },
)
