import { CheckboxGroup } from '@devup-ui/components'

export default function Group() {
  return (
    <CheckboxGroup
      defaultValue={['email']}
      label="소식 받을 방법"
      options={[
        { label: '이메일', value: 'email' },
        { label: '문자', value: 'message' },
        { disabled: true, label: '우편', value: 'letter' },
      ]}
    />
  )
}
