import { describe, expect, it, mock } from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'
import { createRef } from 'react'

import { Tooltip } from '../index'

const wait = (ms: number) =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)))

describe('Tooltip', () => {
  it('renders a hidden and a shown tooltip', () => {
    expect(
      render(
        <Tooltip content="Copy" id="hidden">
          <button>Copy</button>
        </Tooltip>,
      ).container,
    ).toMatchSnapshot()
    expect(
      render(
        <Tooltip content="Copy" defaultOpen id="shown" placement="right">
          <button>Copy</button>
        </Tooltip>,
      ).container,
    ).toMatchSnapshot()
  })

  it('describes its trigger', () => {
    const { getByRole } = render(
      <Tooltip content="Copies the link" id="tip">
        <button aria-describedby="hint">Copy</button>
      </Tooltip>,
    )

    expect(getByRole('button')).toHaveAttribute('aria-describedby', 'hint tip')
    expect(getByRole('tooltip', { hidden: true })).toHaveAttribute('id', 'tip')
  })

  it('keeps the props and the ref of its trigger', () => {
    const ref = createRef<HTMLButtonElement>()
    const { getByRole } = render(
      <Tooltip content="Copy">
        <button ref={ref} className="trigger" type="button">
          Copy
        </button>
      </Tooltip>,
    )

    expect(ref.current).toBe(getByRole('button') as HTMLButtonElement)
    expect(ref.current).toHaveClass('trigger')
    expect(ref.current).toHaveAttribute('type', 'button')
  })

  it('opens on focus and closes on blur at once', () => {
    const onOpenChange = mock()
    const { getByRole, queryByRole } = render(
      <Tooltip content="Copy" onOpenChange={onOpenChange}>
        <button>Copy</button>
      </Tooltip>,
    )

    expect(queryByRole('tooltip')).toBeNull()
    fireEvent.focus(getByRole('button'))
    expect(getByRole('tooltip')).toHaveTextContent('Copy')
    expect(onOpenChange).toHaveBeenLastCalledWith(true)
    fireEvent.blur(getByRole('button'))
    expect(queryByRole('tooltip')).toBeNull()
    expect(onOpenChange).toHaveBeenLastCalledWith(false)
    expect(onOpenChange).toHaveBeenCalledTimes(2)
  })

  it('opens and closes after a delay on hover', async () => {
    const { container, getByRole, queryByRole } = render(
      <Tooltip closeDelay={10} content="Copy" openDelay={10}>
        <button>Copy</button>
      </Tooltip>,
    )
    const wrapper = container.firstElementChild as HTMLElement

    fireEvent.mouseEnter(wrapper)
    expect(queryByRole('tooltip')).toBeNull()
    await wait(30)
    expect(getByRole('tooltip')).toBeInTheDocument()

    fireEvent.mouseLeave(wrapper)
    expect(getByRole('tooltip')).toBeInTheDocument()
    await wait(30)
    expect(queryByRole('tooltip')).toBeNull()
  })

  it('stays open when the pointer comes back before it closes', async () => {
    const { container, getByRole } = render(
      <Tooltip closeDelay={10} content="Copy" defaultOpen>
        <button>Copy</button>
      </Tooltip>,
    )
    const wrapper = container.firstElementChild as HTMLElement

    fireEvent.mouseLeave(wrapper)
    fireEvent.mouseEnter(getByRole('tooltip'))
    await wait(30)
    expect(getByRole('tooltip')).toBeInTheDocument()
  })

  it('opens and closes at once without delays', () => {
    const { container, getByRole, queryByRole } = render(
      <Tooltip closeDelay={0} content="Copy" openDelay={0}>
        <button>Copy</button>
      </Tooltip>,
    )
    const wrapper = container.firstElementChild as HTMLElement

    fireEvent.mouseEnter(wrapper)
    expect(getByRole('tooltip')).toBeInTheDocument()
    fireEvent.mouseLeave(wrapper)
    expect(queryByRole('tooltip')).toBeNull()
  })

  it('closes on Escape wherever focus is', () => {
    const onOpenChange = mock()
    const { getByRole, queryByRole } = render(
      <Tooltip content="Copy" defaultOpen onOpenChange={onOpenChange}>
        <button>Copy</button>
      </Tooltip>,
    )

    fireEvent.keyDown(document, { key: 'Enter' })
    expect(getByRole('tooltip')).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(queryByRole('tooltip')).toBeNull()
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('follows a controlled open state', () => {
    const onOpenChange = mock()
    const { getByRole, queryByRole, rerender } = render(
      <Tooltip content="Copy" onOpenChange={onOpenChange} open={false}>
        <button>Copy</button>
      </Tooltip>,
    )

    fireEvent.focus(getByRole('button'))
    expect(onOpenChange).toHaveBeenCalledWith(true)
    expect(queryByRole('tooltip')).toBeNull()

    rerender(
      <Tooltip content="Copy" onOpenChange={onOpenChange} open>
        <button>Copy</button>
      </Tooltip>,
    )
    expect(getByRole('tooltip')).toBeInTheDocument()
  })

  it('shows nothing and describes nothing when disabled', () => {
    const { getByRole, queryByRole } = render(
      <Tooltip content="Copy" defaultOpen disabled>
        <button>Copy</button>
      </Tooltip>,
    )

    fireEvent.focus(getByRole('button'))
    expect(queryByRole('tooltip', { hidden: true })).toBeNull()
    expect(getByRole('button')).not.toHaveAttribute('aria-describedby')
  })

  it.each(['top', 'bottom', 'left', 'right'] as const)(
    'places the tooltip on the %s',
    (placement) => {
      const { getByRole } = render(
        <Tooltip content="Copy" defaultOpen placement={placement}>
          <button>Copy</button>
        </Tooltip>,
      )

      expect(getByRole('tooltip')).toHaveAttribute('data-placement', placement)
    },
  )

  it('clears a pending timer when it unmounts', async () => {
    const onOpenChange = mock()
    const { container, unmount } = render(
      <Tooltip content="Copy" onOpenChange={onOpenChange} openDelay={10}>
        <button>Copy</button>
      </Tooltip>,
    )

    fireEvent.mouseEnter(container.firstElementChild as HTMLElement)
    unmount()
    await wait(30)
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('takes class names, colors, native props and a ref', () => {
    const ref = createRef<HTMLDivElement>()
    const { container } = render(
      <Tooltip
        ref={ref}
        className="bubble"
        classNames={{ wrapper: 'wrapper' }}
        colors={{ background: 'black', text: 'white' }}
        content="Copy"
        data-testid="tooltip"
        defaultOpen
      >
        <button>Copy</button>
      </Tooltip>,
    )
    expect(ref.current).toHaveAttribute('role', 'tooltip')
    expect(ref.current).toHaveClass('bubble')
    expect(ref.current).toHaveAttribute('data-testid', 'tooltip')
    expect(container.querySelector('.wrapper')).toContainElement(ref.current)
    expect(ref.current?.getAttribute('style')).toContain(
      '--tooltipBackground: black',
    )
    expect(ref.current?.getAttribute('style')).toContain('--tooltipText: white')
  })
})
