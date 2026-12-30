'use client'

import { TimePicker } from '@devup-ui/components'

export default function Limits() {
  return (
    <TimePicker
      aria-label="店頭受け取り時刻"
      defaultValue="10:30"
      labels={{
        cancel: 'キャンセル',
        close: '閉じる',
        confirm: '確認',
        hour: '時',
        hourUnit: '時',
        minute: '分',
        minuteUnit: '分',
        missing: '存在しない時刻です',
        offStep: (minutes) => `${minutes}分単位で選択できます`,
        outOfRange: (min, max) => `${min}から${max}まで選択できます`,
        period: '午前/午後',
        title: '時刻を選択',
      }}
      locale="ja"
      max="18:00"
      min="09:00"
      minuteStep={10}
      placeholder="時刻を選択してください"
    />
  )
}
