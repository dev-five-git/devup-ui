'use client'

import { Button, ProgressBar } from '@devup-ui/components'
import { Flex, VStack } from '@devup-ui/react'
import { useEffect, useState } from 'react'

const LABELS = {
  error: 'The connection was lost',
  progress: 'Uploading the files',
  success: 'All files are uploaded',
}

/**
 * **Status**
 * A bar turns green, with a check, once it is full. Use `status="error"` for one that failed, and `status="progress"` for one that is full and not done yet.
 */
export default function Status() {
  const [value, setValue] = useState(0)
  const [fails, setFails] = useState(false)
  const status =
    value === 100 ? 'success' : fails && value >= 40 ? 'error' : 'progress'
  const running = value > 0 && status === 'progress'

  useEffect(() => {
    if (!running) return
    const timer = setTimeout(() => setValue((now) => now + 10), 300)
    return () => clearTimeout(timer)
  }, [running, value])

  const start = (fail: boolean) => {
    setFails(fail)
    setValue(10)
  }
  return (
    <VStack gap="16px">
      <ProgressBar label={LABELS[status]} status={status} value={value} />
      <Flex gap="8px">
        <Button disabled={running} onClick={() => start(false)}>
          Upload
        </Button>
        <Button disabled={running} onClick={() => start(true)}>
          Upload and fail
        </Button>
      </Flex>
    </VStack>
  )
}
