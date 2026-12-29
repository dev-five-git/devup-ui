import { ColorPicker, Label } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

export default function Default() {
  return (
    <Flex flexDirection="column" gap="8px">
      <Label htmlFor="brand">브랜드 색</Label>
      <ColorPicker
        defaultValue="#774CC5"
        id="brand"
        labels={{
          area: '채도와 밝기',
          blue: '파랑',
          brightness: '밝기',
          cancel: '취소',
          code: '색상 코드',
          confirm: '확인',
          format: '표기 방식',
          green: '초록',
          hue: '색조',
          lightness: '명도',
          open: '색 고르기',
          red: '빨강',
          saturation: '채도',
          title: '색 고르기',
        }}
      />
    </Flex>
  )
}
