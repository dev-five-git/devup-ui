import {
  ComponentDoc,
  getComponentMetadata,
} from '@/app/(detail)/components/ComponentDoc'

import Api from './Api.ja.mdx'
import Index from './index.ja.mdx'

export const metadata = getComponentMetadata('toggle', 'ja')

export default function Page() {
  return <ComponentDoc Api={Api} component="toggle" Index={Index} locale="ja" />
}
