'use client'

import { SegmentedControl, Table } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'
import { useState } from 'react'

const ORDERS = [
  { buyer: 'Seoyeon Kim', date: '2026.12.23', item: 'Cotton shirt' },
  { buyer: 'Jihoon Park', date: '2026.12.22', item: 'Denim pants' },
  { buyer: 'Haeun Lee', date: '2026.12.22', item: 'Wool muffler' },
]

/**
 * **States**
 * `loading` shows gray bars where there are no rows yet, and dims those that are there. `empty` is what it says without rows, and `error` where they could not be loaded.
 */
export default function States() {
  const [state, setState] = useState('loading')

  return (
    <VStack gap="16px">
      <SegmentedControl
        aria-label="State"
        onChange={(next) => setState(String(next))}
        options={[
          { label: 'Loading', value: 'loading' },
          { label: 'Again', value: 'again' },
          { label: 'Empty', value: 'empty' },
          { label: 'Error', value: 'error' },
        ]}
        value={state}
      />
      <Table
        aria-label="Orders of today"
        columns={[
          { header: 'Item', key: 'item' },
          { header: 'Buyer', key: 'buyer', width: 160 },
          { align: 'end', header: 'Date', key: 'date', width: 160 },
        ]}
        empty={{
          description: 'They are here as soon as there are any.',
          title: 'No orders yet',
        }}
        error={
          state === 'error'
            ? {
                description: 'Try it again in a while.',
                onRetry: () => setState('loading'),
                title: 'The orders could not be loaded',
              }
            : undefined
        }
        loading={state === 'loading' || state === 'again'}
        rowKey={(order) => order.item}
        rows={state === 'again' ? ORDERS : []}
      />
    </VStack>
  )
}
