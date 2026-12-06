// What a component takes for the element it renders by default is unchanged
// by typing its `children` so JSX children match them as a subtype, which
// spares the checker the polymorphic overload of every element with element
// children
import { Box, Button, Image, Input, Text } from '../src'
import type { DevupDefaultComponentMergedProps } from '../src/types/props'
import type {
  SameProps,
  WrittenDefaultComponentMergedProps,
} from './same-props'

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

// The check tells props apart
// @ts-expect-error a key only one has
type _KeysDiffer = Assert<SameProps<{ a?: 1 }, { a?: 1; b?: 1 }>>
// @ts-expect-error a key optional in only one
type _OptionalityDiffers = Assert<SameProps<{ a?: 1 }, { a: 1 }>>
// @ts-expect-error a key typed differently
type _TypesDiffer = Assert<SameProps<{ a?: 1 }, { a?: 1 | 2 }>>
// @ts-expect-error a key in `Loose` taking other values
type _ValuesDiffer = Assert<SameProps<{ a?: 1 }, { a?: 1 | 2 }, 'a'>>
type _SameValues = Assert<SameProps<{ a?: 1 | 1 }, { a?: 1 }, 'a'>>

declare const items: string[]
declare const node: React.ReactNode

export const children = (
  <Box>
    <Text>one</Text>
    text
    {1}
    {null}
    {undefined}
    {false}
    {node}
    {items.map((item) => (
      <Text key={item}>{item}</Text>
    ))}
    {[<Text key="a">a</Text>, [<Text key="b">b</Text>]]}
    <Button>
      <Text>press</Text>
    </Button>
  </Box>
)
export const one = (
  <Box>
    <Text>one</Text>
  </Box>
)
export const passed = <Box>{node}</Box>
// @ts-expect-error an object is not a child
export const object = <Box>{{ a: 1 }}</Box>
// @ts-expect-error a function is not a child of an element
export const render = <Box>{() => <Text>a</Text>}</Box>
// @ts-expect-error an array holding an object is not a child
export const objects = <Box>{[{ a: 1 }]}</Box>
export const image = <Image src="/a.png" />
export const input = <Input value="a" />
