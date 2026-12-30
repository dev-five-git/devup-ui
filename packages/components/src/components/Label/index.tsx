import { Box, Button, type DevupThemeTypography, Flex } from '@devup-ui/react'
import { type ComponentProps, forwardRef, type ReactNode } from 'react'

import { IconInfo } from '../../utils/icons'
import { Tooltip, type TooltipPlacement } from '../Tooltip'

export interface LabelProps extends ComponentProps<'label'> {
  /** Whether there is a star after it, for a field that has to be filled in. The field needs `required` of its own */
  required?: boolean
  /** Explains the field in a tooltip, opened from an info icon next to the label */
  help?: ReactNode
  /** The accessible name of the info icon */
  helpLabel?: string
  /** Where the tooltip appears around the info icon */
  helpPlacement?: TooltipPlacement
  typography?: keyof DevupThemeTypography
  classNames?: {
    container?: string
    icon?: string
  }
  colors?: {
    text?: string
    icon?: string
  }
}

/** A text label for a form field, linked to it with `htmlFor` or by wrapping it */
export const Label = forwardRef<HTMLLabelElement, LabelProps>(function Label(
  {
    children,
    required = false,
    help,
    helpLabel = 'Help',
    helpPlacement = 'top',
    typography,
    classNames,
    colors,
    ...props
  },
  ref,
) {
  const label = (
    <Box
      ref={ref}
      as="label"
      color="var(--text, light-dark(#1B1B21, #FAFAFB))"
      fontSize="14px"
      fontWeight="600"
      letterSpacing="-0.02em"
      lineHeight="20px"
      // Beside its icon it gets as narrow as there is room for
      minW={help ? '0' : undefined}
      // Not `anywhere`, which lets what is beside it squeeze it to one letter in a line
      overflowWrap="break-word"
      selectors={{ '&:lang(ja)': { letterSpacing: '0', wordBreak: 'normal' } }}
      styleOrder={1}
      styleVars={{ text: colors?.text }}
      typography={typography}
      wordBreak="keep-all"
      {...props}
    >
      {children}
      {required && (
        // The field says so by itself
        <Box
          aria-hidden
          as="span"
          color="var(--error, light-dark(#DB0F50, #FA6F84))"
          ml="4px"
          styleOrder={1}
        >
          *
        </Box>
      )}
    </Box>
  )
  if (!help) return label

  // The icon stays outside the label, or its name would join the field's name
  return (
    <Flex
      alignItems="center"
      className={classNames?.container}
      gap="4px"
      maxW="100%"
      styleOrder={1}
      w="fit-content"
    >
      {label}
      <Tooltip content={help} placement={helpPlacement}>
        <Button
          // Room to press around the small icon
          _before={{ content: '""', inset: '-4px', pos: 'absolute' }}
          _focusVisible={{
            outline:
              '2px solid var(--primaryFocus, var(--primaryLine, var(--primary, light-dark(#634AF8, #7B6CFE))))',
            outlineOffset: '2px',
          }}
          aria-label={helpLabel}
          bg="transparent"
          border="none"
          borderRadius="50%"
          boxSize="16px"
          className={classNames?.icon}
          color="var(--inputIcon, light-dark(#75757F, #93939B))"
          cursor="pointer"
          display="flex"
          p="0"
          pos="relative"
          styleOrder={1}
          styleVars={{ inputIcon: colors?.icon }}
          type="button"
        >
          <IconInfo />
        </Button>
      </Tooltip>
    </Flex>
  )
})
