import { Box, Flex, Text } from '@devup-ui/react'
import { Link } from 'react-router'

import { badge } from '../styles'

export function meta() {
  return [{ title: 'Devup UI on React Router' }]
}

export default function Home() {
  return (
    <Flex as="main" data-testid="layout" flexDir="column" gap="12px" p={4}>
      <Text color="$primary" data-testid="theme" typography="heading">
        Devup UI on React Router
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
