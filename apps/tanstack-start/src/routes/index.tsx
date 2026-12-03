import { Box, Flex, Text } from '@devup-ui/react'
import { createFileRoute, Link } from '@tanstack/react-router'

import { badge } from '../styles'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  return (
    <Flex as="main" data-testid="layout" flexDir="column" gap="12px" p={4}>
      <Text color="$primary" data-testid="theme" typography="heading">
        Devup UI on TanStack Start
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
      <Link data-testid="navigate" to="/other">
        Another route
      </Link>
    </Flex>
  )
}
