'use client'

import { Button, ProgressBar } from '@devup-ui/components'
import { Flex, VStack } from '@devup-ui/react'
import { useEffect, useState } from 'react'

const LABELS = {
  error: '연결이 끊겼습니다',
  progress: '파일을 올리고 있습니다',
  success: '파일을 모두 올렸습니다',
}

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
          올리기
        </Button>
        <Button disabled={running} onClick={() => start(true)}>
          실패해 보기
        </Button>
      </Flex>
    </VStack>
  )
}
