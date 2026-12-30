import { Box, css, Flex } from '@devup-ui/react'
import { type ComponentProps, forwardRef, type ReactNode, useId } from 'react'

import { IconCircleAlert, IconCircleCheck } from '../../utils/icons'

export interface ProgressBarProps extends Omit<
  ComponentProps<'div'>,
  'children' | 'role'
> {
  /** How much is done, between 0 and `max` */
  value: number
  /** The value that means done, 100 by default; the number of steps for the `step` variant, 6 by default */
  max?: number
  /** One continuous bar, or one segment per step */
  variant?: 'bar' | 'step'
  /** What is being done, above the bar. It names the bar, unless `aria-label` does */
  label?: ReactNode
  /** `success` is green with a check, and `error` red with a sign. Without it, a `bar` is a success once it is full */
  status?: 'progress' | 'success' | 'error'
  /** Shows the progress above the bar: `3 / 6` for steps, `50%` for a bar. It is shown with a `label` unless it is `false` */
  showValue?: boolean
  classNames?: {
    track?: string
    indicator?: string
    label?: string
    value?: string
  }
  colors?: {
    primary?: string
    success?: string
    error?: string
    track?: string
    text?: string
  }
}

const TRACK = 'var(--track, var(--border, light-dark(#E6E6E9, #43434C)))'

/** Progress of a task or a multi-step flow, exposed as a `progressbar` */
export const ProgressBar = forwardRef<HTMLDivElement, ProgressBarProps>(
  function ProgressBar(
    {
      value,
      variant = 'bar',
      max: maxProp = variant === 'step' ? 6 : 100,
      label,
      status: statusProp,
      showValue = !!label,
      classNames,
      colors,
      'aria-label': ariaLabel,
      'aria-labelledby': labelledBy,
      ...props
    },
    ref,
  ) {
    const labelId = useId()
    const isStep = variant === 'step'
    // A step count is whole; a non-positive or missing max would divide by zero
    const max = Math.max(isStep ? Math.floor(maxProp) : maxProp, 0) || 1
    const current = Math.min(Math.max(value || 0, 0), max)
    const filledSteps = Math.floor(current)
    const percent = (current / max) * 100
    const status =
      statusProp ?? (!isStep && current === max ? 'success' : 'progress')
    const fill = {
      progress: 'var(--primaryLine, var(--primary, #634AF8))',
      success: 'var(--success, light-dark(#008D6E, #21AC88))',
      error: 'var(--errorSolid, var(--error, #DB0F50))',
    }[status]
    const steps = `${filledSteps} / ${max}`
    const sign =
      status === 'success' ? (
        <IconCircleCheck
          className={css({
            color: 'var(--success, light-dark(#008D6E, #21AC88))',
            my: '2px',
          })}
        />
      ) : status === 'error' ? (
        <IconCircleAlert
          className={css({
            color: 'var(--error, light-dark(#DB0F50, #FA6F84))',
            my: '2px',
          })}
        />
      ) : null

    return (
      <Box
        ref={ref}
        aria-label={ariaLabel}
        aria-labelledby={
          labelledBy ?? (label && !ariaLabel ? labelId : undefined)
        }
        aria-valuemax={max}
        aria-valuemin={0}
        aria-valuenow={isStep ? filledSteps : current}
        aria-valuetext={isStep ? steps : undefined}
        role="progressbar"
        styleVars={{
          primary: colors?.primary,
          onPrimary: colors?.primary && 'initial',
          primaryLine: colors?.primary && 'initial',
          success: colors?.success,
          error: colors?.error,
          errorSolid: colors?.error,
          track: colors?.track,
          text: colors?.text,
          caption: colors?.text,
        }}
        {...props}
      >
        {(label || showValue) && (
          <Flex
            fontSize="14px"
            gap="8px"
            justifyContent="space-between"
            letterSpacing="-0.02em"
            lineHeight="20px"
            mb="8px"
            selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
            styleOrder={1}
          >
            {label && (
              <Flex gap="8px" minW="0" styleOrder={1}>
                {sign}
                <Box
                  className={classNames?.label}
                  color="var(--text, light-dark(#1B1B21, #FAFAFB))"
                  fontWeight="400"
                  id={labelId}
                  minW="0"
                  overflowWrap="anywhere"
                  // Korean goes to the next line between words. Japanese has no spaces, and does between letters
                  selectors={{ '&:lang(ja)': { wordBreak: 'normal' } }}
                  styleOrder={1}
                  wordBreak="keep-all"
                >
                  {label}
                </Box>
              </Flex>
            )}
            {showValue && (
              <Flex
                aria-hidden
                flexShrink="0"
                gap="8px"
                ml="auto"
                styleOrder={1}
              >
                {!label && sign}
                <Box
                  as="span"
                  className={classNames?.value}
                  color="var(--caption, light-dark(#595963, #D4D4D9))"
                  fontWeight="600"
                  styleOrder={1}
                >
                  {isStep ? steps : `${Math.round(percent)}%`}
                </Box>
              </Flex>
            )}
          </Flex>
        )}
        {isStep ? (
          <Flex gap="4px" styleOrder={1}>
            {Array.from({ length: max }, (_, index) => (
              <Box
                key={index}
                _motionReduce={{ transition: 'none' }}
                bg={index < filledSteps ? fill : TRACK}
                borderRadius="4px"
                className={
                  index < filledSteps
                    ? classNames?.indicator
                    : classNames?.track
                }
                data-filled={index < filledSteps || undefined}
                flex="1"
                h="8px"
                styleOrder={1}
                transition="background-color 0.2s ease-in-out"
              />
            ))}
          </Flex>
        ) : (
          <Box
            bg={TRACK}
            borderRadius="4px"
            className={classNames?.track}
            h="8px"
            overflow="hidden"
            styleOrder={1}
          >
            <Box
              _motionReduce={{ transition: 'none' }}
              bg={fill}
              borderRadius="4px"
              className={classNames?.indicator}
              h="100%"
              styleOrder={1}
              transition="width 0.2s ease-in-out, background-color 0.2s ease-in-out"
              w={`${percent}%`}
            />
          </Box>
        )}
      </Box>
    )
  },
)
