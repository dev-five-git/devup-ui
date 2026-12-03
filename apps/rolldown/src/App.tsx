import { Box, Flex, Text } from '@devup-ui/react'
import { lazy, Suspense } from 'react'
import { TsdownLib } from 'tsdown-lib-example'

import { badge } from './styles'

const Lazy = lazy(() => import('./Lazy'))

export function App() {
  return (
    <Flex as="main" data-testid="layout" flexDir="column" gap="12px" p={4}>
      <Text color="$primary" data-testid="theme" typography="heading">
        Devup UI on Rolldown
      </Text>
      <Box
        _hover={{ bg: '#112233' }}
        bg="#2468ac"
        borderRadius="7px"
        color="#fff"
        data-testid="static"
        p={4}
      >
        Static extraction
      </Box>
      <Box bg="$text" data-testid="responsive" h="8px" w={['100px', '200px']} />
      <div className={badge} data-testid="imported">
        Imported style module
      </div>
      <TsdownLib />
      <Suspense fallback={null}>
        <Lazy />
      </Suspense>
    </Flex>
  )
}
