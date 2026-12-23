'use client'

import { css, useTheme } from '@devup-ui/react'
import { SVGProps } from 'react'

export default function IconTimePickerComp({
  className,
  ...props
}: SVGProps<SVGSVGElement>) {
  const theme = useTheme()
  const value = theme === 'light' ? '#C9C9C9' : '#636363'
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
        height="95"
        rx="7.5"
        stroke={theme === 'light' ? '#C8C7D1' : '#4D4C53'}
        width="99"
        x="80.5"
        y="22.5"
      />
      {[94, 122, 150].map((x) => (
        <g key={x}>
          <rect
            fill={value}
            height="6"
            opacity="0.7"
            rx="2"
            width="12"
            x={x + 2}
            y="37"
          />
          <rect
            className={css({ fill: '$text' })}
            height="8"
            rx="2"
            width="16"
            x={x}
            y="66"
          />
          <rect
            fill={value}
            height="6"
            opacity="0.7"
            rx="2"
            width="12"
            x={x + 2}
            y="97"
          />
        </g>
      ))}
      {[116, 144].flatMap((x) =>
        [68, 72].map((y) => (
          <circle key={`${x} ${y}`} cx={x} cy={y} fill={value} r="1" />
        )),
      )}
      <path
        d="M88 56H172M88 84H172"
        stroke={theme === 'light' ? '#C8C7D1' : '#4D4C53'}
      />
    </svg>
  )
}
