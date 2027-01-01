import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'
import { createRef, useState } from 'react'

import { Tab, TabList, TabPanel, type TabProps, TabTrigger } from '../index'

function Tabs(props: Omit<TabProps, 'children'>) {
  return (
    <Tab {...props}>
      <TabList aria-label="Settings">
        <TabTrigger value="profile">Profile</TabTrigger>
        <TabTrigger disabled value="billing">
          Billing
        </TabTrigger>
        <TabTrigger value="account">Account</TabTrigger>
        <TabTrigger value="team members">Team</TabTrigger>
      </TabList>
      <TabPanel value="profile">Profile panel</TabPanel>
      <TabPanel value="billing">Billing panel</TabPanel>
      <TabPanel value="account">Account panel</TabPanel>
      <TabPanel value="team members">Team panel</TabPanel>
    </Tab>
  )
}

describe('Tab', () => {
  it('renders tabs', () => {
    expect(
      render(<Tabs defaultValue="account" id="tabs" />).container,
    ).toMatchSnapshot()
  })

  it('links each tab to its panel', () => {
    const { getByRole } = render(<Tabs defaultValue="profile" />)
    const tab = getByRole('tab', { name: 'Profile' })
    const panel = getByRole('tabpanel', { name: 'Profile' })

    expect(getByRole('tablist', { name: 'Settings' })).toHaveAttribute(
      'aria-orientation',
      'horizontal',
    )
    expect(tab).toHaveAttribute('aria-selected', 'true')
    expect(tab).toHaveAttribute('aria-controls', panel.id)
    expect(panel).toHaveAttribute('aria-labelledby', tab.id)
    expect(panel).toHaveAttribute('tabindex', '0')
    expect(getByRole('tab', { name: 'Team' }).id).not.toMatch(/\s/)
  })

  it('names its tabs and panels after its id', () => {
    const { getByRole } = render(<Tabs defaultValue="profile" id="settings" />)

    expect(getByRole('tab', { name: 'Profile' })).toHaveAttribute(
      'id',
      'settings-tab-profile',
    )
    expect(getByRole('tabpanel')).toHaveAttribute(
      'id',
      'settings-panel-profile',
    )
  })

  it('shows only the selected panel', () => {
    const { getAllByRole, getByRole } = render(<Tabs defaultValue="account" />)

    expect(getAllByRole('tabpanel')).toHaveLength(1)
    expect(getByRole('tabpanel')).toHaveTextContent('Account panel')
  })

  it('selects the first enabled tab without a default', () => {
    const { getByRole } = render(
      <Tab>
        <TabList>
          <TabTrigger disabled value="a">
            A
          </TabTrigger>
          <TabTrigger value="b">B</TabTrigger>
          <TabTrigger value="c">C</TabTrigger>
        </TabList>
        <TabPanel value="b">B panel</TabPanel>
      </Tab>,
    )

    expect(getByRole('tab', { name: 'B' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    expect(getByRole('tabpanel')).toHaveTextContent('B panel')
  })

  it('makes only the selected tab tabbable', () => {
    const { getByRole } = render(<Tabs defaultValue="account" />)

    expect(getByRole('tab', { name: 'Account' })).toHaveAttribute(
      'tabindex',
      '0',
    )
    expect(getByRole('tab', { name: 'Profile' })).toHaveAttribute(
      'tabindex',
      '-1',
    )
  })

  it('selects a tab on click', () => {
    const onValueChange = mock()
    const { getByRole } = render(
      <Tabs defaultValue="profile" onValueChange={onValueChange} />,
    )

    fireEvent.click(getByRole('tab', { name: 'Account' }))
    expect(getByRole('tabpanel')).toHaveTextContent('Account panel')
    expect(onValueChange).toHaveBeenCalledWith('account')

    fireEvent.click(getByRole('tab', { name: 'Account' }))
    expect(onValueChange).toHaveBeenCalledTimes(1)
  })

  it('moves and selects with arrow keys, Home and End, skipping disabled tabs', () => {
    const { getByRole } = render(<Tabs defaultValue="profile" />)
    const profile = getByRole('tab', { name: 'Profile' })
    const account = getByRole('tab', { name: 'Account' })
    const team = getByRole('tab', { name: 'Team' })

    profile.focus()
    fireEvent.keyDown(profile, { key: 'ArrowRight' })
    expect(account).toHaveFocus()
    expect(account).toHaveAttribute('aria-selected', 'true')

    fireEvent.keyDown(account, { key: 'ArrowLeft' })
    expect(profile).toHaveFocus()

    fireEvent.keyDown(profile, { key: 'ArrowLeft' })
    expect(team).toHaveFocus()

    fireEvent.keyDown(team, { key: 'ArrowRight' })
    expect(profile).toHaveFocus()

    fireEvent.keyDown(profile, { key: 'End' })
    expect(team).toHaveFocus()

    fireEvent.keyDown(team, { key: 'Home' })
    expect(profile).toHaveFocus()
    expect(profile).toHaveAttribute('aria-selected', 'true')
  })

  it('only moves focus with manual activation', () => {
    const { getByRole } = render(
      <Tabs activation="manual" defaultValue="profile" />,
    )
    const profile = getByRole('tab', { name: 'Profile' })
    const account = getByRole('tab', { name: 'Account' })

    fireEvent.keyDown(profile, { key: 'ArrowRight' })
    expect(account).toHaveFocus()
    expect(profile).toHaveAttribute('aria-selected', 'true')
  })

  it('ignores other keys and keys from outside the tabs', () => {
    const onKeyDown = mock()
    const { getByRole } = render(
      <Tab defaultValue="a">
        <TabList onKeyDown={onKeyDown}>
          <TabTrigger value="a">A</TabTrigger>
          <TabTrigger value="b">B</TabTrigger>
          <input aria-label="filter" />
        </TabList>
      </Tab>,
    )
    const a = getByRole('tab', { name: 'A' })
    a.focus()

    fireEvent.keyDown(a, { key: 'Enter' })
    expect(a).toHaveFocus()
    fireEvent.keyDown(getByRole('textbox'), { key: 'ArrowRight' })
    expect(a).toHaveAttribute('aria-selected', 'true')
    expect(onKeyDown).toHaveBeenCalledTimes(2)
  })

  it('lets the owner handle keys and clicks first', () => {
    const { getByRole } = render(
      <Tab defaultValue="a">
        <TabList onKeyDown={(event) => event.preventDefault()}>
          <TabTrigger value="a">A</TabTrigger>
          <TabTrigger onClick={(event) => event.preventDefault()} value="b">
            B
          </TabTrigger>
        </TabList>
      </Tab>,
    )
    const a = getByRole('tab', { name: 'A' })

    a.focus()
    fireEvent.keyDown(a, { key: 'ArrowRight' })
    expect(a).toHaveFocus()
    fireEvent.click(getByRole('tab', { name: 'B' }))
    expect(a).toHaveAttribute('aria-selected', 'true')
  })

  it('follows a controlled value', () => {
    const onValueChange = mock()
    const { getByRole, rerender } = render(
      <Tabs onValueChange={onValueChange} value="profile" />,
    )

    fireEvent.click(getByRole('tab', { name: 'Account' }))
    expect(onValueChange).toHaveBeenCalledWith('account')
    expect(getByRole('tabpanel')).toHaveTextContent('Profile panel')

    rerender(<Tabs onValueChange={onValueChange} value="account" />)
    expect(getByRole('tabpanel')).toHaveTextContent('Account panel')
  })

  it('keeps every letter typed in a panel without a pause', () => {
    function Form() {
      const [text, setText] = useState('')
      return (
        <Tab value="a">
          <TabList>
            <TabTrigger value="a">A</TabTrigger>
            <TabTrigger value="b">B</TabTrigger>
          </TabList>
          <TabPanel value="a">
            <input onChange={(e) => setText(e.target.value)} value={text} />
          </TabPanel>
        </Tab>
      )
    }
    const { getByRole } = render(<Form />)
    const input = getByRole<HTMLInputElement>('textbox')
    const text = 'a'.repeat(60)

    // One `act` for all of them: each key comes before React gets to what an
    // effect has set after the last one. It throws after 50 of these in a row
    act(() => {
      for (const letter of text) {
        fireEvent.input(input, { target: { value: input.value + letter } })
      }
    })
    expect(input).toHaveValue(text)
  })

  it('needs a Tab around its parts', () => {
    expect(() => render(<TabList />)).toThrow(
      'TabList, TabTrigger and TabPanel must be used inside Tab',
    )
  })

  it.each(['_c_hover', '_c_active'])(
    'has a look for %s only on a tab it can select',
    (state) => {
      const { getByRole } = render(<Tabs defaultValue="account" />)
      const has = (name: string) =>
        getByRole('tab', { name }).className.includes(state)

      expect(has('Profile')).toBe(true)
      // Disabled, and selected already
      expect(has('Billing')).toBe(false)
      expect(has('Account')).toBe(false)
    },
  )

  it('takes a color for a tab under the mouse, and has it pressed as well', () => {
    const { getByRole } = render(<Tabs defaultValue="account" />)
    const colors = ['_c_hover', '_c_active'].map((state) =>
      [...getByRole('tab', { name: 'Profile' }).classList]
        .find((name) => name.startsWith('color-') && name.includes(state))
        ?.replace(/^color-\d+-(.+?)-_.*$/, '$1'),
    )

    // The text of the theme without one
    expect(colors[0]).toStartWith('var_lp_--tabTextHover_cm_var_lp_--text_cm_')
    expect(colors[1]).toBe(colors[0])
    expect(getByRole('tablist').getAttribute('style')).not.toContain(
      '--tabTextHover',
    )
  })

  it('holds the bold width of each run of text', () => {
    const count = 3
    const { container, getByRole } = render(
      <Tab defaultValue="a">
        <TabList>
          <TabTrigger value="a">
            <svg />
            Team {count}
            <i>new</i>!{false}
            {null}
          </TabTrigger>
        </TabList>
      </Tab>,
    )
    const held = [...container.querySelectorAll('[data-text]')]

    expect(getByRole('tab')).toHaveTextContent('Team 3new!')
    expect(held.map((text) => text.getAttribute('data-text'))).toEqual([
      'Team 3',
      '!',
    ])
  })

  describe('in a row longer than the screen', () => {
    const left: Record<string, number> = { first: -80, second: 80, third: 190 }
    const row = (value: string, activation?: TabProps['activation']) =>
      render(
        <Tab activation={activation} defaultValue={value}>
          <TabList>
            <TabTrigger value="first">first</TabTrigger>
            <TabTrigger value="second">second</TabTrigger>
            <TabTrigger value="third">third</TabTrigger>
          </TabList>
        </Tab>,
      ).getByRole('tablist')
    beforeEach(() => {
      spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
        function (this: HTMLElement) {
          const x = left[this.textContent ?? '']
          return x === undefined
            ? new DOMRect(0, 0, 200, 40)
            : new DOMRect(x, 0, 40, 40)
        },
      )
    })
    afterEach(() => {
      mock.restore()
    })

    it.each([
      // With 88px beside it, or the 80px that a row of 200px has on both sides of 40px
      ['first', -160],
      ['second', 0],
      ['third', 110],
    ])('scrolls to the selected %s tab and the next one', (value, scrolled) => {
      expect(row(value).scrollLeft).toBe(scrolled)
    })

    it('scrolls to the tab a key focuses without selecting it', () => {
      const list = row('second', 'manual')

      fireEvent.keyDown(list.children[1], { key: 'ArrowRight' })
      expect(list.children[2]).toHaveFocus()
      expect(list.children[2]).toHaveAttribute('aria-selected', 'false')
      expect(list.scrollLeft).toBe(110)
    })

    it.each([
      [0, '0px', '48px'],
      [50, '48px', '48px'],
      [100, '48px', '0px'],
    ])('fades the sides with more tabs, scrolled %dpx', (x, before, after) => {
      const list = row('second')
      Object.defineProperties(list, {
        clientWidth: { value: 200 },
        scrollWidth: { value: 300 },
      })
      list.scrollLeft = x
      fireEvent.scroll(list)

      expect(list.getAttribute('style')).toContain(`--tabFadeBefore: ${before}`)
      expect(list.getAttribute('style')).toContain(`--tabFadeAfter: ${after}`)
    })

    it('is in place at first and scrolls as the style says after that', () => {
      const scrollTo = spyOn(HTMLElement.prototype, 'scrollTo')
      const list = row('second')
      expect(scrollTo).toHaveBeenLastCalledWith({
        behavior: 'instant',
        left: 0,
      })

      fireEvent.click(list.children[2])
      expect(scrollTo).toHaveBeenLastCalledWith({ behavior: 'auto', left: 110 })
    })

    it('fades nothing when every tab fits', () => {
      const style = row('second').getAttribute('style')

      expect(style).toContain('--tabFadeBefore: 0px')
      expect(style).toContain('--tabFadeAfter: 0px')
    })

    it('renders where there is no ResizeObserver', () => {
      const { ResizeObserver } = globalThis
      Reflect.deleteProperty(globalThis, 'ResizeObserver')
      try {
        expect(row('second').children).toHaveLength(3)
      } finally {
        globalThis.ResizeObserver = ResizeObserver
      }
    })
  })

  describe('the underline', () => {
    const boxes: Record<string, [left: number, width: number]> = {
      Profile: [0, 80],
      Account: [160, 100],
      Team: [260, 50],
    }
    const progress = { current: null as number | null }
    const animate = mock(() => ({
      effect: { getComputedTiming: () => ({ progress: progress.current }) },
    }))
    const original = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'animate',
    )
    beforeEach(() => {
      progress.current = null
      animate.mockClear()
      Object.assign(HTMLElement.prototype, { animate })
      spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
        function (this: HTMLElement) {
          const [left, width] = boxes[this.textContent ?? ''] ?? [0, 400]
          return new DOMRect(left, 0, width, 40)
        },
      )
    })
    afterEach(() => {
      if (original) {
        Object.defineProperty(HTMLElement.prototype, 'animate', original)
      } else Reflect.deleteProperty(HTMLElement.prototype, 'animate')
      mock.restore()
    })
    const slides = () =>
      (animate.mock.calls as unknown as [{ transform: string[] }][]).map(
        ([keyframes]) => keyframes.transform[0],
      )

    it('slides from the last tab to the selected one', () => {
      const { getByRole } = render(<Tabs defaultValue="profile" />)
      expect(animate).not.toHaveBeenCalled()

      fireEvent.click(getByRole('tab', { name: 'Account' }))
      expect(animate.mock.contexts).toEqual([
        getByRole('tab', { name: 'Account' }),
      ])
      expect(animate).toHaveBeenLastCalledWith(
        { transform: ['translateX(-160px) scaleX(0.8)', 'none'] },
        { duration: 200, easing: 'ease-out', pseudoElement: '::after' },
      )
    })

    it('goes on from where it is when another tab is selected on its way', () => {
      const { getByRole } = render(<Tabs defaultValue="profile" />)

      fireEvent.click(getByRole('tab', { name: 'Account' }))
      progress.current = 0.5
      fireEvent.click(getByRole('tab', { name: 'Team' }))
      // Halfway from 0 to 160 and from 80 to 100 wide
      expect(slides()[1]).toBe('translateX(-180px) scaleX(1.8)')
    })

    it('starts at the last tab once it has arrived', () => {
      const { getByRole } = render(<Tabs defaultValue="profile" />)

      fireEvent.click(getByRole('tab', { name: 'Account' }))
      fireEvent.click(getByRole('tab', { name: 'Team' }))
      expect(slides()[1]).toBe('translateX(-100px) scaleX(2)')
    })

    it('does not slide with reduced motion', () => {
      spyOn(window, 'matchMedia').mockImplementation(
        (query) =>
          ({
            matches: query.includes('reduce'),
            media: query,
          }) as MediaQueryList,
      )
      const { getByRole } = render(<Tabs defaultValue="profile" />)

      fireEvent.click(getByRole('tab', { name: 'Account' }))
      expect(animate).not.toHaveBeenCalled()
    })

    it('does not slide to or from no tab', () => {
      const { rerender } = render(<Tabs value="profile" />)

      rerender(<Tabs value="none" />)
      rerender(<Tabs value="account" />)
      expect(animate).not.toHaveBeenCalled()
    })
  })

  it('selects a tab outside a row', () => {
    const { getByRole } = render(
      <Tab defaultValue="a">
        <TabTrigger value="a">A</TabTrigger>
      </Tab>,
    )

    expect(getByRole('tab')).toHaveAttribute('aria-selected', 'true')
  })

  it('takes colors, native props and refs', () => {
    const rootRef = createRef<HTMLDivElement>()
    const listRef = createRef<HTMLDivElement>()
    const triggerRef = createRef<HTMLButtonElement>()
    const panelRef = createRef<HTMLDivElement>()
    render(
      <Tab ref={rootRef} className="root" defaultValue="a">
        <TabList
          ref={listRef}
          className="list"
          colors={{
            primary: 'red',
            text: 'gray',
            textHover: 'black',
            disabledText: 'silver',
            focus: 'blue',
          }}
        >
          <TabTrigger ref={triggerRef} className="trigger" value="a">
            A
          </TabTrigger>
        </TabList>
        <TabPanel ref={panelRef} className="panel" value="a">
          A panel
        </TabPanel>
      </Tab>,
    )
    const style = listRef.current?.getAttribute('style')

    expect(style).toContain('--primary: red')
    expect(style).toContain('--tabText: gray')
    expect(style).toContain('--tabTextHover: black')
    expect(style).toContain('--inputDisabledText: silver')
    expect(style).toContain('--primaryFocus: blue')
    expect(rootRef.current).toHaveClass('root')
    expect(rootRef.current).not.toHaveAttribute('style')
    expect(listRef.current).toHaveClass('list')
    expect(triggerRef.current).toHaveClass('trigger')
    expect(panelRef.current).toHaveClass('panel')
  })
})
