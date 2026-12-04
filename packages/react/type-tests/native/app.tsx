// The components typed for React Native (`@devup-ui/react/native/types`):
// each takes the props of the React Native component it renders, and its
// style props as on the web
import { Box, Button, css, Flex, Image, Input, Text } from '@devup-ui/react'
import type { DevupDefaultComponentMergedProps } from '@devup-ui/react/types/props'

import type {
  SameProps,
  WrittenDefaultComponentMergedProps,
} from '../same-props'

export const app = (
  <Box bg="red" className={css({ p: 1 })} onLayout={() => {}} testID="card">
    <Flex accessibilityRole="header" gap={2}>
      <Text numberOfLines={1} onPress={() => {}}>
        title
      </Text>
    </Flex>
    <Input
      _focus={{ borderColor: 'blue' }}
      onChangeText={(text: string) => text}
      secureTextEntry
    />
    <Button _active={{ opacity: 0.5 }} onPress={() => {}}>
      <Text>press</Text>
    </Button>
    <Image h={10} source={{ uri: 'https://example.com/a.png' }} w={10} />
  </Box>
)

// @ts-expect-error a View has no href
export const link = <Box href="/" />
// @ts-expect-error a TextInput reports its text with onChangeText
export const input = <Input onInput={() => {}} />

// The props of each component are unchanged by typing `children` so JSX
// children match them as a subtype, also where they are a React Native
// component's
type Assert<T extends true> = T
type _DivPropsStaySame = Assert<
  SameProps<
    DevupDefaultComponentMergedProps<'div'>,
    WrittenDefaultComponentMergedProps<'div'>,
    'children'
  >
>
type _SpanPropsStaySame = Assert<
  SameProps<
    DevupDefaultComponentMergedProps<'span'>,
    WrittenDefaultComponentMergedProps<'span'>,
    'children'
  >
>
type _ButtonPropsStaySame = Assert<
  SameProps<
    DevupDefaultComponentMergedProps<'button'>,
    WrittenDefaultComponentMergedProps<'button'>,
    'children'
  >
>
type _ImgPropsStaySame = Assert<
  SameProps<
    DevupDefaultComponentMergedProps<'img'>,
    WrittenDefaultComponentMergedProps<'img'>,
    'children'
  >
>
type _InputPropsStaySame = Assert<
  SameProps<
    DevupDefaultComponentMergedProps<'input'>,
    WrittenDefaultComponentMergedProps<'input'>,
    'children'
  >
>

// A Pressable renders its children from its state
export const pressed = (
  <Button>{({ pressed }) => <Text>{pressed ? 'on' : 'off'}</Text>}</Button>
)
