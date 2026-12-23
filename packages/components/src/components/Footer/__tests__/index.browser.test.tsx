import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
  mock,
  spyOn,
} from 'bun:test'
import { act, fireEvent, render, screen, within } from 'bun-test-env-dom'
import { type ComponentProps, createRef } from 'react'

import { stableAnimations } from '../../../__tests__/stable-animations'
import { Footer, type FooterProps } from '../index'

const policies = [
  { href: '/privacy', label: 'Privacy', strong: true },
  { href: '/terms', label: 'Terms' },
]
const menus = [
  { items: [{ href: '/pay', label: 'Pay' }], title: 'Products' },
  { items: [{ href: '/team', label: 'Team' }], title: 'Company' },
]
const languages = [
  { label: '한국어', value: 'ko' },
  { label: 'English', value: 'en' },
  { label: '日本語', value: 'ja' },
]
const familySites = [
  { href: 'https://a.example', label: 'A' },
  { href: 'https://b.example', label: 'B' },
]
const links = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    href: `/link-${index}`,
    label: `Link ${index}`,
  }))
const pass = (ms: number) => act(() => jest.advanceTimersByTime(ms))
const button = (name: string) => screen.getByRole('button', { name })
const popup = () => screen.queryByRole('group')
const focused = () => document.activeElement?.textContent

const restores: (() => void)[] = []
/** Overrides what elements measure until the test ends */
function stub(name: string, get: () => number) {
  const own = Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)
  Object.defineProperty(HTMLElement.prototype, name, {
    configurable: true,
    get,
  })
  restores.push(() => {
    if (own) Object.defineProperty(HTMLElement.prototype, name, own)
    else Reflect.deleteProperty(HTMLElement.prototype, name)
  })
}

describe('Footer', () => {
  beforeEach(() => {
    jest.useFakeTimers()
  })
  afterEach(() => {
    jest.useRealTimers()
    mock.restore()
    while (restores.length) restores.pop()?.()
  })

  it.each<[string, FooterProps]>([
    ['nothing', {}],
    [
      'a company',
      {
        children: 'Devfive | 868-86-03159\n81 Masang-ro',
        copyright: '© Devfive',
        highlight: 'Call us',
        logo: <b>Logo</b>,
        policies,
      },
    ],
    [
      'a logo and awards',
      { awards: [{ image: '/a.png', label: 'A' }], logo: 'Logo' },
    ],
    [
      'everything',
      {
        awards: links(8).map(({ label }) => ({
          image: <i>{label}</i>,
          label: <strong>{label}</strong>,
        })),
        children: 'Devfive',
        contact: {
          email: 'a@devfive.kr',
          hours: '09:00 ~ 18:00',
          note: 'Closed on Sundays',
          tel: '+82 (0)10-1234-5678',
          title: 'Customer center',
        },
        familySites,
        languages,
        links: links(6),
        linksDivider: 'line',
        social: [
          { href: 'https://x.com/a', type: 'x' },
          { href: 'https://b.example', icon: <i />, label: 'B' },
        ],
      },
    ],
    [
      'menus',
      {
        children: 'Devfive',
        copyright: '© Devfive',
        logo: 'Logo',
        menus,
        policies,
      },
    ],
    ['menus alone', { links: links(2), linksDivider: 'dot', menus }],
    ['languages alone', { contact: { title: 'Call us' }, languages }],
    [
      'places alone',
      { contact: { tel: '1' }, social: [{ href: '/', type: 'home' }] },
    ],
    ['sites alone', { familySites }],
  ])('has %s', (_, props) => {
    const { container } = render(<Footer {...props} />)
    // Generated, and others with other tests before this one
    for (const name of ['id', 'aria-controls']) {
      for (const element of container.querySelectorAll(`[${name}]`)) {
        element.removeAttribute(name)
      }
    }
    expect(stableAnimations(container)).toMatchSnapshot()
  })

  it('shows the six newest awards, in the order they are given', () => {
    render(
      <Footer
        awards={links(8).map(({ label }) => ({ image: '/a.png', label }))}
      />,
    )
    expect(
      screen.getAllByRole('listitem').map((award) => award.textContent),
    ).toEqual(['Link 2', 'Link 3', 'Link 4', 'Link 5', 'Link 6', 'Link 7'])
  })

  it('breaks a line of the company between its items', () => {
    const company = 'Devfive | CEO: Oh | Number: 868-86-03159\n81 Masang-ro'
    const { container } = render(<Footer>{company}</Footer>)
    expect(container.textContent).toBe(company.replace('\n', ''))
    // Each goes to the next line with the bar before it, which is cut off there
    expect(screen.getByText('CEO: Oh').parentElement?.textContent).toBe(
      ' | CEO: Oh',
    )
    expect(screen.getByText('868-86-03159').parentElement).toHaveTextContent(
      /^Number: 868-86-03159$/,
    )
  })

  it('calls and writes to the company', () => {
    render(<Footer contact={{ email: 'a@b.kr', tel: '+82 (0)10-1234' }} />)
    expect(screen.getByText('+82 (0)10-1234')).toHaveAttribute(
      'href',
      'tel:+820101234',
    )
    expect(screen.getByText('a@b.kr')).toHaveAttribute('href', 'mailto:a@b.kr')
    // Seen alone, and heard with what they are
    expect(
      screen.getByRole('link', { name: 'Tel +82 (0)10-1234' }),
    ).toHaveTextContent(/^\+82 \(0\)10-1234$/)
    expect(screen.getByRole('link', { name: 'E-mail a@b.kr' })).toBeVisible()
  })

  it.each<[string, MouseEventInit, string[]]>([
    ['tells where it goes', {}, ['/terms']],
    ['leaves a new tab to the browser', { metaKey: true }, []],
    ['leaves a new tab on Windows to the browser', { ctrlKey: true }, []],
    ['leaves a new window to the browser', { shiftKey: true }, []],
    ['leaves a download to the browser', { altKey: true }, []],
  ])('%s', (_, keys, hrefs) => {
    const went: string[] = []
    const stop = (event: Event) => event.preventDefault()
    window.addEventListener('click', stop, { once: true })
    render(
      <Footer onNavigate={(href) => went.push(href)} policies={policies} />,
    )
    fireEvent.click(screen.getByText('Terms'), keys)
    expect(went).toEqual(hrefs)
  })

  it('draws its links with a component of a router', () => {
    const Link = (props: ComponentProps<'a'>) => <a data-router {...props} />
    render(
      <Footer
        familySites={familySites}
        linkAs={Link}
        links={links(1)}
        policies={policies}
      />,
    )
    expect(screen.getByText('Terms')).toHaveAttribute('data-router')
    expect(screen.getAllByText('Link 0')[0]).toHaveAttribute('data-router')
  })

  describe('with menus', () => {
    it('unfolds any of them', () => {
      render(<Footer menus={menus} />)
      const open = () =>
        ['Products', 'Company'].map((name) =>
          button(name).getAttribute('aria-expanded'),
        )
      expect(open()).toEqual(['false', 'false'])
      fireEvent.click(button('Products'))
      expect(open()).toEqual(['true', 'false'])
      fireEvent.click(button('Company'))
      expect(open()).toEqual(['true', 'true'])
      fireEvent.click(button('Products'))
      expect(open()).toEqual(['false', 'true'])
    })
  })

  describe('with languages and other sites', () => {
    it('chooses another language, and gives focus back', () => {
      const choose = mock()
      render(
        <Footer
          language="en"
          languages={languages}
          onLanguageChange={choose}
        />,
      )
      fireEvent.click(button('Language English'))
      expect(focused()).toBe('English')
      expect(button('English')).toHaveAttribute('aria-current', 'true')
      fireEvent.click(button('English'))
      expect(choose).not.toHaveBeenCalled()
      // It says the language the site is in
      expect(document.activeElement).toBe(button('Language English'))
      expect(focused()).toBe('English')
      pass(150)
      expect(popup()).toBeNull()

      fireEvent.click(button('Language English'))
      fireEvent.click(button('日本語'))
      expect(choose.mock.calls).toEqual([['ja']])
      expect(button('Language English')).toHaveAttribute(
        'aria-expanded',
        'false',
      )
    })

    it('works without anything to call', () => {
      render(<Footer languages={languages} />)
      fireEvent.click(button('Language'))
      expect(focused()).toBe('한국어')
      fireEvent.click(button('English'))
      pass(150)
      expect(popup()).toBeNull()
    })

    it.each<[string, string, boolean]>([
      ['ArrowDown', '한국어', true],
      ['ArrowUp', '한국어', true],
      ['a', 'Language', false],
    ])('%s on the button', (key, focus, opens) => {
      render(<Footer languages={languages} />)
      button('Language').focus()
      fireEvent.keyDown(button('Language'), { key })
      expect(focused()).toBe(focus)
      expect(!!popup()).toBe(opens)
      // Open, the button leaves keys alone
      fireEvent.keyDown(button('Language'), { key })
      expect(!!popup()).toBe(opens)
    })

    it('goes through sites by keys, and closes by Escape', () => {
      render(<Footer familySites={familySites} />)
      fireEvent.click(button('Family sites'))
      const press = (key: string) => {
        const went = fireEvent.keyDown(document.activeElement!, { key })
        return [focused(), went]
      }
      expect(focused()).toBe('A')
      expect(press('ArrowDown')).toEqual(['B', false])
      expect(press('ArrowDown')).toEqual(['A', false])
      expect(press('ArrowUp')).toEqual(['B', false])
      expect(press('Home')).toEqual(['A', false])
      expect(press('End')).toEqual(['B', false])
      expect(press('b')).toEqual(['B', true])
      expect(press('Escape')[0]).toBe('Family sites')
      expect(button('Family sites')).toHaveAttribute('aria-expanded', 'false')
    })

    it('opens a site in a new tab, and stays open for a press between them', () => {
      window.addEventListener('click', (event) => event.preventDefault(), {
        once: true,
      })
      render(<Footer familySites={familySites} />)
      fireEvent.click(button('Family sites'))
      const site = screen.getByRole('link', { name: 'B' })
      expect(site).toHaveAttribute('target', '_blank')
      expect(site).toHaveAttribute('rel', 'noreferrer')
      fireEvent.click(within(popup()!).getByRole('list'))
      expect(button('Family sites')).toHaveAttribute('aria-expanded', 'true')
      fireEvent.click(site)
      expect(button('Family sites')).toHaveAttribute('aria-expanded', 'false')
    })

    it('goes above everything in a card that cuts it off', () => {
      const rect = spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      rect.mockReturnValue(new DOMRect(40, 700, 180, 30))
      stub('scrollHeight', () => 118)
      stub('clientHeight', () => 768)
      stub('clientWidth', () => 1024)
      render(
        <div style={{ overflowX: 'hidden', overflowY: 'hidden' }}>
          <Footer familySites={familySites} />
        </div>,
      )
      fireEvent.click(button('Family sites'))
      expect(popup()?.style.position).toBe('fixed')
    })
  })

  describe('with links over it', () => {
    const own = globalThis.ResizeObserver
    let measure = () => {}
    let room = 0
    beforeEach(() => {
      stub('offsetWidth', () => room)
      stub('clientWidth', () => room)
      spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(0, 0, 100, 39),
      )
      globalThis.ResizeObserver = class {
        constructor(callback: () => void) {
          measure = callback
        }
        observe = mock()
        disconnect = mock()
      } as unknown as typeof ResizeObserver
    })
    afterEach(() => {
      globalThis.ResizeObserver = own
    })

    it('folds them where they do not fit in a row', () => {
      room = 0
      render(<Footer labels={{ links: 'Policies' }} links={links(5)} />)
      const nav = screen.getByRole('navigation', { name: 'Policies' })
      const [row, folded] = nav.children
      const looks = () => [row?.className, folded?.className]
      const fitting = looks()
      room = 100
      act(() => measure())
      expect(looks()).toEqual(fitting)
      room = 99
      act(() => measure())
      expect(looks()[0]).not.toBe(fitting[0])
      expect(looks()[1]).not.toBe(fitting[1])

      expect(button('Policies')).toHaveAttribute('aria-expanded', 'false')
      fireEvent.click(button('Policies'))
      expect(button('Policies')).toHaveAttribute('aria-expanded', 'true')
      fireEvent.click(button('Policies'))
      expect(button('Policies')).toHaveAttribute('aria-expanded', 'false')
    })
  })

  it('takes words, class names, colors, native props and a ref', () => {
    const ref = createRef<HTMLElement>()
    const colors = {
      award: 'gold',
      background: 'navy',
      caption: 'gray',
      familySite: 'silver',
      familySiteHover: 'white',
      familySiteText: 'black',
      field: 'olive',
      line: 'red',
      link: 'blue',
      menuTitle: 'pink',
      primaryFocus: 'teal',
      text: 'snow',
      title: 'ivory',
    }
    render(
      <Footer
        ref={ref}
        awards={[{ image: '/a.png', label: 'First' }]}
        classNames={{ bar: 'my-bar', links: 'my-links' }}
        colors={colors}
        contact={{ email: 'a', hours: 'b', tel: '1' }}
        familySites={familySites}
        id="footer"
        labels={{
          awards: 'Prizes',
          email: 'Mail',
          familySites: 'Sites',
          language: 'Words',
          links: 'More',
          tel: 'Call',
        }}
        languages={languages}
        links={links(1)}
      />,
    )
    const footer = screen.getByRole('contentinfo')
    expect(ref.current).toBe(footer)
    expect(footer).toHaveAttribute('id', 'footer')
    expect(footer.querySelector('.my-bar')).toContainElement(button('Words'))
    expect(footer.querySelector('.my-links')).toContainElement(button('More'))
    expect(button('Sites')).toBeInTheDocument()
    expect(footer).toHaveTextContent(/b1aPrizesFirst/)
    expect(screen.getByRole('link', { name: 'Call 1' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Mail a' })).toBeInTheDocument()
    expect(footer.style.getPropertyValue('--footerBackground')).toBe('navy')
    expect(footer.style.getPropertyValue('--familysiteTxt')).toBe('black')
    expect(footer.style.getPropertyValue('--footerField')).toBe('olive')
  })

  it('takes a class name for its body and menus', () => {
    const { container } = render(
      <Footer
        classNames={{ body: 'my-body', menu: 'my-menu' }}
        labels={{ menus: 'Pages' }}
        menus={menus}
      />,
    )
    expect(container.querySelector('.my-body')).toContainElement(
      screen.getByRole('navigation', { name: 'Pages' }),
    )
    expect(container.querySelectorAll('.my-menu')).toHaveLength(2)
  })
})
