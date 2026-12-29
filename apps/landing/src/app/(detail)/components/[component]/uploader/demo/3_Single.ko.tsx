import { Label, Uploader } from '@devup-ui/components'
import { Flex } from '@devup-ui/react'

export default function Single() {
  return (
    <Flex flexDirection="column" gap="8px">
      <Label htmlFor="resume">이력서</Label>
      <Uploader
        accept=".pdf"
        id="resume"
        labels={{
          delete: '지우기',
          drop: '파일을 끌어다 놓아 주세요',
          dropHere: '여기에 놓아 주세요',
          dropToReplace: '여기에 놓으면 바뀝니다',
          pick: '파일 고르기',
          replace: '바꾸기',
          upload: '파일을 올려 주세요',
          wrongType: '올릴 수 없는 형식입니다',
        }}
        name="resume"
      />
    </Flex>
  )
}
