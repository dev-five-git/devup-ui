'use client'

import { SegmentedControl, Table } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'
import { useState } from 'react'

const ORDERS = [
  { buyer: '김서연', date: '2026.12.23', item: '코튼 셔츠' },
  { buyer: '박지훈', date: '2026.12.22', item: '데님 팬츠' },
  { buyer: '이하은', date: '2026.12.22', item: '울 머플러' },
]

export default function States() {
  const [state, setState] = useState('loading')

  return (
    <VStack gap="16px">
      <SegmentedControl
        aria-label="상태"
        onChange={(next) => setState(String(next))}
        options={[
          { label: '처음', value: 'loading' },
          { label: '다시', value: 'again' },
          { label: '빈 목록', value: 'empty' },
          { label: '오류', value: 'error' },
        ]}
        value={state}
      />
      <Table
        aria-label="오늘 주문"
        columns={[
          { header: '상품', key: 'item' },
          { header: '주문한 사람', key: 'buyer', width: 160 },
          { header: '주문일', key: 'date', width: 160 },
        ]}
        empty={{
          description: '주문이 들어오면 여기에 보입니다.',
          title: '주문이 없습니다',
        }}
        error={
          state === 'error'
            ? {
                description: '잠시 뒤 다시 시도해 주세요.',
                onRetry: () => setState('loading'),
                title: '주문을 불러오지 못했습니다',
              }
            : undefined
        }
        labels={{ loading: '불러오는 중', retry: '다시 시도' }}
        loading={state === 'loading' || state === 'again'}
        rowKey={(order) => order.item}
        rows={state === 'again' ? ORDERS : []}
      />
    </VStack>
  )
}
