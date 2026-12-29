import { ColorPicker } from '@devup-ui/components'

export default function Error() {
  return (
    <ColorPicker
      aria-label="글자색"
      defaultValue="#D6D7DE"
      error
      errorMessage="글자가 잘 안 보이는 색입니다"
      labels={{
        area: '채도와 밝기',
        blue: '파랑',
        brightness: '밝기',
        cancel: '취소',
        code: '색상 코드',
        confirm: '확인',
        format: '표기 방식',
        green: '초록',
        hue: '색조',
        lightness: '명도',
        open: '색 고르기',
        red: '빨강',
        saturation: '채도',
        title: '색 고르기',
      }}
    />
  )
}
