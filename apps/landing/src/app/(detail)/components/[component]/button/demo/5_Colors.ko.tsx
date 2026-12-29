import { Button } from '@devup-ui/components'
import { Box, css, Flex } from '@devup-ui/react'

export default function Colors() {
  return (
    <Box w="100%">
      <Flex flexWrap="wrap" gap="12px" mb="16px">
        <Button
          className={css({ h: 'min-content' })}
          colors={{
            primary: 'orange',
            text: 'chocolate',
          }}
        >
          취소
        </Button>
        <Button
          className={css({ h: 'min-content' })}
          colors={{
            primary: 'orange',
            text: 'chocolate',
          }}
          variant="primary"
        >
          저장
        </Button>
        <Button
          className={css({ h: 'min-content' })}
          colors={{
            error: 'orange',
            text: 'chocolate',
          }}
          danger
        >
          삭제
        </Button>
      </Flex>
      <Flex flexWrap="wrap" gap="12px" mb="16px">
        <Button
          className={css({ h: 'min-content' })}
          colors={{
            primary: 'darkgreen',
            text: 'darkseagreen',
          }}
        >
          취소
        </Button>
        <Button
          className={css({ h: 'min-content' })}
          colors={{
            primary: 'darkgreen',
            text: 'darkseagreen',
          }}
          variant="primary"
        >
          저장
        </Button>
        <Button
          className={css({ h: 'min-content' })}
          colors={{
            error: 'darkgreen',
            text: 'darkseagreen',
          }}
          danger
        >
          삭제
        </Button>
      </Flex>
      <Flex flexWrap="wrap" gap="12px" mb="16px">
        <Button
          className={css({ h: 'min-content' })}
          colors={{
            primary: 'steelblue',
          }}
        >
          취소
        </Button>
        <Button
          className={css({ h: 'min-content' })}
          colors={{
            primary: 'steelblue',
          }}
          variant="primary"
        >
          저장
        </Button>
        <Button
          className={css({ h: 'min-content' })}
          colors={{
            error: 'steelblue',
          }}
          danger
        >
          삭제
        </Button>
      </Flex>
    </Box>
  )
}
