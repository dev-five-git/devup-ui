import { Textarea } from '@devup-ui/components'

export default function Colors() {
  return (
    <Textarea
      colors={{
        primary: '#2563EB',
        border: '#BFDBFE',
        background: '#EFF6FF',
        placeholder: '#60A5FA',
        focusRing: 'rgba(37, 99, 235, 0.18)',
      }}
      placeholder="내용을 입력해 주세요"
      rows={4}
    />
  )
}
