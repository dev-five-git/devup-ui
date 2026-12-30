import { TimePicker } from '@devup-ui/components'

export default function Error() {
  return (
    <TimePicker
      aria-label="出発時刻"
      error
      errorMessage="出発時刻を選択してください"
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
  )
}
