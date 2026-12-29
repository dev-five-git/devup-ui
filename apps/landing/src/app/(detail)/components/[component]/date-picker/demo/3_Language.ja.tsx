'use client'

import { DatePicker } from '@devup-ui/components'

export default function Language() {
  return (
    <DatePicker
      aria-label="予約日"
      defaultValue="2024-11-21"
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
      separator="/"
      weekStart={1}
    />
  )
}
