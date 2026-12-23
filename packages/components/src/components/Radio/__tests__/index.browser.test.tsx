import { describe, expect, it } from 'bun:test'
import { render } from 'bun-test-env-dom'

import { Radio } from '../index'

describe('Radio', () => {
  it('should Radio snapshot', () => {
    expect(render(<Radio />).container).toMatchSnapshot()
    expect(render(<Radio variant="button" />).container).toMatchSnapshot()
    expect(render(<Radio disabled />).container).toMatchSnapshot()
    expect(
      render(<Radio disabled variant="button" />).container,
    ).toMatchSnapshot()
    expect(
      render(
        <Radio
          disabled
          style={{
            width: '500px',
          }}
        />,
      ).container,
    ).toMatchSnapshot()
    expect(
      render(
        <Radio
          disabled
          style={{
            width: '500px',
          }}
          styles={{
            label: {
              width: '500px',
            },
          }}
          variant="button"
        />,
      ).container,
    ).toMatchSnapshot()
    expect(
      render(
        <Radio
          disabled
          style={{
            width: '500px',
          }}
          styles={{
            label: {
              width: '500px',
            },
          }}
        />,
      ).container,
    ).toMatchSnapshot()

    expect(
      render(
        <Radio
          className="className"
          classNames={{ label: 'classNameLabel' }}
          disabled
          variant="button"
        />,
      ).container,
    ).toMatchSnapshot()
    expect(
      render(
        <Radio
          className="className"
          classNames={{ label: 'classNameLabel' }}
          disabled
        />,
      ).container,
    ).toMatchSnapshot()

    expect(
      render(<Radio firstButton variant="button" />).container,
    ).toMatchSnapshot()
    expect(
      render(<Radio lastButton variant="button" />).container,
    ).toMatchSnapshot()
  })

  it.each(['default', 'button'] as const)(
    'gives its label the colors and styles of a %s one',
    (variant) => {
      const { getByText, getByRole } = render(
        <Radio
          color="navy"
          hoverColor="teal"
          style={{ margin: 1, padding: 2 }}
          styles={{ label: { padding: 3 } }}
          variant={variant}
        >
          Label
        </Radio>,
      )
      const label = getByText('Label')
      const { style } = getByRole('radio').closest('label')!
      expect(style.getPropertyValue('--text')).toBe('navy')
      expect(style.getPropertyValue('--hoverColor')).toBe('teal')
      expect(label.closest('[style*=margin]')).toHaveStyle({
        margin: '1px',
        padding: '3px',
      })
      // They are no attributes of an input
      expect(getByRole('radio')).not.toHaveAttribute('color')
    },
  )
})
