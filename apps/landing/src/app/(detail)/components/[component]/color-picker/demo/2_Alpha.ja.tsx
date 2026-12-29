import { ColorPicker } from '@devup-ui/components'

export default function Alpha() {
  return (
    <ColorPicker
      alpha
      aria-label="オーバーレイの色"
      defaultValue="#774CC580"
      labels={{
        alpha: '透明度',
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
  )
}
