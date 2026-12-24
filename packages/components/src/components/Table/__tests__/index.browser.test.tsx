import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test'
import { act, fireEvent, render, screen, within } from 'bun-test-env-dom'
import { type ComponentProps, createRef, type MouseEvent } from 'react'

import { Table, type TableColumn, type TableProps } from '../index'

interface Order {
  amount: number
  buyer: string | null
  id: string
  item: string
}

const ORDERS: Order[] = [
  { amount: 87, buyer: 'Kim', id: 'a', item: 'Shirt' },
  { amount: 128, buyer: null, id: 'b', item: 'Pants' },
  { amount: 45, buyer: 'Lee', id: 'c', item: 'Muffler' },
]

const COLUMNS: TableColumn<Order>[] = [
  { header: 'Item', key: 'item' },
  { header: 'Buyer', key: 'buyer', width: 104 },
  {
    align: 'end',
    cell: ({ amount }) => `${amount} won`,
    compare: (a, b) => a.amount - b.amount,
    header: 'Amount',
    key: 'amount',
    width: 120,
  },
]

const Orders = (props: Partial<TableProps<Order>>) => (
  <Table
    aria-label="Orders"
    columns={COLUMNS}
    rowKey={(order) => order.id}
    rows={ORDERS}
    {...props}
  />
)

const items = () =>
  screen.queryAllByRole('rowheader').map((cell) => cell.textContent)
const row = (name: string) =>
  screen.getByRole('rowheader', { name }).closest('tr')!
const scroller = (container: HTMLElement) =>
  container.querySelector<HTMLElement>('[data-table-scroller]')!

/** Gives an element sizes, of which there are none without a layout */
const size = (element: Element, sizes: Record<string, number>) => {
  for (const [name, value] of Object.entries(sizes))
    Object.defineProperty(element, name, {
      configurable: true,
      value,
      writable: true,
    })
}
const rect = (
  element: Element,
  left: number,
  top: number,
  w: number,
  h: number,
) => {
  element.getBoundingClientRect = () => new DOMRect(left, top, w, h)
}
const wait = (ms = 130) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms))
  })

/** The ids React makes go by how many there were before, in the tests of other files as well */
const withPlainIds = (container: HTMLElement) => {
  const names = new Map<string, string>()
  for (const element of container.querySelectorAll('*'))
    for (const { name, value } of element.attributes)
      element.setAttribute(
        name,
        value.replaceAll(/_r_\w+?_/gu, (id) => {
          if (!names.has(id)) names.set(id, `id${names.size}-`)
          return names.get(id)!
        }),
      )
  return container
}

describe('Table', () => {
  it('renders a table', () => {
    expect(withPlainIds(render(<Orders />).container)).toMatchSnapshot()
  })

  it('renders all of its parts', () => {
    const { container } = render(
      <Orders
        actions={(order) => <button type="button">More of {order.item}</button>}
        classNames={{
          cell: 'cell',
          footer: 'foot',
          head: 'head',
          row: 'row',
          table: 'table',
        }}
        colors={{ primary: 'red' }}
        defaultSelected={['a']}
        footer={{ amount: '260 won', item: 'Total' }}
        height={200}
        rowHref={(order) => `/orders/${order.id}`}
        size="sm"
      />,
    )
    expect(withPlainIds(container)).toMatchSnapshot()
  })

  it('gives the ref and what is not its own to the box around it, and names to the table', () => {
    const ref = createRef<HTMLDivElement>()
    render(
      <Orders ref={ref} aria-describedby="more" className="mine" id="orders" />,
    )
    expect(ref.current).toHaveClass('mine')
    expect(ref.current!.id).toBe('orders')
    expect(screen.getByRole('table', { name: 'Orders' })).toHaveAttribute(
      'aria-describedby',
      'more',
    )
  })

  it('has a dash where there is no value', () => {
    render(
      <Orders
        columns={[
          ...COLUMNS,
          { cell: () => false, header: 'Gift', key: 'gift' },
          { cell: () => 0, header: 'Left', key: 'left' },
          { cell: () => '', header: <i>Memo</i>, key: 'memo', label: 'Memo' },
          { header: <b>Kind</b>, key: 'kind' },
        ]}
      />,
    )
    const cells = within(row('Pants')).getAllByRole('cell')
    expect(cells.map((cell) => cell.textContent)).toEqual([
      '-',
      '128 won',
      '-',
      '0',
      '-',
      '-',
    ])
    expect(cells.map((cell) => cell.dataset.label)).toEqual([
      'Buyer',
      'Amount',
      'Gift',
      'Left',
      'Memo',
      'kind',
    ])
  })

  it('has a second line, and what is not text as it is', () => {
    render(
      <Orders
        columns={[
          { header: 'Item', key: 'item', note: ({ buyer }) => buyer },
          {
            cell: () => <button type="button">See</button>,
            header: 'See',
            key: 'see',
            note: () => 'now',
          },
        ]}
        rowHref={() => '/order'}
      />,
    )
    expect(items()).toEqual(['ShirtKim', 'Pants', 'MufflerLee'])
    expect(
      screen.getAllByRole('button', { name: 'See' })[0].parentElement,
    ).toHaveTextContent('Seenow')
  })

  describe('sort', () => {
    const amount = () => screen.getByRole('columnheader', { name: 'Amount' })
    const press = () => fireEvent.click(within(amount()).getByRole('button'))

    it('goes from the largest to the smallest, the other way around and back', () => {
      const onSort = mock()
      render(<Orders onSort={onSort} />)
      expect(amount()).toHaveAttribute('aria-sort', 'none')
      expect(
        screen.getByRole('columnheader', { name: 'Buyer' }),
      ).not.toHaveAttribute('aria-sort')
      press()
      expect(items()).toEqual(['Pants', 'Shirt', 'Muffler'])
      expect(amount()).toHaveAttribute('aria-sort', 'descending')
      press()
      expect(items()).toEqual(['Muffler', 'Shirt', 'Pants'])
      expect(amount()).toHaveAttribute('aria-sort', 'ascending')
      press()
      expect(items()).toEqual(['Shirt', 'Pants', 'Muffler'])
      expect(onSort.mock.calls.map(([sort]) => sort)).toEqual([
        { direction: 'desc', key: 'amount' },
        { direction: 'asc', key: 'amount' },
        null,
      ])
    })

    it('stays as it is told', () => {
      const { rerender } = render(
        <Orders
          defaultSort={{ direction: 'asc', key: 'amount' }}
          sort={null}
        />,
      )
      press()
      expect(items()).toEqual(['Shirt', 'Pants', 'Muffler'])
      rerender(<Orders sort={{ direction: 'asc', key: 'amount' }} />)
      expect(items()).toEqual(['Muffler', 'Shirt', 'Pants'])
    })

    it('leaves the order to the owner without a way to compare', () => {
      const onSort = mock()
      render(
        <Orders
          columns={[{ header: 'Item', key: 'item', sortable: true }]}
          onSort={onSort}
        />,
      )
      fireEvent.click(screen.getByRole('button', { name: 'Item' }))
      expect(items()).toEqual(['Shirt', 'Pants', 'Muffler'])
      expect(onSort).toHaveBeenCalledWith({ direction: 'desc', key: 'item' })
    })
  })

  describe('selection', () => {
    const all = () =>
      screen.getByRole<HTMLInputElement>('checkbox', { name: 'Select all' })
    const box = (name: string) =>
      screen.getByRole<HTMLInputElement>('checkbox', { name: `Select ${name}` })

    it('selects rows by their checkboxes', () => {
      const onSelect = mock()
      render(<Orders onSelect={onSelect} />)
      fireEvent.click(box('Pants'))
      expect(onSelect).toHaveBeenLastCalledWith(['b'])
      expect(row('Pants').dataset.selected).toBe('true')
      expect(all().indeterminate).toBe(true)
      expect(screen.getByText('1 selected')).toBeInTheDocument()
      fireEvent.click(box('Shirt'))
      fireEvent.click(box('Pants'))
      expect(onSelect).toHaveBeenLastCalledWith(['a'])
    })

    it('selects all that can be, and keeps those of other pages', () => {
      const onSelect = mock()
      render(
        <Orders
          defaultSelected={['z']}
          isRowSelectable={(order) => order.id !== 'a'}
          labels={{ selected: (count) => `${count} of them` }}
          onSelect={onSelect}
        />,
      )
      expect(box('Shirt')).toBeDisabled()
      expect(all().indeterminate).toBe(false)
      fireEvent.click(all())
      expect(onSelect).toHaveBeenLastCalledWith(['z', 'b', 'c'])
      expect(all()).toBeChecked()
      expect(screen.getByText('3 of them')).toBeInTheDocument()
      fireEvent.click(all())
      expect(onSelect).toHaveBeenLastCalledWith(['z'])
    })

    it('stays as it is told', () => {
      render(<Orders selected={['c']} />)
      fireEvent.click(box('Shirt'))
      expect(box('Shirt')).not.toBeChecked()
      expect(box('Muffler')).toBeChecked()
    })

    it('has nothing to select without rows', () => {
      render(<Orders narrow="scroll" rows={[]} selectable />)
      expect(all()).toBeDisabled()
      expect(all()).not.toBeChecked()
    })
  })

  describe('links', () => {
    const went = () => {
      const onNavigate = mock((_: string, event: MouseEvent) =>
        event.preventDefault(),
      )
      return onNavigate
    }

    it('goes where a row does, from anywhere in it that does nothing by itself', () => {
      const onNavigate = went()
      const pressed = mock()
      render(
        <Orders
          actions={() => (
            <button onClick={pressed} type="button">
              More
            </button>
          )}
          columns={[
            ...COLUMNS,
            { cell: () => <em>new</em>, header: 'Tag', key: 'tag' },
          ]}
          onNavigate={onNavigate}
          rowHref={(order) =>
            order.id === 'c' ? undefined : `/orders/${order.id}`
          }
          selectable
        />,
      )
      const link = screen.getByRole('link', { name: 'Shirt' })
      expect(link).toHaveAttribute('href', '/orders/a')
      fireEvent.click(link)
      expect(onNavigate).toHaveBeenCalledTimes(1)
      expect(onNavigate.mock.calls[0][0]).toBe('/orders/a')
      fireEvent.click(row('Pants'))
      expect(onNavigate.mock.calls[1][0]).toBe('/orders/b')
      fireEvent.click(within(row('Pants')).getByText('new'))
      expect(onNavigate).toHaveBeenCalledTimes(3)

      // Those that do something by themselves, and the room around them
      fireEvent.click(within(row('Pants')).getByRole('button'))
      fireEvent.click(within(row('Pants')).getByRole('button').parentElement!)
      fireEvent.click(within(row('Pants')).getByRole('checkbox'))
      expect(pressed).toHaveBeenCalledTimes(1)
      expect(onNavigate).toHaveBeenCalledTimes(3)

      expect(screen.queryByRole('link', { name: 'Muffler' })).toBeNull()
      fireEvent.click(row('Muffler'))
      expect(onNavigate).toHaveBeenCalledTimes(3)
    })

    it('leaves a press with a key held to the browser', () => {
      const onNavigate = went()
      const held: boolean[] = []
      const listen = (event: Event) => {
        held.push((event as unknown as MouseEvent).metaKey)
        event.preventDefault()
      }
      render(<Orders onNavigate={onNavigate} rowHref={() => '/order'} />)
      screen
        .getByRole('link', { name: 'Shirt' })
        .addEventListener('click', listen)
      fireEvent.click(row('Shirt'), { metaKey: true })
      expect(held).toEqual([true])
      expect(onNavigate).not.toHaveBeenCalled()
    })

    it('leaves alone a press that is taken, and one from elsewhere', () => {
      const onNavigate = went()
      render(
        <Orders
          columns={[
            COLUMNS[0],
            {
              cell: () => (
                <em onClick={(event) => event.preventDefault()}>mine</em>
              ),
              header: 'Mine',
              key: 'mine',
            },
          ]}
          onNavigate={onNavigate}
          rowHref={() => '/order'}
        />,
      )
      fireEvent.click(within(row('Shirt')).getByText('mine'))
      expect(onNavigate).not.toHaveBeenCalled()
    })

    it('draws links with what it is given', () => {
      const Link = ({ children, ...props }: ComponentProps<'a'>) => (
        <a data-router {...props}>
          {children}
        </a>
      )
      render(<Orders linkAs={Link} rowHref={() => '/order'} />)
      const link = screen.getByRole('link', { name: 'Shirt' })
      expect(link).toHaveAttribute('data-router')
      fireEvent.click(link)
    })
  })

  describe('filter', () => {
    const Filtered = ({
      onChange,
      value,
      ...more
    }: { onChange: (value: string[]) => void; value: string[] } & Partial<
      TableColumn<Order>
    >) => (
      <Orders
        columns={[
          { header: 'Item', key: 'item' },
          {
            filter: {
              onChange,
              options: [{ label: 'Mr. Kim', value: 'Kim' }, { value: 'Lee' }],
              value,
            },
            header: 'Buyer',
            key: 'buyer',
            ...more,
          },
        ]}
      />
    )

    it('counts once the user is done', () => {
      const onChange = mock()
      render(<Filtered onChange={onChange} value={['Kim']} />)
      const button = screen.getByRole('button', { name: 'Buyer, 1 chosen' })
      fireEvent.click(button)
      expect(screen.getByRole('option', { name: 'Mr. Kim' })).toHaveAttribute(
        'aria-selected',
        'true',
      )
      fireEvent.click(screen.getByRole('option', { name: 'Lee' }))
      fireEvent.click(screen.getByRole('option', { name: 'Mr. Kim' }))
      expect(onChange).not.toHaveBeenCalled()
      fireEvent.click(screen.getByRole('button', { name: 'Done' }))
      expect(onChange).toHaveBeenCalledTimes(1)
      expect(onChange).toHaveBeenCalledWith(['Lee'])
    })

    it('is as it was where the user leaves it', () => {
      const onChange = mock()
      render(<Filtered onChange={onChange} value={[]} />)
      const button = screen.getByRole('button', { name: 'Buyer' })
      fireEvent.click(button)
      fireEvent.click(screen.getByRole('option', { name: 'Lee' }))
      fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' })
      expect(button).toHaveAttribute('aria-expanded', 'false')
      fireEvent.click(button)
      expect(screen.getByRole('option', { name: 'Lee' })).not.toHaveAttribute(
        'aria-selected',
        'true',
      )
      expect(onChange).not.toHaveBeenCalled()
    })

    it('has a button of its own beside one that sorts', () => {
      render(<Filtered onChange={mock()} sortable value={[]} />)
      const buttons = screen.getAllByRole('button', { name: 'Buyer' })
      expect(buttons.map((button) => button.textContent)).toEqual(['Buyer', ''])
    })
  })

  describe('totals', () => {
    it('has them under their columns, and its name over the empty ones', () => {
      const { container } = render(
        <Orders
          actions={() => null}
          footer={{ amount: '260 won', item: 'Total' }}
          selectable
        />,
      )
      const cells = [...container.querySelectorAll('tfoot td')]
      expect(cells.map((cell) => cell.textContent)).toEqual([
        'Total',
        '260 won',
        '',
      ])
      expect(cells[0]).toHaveAttribute('aria-colspan', '3')
      expect(cells[1]).toHaveAttribute('aria-colindex', '4')
    })

    it('goes on to the end after the last one', () => {
      const { container } = render(
        <Orders footer={{ buyer: '2 people' }} narrow="scroll" />,
      )
      const cells = [...container.querySelectorAll('tfoot td')]
      expect(
        cells.map((cell) => [
          cell.textContent,
          cell.getAttribute('aria-colspan'),
        ]),
      ).toEqual([
        ['', '1'],
        ['2 people', '2'],
      ])
    })

    it('is not there without rows', () => {
      const { container } = render(
        <Orders footer={{ item: 'Total' }} rows={[]} />,
      )
      expect(container.querySelector('tfoot')).toBeNull()
    })
  })

  describe('without rows', () => {
    it('has bars in place of them as they are loading', () => {
      const { container } = render(
        <Orders actions={() => null} loading rows={[]} selectable size="sm" />,
      )
      expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'true')
      expect(container.querySelectorAll('tbody[aria-hidden] tr')).toHaveLength(
        5,
      )
      expect(screen.getByRole('status')).toHaveTextContent('Loading')
      expect(
        render(
          <Orders loading narrow="scroll" rows={[]} />,
        ).container.querySelectorAll('tbody tr'),
      ).toHaveLength(5)
    })

    it('cannot press those that are there as others are loading', () => {
      const { container, rerender } = render(<Orders loading />)
      expect(items()).toEqual(['Shirt', 'Pants', 'Muffler'])
      expect(container.querySelector('tbody')).toHaveAttribute('inert')
      rerender(<Orders />)
      expect(container.querySelector('tbody')).not.toHaveAttribute('inert')
      expect(screen.getByRole('status')).toBeEmptyDOMElement()
    })

    it('says that there are none', () => {
      const { rerender } = render(<Orders rows={[]} />)
      expect(screen.getByText('Nothing to show')).toBeInTheDocument()
      rerender(
        <Orders
          actions={() => null}
          empty={{ description: 'Yet', icon: <i>box</i>, title: 'No orders' }}
          rows={[]}
          selectable
        />,
      )
      expect(screen.getByRole('cell')).toHaveTextContent('boxNo ordersYet')
      expect(screen.getByRole('cell')).toHaveAttribute('aria-colspan', '5')
    })

    it('says what is wrong in place of the rows, and tries again', () => {
      const onRetry = mock()
      const { rerender } = render(
        <Orders error={{ onRetry, title: 'It did not work' }} />,
      )
      expect(items()).toEqual([])
      expect(screen.getByRole('alert')).toHaveTextContent('It did not work')
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
      expect(onRetry).toHaveBeenCalledTimes(1)
      rerender(
        <Orders error={{ title: 'It did not work' }} loading rows={[]} />,
      )
      expect(screen.getByRole('alert')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    })
  })

  describe('room', () => {
    const observer = globalThis.ResizeObserver
    let resize: () => void = () => {}
    beforeEach(() => {
      globalThis.ResizeObserver = class {
        constructor(callback: () => void) {
          resize = callback
        }
        disconnect() {}
        observe() {}
        unobserve() {}
      } as unknown as typeof ResizeObserver
    })
    afterEach(() => {
      globalThis.ResizeObserver = observer
    })

    it('tells where there is more of it', () => {
      const { container } = render(<Orders narrow="scroll" />)
      const element = scroller(container)
      const frame = element.parentElement!
      expect(element).not.toHaveAttribute('tabindex')
      size(element, {
        clientHeight: 200,
        clientWidth: 300,
        offsetWidth: 304,
        scrollHeight: 200,
        scrollLeft: 0,
        scrollTop: 0,
        scrollWidth: 500,
      })
      act(() => resize())
      expect(frame).toHaveAttribute('data-table-over')
      expect(frame).not.toHaveAttribute('data-table-pushed')
      expect((element.nextElementSibling as HTMLElement).hidden).toBe(false)
      expect(element).toHaveAttribute('tabindex', '0')
      size(element, { scrollLeft: 200, scrollTop: 40 })
      fireEvent.scroll(element)
      expect(frame).toHaveAttribute('data-table-pushed')
      expect((element.nextElementSibling as HTMLElement).hidden).toBe(true)
    })

    it('scrolls down with a height', () => {
      const { container } = render(<Orders height="50vh" />)
      const element = scroller(container)
      size(element, { clientHeight: 100, scrollHeight: 400 })
      act(() => resize())
      expect(element.parentElement).not.toHaveAttribute('data-table-over')
      expect(element).toHaveAttribute('tabindex', '0')
    })

    it('has the header go on over its scrollbar', () => {
      const { container } = render(
        <Orders footer={{ item: 'Total' }} height={100} />,
      )
      const element = scroller(container)
      const frame = element.parentElement!
      const room = () =>
        frame.querySelector<HTMLElement>('[data-table-head-room]')
      expect(room()).toBeNull()
      size(container.querySelector('thead')!, { offsetHeight: 40 })
      size(element, {
        clientHeight: 96,
        clientWidth: 296,
        offsetHeight: 100,
        offsetWidth: 300,
        scrollHeight: 400,
        scrollWidth: 500,
      })
      act(() => resize())
      const still = room()!.className
      expect(frame.style.getPropertyValue('--tableBarFrom')).toBe('40px')
      expect(frame.style.getPropertyValue('--tableBarUnder')).toBe('4px')
      size(element, { scrollTop: 40 })
      fireEvent.scroll(element)
      expect(room()!.className).not.toBe(still)

      // Cards have none, but for one pixel for a screen reader
      size(container.querySelector('thead')!, { offsetHeight: 1 })
      act(() => resize())
      expect(room()).toBeNull()
      expect(frame.style.getPropertyValue('--tableBarFrom')).toBe('12px')
    })

    it('does without a browser that tells of sizes', () => {
      globalThis.ResizeObserver = undefined as unknown as typeof ResizeObserver
      render(<Orders />).unmount()
      expect(screen.queryByRole('table')).toBeNull()
    })
  })

  describe('text that is cut off', () => {
    const long = () => {
      const view = render(<Orders rowHref={() => '/order'} />)
      const texts = [
        ...row('Shirt').querySelectorAll<HTMLElement>('[data-table-text]'),
      ]
      texts.forEach((text, index) => {
        rect(text, index * 100, 50, 80, 20)
        size(text, { clientWidth: 80, scrollWidth: index === 1 ? 80 : 200 })
      })
      return { ...view, element: scroller(view.container), texts }
    }
    const over = (target: Element, clientX: number, pointerType = 'mouse') =>
      fireEvent.pointerMove(target, { clientX, clientY: 60, pointerType })

    it('is shown whole under a mouse', async () => {
      const { element } = long()
      over(row('Shirt'), 20)
      over(row('Shirt'), 30)
      expect(screen.queryByRole('tooltip')).toBeNull()
      await wait()
      expect(screen.getByRole('tooltip')).toHaveTextContent('Shirt')
      over(row('Shirt'), 220)
      await wait()
      expect(screen.getByRole('tooltip')).toHaveTextContent('87 won')

      // A mouse on it keeps it there
      fireEvent.pointerLeave(element)
      fireEvent.pointerEnter(
        screen.getByRole('tooltip').closest('[data-table-tip]')!,
      )
      await wait()
      expect(screen.getByRole('tooltip')).toBeInTheDocument()
      fireEvent.pointerLeave(
        screen.getByRole('tooltip').closest('[data-table-tip]')!,
      )
      expect(document.querySelector('[data-table-tip]')).toBeNull()
    })

    it('is gone away from it, and as the table scrolls', async () => {
      const { element } = long()
      over(row('Shirt'), 20)
      await wait()
      over(row('Shirt'), 120)
      await wait()
      expect(document.querySelector('[data-table-tip]')).toBeNull()
      over(row('Shirt'), 20)
      await wait()
      expect(document.querySelector('[data-table-tip]')).not.toBeNull()
      fireEvent.scroll(element)
      expect(document.querySelector('[data-table-tip]')).toBeNull()
      over(row('Shirt'), 20)
      fireEvent.pointerLeave(element)
      await wait()
      expect(document.querySelector('[data-table-tip]')).toBeNull()
    })

    it('is not shown for a touch, nor outside of the rows', async () => {
      const { element } = long()
      over(row('Shirt'), 20, 'touch')
      over(element, 20)
      await wait()
      expect(screen.queryByRole('tooltip')).toBeNull()
    })

    it('is shown as a key moves to its row', () => {
      const { texts } = long()
      const matches = Element.prototype.matches
      texts[0].matches = (selector) =>
        matches.call(texts[0], selector.replace(':focus-visible', ''))
      fireEvent.focus(texts[0])
      expect(screen.getByRole('tooltip')).toHaveTextContent('Shirt')
      fireEvent.blur(texts[0])
      expect(document.querySelector('[data-table-tip]')).toBeNull()
      size(texts[0], { scrollWidth: 80 })
      fireEvent.focus(texts[0])
      expect(document.querySelector('[data-table-tip]')).toBeNull()
    })
  })
})
