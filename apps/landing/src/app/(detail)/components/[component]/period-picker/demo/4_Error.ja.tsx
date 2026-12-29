'use client'

import { PeriodPicker } from '@devup-ui/components'

export default function Error() {
  return (
    <PeriodPicker
      aria-label="旅行期間"
      error
      errorMessage="旅行期間を選択してください"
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
  )
}
