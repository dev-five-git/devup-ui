import { TimePicker } from '@devup-ui/components'

/**
 * **Language**
 * Use `locale` for the halves of the day and their place, `separator="unit"` for units in place of colons, and `labels` for the other words.
 */
export default function Language() {
  return (
    <TimePicker
      aria-label="예약 시간"
      defaultValue="15:43"
      labels={{
        cancel: '취소',
        close: '닫기',
        confirm: '확인',
        hour: '시',
        hourUnit: '시',
        minute: '분',
        minuteUnit: '분',
        period: '오전/오후',
        title: '시간 설정',
      }}
      locale="ko"
      placeholder="시간을 선택해주세요."
      separator="unit"
    />
  )
}
