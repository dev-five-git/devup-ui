import { Label, TimePicker } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

export default function Default() {
  return (
    <Flex flexDirection="column" gap="8px">
      <Label htmlFor="meeting">会議の開始時刻</Label>
      <TimePicker
        defaultValue="15:43"
        id="meeting"
        labels={{
          cancel: 'キャンセル',
          close: '閉じる',
          confirm: '確認',
          hour: '時',
          hourUnit: '時',
          minute: '分',
          minuteUnit: '分',
          missing: '存在しない時刻です',
          period: '午前/午後',
          title: '時刻を選択',
        }}
        locale="ja"
        placeholder="時刻を選択してください"
      />
    </Flex>
  )
}
