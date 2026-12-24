'use client'

import { SegmentedControl } from '@devup-ui/components'
import { css } from '@devup-ui/react'
import { useTranslations } from 'next-intl'

import { useExampleColor } from '@/hooks/use-example-color'

/** Picks the color of text on the main color of the examples */
export function ExampleOnColor() {
  const t = useTranslations('ExampleColor')
  const { choose, color } = useExampleColor()
  return (
    <SegmentedControl
      aria-label={t('on')}
      className={css({
        gridAutoColumns: 'minmax(0, 1fr)',
        styleOrder: 2,
        w: '100%',
      })}
      onChange={(on) => choose({ on })}
      options={[
        { label: t('auto'), value: 'auto' },
        { label: t('white'), value: 'white' },
        { label: t('black'), value: 'black' },
      ]}
      value={color.on}
    />
  )
}
