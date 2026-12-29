import { TimePicker } from '@devup-ui/components'

export default function Seconds() {
  return (
    <TimePicker
      aria-label="録画の終了時刻"
      defaultValue="15:43:11"
      hour12={false}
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
        second: '秒',
        secondUnit: '秒',
        title: '時刻を選択',
      }}
      locale="ja"
      placeholder="時刻を選択してください"
      seconds
    />
  )
}
