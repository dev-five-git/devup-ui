import {
  ComponentDoc,
  getComponentMetadata,
} from '@/app/(detail)/components/ComponentDoc'

import Api from './Api.ja.mdx'
import Index from './index.ja.mdx'

export const metadata = getComponentMetadata('snackbar', 'ja')

export default function Page() {
  return (
    <ComponentDoc Api={Api} component="snackbar" Index={Index} locale="ja" />
  )
}
