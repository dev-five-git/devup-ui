'use client'

import { css, useTheme } from '@devup-ui/react'
import { SVGProps } from 'react'

export default function IconSegmentedControlComp({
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
        fill={light ? '#E9E8EE' : '#2A2A2E'}
        height="40"
        rx="10"
        width="180"
        x="39.5"
        y="50"
      />
      <rect
        fill={light ? '#FFF' : '#4D4C53'}
        height="31"
        rx="7"
        stroke={light ? '#C8C7D1' : '#636269'}
        width="56"
        x="101.5"
        y="54.5"
      />
      {[58, 116, 174].map((x) => (
        <rect
          key={x}
          className={css({ fill: '$text' })}
          height="8"
          opacity={x === 116 ? 1 : 0.4}
          rx="2"
          width="27"
          x={x}
          y="66"
        />
      ))}
    </svg>
  )
}
