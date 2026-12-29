import { Button, Tooltip } from '@devup-ui/components'
import { Center } from '@devup-ui/react'

export default function Default() {
  return (
    <Center pt="48px">
      <Tooltip content="링크를 클립보드에 복사합니다">
        <Button>링크 복사</Button>
      </Tooltip>
    </Center>
  )
}
