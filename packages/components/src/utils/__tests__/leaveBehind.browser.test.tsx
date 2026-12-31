import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from 'bun:test'
import { act, render, screen } from 'bun-test-env-dom'
import { StrictMode } from 'react'

import { BottomSheet } from '../../components/BottomSheet'
import { Confirm } from '../../components/Confirm'

const nothing = () => {}
const pictures = () => [...document.querySelectorAll('body > dialog')]
/** The new page, over which what was open goes */
const Next = () => <p>Next page</p>

describe('a dialog taken away while it is open', () => {
  let played: { element: Element; keyframes: Keyframe[]; options: unknown }[]
  let animations: Partial<Animation>[]
  let height: ReturnType<typeof spyOn>
  const { animate } = HTMLElement.prototype
  const reduce = (matches: boolean) =>
    spyOn(window, 'matchMedia').mockImplementation(
      (query) => ({ matches, media: query }) as MediaQueryList,
    )

  beforeEach(() => {
    played = []
    animations = []
    height = spyOn(HTMLElement.prototype, 'offsetHeight', 'get')
    height.mockReturnValue(300)
    HTMLElement.prototype.animate = function (
      this: HTMLElement,
      keyframes,
      options,
    ) {
      const animation: Partial<Animation> = {}
      played.push({
        element: this,
        keyframes: keyframes as Keyframe[],
        options,
      })
      animations.push(animation)
      return animation as Animation
    }
  })
  afterEach(() => {
    HTMLElement.prototype.animate = animate
    for (const { element } of played) element.remove()
    mock.restore()
  })

  /** Opens it and goes to another page, a while after it was closed if it was */
  const leave = async (element: React.ReactElement<{ open: boolean }>) => {
    const { rerender } = render(element)
    await act(async () => rerender(<Next />))
  }

  it('goes down over the new page, and is gone after that', async () => {
    await leave(
      <BottomSheet aria-label="Sheet" onClose={nothing} open>
        Body
      </BottomSheet>,
    )

    expect(screen.getByText('Next page')).toBeInTheDocument()
    expect(pictures()).toHaveLength(1)
    const [backdrop, sheet] = played
    expect(backdrop?.keyframes.at(-1)).toEqual({ opacity: 0 })
    expect(sheet?.element).toBe(pictures()[0] as Element)
    expect(sheet?.keyframes.at(-1)).toEqual({ transform: 'translateY(100%)' })
    expect(sheet?.options).toMatchObject({ duration: 200, easing: 'ease-in' })

    for (const animation of animations) {
      animation.onfinish?.call(
        animation as Animation,
        new Event('finish') as AnimationPlaybackEvent,
      )
    }
    expect(played.some(({ element }) => element.isConnected)).toBe(false)
  })

  it('cannot be pressed or read on its way', async () => {
    await leave(<Confirm onConfirm={nothing} open title="Sure?" />)

    expect(played).toHaveLength(2)
    for (const { element } of played) {
      expect(element).toHaveAttribute('aria-hidden', 'true')
      expect((element as HTMLElement).inert).toBe(true)
      expect((element as HTMLElement).style.pointerEvents).toBe('none')
    }
    expect(pictures()[0]).not.toHaveAttribute('open')
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('only fades where motion is reduced', async () => {
    reduce(true)
    await leave(<BottomSheet aria-label="Sheet" onClose={nothing} open />)

    for (const { keyframes, options } of played) {
      expect(keyframes.at(-1)).toEqual({ opacity: 0 })
      expect(keyframes[0]).not.toHaveProperty('transform')
      expect(options).toMatchObject({ duration: 100, easing: 'linear' })
    }
    expect(played).toHaveLength(2)
  })

  it('goes on from where it was on its way out', async () => {
    const now = spyOn(performance, 'now').mockReturnValue(1000)
    const sheet = <BottomSheet aria-label="Sheet" onClose={nothing} open />
    const { rerender } = render(sheet)
    rerender(<BottomSheet aria-label="Sheet" onClose={nothing} open={false} />)
    now.mockReturnValue(1080)
    await act(async () => rerender(<Next />))

    expect(animations.map(({ currentTime }) => currentTime)).toEqual([80, 80])
    expect(played[1]?.keyframes[0]).toEqual({
      transform: 'translateY(var(--sheetDrag, 0px))',
    })
  })

  it.each([
    [
      'it is gone already',
      () => {
        const now = spyOn(performance, 'now').mockReturnValue(1000)
        return () => now.mockReturnValue(1199)
      },
    ],
    [
      'it was not laid out',
      () => {
        height.mockReturnValue(0)
        return nothing
      },
    ],
  ])('leaves nothing where %s', async (_, prepare) => {
    const later = prepare()
    const { rerender } = render(
      <BottomSheet aria-label="Sheet" onClose={nothing} open />,
    )
    rerender(<BottomSheet aria-label="Sheet" onClose={nothing} open={false} />)
    later()
    await act(async () => rerender(<Next />))

    expect(played).toHaveLength(0)
  })

  it('leaves nothing as strict mode runs effects twice', async () => {
    await act(async () => {
      render(
        <StrictMode>
          <BottomSheet aria-label="Sheet" onClose={nothing} open />
        </StrictMode>,
      )
    })

    expect(played).toHaveLength(0)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('does not play what is in it again', async () => {
    const { getAnimations } = Element.prototype
    const inCopy: Record<string, Partial<Animation>> = {}
    // What came in is over in the dialog, and what turns still does. Both start over in a copy
    Element.prototype.getAnimations = function (this: Element) {
      const turning = { animationName: 'turn', currentTime: 340 }
      if (this.getAttribute('data-testid') !== 'moving') return []
      if (this.closest('dialog')?.hasAttribute('open'))
        return [turning] as unknown as Animation[]
      inCopy.turn = { ...turning, currentTime: 0, finish: mock() }
      inCopy.appear = {
        animationName: 'appear',
        currentTime: 0,
        finish: mock(),
      } as Partial<Animation>
      return Object.values(inCopy) as Animation[]
    }
    await leave(
      <BottomSheet aria-label="Sheet" onClose={nothing} open>
        <div data-testid="moving" />
      </BottomSheet>,
    )
    Element.prototype.getAnimations = getAnimations

    expect(inCopy.turn?.currentTime).toBe(340)
    expect(inCopy.turn?.finish).not.toHaveBeenCalled()
    expect(inCopy.appear?.finish).toHaveBeenCalledTimes(1)
  })

  it('keeps how far it was scrolled', async () => {
    const { rerender } = render(
      <BottomSheet aria-label="Sheet" onClose={nothing} open>
        <div data-testid="list">Body</div>
      </BottomSheet>,
    )
    screen.getByTestId('list').scrollTop = 120
    await act(async () => rerender(<Next />))

    expect(
      pictures()[0]?.querySelector('[data-testid="list"]')?.scrollTop,
    ).toBe(120)
  })
})
