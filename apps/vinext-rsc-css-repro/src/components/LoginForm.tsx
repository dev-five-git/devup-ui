'use client'

import { useState } from 'react'

import { Remaining } from './Remaining'

export function LoginForm() {
  const [count, setCount] = useState(0)
  return (
    <button onClick={() => setCount(count + 1)} type="button">
      {count}
      <Remaining />
    </button>
  )
}
