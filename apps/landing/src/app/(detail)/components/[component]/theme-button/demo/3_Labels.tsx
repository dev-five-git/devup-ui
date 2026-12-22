import { ThemeButton } from '@devup-ui/components'

/**
 * **Labels**
 * Screen readers say what a press does. Use `labels` to say it in the language of the page.
 */
export default function Labels() {
  return (
    <ThemeButton
      labels={{ dark: '다크 모드로 바꾸기', light: '라이트 모드로 바꾸기' }}
    />
  )
}
