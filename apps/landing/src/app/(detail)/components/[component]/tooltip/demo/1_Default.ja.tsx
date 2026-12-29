import { Button, Tooltip } from '@devup-ui/components'
import { Center } from '@devup-ui/react'

export default function Default() {
  return (
    <Center pt="48px">
      <Tooltip content="リンクをクリップボードにコピーします">
        <Button>リンクをコピー</Button>
      </Tooltip>
    </Center>
  )
}
