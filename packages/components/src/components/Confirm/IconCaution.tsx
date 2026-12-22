import type { ComponentProps } from 'react'

export function IconCaution(props: ComponentProps<'svg'>) {
  return (
    <svg
      aria-hidden
      fill="none"
      height="32"
      viewBox="0 0 32 32"
      width="32"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <circle cx="16" cy="16" fill="currentColor" r="13.33" />
      <path
        d="M13.34 9.1C13.28 8.5 13.75 8 14.35 8H17.65C18.25 8 18.72 8.5 18.66 9.1L17.92 17.77C17.87 18.28 17.44 18.67 16.93 18.67H15.07C14.56 18.67 14.13 18.28 14.08 17.77L13.34 9.1ZM18 22C18 23.1 17.1 24 16 24C14.9 24 14 23.1 14 22C14 20.9 14.9 20 16 20C17.1 20 18 20.9 18 22Z"
        fill="#FFFFFF"
      />
    </svg>
  )
}
