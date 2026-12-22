import type { ComponentProps } from 'react'

const PATHS = {
  previous: 'M31 36L19 24L31 12',
  next: 'M19 12L31 24L19 36',
  first: 'M36 36L24 24L36 12M24 36L12 24L24 12',
  last: 'M12 12L24 24L12 36M24 12L36 24L24 36',
}

export type ChevronTo = keyof typeof PATHS

export function IconChevron({
  to,
  ...props
}: ComponentProps<'svg'> & { to: ChevronTo }) {
  return (
    <svg
      aria-hidden
      fill="none"
      height="18"
      viewBox="0 0 48 48"
      width="18"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <path
        d={PATHS[to]}
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="4"
      />
    </svg>
  )
}
