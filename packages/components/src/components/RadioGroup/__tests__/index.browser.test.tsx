import { describe, expect, it, mock } from 'bun:test'
import { act, render, userEvent } from 'bun-test-env-dom'

import { RadioGroup } from '../index'

describe('RadioGroup', () => {
  const options = [
    { value: '1', label: '옵션 1' },
    { value: '2', label: '옵션 2' },
  ]

  it('should RadioGroup snapshot', () => {
    expect(
      render(<RadioGroup name="group" options={options} />).container,
    ).toMatchSnapshot()
    expect(
      render(<RadioGroup direction="column" name="group" options={options} />)
        .container,
    ).toMatchSnapshot()
    expect(
      render(<RadioGroup disabled name="group" options={options} />).container,
    ).toMatchSnapshot()
    expect(
      render(
        <RadioGroup
          direction="column"
          disabled
          name="group"
          options={options}
        />,
      ).container,
    ).toMatchSnapshot()
    expect(
      render(<RadioGroup name="group" options={options} variant="button" />)
        .container,
    ).toMatchSnapshot()
    expect(
      render(
        <RadioGroup disabled name="group" options={options} variant="button" />,
      ).container,
    ).toMatchSnapshot()
    expect(
      render(
        <RadioGroup
          classNames={{ container: 'className', label: 'classNameLabel' }}
          name="group"
          options={options}
        />,
      ).container,
    ).toMatchSnapshot()
    expect(
      render(
        <RadioGroup
          name="group"
          options={options}
          styles={{ container: { width: '500px' }, label: { width: '500px' } }}
        />,
      ).container,
    ).toMatchSnapshot()
    expect(
      render(
        <RadioGroup
          colors={{
            primary: 'red',
            border: 'red',
            text: 'red',
            bg: 'red',
            hoverBg: 'red',
            hoverBorder: 'red',
            hoverColor: 'red',
            checkedBg: 'red',
            checkedBorder: 'red',
            checkedColor: 'red',
            disabledBg: 'red',
            disabledColor: 'red',
          }}
          name="group"
          options={options}
        />,
      ).container,
    ).toMatchSnapshot()
    expect(
      render(
        <RadioGroup
          colors={{
            primary: 'red',
            border: 'red',
            text: 'red',
            bg: 'red',
            hoverBg: 'red',
            hoverBorder: 'red',
            hoverColor: 'red',
            checkedBg: 'red',
            checkedBorder: 'red',
            checkedColor: 'red',
            disabledBg: 'red',
            disabledColor: 'red',
          }}
          name="group"
          options={options}
          variant="button"
        />,
      ).container,
    ).toMatchSnapshot()
  })
  it('should change value when click', async () => {
    const onChange = mock()
    const { getByText } = render(
      <RadioGroup defaultValue="1" onChange={onChange} options={options} />,
    )
    await act(async () => {
      await userEvent.click(getByText('옵션 2'))
      await userEvent.click(getByText('옵션 1'))
    })
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(onChange).toHaveBeenNthCalledWith(1, '2')
    expect(onChange).toHaveBeenNthCalledWith(2, '1')
  })
  it('should have correct value with number values', async () => {
    const numberOptions = [
      { value: 1, label: '옵션 1' },
      { value: 2, label: '옵션 2' },
    ]
    const onChange = mock()
    const { getByText } = render(
      <RadioGroup
        defaultValue={1}
        onChange={onChange}
        options={numberOptions}
      />,
    )
    await act(async () => {
      await userEvent.click(getByText('옵션 2'))
      await userEvent.click(getByText('옵션 1'))
    })
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(onChange).toHaveBeenNthCalledWith(1, 2)
    expect(onChange).toHaveBeenNthCalledWith(2, 1)
  })
  it('should have correct value with boolean values', async () => {
    const booleanOptions = [
      { value: true, label: '옵션 1' },
      { value: false, label: '옵션 2' },
    ]
    const onChange = mock()
    const { getByText } = render(
      <RadioGroup
        defaultValue={true}
        onChange={onChange}
        options={booleanOptions}
      />,
    )
    await act(async () => {
      await userEvent.click(getByText('옵션 2'))
      await userEvent.click(getByText('옵션 1'))
    })
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(onChange).toHaveBeenNthCalledWith(1, false)
    expect(onChange).toHaveBeenNthCalledWith(2, true)
  })
  it('should have correct value with value prop', async () => {
    const onChange = mock()
    const { getByText } = render(
      <RadioGroup onChange={onChange} options={options} value="1" />,
    )
    await act(async () => {
      await userEvent.click(getByText('옵션 2'))
    })
    expect(onChange).toHaveBeenNthCalledWith(1, '2')
  })
  it('keeps a falsy value selected and groups its radios', () => {
    const { container, getByRole } = render(
      <RadioGroup
        defaultValue={0}
        label="Count"
        options={[
          { value: 0, label: 'zero' },
          { value: 1, label: 'one' },
        ]}
      />,
    )
    const radios =
      container.querySelectorAll<HTMLInputElement>('input[type=radio]')
    expect(radios[0].checked).toBe(true)
    expect(radios[0].name).toBe(radios[1].name)
    expect(getByRole('radiogroup')).toHaveAttribute('aria-label', 'Count')
  })

  it('uses the name it is given', () => {
    const { container } = render(
      <RadioGroup
        name="pick"
        options={[{ value: false, label: 'no' }]}
        value={false}
      />,
    )
    const radio =
      container.querySelector<HTMLInputElement>('input[type=radio]')!
    expect(radio.name).toBe('pick')
    expect(radio.checked).toBe(true)
  })

  it.each([
    [1, ['6px']],
    [2, ['6px 0 0 6px', '0 6px 6px 0']],
    [3, ['6px 0 0 6px', '', '0 6px 6px 0']],
  ])('rounds the ends of %d buttons', (count, corners) => {
    const { container } = render(
      <RadioGroup
        options={Array.from({ length: count }, (_, value) => ({
          label: value,
          value,
        }))}
        variant="button"
      />,
    )
    const names = corners.map(
      (corner) => corner && `border-radius-0-${corner.replaceAll(' ', '_s_')}-`,
    )
    const buttons = [...container.querySelectorAll('[data-radio-button]')]
    expect(buttons).toHaveLength(count)
    buttons.forEach((button, index) => {
      const own = [...button.classList].find((name) =>
        name.startsWith('border-radius-'),
      )
      if (names[index]) expect(own).toStartWith(names[index])
      else expect(own).toBeUndefined()
    })
  })

  it('keeps an option that is disabled from being chosen', async () => {
    const onChange = mock()
    const { getByRole } = render(
      <RadioGroup
        onChange={onChange}
        options={[
          { label: 'One', value: 1 },
          { disabled: true, label: 'Two', value: 2 },
        ]}
      />,
    )
    expect(getByRole('radio', { name: 'Two' })).toBeDisabled()
    await userEvent.click(getByRole('radio', { name: 'Two' }))
    expect(onChange).not.toHaveBeenCalled()
    await userEvent.click(getByRole('radio', { name: 'One' }))
    expect(onChange.mock.calls).toEqual([[1]])
  })

  it.each([
    [undefined, ['column', 'row']],
    ['row', ['row']],
    ['column', ['column']],
  ] as const)('with the direction %p is a %p', (direction, directions) => {
    const { getByRole } = render(
      <RadioGroup
        aria-labelledby="title"
        direction={direction}
        options={options}
      />,
    )
    const group = getByRole('radiogroup')
    expect(group).toHaveAttribute('aria-labelledby', 'title')
    expect(
      [...group.classList]
        .filter((name) => name.startsWith('flex-direction-'))
        .map((name) => name.split('-')[3]),
    ).toEqual([...directions])
  })
})
