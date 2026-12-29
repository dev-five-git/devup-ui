import { TimePicker } from '@devup-ui/components'

export default function Error() {
  return (
    <TimePicker
      aria-label="출발 시간"
      error
      errorMessage="출발 시간을 골라 주세요"
      labels={{
        cancel: '취소',
        close: '닫기',
        confirm: '확인',
        hour: '시',
        hourUnit: '시',
        minute: '분',
        minuteUnit: '분',
        missing: '없는 시간입니다',
        period: '오전/오후',
        title: '시간 선택',
      }}
      locale="ko"
      placeholder="시간을 선택해 주세요"
    />
  )
}
