import { describe, expect, it, mock } from 'bun:test'
import { render, screen, userEvent } from 'bun-test-env-dom'
import { createRef } from 'react'

import { CheckboxGroup } from '../index'

const options = [
  { label: 'Apple', value: 'apple' },
  { disabled: true, label: 'Pear', value: 'pear' },
  { label: 'Plum', value: 'plum' },
]
const box = (name: string) => screen.getByRole('checkbox', { name })

describe('CheckboxGroup', () => {
  it('gives those that are checked in the order of its options', async () => {
    const onChange = mock()
    render(<CheckboxGroup onChange={onChange} options={options} />)
    await userEvent.click(box('Plum'))
    await userEvent.click(box('Apple'))
    await userEvent.click(box('Pear'))
    await userEvent.click(box('Plum'))
    expect(onChange.mock.calls).toEqual([
      [['plum']],
      [['apple', 'plum']],
      [['apple']],
    ])
    expect(box('Apple')).toBeChecked()
    expect(box('Plum')).not.toBeChecked()
  })

  it('starts with some of them, and follows what it is given', async () => {
    const onChange = mock()
    const { unmount } = render(
      <CheckboxGroup defaultValue={['plum']} options={options} />,
    )
    expect(box('Plum')).toBeChecked()
    unmount()
    render(
      <CheckboxGroup onChange={onChange} options={options} value={['apple']} />,
    )
    await userEvent.click(box('Plum'))
    expect(onChange.mock.calls).toEqual([[['apple', 'plum']]])
    expect(box('Plum')).not.toBeChecked()
  })

  it('has a name, colors, a class name, a ref and the name of a form', () => {
    const ref = createRef<HTMLDivElement>()
    const { container } = render(
      <form>
        <CheckboxGroup
          ref={ref}
          className="fruit"
          colors={{ primary: 'teal' }}
          defaultValue={['apple', 'plum']}
          disabled={false}
          label="Fruit"
          name="fruit"
          options={options}
        />
      </form>,
    )
    expect(screen.getByRole('group', { name: 'Fruit' })).toBe(ref.current!)
    expect(ref.current).toHaveClass('fruit')
    expect(
      box('Apple').parentElement!.style.getPropertyValue('--primary'),
    ).toBe('teal')
    expect(
      new FormData(container.querySelector('form')!).getAll('fruit'),
    ).toEqual(['apple', 'plum'])
  })

  it('is checked by a press on a text with a link in it', async () => {
    const onChange = mock()
    render(
      <CheckboxGroup
        onChange={onChange}
        options={[
          {
            label: (
              <>
                I agree to the <a href="#terms">terms</a>
              </>
            ),
            value: 'terms',
          },
        ]}
      />,
    )
    const box = screen.getByRole('checkbox')
    const [square, text] = (box as HTMLInputElement).labels!
    expect(square).toContainElement(box)
    // What makes it taller to press is under what is in it
    expect(text).toContainElement(screen.getByRole('link'))
    await userEvent.click(text)
    expect(onChange).toHaveBeenLastCalledWith(['terms'])
  })

  it('disables all of them', () => {
    render(<CheckboxGroup aria-labelledby="title" disabled options={options} />)
    const group = screen.getByRole('group')
    expect(group).toHaveAttribute('aria-disabled', 'true')
    expect(group).toHaveAttribute('aria-labelledby', 'title')
    for (const each of screen.getAllByRole('checkbox'))
      expect(each).toBeDisabled()
  })

  it.each([
    [undefined, ['column', 'row']],
    ['row', ['row']],
    ['column', ['column']],
  ] as const)('with the direction %p is a %p', (direction, directions) => {
    render(<CheckboxGroup direction={direction} options={options} />)
    expect(
      [...screen.getByRole('group').classList]
        .filter((name) => name.startsWith('flex-direction-'))
        .map((name) => name.split('-')[3]),
    ).toEqual([...directions])
  })
})
