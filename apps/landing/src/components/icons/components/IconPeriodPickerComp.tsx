'use client'

import { css, useTheme } from '@devup-ui/react'
import { SVGProps } from 'react'

const DAYS = Array.from({ length: 28 }, (_, index) => index)
const [START, END] = [9, 18]

export default function IconPeriodPickerComp({
  className,
  ...props
}: SVGProps<SVGSVGElement>) {
  const theme = useTheme()
  const light = theme === 'light'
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
        height="83"
        rx="7.5"
        stroke={light ? '#C8C7D1' : '#4D4C53'}
        width="99"
        x="80.5"
        y="28.5"
      />
      {/* The days between, in one band a week */}
      <path
        d="M114 52H170V64H114ZM90 64H146V76H90Z"
        fill={light ? '#E3E0F2' : '#3A3650'}
        transform="translate(0 2)"
      />
      {DAYS.map((day) => (
        <rect
          key={day}
          className={
            day === START || day === END ? css({ fill: '$text' }) : undefined
          }
          fill={light ? '#C9C9C9' : '#636363'}
          height="8"
          opacity={day === START || day === END ? 1 : 0.7}
          rx="2"
          width="8"
          x={90 + (day % 7) * 12}
          y={44 + Math.floor(day / 7) * 12}
        />
      ))}
    </svg>
  )
}
