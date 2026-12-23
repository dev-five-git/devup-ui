import { describe, expect, it, mock } from 'bun:test'
import { fireEvent, render, screen, within } from 'bun-test-env-dom'
import { createRef } from 'react'

import { PaginationBar, type PaginationBarProps } from '../PaginationBar'

/** The two ways to pick, of which CSS shows one by the width of the screen */
const field = () => screen.getByRole('combobox', { name: 'Items per page' })
const opener = (size: number) =>
  screen.getByRole('button', { name: `Items per page ${size}` })
const current = () =>
  within(screen.getByRole('navigation')).getByRole('button', {
    current: 'page',
  }).textContent
const pick = (size: string) => {
  fireEvent.click(field())
  fireEvent.click(screen.getByRole('option', { name: size }))
}
/** What tells the items on the page */
const shown = () => document.querySelector('.range')?.textContent
const Bar = (props: Partial<PaginationBarProps>) => (
  <PaginationBar classNames={{ range: 'range' }} totalItems={315} {...props} />
)

describe('PaginationBar', () => {
  it('renders the items on the page, the pages and how many items a page has', () => {
    const { container } = render(<Bar />)
    for (const element of container.querySelectorAll('[id]')) element.id = 'id'
    for (const element of container.querySelectorAll('[aria-labelledby]'))
      element.setAttribute('aria-labelledby', 'id')
    expect(container).toMatchSnapshot()
  })

  it.each<[string, Partial<PaginationBarProps>, string, string]>([
    ['the first page', {}, '1-10 of 315', '1'],
    ['a page within', { defaultPage: 4 }, '31-40 of 315', '4'],
    ['the last page', { defaultPage: 32 }, '311-315 of 315', '32'],
    ['a page there is not', { defaultPage: 99 }, '311-315 of 315', '32'],
    [
      'another size',
      { defaultPage: 2, defaultPageSize: 50 },
      '51-100 of 315',
      '2',
    ],
    ['no items', { totalItems: 0 }, '0 of 0', '1'],
    ['no number of items', { totalItems: Number.NaN }, '0 of 0', '1'],
  ])('tells the items on %s', (_, props, range, page) => {
    render(<Bar {...props} />)
    expect(shown()).toBe(range)
    expect(current()).toBe(page)
  })

  it('has nowhere to go without items', () => {
    render(<Bar totalItems={0} />)
    for (const name of ['Previous page', 'Next page']) {
      expect(screen.getByRole('button', { name })).toBeDisabled()
    }
  })

  it('moves to the page the first item is on when the size changes', () => {
    const onPageChange = mock()
    const onPageSizeChange = mock()
    render(
      <Bar
        defaultPage={4}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />,
    )
    pick('20')
    expect(shown()).toBe('21-40 of 315')
    expect(current()).toBe('2')
    expect(onPageSizeChange.mock.calls).toEqual([[20]])
    expect(onPageChange.mock.calls).toEqual([[2]])

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(shown()).toBe('41-60 of 315')
    expect(onPageChange.mock.calls).toEqual([[2], [3]])
  })

  it('says nothing about a page that stays', () => {
    const onPageChange = mock()
    render(<Bar onPageChange={onPageChange} />)
    pick('100')
    expect(shown()).toBe('1-100 of 315')
    expect(onPageChange).not.toHaveBeenCalled()
  })

  it('picks the size from a sheet, which closes with the pick', () => {
    const onPageSizeChange = mock()
    render(<Bar defaultPage={4} onPageSizeChange={onPageSizeChange} />)
    fireEvent.click(opener(10))
    expect(opener(10)).toHaveAttribute('aria-expanded', 'true')
    const sheet = () => screen.getByRole('dialog', { name: 'Items per page' })
    expect(
      within(sheet())
        .getAllByRole('button')
        .slice(1)
        .map((button) => button.textContent),
    ).toEqual(['10', '20', '50', '100'])

    // The one there is changes nothing
    fireEvent.click(within(sheet()).getByRole('button', { name: '10' }))
    expect(opener(10)).toHaveAttribute('aria-expanded', 'false')
    expect(onPageSizeChange).not.toHaveBeenCalled()

    fireEvent.click(opener(10))
    fireEvent.click(within(sheet()).getByRole('button', { name: '20' }))
    expect(onPageSizeChange.mock.calls).toEqual([[20]])
    expect(opener(20)).toHaveAttribute('aria-expanded', 'false')
    expect(shown()).toBe('21-40 of 315')

    fireEvent.click(opener(20))
    fireEvent.click(within(sheet()).getByRole('button', { name: 'Close' }))
    expect(opener(20)).toHaveAttribute('aria-expanded', 'false')
  })

  it('leaves the page and the size to an owner', () => {
    const { rerender } = render(<Bar page={4} pageSize={10} />)
    pick('20')
    expect(shown()).toBe('31-40 of 315')
    rerender(<Bar page={2} pageSize={20} />)
    expect(shown()).toBe('21-40 of 315')
    expect(field()).toHaveTextContent('20')
  })

  it('keeps the words of the range whole', () => {
    render(<Bar formatRange={() => '128개 중 1-15'} />)
    const words = document.querySelectorAll('.range > span')
    expect([...words].map((word) => word.textContent)).toEqual([
      '128개',
      '중',
      '1-15',
    ])
    expect(shown()).toBe('128개 중 1-15')
  })

  it('takes sizes and words of its own', () => {
    render(
      <Bar
        defaultPageSize={15}
        formatPageSize={(size) => `${size}개`}
        formatRange={(first, last, total) => `${total}개 중 ${first}-${last}`}
        pageSizeLabel="한 쪽에"
        pageSizes={[30, 5]}
      />,
    )
    expect(shown()).toBe('315개 중 1-15')
    fireEvent.click(screen.getByRole('combobox', { name: '한 쪽에' }))
    // The one in use is among them, and they are in order
    expect(
      screen.getAllByRole('option').map((option) => option.textContent),
    ).toEqual(['5개', '15개', '30개'])
    expect(
      screen.getByRole('button', { name: '한 쪽에 15개', hidden: true }),
    ).toBeInTheDocument()
  })

  it('takes class names, colors, the props of a pagination and a ref', () => {
    const ref = createRef<HTMLDivElement>()
    const { container } = render(
      <Bar
        ref={ref}
        aria-label="Orders"
        className="own"
        classNames={{
          button: 'button',
          pageSize: 'size',
          pageSizeLabel: 'label',
          range: 'range',
        }}
        colors={{ caption: 'tan', primary: 'red' }}
        disabled
        type="input"
      />,
    )
    expect(ref.current).toBe(container.firstElementChild as HTMLDivElement)
    expect(ref.current).toHaveClass('own')
    expect(ref.current?.getAttribute('style')).toContain(': red')
    expect(ref.current?.getAttribute('style')).toContain(': tan')
    expect(screen.getByRole('navigation', { name: 'Orders' })).toBeVisible()
    expect(screen.getByRole('textbox', { name: 'Page' })).toBeDisabled()
    expect(field()).toBeDisabled()
    expect(opener(10)).toBeDisabled()
    for (const [name, count] of [
      ['range', 1],
      ['label', 1],
      ['size', 2],
      ['button', 2],
    ]) {
      expect(container.querySelectorAll(`.${name}`)).toHaveLength(Number(count))
    }
  })
})
