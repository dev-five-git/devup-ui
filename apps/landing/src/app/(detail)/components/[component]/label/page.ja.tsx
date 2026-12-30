import {
  ComponentDoc,
  getComponentMetadata,
} from '@/app/(detail)/components/ComponentDoc'

import Api from './Api.ja.mdx'
import Index from './index.ja.mdx'

export const metadata = getComponentMetadata('label', 'ja')

export default function Page() {
  return <ComponentDoc Api={Api} component="label" Index={Index} locale="ja" />
}
