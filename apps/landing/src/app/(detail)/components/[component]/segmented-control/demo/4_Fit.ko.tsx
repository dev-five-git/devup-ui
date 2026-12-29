import { SegmentedControl } from '@devup-ui/components'
import { Box } from '@devup-ui/react'

export default function Fit() {
  return (
    <Box maxW="100%" overflowX="auto">
      <SegmentedControl
        aria-label="문의 종류"
        defaultValue="all"
        fit
        options={[
          { label: '전체', value: 'all' },
          { label: '운영 시간과 입장권', value: 'visit' },
          { label: '회원', value: 'members' },
          { label: '기타', value: 'other' },
        ]}
      />
    </Box>
  )
}
