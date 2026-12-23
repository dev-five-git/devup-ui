/** In the main color, or in the color of the text while it cannot be pressed */
export function IconClock({ disabled }: { disabled: boolean }) {
  return (
    <svg
      aria-hidden
      fill="none"
      height="24"
      style={{ flexShrink: 0 }}
      viewBox="0 0 24 24"
      width="24"
      xmlns="http://www.w3.org/2000/svg"
    >
      <circle
        cx="12"
        cy="12"
        fill={
          disabled
            ? 'currentColor'
            : 'var(--timeIcon, var(--primary, light-dark(#674DC7, #8163E1)))'
        }
        r="10"
      />
      <path
        d="M10.75 7.5h2.5v4.375l3.5 2.625-1.5 2-4.5-3.375V7.5Z"
        // The field shows through one that is disabled
        fill={
          disabled
            ? 'var(--inputDisabledBackground, var(--inputDisabledBg, light-dark(#F0F0F3, #414244)))'
            : '#FFF'
        }
      />
    </svg>
  )
}
