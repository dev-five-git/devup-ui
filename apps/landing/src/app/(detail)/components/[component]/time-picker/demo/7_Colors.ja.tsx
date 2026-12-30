import { TimePicker } from '@devup-ui/components'

export default function Colors() {
  return (
    <TimePicker
      aria-label="日の出の時刻"
      colors={{
        icon: '#E5762F',
        primary: '#2CA353',
        primary20: '#2CA35333',
        primaryFocus: '#8FD3A3',
      }}
      defaultValue="07:43"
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
