'use client'

import { css, useTheme } from '@devup-ui/react'
import { SVGProps } from 'react'

export default function IconTableComp({
  className,
  ...props
}: SVGProps<SVGSVGElement>) {
  const light = useTheme() === 'light'
  return (
    <svg
      className={className}
      fill="none"
      height="140"
      viewBox="0 0 259 140"
      width="259"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <rect
        fill={light ? '#FFF' : '#2A2A2E'}
        height="92"
        rx="10"
        stroke={light ? '#C8C7D1' : '#636269'}
        width="180"
        x="39.5"
        y="24"
      />
      <path
        d="M39.5 34a10 10 0 0 1 10-10h160a10 10 0 0 1 10 10v13h-180z"
        fill={light ? '#E9E8EE' : '#4D4C53'}
      />
      <path d="M40 70h179M40 93h179" stroke={light ? '#E9E8EE' : '#4D4C53'} />
      {[35.5, 58.5, 81.5, 104.5].map((y, index) => (
        <g key={y} className={css({ fill: '$text' })} opacity={index ? 1 : 0.4}>
          <rect height="6" rx="2" width="44" x="52" y={y - 3} />
          <rect height="6" opacity="0.4" rx="2" width="28" x="122" y={y - 3} />
          <rect height="6" opacity="0.4" rx="2" width="30" x="177" y={y - 3} />
        </g>
      ))}
    </svg>
  )
}
