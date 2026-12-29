import { TimePicker } from '@devup-ui/components'

export default function Colors() {
  return (
    <TimePicker
      aria-label="해 뜨는 시간"
      colors={{
        icon: '#E5762F',
        primary: '#2CA353',
        primary20: '#2CA35333',
        primaryFocus: '#8FD3A3',
      }}
      defaultValue="07:43"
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
