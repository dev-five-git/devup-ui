import { Label, Uploader } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

/**
 * **One file**
 * Without `multiple` there is one file, in the place of where it was dropped. Another one that is picked or dropped takes its place. `name` sends it with a form, like a file input.
 */
export default function Single() {
  return (
    <Flex flexDirection="column" gap="8px">
      <Label htmlFor="resume">Résumé</Label>
      <Uploader accept=".pdf" id="resume" name="resume" />
    </Flex>
  )
}
