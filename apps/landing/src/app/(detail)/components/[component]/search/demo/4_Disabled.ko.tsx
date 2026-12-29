import { Search } from '@devup-ui/components'

export default function Disabled() {
  return (
    <Search
      aria-label="검색"
      defaultValue="데브업"
      disabled
      placeholder="검색어 입력"
    />
  )
}
