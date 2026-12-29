'use client'

import { DatePicker } from '@devup-ui/components'

export default function Limits() {
  return (
    <DatePicker
      aria-label="配送日"
      defaultValue="2024-11-13"
      isDateDisabled={(day) => [0, 6].includes(new Date(day).getUTCDay())}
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
      max="2024-12-20"
      min="2024-11-05"
    />
  )
}
