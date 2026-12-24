'use client'

import { ColorPicker } from '@devup-ui/components'
import { useTranslations } from 'next-intl'

import { useExampleColor } from '@/hooks/use-example-color'

/** Picks the main color of the examples, which have it as it is picked */
export function ExampleColorPicker({ width }: { width: number | string }) {
  const t = useTranslations('ExampleColor')
  const { choose, color } = useExampleColor()
  return (
    <ColorPicker
      aria-label={t('primary')}
      labels={{
        area: t('area'),
        brightness: t('brightness'),
        cancel: t('cancel'),
        code: t('code'),
        confirm: t('confirm'),
        format: t('format'),
        hue: t('hue'),
        open: t('open'),
        saturation: t('saturation'),
        title: t('open'),
      }}
      // An empty field is one that is being typed in
      onChange={(primary) => primary && choose({ primary })}
      value={color.primary}
      width={width}
    />
  )
}
