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
    amount: 87000,
    buyer: '김서연',
    date: '2026.12.23',
    id: '1025',
    item: '코튼 셔츠',
  },
  {
    amount: 128000,
    buyer: '박지훈',
    date: '2026.12.22',
    id: '1024',
    item: '데님 팬츠 외 1건',
  },
  {
    amount: 45000,
    buyer: '이하은',
    date: '2026.12.22',
    id: '1023',
    item: '울 머플러',
  },
  {
    amount: 119000,
    buyer: '최민준',
    date: '2026.12.21',
    id: '1022',
    item: '러닝화',
  },
  {
    amount: 35000,
    buyer: '정유진',
    date: '2026.12.20',
    id: '1021',
    item: '에코백',
  },
]

const won = (amount: number) => `${amount.toLocaleString('ko')}원`

export default function Default() {
  return (
    <Table
      actions={(order) => (
        <Select>
          <SelectTrigger asChild>
            <Button
              aria-label={`${order.item} 더 보기`}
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
            <SelectOption value="copy">주문 번호 복사</SelectOption>
            <SelectOption danger value="cancel">
              주문 취소
            </SelectOption>
          </SelectContainer>
        </Select>
      )}
      aria-label="주문"
      columns={[
        { header: '상품', key: 'item' },
        { header: '주문한 사람', key: 'buyer', width: 128 },
        {
          compare: (a, b) => a.date.localeCompare(b.date),
          header: '주문일',
          key: 'date',
          width: 120,
        },
        {
          align: 'end',
          cell: (order) => won(order.amount),
          compare: (a, b) => a.amount - b.amount,
          header: '금액',
          key: 'amount',
          width: 120,
        },
      ]}
      defaultSort={{ direction: 'desc', key: 'date' }}
      labels={{ actions: '더 보기' }}
      onNavigate={(_, event) => event.preventDefault()}
      rowHref={(order) => `/orders/${order.id}`}
      rowKey={(order) => order.id}
      rows={ORDERS}
    />
  )
}
