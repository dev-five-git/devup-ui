const DOTS = [6.74, 10.75, 14.76].flatMap((x) => [9.5, 14].map((y) => [x, y]))

/** In colors of its own, or in the color of the text while it cannot be pressed */
export function IconCalendar({ disabled = false }: { disabled?: boolean }) {
  return (
    <svg
      aria-hidden
      fill="none"
      height="24"
      viewBox="0 0 24 24"
      width="24"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect
        fill={disabled ? 'currentColor' : 'var(--dateIcon, #F4868F)'}
        height="17"
        rx="2"
        width="19"
        x="2.5"
        y="4.02"
      />
      {[7, 15].map((x) => (
        <rect
          key={x}
          fill={disabled ? 'currentColor' : '#707070'}
          height="3"
          rx="0.5"
          width="2"
          x={x}
          y="3.02"
        />
      ))}
      {DOTS.map(([x, y]) => (
        <rect
          key={`${x} ${y}`}
          // The field shows through one that is disabled
          fill={
            disabled
              ? 'var(--inputDisabledBackground, var(--inputDisabledBg, light-dark(#F0F0F3, #414244)))'
              : '#FFF'
          }
          height="2.5"
          rx="0.5"
          width="2.5"
          x={x}
          y={y}
        />
      ))}
    </svg>
  )
}
