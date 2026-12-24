import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test'
import { fireEvent, render } from 'bun-test-env-dom'
import { createRef } from 'react'

import { ThemeButton } from '../index'

const root = document.documentElement

describe('ThemeButton', () => {
  let theme: string | null
  beforeEach(() => {
    theme = root.getAttribute('data-theme')
    root.removeAttribute('data-theme')
  })
  afterEach(() => {
    if (theme === null) root.removeAttribute('data-theme')
    else root.setAttribute('data-theme', theme)
    localStorage.clear()
  })

  it.each([undefined, 'sm', 'md', 'lg'] as const)(
    'renders the size %p',
    (size) => {
      expect(render(<ThemeButton size={size} />).container).toMatchSnapshot()
    },
  )

  it.each(['sm', 'md', 'lg'] as const)(
    'has other icons where it is filled, and is the same but for them, in %p',
    (size) => {
      const line = render(<ThemeButton size={size} variant="line" />).container
      const filled = render(
        <ThemeButton size={size} variant="filled" />,
      ).container
      const icons = [...filled.querySelectorAll('svg')]
      expect(icons).toHaveLength(2)
      for (const icon of icons) {
        expect(icon).toHaveAttribute('fill', 'currentColor')
        expect(icon).toHaveAttribute('stroke', 'none')
      }
      const rest = (container: HTMLElement) =>
        container.innerHTML.replaceAll(/<svg([^>]*)>.*?<\/svg>/gu, (_, own) =>
          String(/(?:class|width)="[^"]*"/gu.exec(own)?.[0]),
        )
      expect(rest(filled)).toBe(rest(line))
    },
  )

  it('renders the same in either theme, for CSS to pick from', () => {
    const { container, rerender } = render(<ThemeButton />)
    const light = container.innerHTML

    root.setAttribute('data-theme', 'dark')
    rerender(<ThemeButton />)
    expect(container.innerHTML).toBe(light)
  })

  it.each([
    [null, 'dark'],
    ['light', 'dark'],
    ['default', 'dark'],
    ['dark', 'light'],
  ])('goes from %p to %p at once', (from, to) => {
    if (from) root.setAttribute('data-theme', from)
    const { getByRole } = render(<ThemeButton />)

    fireEvent.click(getByRole('button'))
    expect(root.getAttribute('data-theme')).toBe(to)
  })

  it.each([
    [false, 'dark'],
    [true, 'light'],
  ])('lets its owner handle a press first, prevented %p', (prevents, after) => {
    root.setAttribute('data-theme', 'light')
    const onClick = mock((event: React.MouseEvent) => {
      if (prevents) event.preventDefault()
    })
    const { getByRole } = render(<ThemeButton onClick={onClick} />)

    fireEvent.click(getByRole('button'))
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(root.getAttribute('data-theme')).toBe(after)
  })

  it('takes labels, colors, native props and a ref', () => {
    const ref = createRef<HTMLButtonElement>()
    const { getByText } = render(
      <ThemeButton
        ref={ref}
        className="outer"
        colors={{ primaryFocus: 'blue', text: 'red' }}
        data-testid="theme"
        labels={{ dark: '다크 모드로 바꾸기', light: '라이트 모드로 바꾸기' }}
      />,
    )
    const style = ref.current?.getAttribute('style')

    expect(getByText('다크 모드로 바꾸기')).toBeInTheDocument()
    expect(getByText('라이트 모드로 바꾸기')).toBeInTheDocument()
    expect(ref.current?.type).toBe('button')
    expect(ref.current).toHaveClass('outer')
    expect(ref.current).toHaveAttribute('data-testid', 'theme')
    expect(style).toContain('--text: red')
    expect(style).toContain('--primaryFocus: blue')
  })
})
