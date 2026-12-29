'use client'

import { Label, PeriodPicker } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

export default function Default() {
  return (
    <Flex flexDirection="column" gap="8px">
      <Label htmlFor="stay">숙박 기간</Label>
      <PeriodPicker
        defaultValue={{ end: '2024-11-12', start: '2024-10-30' }}
        id="stay"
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
          year: '연도',
        }}
        locale="ko"
        placeholder="기간을 선택해 주세요"
      />
    </Flex>
  )
}
