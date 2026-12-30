import { Search } from '@devup-ui/components'

export default function Disabled() {
  return (
    <Search
      aria-label="検索"
      defaultValue="Devup"
      disabled
      placeholder="キーワードを入力"
    />
  )
}
