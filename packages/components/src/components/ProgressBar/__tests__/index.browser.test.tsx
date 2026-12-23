import { describe, expect, it } from 'bun:test'
import { render } from 'bun-test-env-dom'
import { createRef } from 'react'

import { ProgressBar, type ProgressBarProps } from '../index'

const parts = { indicator: 'indicator', track: 'track', value: 'value' }
const shown = (container: HTMLElement) =>
  container.querySelector('.value')?.textContent

describe('ProgressBar', () => {
  it('renders a bar and a step progress', () => {
    expect(render(<ProgressBar value={40} />).container).toMatchSnapshot()
    expect(
      render(<ProgressBar max={6} showValue value={3} variant="step" />)
        .container,
    ).toMatchSnapshot()
  })

  it('is a progressbar with its range and name', () => {
    const { getByRole } = render(
      <ProgressBar aria-label="Upload" max={200} value={50} />,
    )
    const bar = getByRole('progressbar', { name: 'Upload' })

    expect(bar).toHaveAttribute('aria-valuemin', '0')
    expect(bar).toHaveAttribute('aria-valuemax', '200')
    expect(bar).toHaveAttribute('aria-valuenow', '50')
  })

  it('fills the bar to the share of max', () => {
    const { container } = render(
      <ProgressBar classNames={parts} max={200} showValue value={50} />,
    )

    expect(
      container.querySelector('.indicator')?.getAttribute('style'),
    ).toContain('25%')
    expect(shown(container)).toBe('25%')
  })

  it('rounds the shown percent', () => {
    const { container } = render(
      <ProgressBar classNames={parts} max={3} showValue value={1} />,
    )

    expect(shown(container)).toBe('33%')
  })

  it('fills one segment per finished step', () => {
    const { container } = render(
      <ProgressBar
        classNames={parts}
        max={6}
        showValue
        value={3}
        variant="step"
      />,
    )

    expect(container.querySelectorAll('.indicator')).toHaveLength(3)
    expect(container.querySelectorAll('.track')).toHaveLength(3)
    expect(container.querySelectorAll('[data-filled]')).toHaveLength(3)
    expect(shown(container)).toBe('3 / 6')
  })

  it('counts only whole steps', () => {
    const { container, getByRole } = render(
      <ProgressBar
        classNames={parts}
        max={4.7}
        showValue
        value={2.5}
        variant="step"
      />,
    )

    expect(getByRole('progressbar')).toHaveAttribute('aria-valuemax', '4')
    // What is read is what is seen
    expect(getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2')
    expect(getByRole('progressbar')).toHaveAttribute('aria-valuetext', '2 / 4')
    expect(container.querySelectorAll('[data-filled]')).toHaveLength(2)
    expect(shown(container)).toBe('2 / 4')
  })

  it.each([
    [-10, 100, '0'],
    [150, 100, '100'],
    [Number.NaN, 100, '0'],
  ])('keeps %p within 0 and %p', (value, max, now) => {
    const { getByRole } = render(<ProgressBar max={max} value={value} />)

    expect(getByRole('progressbar')).toHaveAttribute('aria-valuenow', now)
  })

  it.each([0, -3, Number.NaN])('treats a max of %p as 1', (max) => {
    const { getByRole } = render(<ProgressBar max={max} value={1} />)

    expect(getByRole('progressbar')).toHaveAttribute('aria-valuemax', '1')
  })

  it.each([
    ['bar', '100', null],
    ['step', '6', '1 / 6'],
  ] as const)(
    'as a %s it goes to %s without a max, and reads %p',
    (variant, max, text) => {
      const { getByRole } = render(<ProgressBar value={1} variant={variant} />)
      const bar = getByRole('progressbar')

      expect(bar).toHaveAttribute('aria-valuemax', max)
      expect(bar.getAttribute('aria-valuetext')).toBe(text)
    },
  )

  it('hides the value unless asked', () => {
    const { container } = render(<ProgressBar value={10} />)

    expect(container.querySelector('[role=progressbar]')?.textContent).toBe('')
  })

  it('is named by its label, which comes with the value', () => {
    const { container, getByRole, rerender } = render(
      <ProgressBar label="Uploading" value={60} />,
    )
    const bar = getByRole('progressbar', { name: 'Uploading' })
    expect(container).toHaveTextContent('Uploading60%')

    rerender(<ProgressBar label="Uploading" showValue={false} value={60} />)
    expect(bar.textContent).toBe('Uploading')
    rerender(<ProgressBar aria-label="Files" label="Uploading" value={60} />)
    expect(bar).toHaveAccessibleName('Files')
    rerender(
      <>
        <b id="name">All files</b>
        <ProgressBar aria-labelledby="name" label="Uploading" value={60} />
      </>,
    )
    expect(getByRole('progressbar')).toHaveAccessibleName('All files')
  })

  it.each<[string, ProgressBarProps, string | null]>([
    ['on its way', { value: 99.9 }, null],
    ['full', { value: 100 }, '--success'],
    ['full, and not done yet', { status: 'progress', value: 100 }, null],
    ['done early', { status: 'success', value: 40 }, '--success'],
    ['one that failed', { status: 'error', value: 40 }, '--error'],
    ['all steps', { max: 5, value: 5, variant: 'step' }, null],
    [
      'a failed step',
      { status: 'error', value: 2, variant: 'step' },
      '--error',
    ],
  ])('has the sign of its status: %s', (_, props, color) => {
    for (const label of ['Files', undefined]) {
      const { container, unmount } = render(
        <ProgressBar label={label} showValue {...props} />,
      )
      const signs = container.querySelectorAll('svg')
      expect(signs).toHaveLength(color ? 1 : 0)
      if (color) {
        // Before the label, or before the value without one
        expect(signs[0]!.nextElementSibling?.textContent).toBe(
          label ?? container.textContent,
        )
      }
      // React numbers its ids in the order components render
      for (const element of container.querySelectorAll('[id]')) {
        element.id = 'id'
      }
      if (label) {
        container
          .querySelector('[aria-labelledby]')!
          .setAttribute('aria-labelledby', 'id')
      }
      expect(container).toMatchSnapshot()
      unmount()
    }
  })

  it('takes class names, colors, native props and a ref', () => {
    const ref = createRef<HTMLDivElement>()
    const { container } = render(
      <ProgressBar
        ref={ref}
        className="outer"
        classNames={{ ...parts, label: 'label' }}
        colors={{ primary: 'red', track: 'gray', text: 'blue' }}
        data-testid="progress"
        id="progress"
        label="Steps"
        max={2}
        showValue
        value={1}
        variant="step"
      />,
    )

    expect(ref.current?.id).toBe('progress')
    expect(ref.current).toHaveClass('outer')
    expect(ref.current).toHaveAttribute('data-testid', 'progress')
    expect(ref.current?.getAttribute('style')).toContain('--primary: red')
    expect(ref.current?.getAttribute('style')).toContain('--track: gray')
    expect(ref.current?.getAttribute('style')).toContain('--text: blue')
    expect(container.querySelector('.indicator')).toHaveAttribute('data-filled')
    expect(container.querySelector('.track')).not.toHaveAttribute('data-filled')
    expect(shown(container)).toBe('1 / 2')
    expect(container.querySelector('.label')?.textContent).toBe('Steps')
  })

  it('gives the bar its class names', () => {
    const { container } = render(
      <ProgressBar
        classNames={{ track: 'track', indicator: 'indicator' }}
        value={10}
      />,
    )

    expect(container.querySelector('.track > .indicator')).toBeInTheDocument()
  })
})
