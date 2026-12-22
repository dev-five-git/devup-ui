/** Three bars, or a cross to put away what they open */
export function IconBars({ cross = false }: { cross?: boolean }) {
  return (
    <svg
      aria-hidden
      fill="none"
      height="32"
      viewBox="0 0 32 32"
      width="32"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d={cross ? 'M8 8L24 24M24 8L8 24' : 'M6 9H26M6 16H26M6 23H26'}
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="2"
      />
    </svg>
  )
}
