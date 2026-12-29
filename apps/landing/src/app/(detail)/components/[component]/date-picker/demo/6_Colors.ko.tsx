'use client'

import { DatePicker } from '@devup-ui/components'

export default function Colors() {
  return (
    <DatePicker
      aria-label="수확일"
      colors={{
        active: '#2CA35333',
        icon: '#2CA353',
        primary: '#2CA353',
        primary20: '#2CA35333',
        primaryBackground: '#2CA3531A',
        primaryFocus: '#8FD3A3',
      }}
      defaultValue="2024-11-21"
      labels={{
        back: '돌아가기',
        calendar: '날짜 고르기',
        cancel: '취소',
        confirm: '확인',
        day: '일',
        missing: '없는 날짜입니다',
        month: '월',
        nextMonth: '다음 달',
        open: '달력 열기',
        outOfRange: (min, max) => `${min}부터 ${max}까지 고를 수 있습니다`,
        previousMonth: '이전 달',
        unavailable: '고를 수 없는 날짜입니다',
        year: '연도',
      }}
      locale="ko"
    />
  )
}
