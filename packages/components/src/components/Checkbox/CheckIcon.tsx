import { css } from '@devup-ui/react'

/** A check, or a line for some of many, in the middle of a box of 20px; larger where there is no box around it */
export function CheckIcon({
  alone,
  mixed = false,
  drawn = false,
}: {
  alone: boolean
  mixed?: boolean
  /** Its line is as long as 1, for the dashes that draw it */
  drawn?: boolean
}) {
  return (
    <svg
      aria-hidden="true"
      // On a line of text, it would be lower the higher that line is
      className={css({ display: 'block', styleOrder: 1 })}
      fill="none"
      height="20"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 20 20"
      width="20"
    >
      <path
        d={
          mixed
            ? alone
              ? 'M4.3 10H15.7'
              : 'M5.5 10H14.5'
            : alone
              ? 'M4.3 10.1L8.2 14L15.7 6.5'
              : 'M5.15 10.2L8.45 13.5L14.85 7.1'
        }
        pathLength={drawn ? 1 : undefined}
      />
    </svg>
  )
}
