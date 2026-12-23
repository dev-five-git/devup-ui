import { describe, expect, it, mock } from 'bun:test'
import { fireEvent, render, screen, within } from 'bun-test-env-dom'
import { type ComponentProps, createRef } from 'react'

import { Menu, type MenuGroup, type MenuProps } from '../index'

const icon = <svg data-testid="icon" />
const groups: MenuGroup[] = [
  {
    title: 'Shop',
    items: [
      { badge: 3, href: '/messages', icon, label: 'Messages' },
      {
        icon,
        items: [
          { href: '/orders/new', label: 'New orders' },
          { href: '/orders/returns', label: 'Returns' },
        ],
        label: 'Orders',
      },
      { items: [{ href: '/stock', label: 'Stock' }], label: 'Products' },
    ],
  },
  { items: [{ href: '/settings', label: 'Settings' }] },
]
const Main = (props: Partial<MenuProps>) => (
  <Menu aria-label="Main" groups={groups} {...props} />
)
const branch = (name: string) => screen.getByRole('button', { name })
const link = (name: string) => screen.getByRole('link', { hidden: true, name })
const opened = () =>
  screen
    .getAllByRole('button')
    .filter((button) => button.getAttribute('aria-expanded') === 'true')
    .map((button) => button.textContent)

/** Whether the browser would follow a link that is clicked. It does not here, where other tests need the window as it is */
function follows(element: HTMLElement, keys?: MouseEventInit) {
  const stop = mock((event: Event) => {
    const follow = !event.defaultPrevented
    event.preventDefault()
    return follow
  })
  window.addEventListener('click', stop, { once: true })
  fireEvent.click(element, keys)
  return stop.mock.results[0]?.value
}

describe('Menu', () => {
  it.each<[string, Partial<MenuProps>]>([
    ['nothing current', {}],
    ['a current page', { current: '/messages' }],
    ['a current page under another', { current: '/orders/returns' }],
  ])('renders %s', (_, props) => {
    const { container } = render(<Main {...props} />)
    // React numbers its ids in the order components render
    for (const name of ['id', 'aria-controls', 'aria-labelledby']) {
      for (const element of container.querySelectorAll(`[${name}]`)) {
        element.setAttribute(name, 'id')
      }
    }
    expect(container).toMatchSnapshot()
  })

  it('is a navigation of lists with names', () => {
    render(<Main />)
    const navigation = screen.getByRole('navigation', { name: 'Main' })
    const shop = within(navigation).getByRole('list', { name: 'Shop' })
    expect(
      within(shop).getByRole('link', { name: /Messages/ }),
    ).toHaveAttribute('href', '/messages')
    const orders = branch('Orders')
    const list = document.getElementById(
      orders.getAttribute('aria-controls') ?? '',
    )
    expect(list).toHaveAttribute('aria-labelledby', orders.id)
    expect(list?.querySelectorAll('a')).toHaveLength(2)
  })

  it.each<[string, string | undefined, string[], string[]]>([
    ['nothing', undefined, [], []],
    ['a page', '/settings', ['Settings'], []],
    ['a page under another', '/stock', ['Products', 'Stock'], ['Products']],
  ])('marks %s', (_, current, marked, open) => {
    const { container } = render(<Main current={current} />)
    const found = [...container.querySelectorAll('[aria-current]')]
    expect(found.map((element) => element.textContent)).toEqual(marked)
    expect(opened()).toEqual(open)
    for (const element of found) {
      expect(element).toHaveAttribute(
        'aria-current',
        element.tagName === 'A' ? 'page' : 'true',
      )
    }
  })

  it('folds and unfolds one without the others', () => {
    render(<Main />)
    fireEvent.click(branch('Orders'))
    fireEvent.click(branch('Products'))
    expect(opened()).toEqual(['Orders', 'Products'])
    fireEvent.click(branch('Orders'))
    expect(opened()).toEqual(['Products'])
  })

  it('starts unfolded where it is told to', () => {
    render(
      <Menu
        groups={[
          {
            items: [
              {
                defaultOpen: true,
                items: [{ href: '/a', label: 'A' }],
                label: 'Letters',
              },
              { items: [], label: 'Nothing yet' },
            ],
          },
        ]}
      />,
    )
    expect(opened()).toEqual(['Letters'])
  })

  it('unfolds for the page the user goes to, and folds nothing', () => {
    const { rerender } = render(<Main current="/stock" />)
    rerender(<Main current="/orders/new" />)
    expect(opened()).toEqual(['Orders', 'Products'])
    // Folded by hand, until another page in it is the current one
    fireEvent.click(branch('Orders'))
    rerender(<Main current="/orders/new" />)
    expect(opened()).toEqual(['Products'])
    rerender(<Main current="/orders/returns" />)
    expect(opened()).toEqual(['Orders', 'Products'])
    rerender(<Main current="/settings" />)
    expect(opened()).toEqual(['Orders', 'Products'])
  })

  it.each<[string, number | undefined, string]>([
    ['nothing', undefined, 'Inbox'],
    ['nothing for 0', 0, 'Inbox'],
    ['a number', 99, 'Inbox99'],
    ['that there are more', 100, 'Inbox99+'],
  ])('has a badge with %s', (_, badge, text) => {
    render(
      <Menu
        groups={[{ items: [{ badge, href: '/inbox', label: 'Inbox' }] }]}
      />,
    )
    expect(screen.getByRole('link').textContent).toBe(text)
  })

  it.each<[string, MouseEventInit, string[]]>([
    ['tells where it goes', {}, ['/orders/returns']],
    ['leaves a new tab to the browser', { metaKey: true }, []],
    ['leaves a new tab on Windows to the browser', { ctrlKey: true }, []],
    ['leaves a new window to the browser', { shiftKey: true }, []],
    ['leaves a download to the browser', { altKey: true }, []],
  ])('%s', (_, keys, calls) => {
    const onNavigate = mock<NonNullable<MenuProps['onNavigate']>>(
      (_href, event) => event.preventDefault(),
    )
    render(<Main onNavigate={onNavigate} />)
    expect(follows(link('Returns'), keys)).toBe(calls.length === 0)
    expect(onNavigate.mock.calls.map(([href]) => href)).toEqual(calls)
  })

  it('goes there by itself without a listener', () => {
    render(<Main />)
    expect(follows(link('Returns'))).toBe(true)
  })

  it('draws links with the component of a router', () => {
    const RouterLink = ({ children, ...props }: ComponentProps<'a'>) => (
      <a data-router {...props}>
        {children}
      </a>
    )
    const { container } = render(<Main linkAs={RouterLink} />)
    expect(container.querySelectorAll('a')).toHaveLength(5)
    expect(container.querySelectorAll('a[data-router]')).toHaveLength(5)
    expect(link('Returns')).toHaveAttribute('href', '/orders/returns')
  })

  it('takes class names, colors, native props and a ref', () => {
    const ref = createRef<HTMLElement>()
    const colors = {
      background: 'ivory',
      badge: 'navy',
      border: 'gray',
      caption: 'tan',
      hover: 'linen',
      icon: 'khaki',
      pressed: 'plum',
      primary: 'blue',
      primaryBackground: 'azure',
      primaryFocus: 'teal',
      text: 'black',
    }
    const { container } = render(
      <Main
        ref={ref}
        className="own"
        classNames={{
          badge: 'badge',
          group: 'group',
          item: 'item',
          subItem: 'sub',
          title: 'title',
        }}
        colors={colors}
        id="menu"
      />,
    )
    const count = (name: string) =>
      container.querySelectorAll(`.${name}`).length
    expect(ref.current).toBe(screen.getByRole('navigation'))
    expect(ref.current).toHaveClass('own')
    expect(ref.current).toHaveAttribute('id', 'menu')
    expect(['badge', 'group', 'item', 'sub', 'title'].map(count)).toEqual([
      1, 2, 4, 3, 1,
    ])
    const style = ref.current?.getAttribute('style')
    for (const color of Object.values(colors)) {
      expect(style).toContain(`: ${color}`)
    }
  })
})
