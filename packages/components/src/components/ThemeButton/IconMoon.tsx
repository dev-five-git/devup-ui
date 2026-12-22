import type { ComponentProps } from 'react'

export function IconMoon(props: ComponentProps<'svg'>) {
  return (
    <svg
      aria-hidden
      fill="none"
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <path
        d="M3 12C3 7.04 7.02 3.01 11.99 3.01L13.54 3.01L12.76 4.36C12.24 5.26 11.99 6.33 11.99 7.51C11.99 8.44 12.19 9.35 12.59 10.19C12.98 11.03 13.56 11.77 14.28 12.36C15 12.96 15.84 13.38 16.74 13.61C17.64 13.83 18.58 13.86 19.49 13.68L21 13.39L20.51 14.85C19.32 18.41 15.96 20.99 11.99 20.99C7.02 20.99 3 16.96 3 12Z"
        fill="currentColor"
      />
    </svg>
  )
}
