import { Box, Button, type DevupThemeTypography, Flex } from '@devup-ui/react'
import { type ComponentProps, forwardRef, type ReactNode } from 'react'

import { IconInfo } from '../../utils/icons'
import { Tooltip, type TooltipPlacement } from '../Tooltip'

export interface LabelProps extends ComponentProps<'label'> {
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
      fontSize={['14px', null, null, null, '15px']}
      fontWeight="400"
      letterSpacing="-0.03em"
      lineHeight="1.2"
      styleOrder={1}
      styleVars={{ text: colors?.text }}
      typography={typography}
      {...props}
    />
  )
  if (!help) return label

  // The icon stays outside the label, or its name would join the field's name
  return (
    <Flex
      alignItems="center"
      className={classNames?.container}
      gap="4px"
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
              '2px solid var(--primaryFocus, light-dark(#9385D3, #927CE4))',
          }}
          aria-label={helpLabel}
          bg="transparent"
          border="none"
          borderRadius="50%"
          boxSize="16px"
          className={classNames?.icon}
          color="var(--inputCaption, light-dark(#595963, #D4D4D9))"
          cursor="pointer"
          display="flex"
          p="0"
          pos="relative"
          styleOrder={1}
          styleVars={{ inputCaption: colors?.icon }}
          type="button"
        >
          <IconInfo />
        </Button>
      </Tooltip>
    </Flex>
  )
})
