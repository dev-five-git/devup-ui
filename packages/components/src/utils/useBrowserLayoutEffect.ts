import { useEffect, useLayoutEffect } from 'react'

/** `useLayoutEffect` in the browser. React 18 warns about layout effects on the server, where there is no layout */
export const useBrowserLayoutEffect =
  typeof window === 'undefined' ? useEffect : useLayoutEffect
