'use client'

import { PeriodPicker } from '@devup-ui/components'

export default function Limits() {
  return (
    <PeriodPicker
      aria-label="휴가 기간"
      defaultValue={{ end: '2024-11-15', start: '2024-11-11' }}
      isDateDisabled={(day) => [0, 6].includes(new Date(day).getUTCDay())}
      labels={{
        back: '돌아가기',
        calendar: '기간 고르기',
        cancel: '취소',
        close: '닫기',
        confirm: '확인',
        day: '일',
        done: '완료',
        end: '종료일',
        missing: '없는 날짜입니다',
        month: '월',
        next: '다음',
        nextMonth: '다음 달',
        open: '달력 열기',
        order: '종료일이 시작일보다 빠릅니다',
        outOfRange: (min, max) => `${min}부터 ${max}까지 고를 수 있습니다`,
        previous: '이전',
        previousMonth: '이전 달',
        reset: '초기화',
        start: '시작일',
        today: '오늘',
        tooLong: (days) => `${days}일까지 고를 수 있습니다`,
        unavailable: '고를 수 없는 날짜입니다',
        year: '연도',
      }}
      locale="ko"
      max="2024-12-20"
      maxDays={14}
      min="2024-10-07"
      placeholder="기간을 선택해 주세요"
    />
  )
}
