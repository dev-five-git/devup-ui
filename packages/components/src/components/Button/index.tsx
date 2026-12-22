import {
  Box,
  Button as DevupButton,
  Center,
  css,
  type DevupThemeTypography,
} from '@devup-ui/react'
import { clsx } from 'clsx'
import { forwardRef } from 'react'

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
  size?: 'sm' | 'md' | 'lg'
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
    return (
      <DevupButton
        ref={ref}
        _active={
          {
            primary: {
              bg: `color-mix(in srgb, var(--primary, #674DC7) 100%, #000 30%)`,
            },
            default: {
              bg: {
                true: 'var(--error, #D52B2E)',
                false: `color-mix(in srgb, var(--primary, #674DC7) 20%, #FFF 80%)`,
              }[danger.toString()],
              border: {
                true: '1px solid var(--error, #D52B2E)',
                false: '1px solid var(--primary, #674DC7)',
              }[danger.toString()],
              color: 'var(--text, #272727)',
            },
          }[variant]
        }
        _disabled={
          {
            primary: {
              color: '#D6D7DE',
              bgColor: '#F0F0F3',
              cursor: 'not-allowed',
            },
            default: {
              color: '#D6D7DE',
              bgColor: '#F0F0F3',
              cursor: 'not-allowed',
              borderColor: 'var(--border, #E4E4E4)',
            },
          }[variant]
        }
        _focusVisible={{
          outline: '2px solid',
          outlineColor: {
            primary: 'var(--primaryFocus, #9385D3)',
            default: {
              true: 'var(--error, #D52B2E)',
              false: 'var(--primaryFocus, #9385D3)',
            }[danger.toString()],
          }[variant],
        }}
        // A touch leaves hover behind
        _media={{
          '(hover: hover)': {
            selectors: {
              '&:hover:not(:active, :disabled)': {
                primary: {
                  bg: `color-mix(in srgb, var(--primary, #674DC7) 100%, #000 15%)`,
                },
                default: {
                  borderColor: {
                    true: 'var(--error, #D52B2E)',
                    false: 'var(--primary, #674DC7)',
                  }[danger.toString()],
                  bg:
                    !danger &&
                    `color-mix(in srgb, var(--primary, #674DC7) 10%, #FFF 90%)`,
                },
              }[variant],
            },
          },
        }}
        _themeDark={{
          _active: {
            primary: {
              bg: `color-mix(in srgb, var(--primary, #8163E1) 100%, #FFF 30%);`,
            },
            default: {
              bg: {
                true: 'var(--error, #FF5B5E)',
                false: 'var(--primary, #8163E1)',
              }[danger.toString()],
              color: 'var(--text, #F6F6F6)',
            },
          }[variant],
          _disabled: {
            primary: {
              color: '#373737',
              bgColor: '#47474A',
              borderColor: 'transparent',
            },
            default: {
              color: '#373737',
              bgColor: '#47474A',
              borderColor: 'transparent',
            },
          }[variant],
          _media: {
            '(hover: hover)': {
              selectors: {
                '&:hover:not(:active, :disabled)': {
                  primary: {
                    bg: `color-mix(in srgb, var(--primary, #8163E1) 100%, #FFF 15%);`,
                    outlineColor: `var(--primary, #8163E1)`,
                  },
                  default: {
                    borderColor: {
                      true: 'var(--error, #FF5B5E)',
                      false: 'var(--primary, #8163E1)',
                    }[danger.toString()],
                    bg:
                      !danger &&
                      `color-mix(in srgb, var(--primary, #8163E1) 10%, var(--inputBackground, var(--inputBg, #2E2E2E)) 90%)`,
                  },
                }[variant],
              },
            },
          },
          _focusVisible: {
            outlineColor: {
              primary: 'var(--primaryFocus, #927CE4)',
              default: {
                true: 'var(--error, #FF5B5E)',
                false: 'var(--primaryFocus, #927CE4)',
              }[danger.toString()],
            }[variant],
          },
          bg: {
            primary: 'var(--primary, #8163E1)',
            default: 'var(--inputBackground, var(--inputBg, #2E2E2E))',
          }[variant],
        }}
        aria-busy={loading || undefined}
        aria-disabled={blocked || undefined}
        bg={
          {
            primary: 'var(--primary, #674DC7)',
            default: 'var(--inputBackground, var(--inputBg, #FFF))',
          }[variant]
        }
        border={
          {
            primary: 'none',
            default: '1px solid var(--border, #E4E4E4)',
          }[variant]
        }
        borderRadius={
          {
            primary: '8px',
            default: '10px',
          }[variant]
        }
        boxSizing="border-box"
        className={clsx(pageFont, className)}
        color={
          {
            primary: '#FFF',
            default: {
              true: 'var(--error, #D52B2E)',
              false: 'var(--text, #272727)',
            }[danger.toString()],
          }[variant]
        }
        cursor="pointer"
        disabled={blocked}
        fontSize={
          {
            default: ['14px', null, null, null, '15px'],
            primary: ['15px', null, null, null, '16px'],
          }[variant]
        }
        fontWeight={700}
        letterSpacing={
          {
            default: ['-0.02em', null, null, null, '-0.03em'],
            primary: ['0px', null, null, null, '-0.01em'],
          }[variant]
        }
        outlineOffset="2px"
        pos="relative"
        px={
          {
            false: { sm: '12px', md: '16px', lg: '20px' }[size],
            true: { sm: '24px', md: '28px', lg: '32px' }[size],
          }[(!!(icon || loading)).toString()]
        }
        py={{ sm: '8px', md: '10px', lg: '12px' }[size]}
        styleOrder={1}
        styleVars={{
          primary: colors?.primary,
          error: colors?.error,
          text: colors?.text,
          border: colors?.border,
          inputBackground: colors?.inputBackground,
          primaryFocus: colors?.primaryFocus,
        }}
        transition=".25s"
        type={type}
        typography={typography}
        {...props}
      >
        <Box maxW="100%" mx="auto" pos="relative" w="fit-content">
          {(icon || loading) && (
            <Center
              boxSize="24px"
              left="4px"
              pos="absolute"
              role="presentation"
              selectors={{ '&>svg': { color: 'inherit' } }}
              // Its spinner would have the color of its background, which a primary one keeps
              // while it is not disabled
              styleVars={{
                primary:
                  loading && !blocked && variant === 'primary'
                    ? '#FFFFFF'
                    : undefined,
              }}
              top="50%"
              transform="translate(-100%, -50%)"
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
            transform={!!(icon || loading) && 'translateX(8px)'}
          >
            {children}
          </Box>
          {loading && (
            <Box
              as="span"
              clipPath="inset(50%)"
              h="1px"
              overflow="hidden"
              pos="absolute"
              role="status"
              w="1px"
            >
              {loadingLabel}
            </Box>
          )}
        </Box>
      </DevupButton>
    )
  },
)
