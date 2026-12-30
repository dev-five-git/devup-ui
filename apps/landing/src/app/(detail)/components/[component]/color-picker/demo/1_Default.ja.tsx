import { ColorPicker, Label } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

export default function Default() {
  return (
    <Flex flexDirection="column" gap="8px">
      <Label htmlFor="brand">ブランドカラー</Label>
      <ColorPicker
        defaultValue="#774CC5"
        id="brand"
        labels={{
          area: '彩度と明るさ',
          blue: '青',
          brightness: '明るさ',
          cancel: 'キャンセル',
          code: 'カラーコード',
          confirm: '確認',
          format: '表記形式',
          green: '緑',
          hue: '色相',
          lightness: '明度',
          open: '色を選択',
          red: '赤',
          saturation: '彩度',
          title: '色を選択',
        }}
      />
    </Flex>
  )
}
