import { Label, Uploader } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

/**
 * **One file**
 * Without `multiple` there is one file, which has to be removed to pick another. `name` sends it with a form, like a file input.
 */
export default function Single() {
  return (
    <Flex flexDirection="column" gap="10px">
      <Label htmlFor="resume">Résumé</Label>
      <Uploader accept=".pdf" id="resume" name="resume" />
    </Flex>
  )
}
