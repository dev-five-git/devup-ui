import { Box, css, keyframes } from '@devup-ui/react'

const turn = keyframes({
  from: { transform: 'rotate(0deg)' },
  to: { transform: 'rotate(360deg)' },
})

/** An arc that gets longer as a file is sent, and turns while there is no telling how far it is */
export function Ring({
  name,
  progress,
  size,
}: {
  name: string
  progress: number | 'unknown'
  size: 16 | 24
}) {
  const known = progress !== 'unknown'
  const share = known ? Math.min(Math.max(progress, 0), 1) : 0.64
  return (
    <Box
      animation={known ? 'none' : `${turn} 1s linear infinite`}
      aria-label={name}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={known ? Math.round(share * 100) : undefined}
      as="span"
      display="flex"
      flexShrink="0"
      role="progressbar"
      styleOrder={1}
    >
      <svg
        aria-hidden
        fill="none"
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        width={size}
      >
        <circle
          className={css({
            _motionReduce: { transition: 'none' },
            stroke:
              'light-dark(var(--primaryLine, var(--primary, #634AF8)), var(--primaryText, var(--primary, #9E95FF)))',
            styleOrder: 1,
            transition: 'stroke-dashoffset 200ms ease-out',
          })}
          cx={size / 2}
          cy={size / 2}
          pathLength={1}
          r={size === 24 ? 9.75 : 6.25}
          strokeDasharray="1"
          strokeWidth="1.5"
          style={{ strokeDashoffset: 1 - share }}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
    </Box>
  )
}
