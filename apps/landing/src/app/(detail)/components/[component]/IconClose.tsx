interface IconCloseProps {
  /** As large as it is drawn, so that its lines are 1.5px thick in any size */
  size: 16 | 20 | 24
}

export default function IconClose({ size }: IconCloseProps) {
  const [near, far] = [size / 4, (size * 3) / 4]
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height={size}
      stroke="currentColor"
      strokeLinecap="round"
      strokeWidth="1.5"
      viewBox={`0 0 ${size} ${size}`}
      width={size}
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d={`M${near} ${near}L${far} ${far}M${far} ${near}L${near} ${far}`}
      />
    </svg>
  )
}
