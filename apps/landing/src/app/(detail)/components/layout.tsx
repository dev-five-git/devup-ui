import { SnackbarProvider } from '@devup-ui/components'
import { Box, css, Flex } from '@devup-ui/react'

import { RightIndex } from '../docs/RightIndex'
import { LeftMenu } from './LeftMenu'
import { ScrollToTop } from './ScrollToTop'

export default function Layout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <SnackbarProvider className={css({ fontFamily: 'Pretendard' })}>
      <ScrollToTop />
      <Flex maxW="1920px" minH="calc(100vh - 500px)" mx="auto">
        <Box display={['none', null, 'initial']} p="20px 16px" w="220px">
          <Box pos="sticky" top={['70px', null, '90px']}>
            <LeftMenu />
          </Box>
        </Box>
        <Box
          className="markdown-body"
          flex={1}
          overflow="auto"
          px={['16px', '30px', '60px']}
          py={['24px', '40px']}
          w="100%"
        >
          {children}
        </Box>
        <Box display={['none', null, null, null, null, 'initial']}>
          <Box pos="sticky" top={['50px', null, '70px']}>
            <RightIndex />
          </Box>
        </Box>
      </Flex>
    </SnackbarProvider>
  )
}
