import { Textarea } from '@devup-ui/components'

export default function Rows() {
  return (
    <Textarea
      aria-label="メモ"
      defaultValue={
        '最初は2行です。\n入力すると伸びます。\nここが3行目で、\n4行まで伸びます。\nさらに長くなるとスクロールします。'
      }
      maxRows={4}
      rows={2}
    />
  )
}
