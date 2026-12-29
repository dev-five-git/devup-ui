import { Label, Uploader } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

export default function Single() {
  return (
    <Flex flexDirection="column" gap="8px">
      <Label htmlFor="resume">履歴書</Label>
      <Uploader
        accept=".pdf"
        id="resume"
        labels={{
          delete: '削除',
          drop: 'ファイルをドラッグ＆ドロップしてください',
          dropHere: 'ここにドロップしてください',
          dropToReplace: 'ここにドロップすると置き換わります',
          pick: 'ファイルを選択',
          replace: '置き換え',
          upload: 'ファイルをアップロードしてください',
          wrongType: 'アップロードできない形式です',
        }}
        name="resume"
      />
    </Flex>
  )
}
