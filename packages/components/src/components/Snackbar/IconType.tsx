import type { SnackbarType } from '../../contexts/useSnackbar'

export function IconType({ type }: { type: SnackbarType }) {
  return (
    <svg
      aria-hidden
      fill="none"
      height="24"
      viewBox="0 0 24 24"
      width="24"
      xmlns="http://www.w3.org/2000/svg"
    >
      <circle cx="12" cy="12" fill="currentColor" r="10" />
      {type === 'warning' ? (
        <path
          d="M10.3 7.3C10.3 6.9 10.6 6.6 11 6.6H13C13.4 6.6 13.7 6.9 13.7 7.3L13.3 13.6C13.3 13.9 13 14.1 12.7 14.1H11.3C11 14.1 10.7 13.9 10.7 13.6L10.3 7.3ZM13.5 16.9C13.5 17.73 12.83 18.4 12 18.4C11.17 18.4 10.5 17.73 10.5 16.9C10.5 16.07 11.17 15.4 12 15.4C12.83 15.4 13.5 16.07 13.5 16.9Z"
          fill="#FFFFFF"
        />
      ) : (
        <path
          d={
            type === 'success'
              ? 'M8 11.2L11.5 14.75L16.7 8.9'
              : 'M7.95 7.95L16.05 16.05M16.05 7.95L7.95 16.05'
          }
          stroke="#FFFFFF"
          strokeWidth="2.4"
        />
      )}
    </svg>
  )
}
