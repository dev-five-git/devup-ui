import { describe, expect, it, mock } from 'bun:test'
import { act, fireEvent, render } from 'bun-test-env-dom'
import { createRef } from 'react'

import { Snackbar } from '../index'

const wait = (ms: number) =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)))

describe('Snackbar', () => {
  it('renders each variant', () => {
    for (const variant of ['default', 'success', 'error'] as const) {
      expect(
        render(<Snackbar message="Saved" open variant={variant} />).container,
      ).toMatchSnapshot()
    }
  })

  it('keeps an empty live region while closed', () => {
    const { getByRole } = render(<Snackbar message="Saved" open={false} />)

    expect(getByRole('status')).toBeEmptyDOMElement()
  })

  it('is a status, or an alert for errors', () => {
    const { getByRole, rerender } = render(
      <Snackbar message="Saved" open variant="success" />,
    )
    expect(getByRole('status')).toHaveTextContent('Saved')

    rerender(<Snackbar message="Failed" open variant="error" />)
    expect(getByRole('alert')).toHaveTextContent('Failed')
  })

  it('shows an icon only for success and error', () => {
    const { container, rerender } = render(<Snackbar message="Hi" open />)
    expect(container.querySelector('svg')).toBeNull()

    rerender(<Snackbar message="Hi" open variant="success" />)
    expect(container.querySelector('[aria-hidden] svg')).toBeInTheDocument()
  })

  it('asks to close after the duration', async () => {
    const onClose = mock()
    render(<Snackbar duration={10} message="Saved" onClose={onClose} open />)

    expect(onClose).not.toHaveBeenCalled()
    await wait(30)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('stays open without a duration or while closed', async () => {
    const onClose = mock()
    render(
      <>
        <Snackbar duration={null} message="Saved" onClose={onClose} open />
        <Snackbar
          duration={10}
          message="Saved"
          onClose={onClose}
          open={false}
        />
      </>,
    )

    await wait(30)
    expect(onClose).not.toHaveBeenCalled()
  })

  it('pauses while hovered or focused', async () => {
    const onClose = mock()
    const { getByRole, getByText } = render(
      <Snackbar
        action={<button>Undo</button>}
        duration={20}
        message="Deleted"
        onClose={onClose}
        open
      />,
    )
    const snackbar = getByText('Deleted').parentElement as HTMLElement

    fireEvent.mouseEnter(snackbar)
    await wait(40)
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.mouseLeave(snackbar)
    fireEvent.focus(getByRole('button', { name: 'Undo' }))
    await wait(40)
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.blur(getByRole('button', { name: 'Undo' }), {
      relatedTarget: snackbar,
    })
    await wait(40)
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.blur(snackbar, { relatedTarget: document.body })
    await wait(40)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('uses the latest onClose', async () => {
    const first = mock()
    const second = mock()
    const { rerender } = render(
      <Snackbar duration={20} message="Saved" onClose={first} open />,
    )

    rerender(<Snackbar duration={20} message="Saved" onClose={second} open />)
    await wait(40)
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('closes on Escape from inside', () => {
    const onClose = mock()
    const { getByRole, rerender } = render(
      <Snackbar
        action={<button>Undo</button>}
        duration={null}
        message="Deleted"
        onClose={onClose}
        open
      />,
    )

    fireEvent.keyDown(getByRole('button'), { key: 'Enter' })
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.keyDown(getByRole('button'), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)

    rerender(
      <Snackbar
        action={<button>Undo</button>}
        duration={null}
        message="Deleted"
        open
      />,
    )
    fireEvent.keyDown(getByRole('button'), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('shows a close button with onClose', () => {
    const onClose = mock()
    const { getByRole, queryByRole, rerender } = render(
      <Snackbar message="Saved" open showClose />,
    )
    expect(queryByRole('button')).toBeNull()

    rerender(
      <Snackbar
        closeLabel="닫기"
        message="Saved"
        onClose={onClose}
        open
        showClose
      />,
    )
    fireEvent.click(getByRole('button', { name: '닫기' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('takes class names, colors, native props and a ref', () => {
    const ref = createRef<HTMLDivElement>()
    const { container } = render(
      <Snackbar
        ref={ref}
        action={<button>Undo</button>}
        className="region"
        classNames={{
          snackbar: 'snackbar',
          icon: 'icon',
          message: 'message',
          action: 'action',
          close: 'close',
        }}
        colors={{
          background: 'black',
          text: 'white',
          action: 'blue',
          success: 'green',
          error: 'red',
        }}
        data-testid="snackbar"
        message="Saved"
        onClose={() => {}}
        open
        showClose
        variant="success"
      />,
    )
    const style = ref.current?.getAttribute('style')

    expect(ref.current).toHaveAttribute('role', 'status')
    expect(ref.current).toHaveClass('region')
    expect(ref.current).toHaveAttribute('data-testid', 'snackbar')
    expect(style).toContain('--snackbarBackground: black')
    expect(style).toContain('--snackbarText: white')
    expect(style).toContain('--snackbarAction: blue')
    expect(style).toContain('--snackbarSuccess: green')
    expect(style).toContain('--snackbarError: red')
    for (const name of ['snackbar', 'icon', 'message', 'action', 'close']) {
      expect(container.querySelector(`.${name}`)).toBeInTheDocument()
    }
  })
})
