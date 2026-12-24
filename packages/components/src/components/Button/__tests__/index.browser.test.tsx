import { css, type DevupThemeTypography } from '@devup-ui/react'
import { describe, expect, it } from 'bun:test'
import { render } from 'bun-test-env-dom'

import { stableAnimations } from '../../../__tests__/stable-animations'
import { IconSpinner } from '../IconSpinner'
import { Button } from '../index'

describe('Button', () => {
  it('should render', () => {
    const { container } = render(<Button>Click me</Button>)
    expect(container).toMatchSnapshot()
  })

  it('should render default style when variant is default', () => {
    const { container } = render(<Button variant="default">Click me</Button>)
    expect(container).toMatchSnapshot()
    expect(container.querySelector('button')).toHaveClass(
      'color-0-var_lp_--text_cm_light-dark_lp__h_1B1B21_cm__h_FAFAFB_rp__rp_--1',
    )
  })

  it('should disable', () => {
    const { container } = render(<Button disabled>Click me</Button>)
    expect(container).toMatchSnapshot()
    expect(container.querySelector('button')).toHaveAttribute('disabled')
  })

  it.each(['default', 'primary'] as const)(
    'is filled with red where it is dangerous, as a %s one',
    (variant) => {
      const { container } = render(
        <Button danger variant={variant}>
          Click me
        </Button>,
      )
      expect(container.querySelector('button')).toHaveClass(
        'background-0-var_lp_--errorSolid_cm_var_lp_--error_cm__h_DB0F50_rp__rp_--1',
        'color-0-_h_FFF--1',
      )
    },
  )

  it('should not render error color when danger is false and variant is default', async () => {
    const { container } = render(<Button data-testid="button">Click me</Button>)
    const button = container.querySelector('button')
    expect(button).toHaveClass(
      'color-0-var_lp_--text_cm_light-dark_lp__h_1B1B21_cm__h_FAFAFB_rp__rp_--1',
    )
    expect(button).toMatchSnapshot()
  })

  it('should have class name when className is provided', () => {
    const { container } = render(<Button className="test">Click me</Button>)
    expect(container).toMatchSnapshot()
    expect(container.querySelector('button')).toHaveClass('test')
  })

  it('should not have px when a wrong size variable is provided', () => {
    const invalidSizeProps = {
      size: 'big',
      children: 'Click me',
    } as unknown as React.ComponentProps<typeof Button>
    const { container } = render(<Button {...invalidSizeProps} />)
    expect(container).toMatchSnapshot()
    expect(container.querySelector('button')).not.toHaveClass('px-0-16px--1')
  })

  it('should not have bg when a wrong size variable is provided', () => {
    const invalidVariantProps = {
      variant: 'red',
      children: 'Click me',
    } as unknown as React.ComponentProps<typeof Button>
    const { container } = render(<Button {...invalidVariantProps} />)
    expect(container).toMatchSnapshot()
    expect(container.querySelector('button')).not.toHaveClass(
      'bg-0-color-mix(in srgb,var(--primary,#8163E1) 10%,#FFF 90%)-8380715471663921674-1',
    )
  })

  it('should have text overflow ellipsis when ellipsis is true', () => {
    const { container } = render(
      <Button ellipsis style={{ maxWidth: '10px' }}>
        Click meClick meClick meClick meClick meClick meClick me Click meClick
        meClick meClick meClick meClick meClick me Click meClick meClick meClick
        meClick meClick meClick me Click meClick meClick meClick meClick meClick
        meClick me A1
      </Button>,
    )
    expect(container).toMatchSnapshot()
    const button = container.querySelector('button>div>div')
    expect(button).toHaveClass('text-overflow-0-ellipsis--255')
  })

  it.each([
    ['sm', '14px'],
    ['md', '14px'],
    ['lg', '16px'],
    ['xl', '16px'],
  ] as const)('has text for its size: %s, %s', (size, fontSize) => {
    const { container } = render(<Button size={size}>Click me</Button>)
    expect(container.querySelector('button')).toHaveClass(
      `font-size-0-${fontSize}--1`,
    )
  })

  it('should have font size 14px when size is sm and variant is default', () => {
    const { container } = render(
      <Button data-testid="button" size="sm" variant="default">
        Click me
      </Button>,
    )
    expect(container).toMatchSnapshot()
    expect(container.querySelector('button')).toHaveClass('font-size-0-14px--1')
  })

  it('should render icon when icon is provided', () => {
    const { container } = render(
      <Button
        data-testid="button"
        icon={
          <svg
            aria-hidden="true"
            className={css({ color: '$white' })}
            fill="none"
            height="24"
            viewBox="0 0 25 24"
            width="25"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M13.3333 7.83333C13.3333 7.3731 12.9602 7 12.5 7C12.0398 7 11.6667 7.3731 11.6667 7.83333V11.1667H8.33333C7.8731 11.1667 7.5 11.5398 7.5 12C7.5 12.4602 7.8731 12.8333 8.33333 12.8333H11.6667V16.1667C11.6667 16.6269 12.0398 17 12.5 17C12.9602 17 13.3333 16.6269 13.3333 16.1667V12.8333H16.6667C17.1269 12.8333 17.5 12.4602 17.5 12C17.5 11.5398 17.1269 11.1667 16.6667 11.1667H13.3333V7.83333Z"
              fill="white"
            />
          </svg>
        }
      >
        Click me
      </Button>,
    )
    expect(container).toMatchSnapshot()
    expect(container.querySelector('svg')).toBeInTheDocument()
  })
  it('color should be white', () => {
    const { container } = render(
      <Button
        className="aaaaa"
        colors={{
          primary: 'red',
          error: 'red',
          text: 'red',
          border: 'red',
          inputBackground: 'red',
          primaryFocus: 'red',
        }}
      >
        Click me
      </Button>,
    )
    expect(container).toMatchSnapshot()
    expect(container.querySelector('button')).toHaveClass(
      'color-0-var_lp_--text_cm_light-dark_lp__h_1B1B21_cm__h_FAFAFB_rp__rp_--1',
    )
  })

  it('should have typography when typography is provided', () => {
    const { container } = render(
      <Button typography={'inlineLabelS' as keyof DevupThemeTypography}>
        Click me
      </Button>,
    )
    expect(container).toMatchSnapshot()
    expect(container.querySelector('button')).toHaveClass('typo-inlineLabelS')
  })

  it.each<[string, React.ComponentProps<typeof Button>]>([
    ['with text', { children: 'Edit' }],
    ['with an icon beside its text', { children: 'Edit', icon: <svg /> }],
    ['that is disabled', { children: 'Edit', disabled: true }],
    ['that waits', { children: 'Edit', loading: true }],
    ['in its own color', { colors: { icon: 'plum' }, icon: <svg /> }],
  ])('has nothing around a ghost one %s', (_, props) => {
    const { container } = render(<Button variant="ghost" {...props} />)
    expect(stableAnimations(container)).toMatchSnapshot()
    expect(container.querySelector('button')).toHaveClass(
      'background-0-transparent--1',
      'border-color-0-transparent--1',
    )
  })

  it.each([
    ['sm', '7px', '16px'],
    ['md', '9px', '20px'],
    ['lg', '11px', '24px'],
    ['xl', '11px', '24px'],
  ] as const)(
    'is a square with an icon alone: %s, %s, %s',
    (size, room, icon) => {
      const { container } = render(
        <Button aria-label="Close" icon={<svg />} size={size} />,
      )
      expect(container.querySelector('button')).toHaveClass(
        `padding-left-0-${room}--1`,
        `padding-right-0-${room}--1`,
        `padding-top-0-${room}--1`,
        `padding-bottom-0-${room}--1`,
      )
      const boxes = container.querySelectorAll('button > div > div')
      expect(boxes).toHaveLength(1)
      expect(boxes[0]).toHaveClass(`width-0-${icon}--1`, `height-0-${icon}--1`)
    },
  )

  it('should render loading spinner when loading is true', () => {
    const { container } = render(<Button loading />)
    expect(stableAnimations(container)).toMatchSnapshot()
    expect(
      container.querySelector('[role=presentation] foreignObject'),
    ).toBeInTheDocument()
  })

  it('should render loading spinner when loading is true and loadingSpinner is partial', () => {
    const { container } = render(<Button loading loadingSpinner="partial" />)
    expect(stableAnimations(container)).toMatchSnapshot()
    expect(
      container.querySelector('[role=presentation] path[stroke]'),
    ).toBeInTheDocument()
  })

  it('should render loading spinner when icon is provided and loading is true', () => {
    const { container } = render(
      <Button icon={<IconSpinner type="partial" />} loading />,
    )
    expect(stableAnimations(container)).toMatchSnapshot()
    expect(
      container.querySelector('[role=presentation] foreignObject'),
    ).toBeInTheDocument()
  })
})
