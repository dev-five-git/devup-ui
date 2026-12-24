'use client'

import { Button } from '@devup-ui/components'
import { useTranslations } from 'next-intl'

import { useExampleColor } from '@/hooks/use-example-color'

import { IconRotate } from './IconRotate'

/** Takes the examples back to the color they had at first. It is there once they have another one */
export function ExampleColorReset({ size }: { size: 'sm' | 'md' }) {
  const t = useTranslations('ExampleColor')
  const { changed, reset } = useExampleColor()
  if (!changed) return null
  return (
    <Button
      aria-label={t('reset')}
      icon={<IconRotate />}
      onClick={reset}
      size={size}
      variant="ghost"
    />
  )
}
