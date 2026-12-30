'use client'

import { SegmentedControl, Table } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'
import { useState } from 'react'

const ORDERS = [
  { buyer: '佐藤 美咲', date: '2026/12/23', item: 'コットンシャツ' },
  { buyer: '鈴木 健太', date: '2026/12/22', item: 'デニムパンツ' },
  { buyer: '高橋 結衣', date: '2026/12/22', item: 'ウールマフラー' },
]

export default function States() {
  const [state, setState] = useState('loading')

  return (
    <VStack gap="16px">
      <SegmentedControl
        aria-label="状態"
        onChange={(next) => setState(String(next))}
        options={[
          { label: '初回', value: 'loading' },
          { label: '再読み込み', value: 'again' },
          { label: '空のリスト', value: 'empty' },
          { label: 'エラー', value: 'error' },
        ]}
        value={state}
      />
      <Table
        aria-label="本日の注文"
        columns={[
          { header: '商品', key: 'item' },
          { header: '注文者', key: 'buyer', width: 160 },
          { header: '注文日', key: 'date', width: 160 },
        ]}
        empty={{
          description: '注文が入るとここに表示されます。',
          title: '注文はありません',
        }}
        error={
          state === 'error'
            ? {
                description: 'しばらくしてからもう一度お試しください。',
                onRetry: () => setState('loading'),
                title: '注文を読み込めませんでした',
              }
            : undefined
        }
        labels={{ loading: '読み込み中', retry: '再試行' }}
        loading={state === 'loading' || state === 'again'}
        rowKey={(order) => order.item}
        rows={state === 'again' ? ORDERS : []}
      />
    </VStack>
  )
}
