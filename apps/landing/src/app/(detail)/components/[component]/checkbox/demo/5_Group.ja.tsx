import { CheckboxGroup } from '@devup-ui/components'

export default function Group() {
  return (
    <CheckboxGroup
      defaultValue={['email']}
      label="お知らせの受け取り方法"
      options={[
        { label: 'メール', value: 'email' },
        { label: 'SMS', value: 'message' },
        { disabled: true, label: '郵便', value: 'letter' },
      ]}
    />
  )
}
