'use client'

import { TimePicker } from '@devup-ui/components'

export default function Limits() {
  return (
    <TimePicker
      aria-label="방문 수령 시간"
      defaultValue="10:30"
      labels={{
        cancel: '취소',
        close: '닫기',
        confirm: '확인',
        hour: '시',
        hourUnit: '시',
        minute: '분',
        minuteUnit: '분',
        missing: '없는 시간입니다',
        offStep: (minutes) => `${minutes}분 단위로 고를 수 있습니다`,
        outOfRange: (min, max) => `${min}부터 ${max}까지 고를 수 있습니다`,
        period: '오전/오후',
        title: '시간 선택',
      }}
      locale="ko"
      max="18:00"
      min="09:00"
      minuteStep={10}
      placeholder="시간을 선택해 주세요"
    />
  )
}
