import { ThemeButton } from '@devup-ui/components'

export default function Labels() {
  return (
    <ThemeButton
      labels={{
        dark: 'ダークモードに切り替える',
        light: 'ライトモードに切り替える',
      }}
    />
  )
}
