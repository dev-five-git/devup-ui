import {
  ComponentDoc,
  getComponentMetadata,
} from '@/app/(detail)/components/ComponentDoc'

import Api from './Api.ja.mdx'
import Index from './index.ja.mdx'

export const metadata = getComponentMetadata('button', 'ja')

export default function Page() {
  return <ComponentDoc Api={Api} component="button" Index={Index} locale="ja" />
}
