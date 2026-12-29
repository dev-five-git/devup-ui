import { Flex, VStack } from '@devup-ui/react'
import { Suspense } from 'react'

import { SearchCloseButton } from './SearchCloseButton'
import { SearchContent } from './SearchContent'
import { SearchInput } from './SearchInput'
import { SearchModalWrap } from './SearchModalWrap'

export function SearchModal() {
  return (
    <Suspense>
      <SearchModalWrap>
        {/* The field stays where it is, however many results there are */}
        <VStack
          bg="$containerBackground"
          borderBottomRadius={[null, null, '16px']}
          borderTopRadius="16px"
          bottom={['0', null, 'auto']}
          gap="10px"
          left={['0', null, '50%']}
          maxH={[null, null, 'min(600px, calc(90dvh - 16px))']}
          maxW={[null, null, '532px']}
          p="16px"
          pos="absolute"
          top={['16px', null, '10dvh']}
          transform={[null, null, 'translateX(-50%)']}
          w="100%"
          wordBreak="keep-all"
        >
          <Flex alignItems="center" gap="4px">
            <SearchInput />
            <SearchCloseButton />
          </Flex>
          <SearchContent />
        </VStack>
      </SearchModalWrap>
    </Suspense>
  )
}
