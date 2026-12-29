'use client'
import { useRouter } from 'next/navigation'

import { searchFor, stopTyping } from '@/utils/search-modal'

import { HeaderInput } from '../Header/HeaderInput'

/** Out of the component, as one made in each render would put the query of the address over what is typed */
function start(input: HTMLInputElement | null) {
  if (input) {
    input.focus()
    const query = new URLSearchParams(window.location.search).get('query')
    if (query) input.value = query
  }
  return stopTyping
}

export function SearchInput() {
  const router = useRouter()
  return (
    <HeaderInput
      ref={start}
      onChange={(event) => {
        searchFor(router, event.target.value)
      }}
    />
  )
}
