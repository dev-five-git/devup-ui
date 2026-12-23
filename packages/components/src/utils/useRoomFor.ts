import { useSyncExternalStore } from 'react'

const subscribe = (onChange: () => void) => {
  window.addEventListener('resize', onChange)
  return () => window.removeEventListener('resize', onChange)
}

/** Whether the window is at least so many pixels wide, for what is there in a browser alone, such as a popup */
export function useRoomFor(width: number): boolean {
  return useSyncExternalStore(subscribe, () => window.innerWidth >= width)
}
