/** A check in the middle of a box of 20px, larger where there is no box around it */
export function CheckIcon({ alone }: { alone: boolean }) {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="20"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 20 20"
      width="20"
    >
      <path
        d={
          alone ? 'M4.3 10.1L8.2 14L15.7 6.5' : 'M5.15 10.2L8.45 13.5L14.85 7.1'
        }
      />
    </svg>
  )
}
