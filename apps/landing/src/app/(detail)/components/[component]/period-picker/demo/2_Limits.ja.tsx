'use client'

import { PeriodPicker } from '@devup-ui/components'

export default function Limits() {
  return (
    <PeriodPicker
      aria-label="休暇期間"
      defaultValue={{ end: '2024-11-15', start: '2024-11-11' }}
      isDateDisabled={(day) => [0, 6].includes(new Date(day).getUTCDay())}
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
        tooLong: (days) => `選択できるのは${days}日間までです`,
        unavailable: '選択できない日付です',
        year: '年',
      }}
      locale="ja"
      max="2024-12-20"
      maxDays={14}
      min="2024-10-07"
      placeholder="期間を選択してください"
    />
  )
}
