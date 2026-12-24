import { afterEach, describe, expect, it, mock } from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'
import { createRef } from 'react'

import { Pagination } from '../index'

/** What the row shows, with `<` and `>` for the arrows; hidden numbers are left out */
function row(container: HTMLElement) {
  return [...container.querySelectorAll('li')]
    .filter((item) => !item.className.includes('display-0-none'))
    .map((item) => {
      const button = item.querySelector('button')
      const name = button?.getAttribute('aria-label')?.split(' ')[0] ?? ''
      const text =
        { First: '<<', Previous: '<', Next: '>', Last: '>>' }[name] ??
        item.textContent
      return button?.disabled ? `(${text})` : text
    })
    .join(' ')
}

const current = (container: HTMLElement) =>
  container.querySelector('[aria-current=page]')?.textContent

describe('Pagination', () => {
  it.each(['square', 'circle', 'clear'] as const)(
    'renders the %s variant',
    (variant) => {
      expect(
        render(<Pagination defaultPage={2} totalPages={3} variant={variant} />)
          .container,
      ).toMatchSnapshot()
    },
  )

  it.each([
    [1, 10, '(<) 1 2 3 4 5 >'],
    [7, 10, '< 5 6 7 8 9 >'],
    [8, 10, '< 6 7 8 9 10 >'],
    [10, 10, '< 6 7 8 9 10 (>)'],
    [10, 20, '< 8 9 10 11 12 >'],
    [1, 21, '(<<) (<) 1 2 3 4 5 > >>'],
    [7, 30, '<< < 5 6 7 8 9 > >>'],
    [30, 30, '<< < 26 27 28 29 30 (>) (>>)'],
    [1, 1, '(<) 1 (>)'],
    [1, 0, '(<) 1 (>)'],
    [1, Number.NaN, '(<) 1 (>)'],
  ])('shows page %p of %p as %p', (page, totalPages, shown) => {
    const { container } = render(
      <Pagination page={page} totalPages={totalPages} />,
    )

    expect(row(container)).toBe(shown)
  })

  it.each([
    [1, 6, '(<) 1 2 3 4 5 6 >'],
    [1, 12, '(<) 1 2 3 4 5 … 12 >'],
    [6, 12, '< 1 … 5 6 7 … 12 >'],
    [30, 30, '< 1 … 26 27 28 29 30 (>)'],
  ])('shows the ends of page %p of %p as %p', (page, totalPages, shown) => {
    const { container } = render(
      <Pagination ends="numbers" page={page} totalPages={totalPages} />,
    )

    expect(row(container)).toBe(shown)
  })

  it('hides what stands for the numbers left out from screen readers', () => {
    const { getAllByText } = render(
      <Pagination defaultPage={6} disabled ends="numbers" totalPages={12} />,
    )

    for (const gap of getAllByText('…')) {
      expect(gap).toHaveAttribute('aria-hidden', 'true')
    }
  })

  it.each([
    ['First page', 1],
    ['Previous page', 6],
    ['Page 5', 5],
    ['Next page', 8],
    ['Last page', 30],
  ])('moves with %p to page %p', (name, page) => {
    const onPageChange = mock()
    const { container, getByRole } = render(
      <Pagination
        defaultPage={7}
        onPageChange={onPageChange}
        totalPages={30}
      />,
    )

    fireEvent.click(getByRole('button', { name }))
    expect(onPageChange.mock.calls).toEqual([[page]])
    expect(current(container)).toBe(String(page))
  })

  it('stays when the current page is pressed', () => {
    const onPageChange = mock()
    const { getByRole } = render(
      <Pagination onPageChange={onPageChange} totalPages={3} />,
    )

    fireEvent.click(getByRole('button', { name: 'Page 1' }))
    expect(onPageChange).not.toHaveBeenCalled()
  })

  it('follows a controlled page', () => {
    const onPageChange = mock()
    const { container, getByRole, rerender } = render(
      <Pagination onPageChange={onPageChange} page={2} totalPages={5} />,
    )

    fireEvent.click(getByRole('button', { name: 'Page 4' }))
    expect(onPageChange).toHaveBeenCalledWith(4)
    expect(current(container)).toBe('2')

    rerender(<Pagination onPageChange={onPageChange} page={4} totalPages={5} />)
    expect(current(container)).toBe('4')
  })

  it.each(['pages', 'input'] as const)('disables all of its %s', (type) => {
    const { container } = render(
      <Pagination defaultPage={7} disabled totalPages={30} type={type} />,
    )

    for (const control of container.querySelectorAll('button, input')) {
      expect(control).toBeDisabled()
    }
  })

  describe('with a field', () => {
    it('shows the page in the field and the number of pages after it', () => {
      const { container, getByRole } = render(
        <Pagination defaultPage={3} totalPages={30} type="input" />,
      )
      const field = getByRole('textbox', { name: 'Page' })

      expect(field).toHaveValue('3')
      expect(field).toHaveAttribute('inputmode', 'numeric')
      expect(field).toHaveAccessibleDescription('/ 30')
      expect(row(container)).toBe('<  / 30 >')
    })

    it.each([
      ['12', '12', [[12]]],
      [' 8 ', '8', [[8]]],
      ['99', '30', [[30]]],
      ['0', '1', [[1]]],
      ['-4', '1', [[1]]],
      ['4.6', '4', [[4]]],
      ['abc', '3', []],
      ['', '3', []],
      ['3', '3', []],
    ])('takes %p as page %p', (typed, page, calls) => {
      for (const leave of ['Enter', 'blur']) {
        const onPageChange = mock()
        const { getByRole, unmount } = render(
          <Pagination
            defaultPage={3}
            onPageChange={onPageChange}
            totalPages={30}
            type="input"
          />,
        )
        const field = getByRole('textbox')

        fireEvent.change(field, { target: { value: typed } })
        expect(field).toHaveValue(typed)
        expect(onPageChange).not.toHaveBeenCalled()
        if (leave === 'Enter') fireEvent.keyDown(field, { key: 'Enter' })
        else fireEvent.blur(field)
        expect(field).toHaveValue(page)
        // Leaving it after Enter does not move again
        fireEvent.blur(field)
        expect(onPageChange.mock.calls).toEqual(calls as [number][])
        unmount()
      }
    })

    it('does not submit the form around it on Enter, and leaves other keys alone', () => {
      const { getByRole } = render(<Pagination totalPages={3} type="input" />)
      const field = getByRole('textbox')

      expect(fireEvent.keyDown(field, { key: 'Enter' })).toBe(false)
      expect(fireEvent.keyDown(field, { key: '2' })).toBe(true)
    })

    it('moves with its arrows', () => {
      const { getByRole } = render(
        <Pagination defaultPage={3} totalPages={30} type="input" />,
      )

      fireEvent.click(getByRole('button', { name: 'Next page' }))
      expect(getByRole('textbox')).toHaveValue('4')
    })
  })

  describe('where the row is narrow', () => {
    const names = ['clientWidth', 'scrollWidth'] as const
    const originals = names.map(
      (name) =>
        [
          name,
          Object.getOwnPropertyDescriptor(HTMLElement.prototype, name),
        ] as const,
    )
    const { ResizeObserver } = globalThis
    let resize: () => void = () => {}
    const observed: Element[] = []

    /** Lays rows out as 34px for each place, in the width given */
    function layOut(width: { current: number }) {
      const places = (list: HTMLElement) =>
        [...list.children].filter((item) => {
          const { display } = (item as HTMLElement).style
          return display
            ? display === 'block'
            : !item.className.includes('display-0-none')
        }).length * 34
      Object.defineProperties(HTMLElement.prototype, {
        clientWidth: {
          configurable: true,
          get(this: HTMLElement) {
            return Math.min(places(this), width.current)
          },
        },
        scrollWidth: {
          configurable: true,
          get(this: HTMLElement) {
            return places(this)
          },
        },
      })
      globalThis.ResizeObserver = class {
        constructor(callback: () => void) {
          resize = callback
        }
        observe(element: Element) {
          observed.push(element)
        }
        unobserve() {}
        disconnect() {
          observed.length = 0
        }
      } as unknown as typeof ResizeObserver
    }

    afterEach(() => {
      globalThis.ResizeObserver = ResizeObserver
      for (const [name, own] of originals) {
        if (own) Object.defineProperty(HTMLElement.prototype, name, own)
        else Reflect.deleteProperty(HTMLElement.prototype, name)
      }
    })

    it.each([
      [280, '<< < 6 7 8 > >>'],
      // The ends go where three numbers do not fit beside them
      [237, '< 6 7 8 >'],
      [10, '< 6 7 8 >'],
    ])('shows what fits in %ppx', (width, shown) => {
      layOut({ current: width })
      const { container } = render(
        <Pagination defaultPage={7} totalPages={30} />,
      )
      expect(row(container)).toBe(shown)
    })

    it.each([
      [1, '(<<) (<) 1 2 3 > >>'],
      [7, '<< < 6 7 8 > >>'],
      [30, '<< < 28 29 30 (>) (>>)'],
    ])('shows three numbers around page %p', (page, shown) => {
      layOut({ current: 280 })
      const { container } = render(<Pagination page={page} totalPages={30} />)

      expect(row(container)).toBe(shown)
    })

    it('shows five again once they fit', () => {
      const width = { current: 280 }
      layOut(width)
      const { container, getByRole, unmount } = render(
        <Pagination defaultPage={7} totalPages={30} />,
      )
      expect(observed).toEqual([
        container,
        getByRole('navigation'),
        getByRole('list'),
      ])

      width.current = 400
      act(() => resize())
      expect(row(container)).toBe('<< < 5 6 7 8 9 > >>')
      width.current = 280
      act(() => resize())
      expect(row(container)).toBe('<< < 6 7 8 > >>')

      unmount()
      expect(observed).toEqual([])
    })

    it('fits without a ResizeObserver', () => {
      layOut({ current: 280 })
      Reflect.deleteProperty(globalThis, 'ResizeObserver')

      expect(
        row(render(<Pagination page={7} totalPages={30} />).container),
      ).toBe('<< < 6 7 8 > >>')
    })
  })

  it('takes names for its landmark, its buttons and its field', () => {
    const { getByRole, rerender } = render(
      <Pagination
        aria-label="검색 결과"
        defaultPage={2}
        getPageLabel={(page) => `${page} 페이지`}
        labels={{ first: '처음', previous: '이전', next: '다음', last: '끝' }}
        totalPages={30}
      />,
    )

    expect(getByRole('navigation', { name: '검색 결과' })).toBeInTheDocument()
    for (const name of ['처음', '이전', '다음', '끝', '2 페이지']) {
      expect(getByRole('button', { name })).toBeInTheDocument()
    }

    rerender(
      <Pagination labels={{ input: '페이지' }} totalPages={30} type="input" />,
    )
    expect(getByRole('textbox', { name: '페이지' })).toBeInTheDocument()
  })

  it('takes class names, colors, native props and a ref', () => {
    const ref = createRef<HTMLElement>()
    const colors = {
      primary: 'red',
      text: 'black',
      border: 'gray',
      caption: 'brown',
      inputBackground: 'white',
      inputDisabledBackground: 'beige',
      inputDisabledText: 'silver',
      primaryBackground: 'pink',
      primaryFocus: 'blue',
      selectedBackground: 'gold',
    }
    const { container } = render(
      <Pagination
        ref={ref}
        className="outer"
        classNames={{ list: 'list', button: 'button', input: 'input' }}
        colors={colors}
        data-testid="pagination"
        totalPages={30}
        type="input"
      />,
    )

    expect(ref.current?.tagName).toBe('NAV')
    expect(ref.current).toHaveClass('outer')
    expect(ref.current).toHaveAttribute('data-testid', 'pagination')
    for (const color of Object.values(colors)) {
      expect(ref.current?.getAttribute('style')).toContain(`: ${color}`)
    }
    expect(container.querySelector('ul')).toHaveClass('list')
    expect(container.querySelectorAll('button.button')).toHaveLength(2)
    expect(container.querySelector('input')).toHaveClass('input')
  })
})
