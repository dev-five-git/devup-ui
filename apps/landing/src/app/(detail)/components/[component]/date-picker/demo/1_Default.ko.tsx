'use client'

import { DatePicker, Label } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

export default function Default() {
  return (
    <Flex flexDirection="column" gap="8px">
      <Label htmlFor="visit">방문일</Label>
      <DatePicker
        defaultValue="2024-11-21"
        id="visit"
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
    </Flex>
  )
}
