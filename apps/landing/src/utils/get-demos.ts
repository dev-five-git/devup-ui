import type { Locale } from 'next-intl'
import type { ComponentType } from 'react'

import { DEMOS } from './demos.generated'

/** The examples of a component, each of them in the language of the page where there is one */
export async function getDemos(
  dir: string,
  locale: Locale = 'en',
): Promise<[ComponentType, string][]> {
  const prefix = `${dir}/demo/`

  return DEMOS.filter(([label]) => label.startsWith(prefix)).map<
    [ComponentType, string]
  >(([label, component, translations]) => {
    const translated = locale === 'en' ? undefined : translations?.[locale]
    return translated
      ? [translated, label.replace(/\.tsx$/u, `.${locale}.tsx`)]
      : [component, label]
  })
}
