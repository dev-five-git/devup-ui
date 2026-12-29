import { ColorPicker } from '@devup-ui/components'

export default function Alpha() {
  return (
    <ColorPicker
      alpha
      aria-label="덮는 색"
      defaultValue="#774CC580"
      labels={{
        alpha: '투명도',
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
