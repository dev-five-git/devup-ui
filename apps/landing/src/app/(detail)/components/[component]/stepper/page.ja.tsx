import {
  ComponentDoc,
  getComponentMetadata,
} from '@/app/(detail)/components/ComponentDoc'

import Api from './Api.ja.mdx'
import Index from './index.ja.mdx'

export const metadata = getComponentMetadata('stepper', 'ja')

export default function Page() {
  return (
    <ComponentDoc Api={Api} component="stepper" Index={Index} locale="ja" />
  )
}
