'use client'

import { Label, PeriodPicker } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

export default function Default() {
  return (
    <Flex flexDirection="column" gap="8px">
      <Label htmlFor="stay">宿泊期間</Label>
      <PeriodPicker
        defaultValue={{ end: '2024-11-12', start: '2024-10-30' }}
        id="stay"
        labels={{
          back: '戻る',
          calendar: '期間を選択',
          cancel: 'キャンセル',
          close: '閉じる',
          confirm: '確認',
          day: '日',
          done: '完了',
          end: '終了日',
          missing: '存在しない日付です',
          month: '月',
          next: '次へ',
          nextMonth: '次の月',
          open: 'カレンダーを開く',
          order: '終了日が開始日より前になっています',
          outOfRange: (min, max) => `${min}から${max}まで選択できます`,
          previous: '前へ',
          previousMonth: '前の月',
          reset: 'リセット',
          start: '開始日',
          today: '今日',
          year: '年',
        }}
        locale="ja"
        placeholder="期間を選択してください"
      />
    </Flex>
  )
}
