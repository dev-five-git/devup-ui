'use client'

import {
  Button,
  Select,
  SelectContainer,
  SelectOption,
  SelectTrigger,
  Table,
} from '@devup-ui/components'

const ORDERS = [
  {
    amount: 8700,
    buyer: '佐藤 美咲',
    date: '2026/12/23',
    id: '1025',
    item: 'コットンシャツ',
  },
  {
    amount: 12800,
    buyer: '鈴木 健太',
    date: '2026/12/22',
    id: '1024',
    item: 'デニムパンツ ほか1点',
  },
  {
    amount: 4500,
    buyer: '高橋 結衣',
    date: '2026/12/22',
    id: '1023',
    item: 'ウールマフラー',
  },
  {
    amount: 11900,
    buyer: '田中 翔太',
    date: '2026/12/21',
    id: '1022',
    item: 'ランニングシューズ',
  },
  {
    amount: 3500,
    buyer: '伊藤 彩花',
    date: '2026/12/20',
    id: '1021',
    item: 'エコバッグ',
  },
]

const yen = (amount: number) => `${amount.toLocaleString('ja')}円`

export default function Default() {
  return (
    <Table
      actions={(order) => (
        <Select>
          <SelectTrigger asChild>
            <Button
              aria-label={`${order.item}のその他の操作`}
              icon={
                <svg
                  fill="currentColor"
                  height="16"
                  viewBox="0 0 24 24"
                  width="16"
                >
                  <circle cx="5" cy="12" r="1.75" />
                  <circle cx="12" cy="12" r="1.75" />
                  <circle cx="19" cy="12" r="1.75" />
                </svg>
              }
              size="sm"
              variant="ghost"
            />
          </SelectTrigger>
          <SelectContainer>
            <SelectOption value="copy">注文番号をコピー</SelectOption>
            <SelectOption danger value="cancel">
              注文をキャンセル
            </SelectOption>
          </SelectContainer>
        </Select>
      )}
      aria-label="注文"
      columns={[
        { header: '商品', key: 'item' },
        { header: '注文者', key: 'buyer', width: 128 },
        {
          compare: (a, b) => a.date.localeCompare(b.date),
          header: '注文日',
          key: 'date',
          width: 120,
        },
        {
          align: 'end',
          cell: (order) => yen(order.amount),
          compare: (a, b) => a.amount - b.amount,
          header: '金額',
          key: 'amount',
          width: 120,
        },
      ]}
      defaultSort={{ direction: 'desc', key: 'date' }}
      labels={{ actions: 'その他の操作' }}
      onNavigate={(_, event) => event.preventDefault()}
      rowHref={(order) => `/orders/${order.id}`}
      rowKey={(order) => order.id}
      rows={ORDERS}
    />
  )
}
