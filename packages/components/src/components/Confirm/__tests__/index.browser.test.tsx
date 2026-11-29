import { describe, expect, it, mock } from 'bun:test'
import { fireEvent, render } from 'bun-test-env-dom'
import { createRef } from 'react'

import { Confirm, type ConfirmProps } from '../index'

function Dialog(props: Partial<ConfirmProps>) {
  return (
    <Confirm
      description="It cannot be undone."
      onCancel={() => {}}
      onConfirm={() => {}}
      open
      title="Delete the file?"
      {...props}
    />
  )
}

describe('Confirm', () => {
  it('renders a dialog', () => {
    expect(render(<Dialog id="confirm" />).container).toMatchSnapshot()
  })

  it('names its title and description after its id', () => {
    const { getByRole } = render(<Dialog id="leave" />)

    expect(getByRole('alertdialog')).toHaveAttribute('id', 'leave')
    expect(getByRole('alertdialog')).toHaveAttribute(
      'aria-labelledby',
      'leave-title',
    )
    expect(getByRole('alertdialog')).toHaveAttribute(
      'aria-describedby',
      'leave-description',
    )
  })

  it('renders nothing while closed', () => {
    const { container } = render(<Dialog open={false} />)

    expect(container).toBeEmptyDOMElement()
  })

  it('is a modal alertdialog named and described by its text', () => {
    const { getByRole } = render(<Dialog />)
    const dialog = getByRole('alertdialog', { name: 'Delete the file?' })

    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveAccessibleDescription('It cannot be undone.')
  })

  it('has no description without one', () => {
    const { getByRole } = render(<Dialog description={undefined} />)

    expect(getByRole('alertdialog')).not.toHaveAttribute('aria-describedby')
  })

  it('focuses Cancel and gives focus back when it closes', () => {
    const { getByRole, rerender } = render(
      <>
        <button>Open</button>
        <Dialog open={false} />
      </>,
    )
    const opener = getByRole('button', { name: 'Open' })
    opener.focus()

    rerender(
      <>
        <button>Open</button>
        <Dialog />
      </>,
    )
    expect(getByRole('button', { name: 'Cancel' })).toHaveFocus()

    rerender(
      <>
        <button>Open</button>
        <Dialog open={false} />
      </>,
    )
    expect(opener).toHaveFocus()
  })

  it('confirms and cancels', () => {
    const onConfirm = mock()
    const onCancel = mock()
    const { getByRole } = render(
      <Dialog
        cancelText="Keep"
        confirmText="Delete"
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    )

    fireEvent.click(getByRole('button', { name: 'Delete' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
    fireEvent.click(getByRole('button', { name: 'Keep' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('cancels on Escape', () => {
    const onCancel = mock()
    const { getByRole } = render(<Dialog onCancel={onCancel} />)

    fireEvent.keyDown(getByRole('button', { name: 'Cancel' }), {
      key: 'Enter',
    })
    expect(onCancel).not.toHaveBeenCalled()
    fireEvent.keyDown(getByRole('button', { name: 'Cancel' }), {
      key: 'Escape',
    })
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('keeps Tab inside the dialog', () => {
    const { getByRole } = render(<Dialog />)
    const cancel = getByRole('button', { name: 'Cancel' })
    const confirm = getByRole('button', { name: 'Confirm' })

    confirm.focus()
    fireEvent.keyDown(confirm, { key: 'Tab' })
    expect(cancel).toHaveFocus()

    fireEvent.keyDown(cancel, { key: 'Tab', shiftKey: true })
    expect(confirm).toHaveFocus()

    // Between the ends the browser moves focus itself
    const event = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    })
    cancel.focus()
    cancel.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
    const back = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    })
    confirm.focus()
    confirm.dispatchEvent(back)
    expect(back.defaultPrevented).toBe(false)
  })

  it('lets the owner handle keys first', () => {
    const onCancel = mock()
    const { getByRole } = render(
      <Dialog
        onCancel={onCancel}
        onKeyDown={(event) => event.preventDefault()}
      />,
    )

    fireEvent.keyDown(getByRole('alertdialog'), { key: 'Escape' })
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('shows a warning icon, another icon or none', () => {
    const { container, rerender } = render(<Dialog />)
    expect(container.querySelector('[aria-hidden] svg')).toBeInTheDocument()

    rerender(<Dialog icon={<span className="custom" />} />)
    expect(container.querySelector('.custom')).toBeInTheDocument()

    rerender(<Dialog icon={null} />)
    expect(container.querySelector('[aria-hidden]')).toBeNull()
  })

  it('colors the confirm button for a destructive action', () => {
    const { getByRole, rerender } = render(<Dialog danger />)
    const confirm = getByRole('button', { name: 'Confirm' })

    expect(confirm).toHaveAttribute('data-danger')
    expect(confirm.getAttribute('style')).toContain('--primary')

    rerender(<Dialog />)
    expect(getByRole('button', { name: 'Confirm' })).not.toHaveAttribute(
      'data-danger',
    )
  })

  it('takes class names, colors, native props and a ref', () => {
    const ref = createRef<HTMLDivElement>()
    const { container } = render(
      <Dialog
        ref={ref}
        className="dialog"
        classNames={{
          overlay: 'overlay',
          icon: 'icon',
          title: 'title',
          description: 'description',
          actions: 'actions',
        }}
        colors={{
          background: 'white',
          title: 'black',
          description: 'gray',
          overlay: 'pink',
          icon: 'orange',
          primary: 'red',
        }}
        data-testid="confirm"
      />,
    )
    const style = container.querySelector('.overlay')?.getAttribute('style')

    expect(ref.current).toHaveAttribute('role', 'alertdialog')
    expect(ref.current).toHaveClass('dialog')
    expect(ref.current).toHaveAttribute('data-testid', 'confirm')
    expect(style).toContain('--confirmBackground: white')
    expect(style).toContain('--confirmTitle: black')
    expect(style).toContain('--confirmDescription: gray')
    expect(style).toContain('--confirmOverlay: pink')
    expect(style).toContain('--confirmIcon: orange')
    expect(style).toContain('--primary: red')
    for (const name of ['icon', 'title', 'description', 'actions']) {
      expect(container.querySelector(`.${name}`)).toBeInTheDocument()
    }
  })
})
