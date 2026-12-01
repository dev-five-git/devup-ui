import { Box, Flex, Text } from '@devup-ui/react'
import { useState } from 'react'

import { badge } from '../styles'

export function Home() {
  const [count, setCount] = useState(0)
  return (
    <Flex as="main" data-testid="layout" flexDir="column" gap="12px" p={4}>
      <Text color="$primary" data-testid="theme" typography="heading">
        Devup UI on Astro
      </Text>
      <Box
        _hover={{ bg: '#112233' }}
        as="button"
        bg="#2468ac"
        border="none"
        borderRadius="7px"
        color="#fff"
        data-testid="static"
        onClick={() => setCount(count + 1)}
        p={4}
        textAlign="left"
      >
        Hydrated island, clicked {count} times
      </Box>
      <Box bg="$text" data-testid="responsive" h="8px" w={['100px', '200px']} />
      <div className={badge} data-testid="imported">
        Imported style module
      </div>
      <a data-testid="navigate" href="/other">
        Another page
      </a>
    </Flex>
  )
}
