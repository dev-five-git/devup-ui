import { describe, expect, it } from 'bun:test'
import { createRef, type ReactElement } from 'react'

import { __devupStyledComponent } from '../styled-component'

interface Rendered {
  type: unknown
  props: Record<string, unknown>
}

function render(
  component: ReturnType<typeof __devupStyledComponent>,
  props: Record<string, unknown>,
  ref: unknown = null,
): Rendered {
  const { render } = component as unknown as {
    render: (props: Record<string, unknown>, ref: unknown) => ReactElement
  }
  const element = render(props, ref) as unknown as Rendered & {
    ref?: unknown
  }
  return {
    type: element.type,
    props: {
      ...element.props,
      ...('ref' in element.props ? {} : { ref: element.ref }),
    },
  }
}

describe('__devupStyledComponent', () => {
  it('is marked as a styled component', () => {
    expect(__devupStyledComponent('div', 'a').styledComponentId).toBe('devup')
  })

  it('renders its tag with its classes, the ref and the style it is given', () => {
    const ref = createRef<HTMLDivElement>()
    const style = { color: 'red' }
    const rendered = render(
      __devupStyledComponent('section', 'a b'),
      { style, id: 'x', children: 'text' },
      ref,
    )
    expect(rendered.type).toBe('section')
    expect(rendered.props).toEqual({
      id: 'x',
      children: 'text',
      ref,
      as: undefined,
      className: 'a b',
      style,
    })
  })

  it('writes the classes before the className it is given', () => {
    expect(
      render(__devupStyledComponent('div', 'a'), { className: 'own' }).props
        .className,
    ).toBe('a own')
  })

  it('renders the className it is given alone when it has no classes', () => {
    const component = __devupStyledComponent('div', '')
    expect(render(component, { className: 'own' }).props.className).toBe('own')
    expect(render(component, {}).props.className).toBeUndefined()
  })

  it('renders `as` in place of its tag and passes `forwardedAs` on as `as`', () => {
    const rendered = render(__devupStyledComponent('div', 'a'), {
      as: 'a',
      forwardedAs: 'button',
    })
    expect(rendered.type).toBe('a')
    expect(rendered.props.as).toBe('button')
    expect('forwardedAs' in rendered.props).toBe(false)
  })

  it('leaves out `$` props and `theme` by default', () => {
    const rendered = render(__devupStyledComponent('div', 'a'), {
      $active: true,
      theme: {},
      title: 't',
    })
    expect(rendered.props).not.toHaveProperty('$active')
    expect(rendered.props).not.toHaveProperty('theme')
    expect(rendered.props.title).toBe('t')
  })

  it('leaves out the props it is told to', () => {
    const rendered = render(__devupStyledComponent('div', 'a', ['size']), {
      size: 2,
      theme: {},
      $x: 1,
    })
    expect(rendered.props).not.toHaveProperty('size')
    expect(rendered.props).not.toHaveProperty('$x')
    expect(rendered.props.theme).toEqual({})
  })
})
