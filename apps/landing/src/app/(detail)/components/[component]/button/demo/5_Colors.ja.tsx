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
          キャンセル
        </Button>
        <Button
          className={css({ h: 'min-content' })}
          colors={{
            primary: 'orange',
            text: 'chocolate',
          }}
          variant="primary"
        >
          保存
        </Button>
        <Button
          className={css({ h: 'min-content' })}
          colors={{
            error: 'orange',
            text: 'chocolate',
          }}
          danger
        >
          削除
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
          キャンセル
        </Button>
        <Button
          className={css({ h: 'min-content' })}
          colors={{
            primary: 'darkgreen',
            text: 'darkseagreen',
          }}
          variant="primary"
        >
          保存
        </Button>
        <Button
          className={css({ h: 'min-content' })}
          colors={{
            error: 'darkgreen',
            text: 'darkseagreen',
          }}
          danger
        >
          削除
        </Button>
      </Flex>
      <Flex flexWrap="wrap" gap="12px" mb="16px">
        <Button
          className={css({ h: 'min-content' })}
          colors={{
            primary: 'steelblue',
          }}
        >
          キャンセル
        </Button>
        <Button
          className={css({ h: 'min-content' })}
          colors={{
            primary: 'steelblue',
          }}
          variant="primary"
        >
          保存
        </Button>
        <Button
          className={css({ h: 'min-content' })}
          colors={{
            error: 'steelblue',
          }}
          danger
        >
          削除
        </Button>
      </Flex>
    </Box>
  )
}
