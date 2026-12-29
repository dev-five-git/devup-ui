'use client'

import { Table } from '@devup-ui/components'

const MEMBERS = [
  {
    email: 'kim@acme.kr',
    id: 'seoyeon',
    name: '김서연',
    role: '관리자',
  },
  {
    email: 'park@acme.kr',
    id: 'jihoon',
    name: '박지훈',
    role: '편집자',
  },
  {
    email: 'lee@acme.kr',
    id: 'haeun',
    name: '이하은',
    role: '편집자',
  },
  { email: '', id: 'minjun', name: '최민준', role: '읽기 전용' },
]

export default function Selection() {
  return (
    <Table
      aria-label="팀원"
      columns={[
        { header: '이름', key: 'name' },
        { header: '이메일', key: 'email', width: 200 },
        { header: '역할', key: 'role', width: 120 },
      ]}
      defaultSelected={['jihoon', 'haeun']}
      isRowSelectable={(member) => member.role !== '관리자'}
      labels={{
        select: '고르기',
        selectAll: '전체 고르기',
        selected: (count) => `${count}개 고름`,
      }}
      rowKey={(member) => member.id}
      rows={MEMBERS}
    />
  )
}
