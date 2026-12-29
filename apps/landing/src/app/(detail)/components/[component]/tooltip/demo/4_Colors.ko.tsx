import { Button, Tooltip } from '@devup-ui/components'
import { Center } from '@devup-ui/react'

const PRIMARY = 'var(--primary, #634AF8)'
const ON_PRIMARY = 'var(--onPrimary, #FFF)'

export default function Colors() {
  return (
    <Center pt="48px">
      <Tooltip
        closeDelay={300}
        colors={{ background: PRIMARY, text: ON_PRIMARY }}
        content="1분 전에 저장했습니다"
        openDelay={0}
      >
        <Button>저장됨</Button>
      </Tooltip>
    </Center>
  )
}
