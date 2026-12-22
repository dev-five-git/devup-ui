import type { ComponentProps } from 'react'

export function IconArrow({
  small = false,
  ...props
}: ComponentProps<'svg'> & { small?: boolean }) {
  const size = small ? 16 : 24
  return (
    <svg
      aria-hidden
      fill="none"
      height={size}
      viewBox={small ? '2 2 20 20' : '0 0 24 24'}
      width={size}
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <path
        d="M7.75 9.75L12 14L16.25 9.75"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
    </svg>
  )
}
