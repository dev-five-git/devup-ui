const ICONS = {
  previous: { d: 'M14.86 6.14L9.14 12L14.86 17.86', size: 24, stroke: 2.28 },
  next: { d: 'M9.14 6.14L14.86 12L9.14 17.86', size: 24, stroke: 2.28 },
  down: { d: 'M4.11 6.11L8 9.89L11.89 6.11', size: 16, stroke: 1.55 },
}

export function IconChevron({ to }: { to: keyof typeof ICONS }) {
  const { d, size, stroke } = ICONS[to]
  return (
    <svg
      aria-hidden
      fill="none"
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      width={size}
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d={d}
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={stroke}
      />
    </svg>
  )
}
