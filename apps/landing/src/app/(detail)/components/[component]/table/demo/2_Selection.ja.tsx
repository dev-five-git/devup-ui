'use client'

import { Table } from '@devup-ui/components'

const MEMBERS = [
  {
    email: 'sato@example.jp',
    id: 'misaki',
    name: '佐藤 美咲',
    role: '管理者',
  },
  {
    email: 'suzuki@example.jp',
    id: 'kenta',
    name: '鈴木 健太',
    role: '編集者',
  },
  {
    email: 'takahashi@example.jp',
    id: 'yui',
    name: '高橋 結衣',
    role: '編集者',
  },
  { email: '', id: 'shota', name: '田中 翔太', role: '閲覧のみ' },
]

export default function Selection() {
  return (
    <Table
      aria-label="チームメンバー"
      columns={[
        { header: '名前', key: 'name' },
        { header: 'メールアドレス', key: 'email', width: 200 },
        { header: '役割', key: 'role', width: 120 },
      ]}
      defaultSelected={['kenta', 'yui']}
      isRowSelectable={(member) => member.role !== '管理者'}
      labels={{
        select: '選択',
        selectAll: 'すべて選択',
        selected: (count) => `${count}件選択中`,
      }}
      rowKey={(member) => member.id}
      rows={MEMBERS}
    />
  )
}
