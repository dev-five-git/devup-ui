import { Input, Label } from '@devup-ui/components'
import { VStack } from '@devup-ui/react'

export default function Required() {
  return (
    <VStack gap="8px">
      <Label htmlFor="label-demo-required" required>
        名前
      </Label>
      <Input id="label-demo-required" placeholder="山田 太郎" required />
    </VStack>
  )
}
