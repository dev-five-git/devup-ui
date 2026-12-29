import { Textarea } from '@devup-ui/components'

export default function Rows() {
  return (
    <Textarea
      aria-label="메모"
      defaultValue={
        '처음에는 두 줄입니다.\n글을 쓰면 늘어납니다.\n여기가 세 번째 줄이고,\n네 줄까지 늘어납니다.\n더 길면 스크롤됩니다.'
      }
      maxRows={4}
      rows={2}
    />
  )
}
