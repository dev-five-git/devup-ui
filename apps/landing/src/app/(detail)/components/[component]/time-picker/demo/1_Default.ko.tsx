import { Label, TimePicker } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

export default function Default() {
  return (
    <Flex flexDirection="column" gap="8px">
      <Label htmlFor="meeting">회의 시작 시간</Label>
      <TimePicker
        defaultValue="15:43"
        id="meeting"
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
    </Flex>
  )
}
