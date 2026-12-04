import { describe, expect, it, mock } from 'bun:test'
import { fireEvent, render } from 'bun-test-env-dom'
import { createRef } from 'react'

import { getPageItems, Pagination } from '../index'

function pageNumbers(container: HTMLElement) {
  return Array.from(container.querySelectorAll('li')).map(
    (item) => item.textContent,
  )
}

describe('getPageItems', () => {
  it.each([
    [1, 5, 1, [1, 2, 3, 4, 5]],
    [4, 7, 1, [1, 2, 3, 4, 5, 6, 7]],
    [1, 10, 1, [1, 2, 3, 4, 5, 'end-ellipsis', 10]],
    [4, 10, 1, [1, 2, 3, 4, 5, 'end-ellipsis', 10]],
    [5, 10, 1, [1, 'start-ellipsis', 4, 5, 6, 'end-ellipsis', 10]],
    [7, 10, 1, [1, 'start-ellipsis', 6, 7, 8, 9, 10]],
    [10, 10, 1, [1, 'start-ellipsis', 6, 7, 8, 9, 10]],
    [10, 20, 0, [1, 'start-ellipsis', 10, 'end-ellipsis', 20]],
    [10, 20, 2, [1, 'start-ellipsis', 8, 9, 10, 11, 12, 'end-ellipsis', 20]],
  ])('shows page %p of %p with %p siblings', (page, total, siblings, items) => {
    expect(getPageItems(page, total, siblings)).toEqual(items)
  })
})

describe('Pagination', () => {
  it('renders the pages', () => {
    expect(
      render(<Pagination defaultPage={5} totalPages={10} />).container,
    ).toMatchSnapshot()
  })

  it('is a navigation landmark with a named button per page', () => {
    const { getByRole } = render(<Pagination defaultPage={2} totalPages={3} />)

    expect(getByRole('navigation', { name: 'Pagination' })).toBeInTheDocument()
    expect(getByRole('button', { name: 'Previous page' })).toBeInTheDocument()
    expect(getByRole('button', { name: 'Next page' })).toBeInTheDocument()
    expect(getByRole('button', { name: 'Page 2' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(getByRole('button', { name: 'Page 1' })).not.toHaveAttribute(
      'aria-current',
    )
  })

  it('hides the ellipses from assistive technology', () => {
    const { container } = render(<Pagination defaultPage={5} totalPages={10} />)
    const ellipses = container.querySelectorAll('li[aria-hidden]')

    expect(ellipses).toHaveLength(2)
    expect(ellipses[0].textContent).toBe('…')
  })

  it('moves to a page, the previous and the next one', () => {
    const onPageChange = mock()
    const { container, getByRole } = render(
      <Pagination onPageChange={onPageChange} totalPages={10} />,
    )

    fireEvent.click(getByRole('button', { name: 'Page 3' }))
    expect(onPageChange).toHaveBeenLastCalledWith(3)
    expect(getByRole('button', { name: 'Page 3' })).toHaveAttribute(
      'aria-current',
      'page',
    )

    fireEvent.click(getByRole('button', { name: 'Next page' }))
    expect(onPageChange).toHaveBeenLastCalledWith(4)
    fireEvent.click(getByRole('button', { name: 'Previous page' }))
    expect(onPageChange).toHaveBeenLastCalledWith(3)

    fireEvent.click(getByRole('button', { name: 'Page 3' }))
    expect(onPageChange).toHaveBeenCalledTimes(3)
    expect(pageNumbers(container)).toEqual([
      '',
      '1',
      '2',
      '3',
      '4',
      '5',
      '…',
      '10',
      '',
    ])
  })

  it('disables previous on the first page and next on the last', () => {
    const { getByRole, rerender } = render(<Pagination totalPages={3} />)

    expect(getByRole('button', { name: 'Previous page' })).toBeDisabled()
    expect(getByRole('button', { name: 'Next page' })).toBeEnabled()

    rerender(<Pagination page={3} totalPages={3} />)
    expect(getByRole('button', { name: 'Previous page' })).toBeEnabled()
    expect(getByRole('button', { name: 'Next page' })).toBeDisabled()
  })

  it('follows a controlled page', () => {
    const onPageChange = mock()
    const { getByRole } = render(
      <Pagination onPageChange={onPageChange} page={2} totalPages={5} />,
    )

    fireEvent.click(getByRole('button', { name: 'Page 4' }))
    expect(onPageChange).toHaveBeenCalledWith(4)
    expect(getByRole('button', { name: 'Page 2' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it.each([
    [0, 5, 'Page 1'],
    [9, 5, 'Page 5'],
    [2.7, 5, 'Page 2'],
    [Number.NaN, 5, 'Page 1'],
  ])('keeps page %p within 1 and %p', (page, totalPages, current) => {
    const { getByRole } = render(
      <Pagination page={page} totalPages={totalPages} />,
    )

    expect(getByRole('button', { name: current })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it.each([0, -2, Number.NaN])('shows one page for %p pages', (totalPages) => {
    const { getAllByRole } = render(<Pagination totalPages={totalPages} />)

    expect(getAllByRole('button')).toHaveLength(3)
  })

  it('treats a negative sibling count as none', () => {
    const { container } = render(
      <Pagination page={10} siblingCount={-1} totalPages={20} />,
    )

    expect(pageNumbers(container)).toEqual(['', '1', '…', '10', '…', '20', ''])
  })

  it('disables every button', () => {
    const { getAllByRole } = render(
      <Pagination defaultPage={2} disabled totalPages={3} />,
    )

    for (const button of getAllByRole('button')) expect(button).toBeDisabled()
  })

  it('takes labels for its buttons and its landmark', () => {
    const { getByRole } = render(
      <Pagination
        aria-label="Results"
        getPageLabel={(page) => `${page} 페이지`}
        nextLabel="다음"
        previousLabel="이전"
        totalPages={2}
      />,
    )

    expect(getByRole('navigation', { name: 'Results' })).toBeInTheDocument()
    expect(getByRole('button', { name: '이전' })).toBeInTheDocument()
    expect(getByRole('button', { name: '다음' })).toBeInTheDocument()
    expect(getByRole('button', { name: '2 페이지' })).toBeInTheDocument()
  })

  it('takes class names, colors, native props and a ref', () => {
    const ref = createRef<HTMLElement>()
    const { container } = render(
      <Pagination
        ref={ref}
        className="outer"
        classNames={{ item: 'item', selected: 'selected', ellipsis: 'gap' }}
        colors={{
          primary: 'red',
          selectedBackground: 'pink',
          text: 'black',
          border: 'gray',
          inputBackground: 'white',
          disabledText: 'silver',
        }}
        data-testid="pagination"
        defaultPage={1}
        totalPages={10}
      />,
    )
    const style = ref.current?.getAttribute('style')

    expect(ref.current?.tagName).toBe('NAV')
    expect(ref.current).toHaveClass('outer')
    expect(ref.current).toHaveAttribute('data-testid', 'pagination')
    expect(style).toContain('--primary: red')
    expect(style).toContain('--selectedBackground: pink')
    expect(style).toContain('--text: black')
    expect(style).toContain('--border: gray')
    expect(style).toContain('--inputBackground: white')
    expect(style).toContain('--disabledText: silver')
    expect(container.querySelectorAll('.item')).toHaveLength(8)
    expect(container.querySelector('.selected')).toHaveClass('item')
    expect(container.querySelector('.selected')?.textContent).toBe('1')
    expect(container.querySelector('.gap')?.textContent).toBe('…')
  })

  it('gives the selected class without an item class', () => {
    const { container } = render(
      <Pagination classNames={{ selected: 'selected' }} totalPages={2} />,
    )

    expect(container.querySelector('.selected')?.textContent).toBe('1')
  })
})
