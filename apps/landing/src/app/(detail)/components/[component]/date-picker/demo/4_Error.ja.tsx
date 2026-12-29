'use client'

import { DatePicker } from '@devup-ui/components'

export default function Error() {
  return (
    <DatePicker
      aria-label="開始日"
      error
      errorMessage="開始日を選択してください"
      labels={{
        back: '戻る',
        calendar: '日付を選択',
        cancel: 'キャンセル',
        confirm: '確認',
        day: '日',
        missing: '存在しない日付です',
        month: '月',
        nextMonth: '次の月',
        open: 'カレンダーを開く',
        outOfRange: (min, max) => `${min}から${max}まで選択できます`,
        previousMonth: '前の月',
        unavailable: '選択できない日付です',
        year: '年',
      }}
      locale="ja"
    />
  )
}
