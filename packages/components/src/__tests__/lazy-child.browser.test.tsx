import { describe, expect, it } from 'bun:test'
import { render, screen } from 'bun-test-env-dom'
import { lazy, type ReactElement, Suspense } from 'react'

import { Select, SelectTrigger, Tooltip } from '../index'

/** An element as a server component hands it over while its code is still loading */
const loading = (element: ReactElement) =>
  lazy(() =>
    Promise.resolve({ default: element as never }),
  ) as unknown as ReactElement

describe('an element that is still loading', () => {
  it.each<[string, (child: ReactElement) => ReactElement]>([
    ['Tooltip', (child) => <Tooltip content="Copies it">{child}</Tooltip>],
    [
      'SelectTrigger with asChild',
      (child) => (
        <Select>
          <SelectTrigger asChild>{child}</SelectTrigger>
        </Select>
      ),
    ],
  ])('is waited for by %s', async (_, wrap) => {
    render(
      <Suspense fallback="Loading">
        {wrap(loading(<button className="own">Copy</button>))}
      </Suspense>,
    )

    expect(screen.queryByRole('button')).toBeNull()
    expect(await screen.findByRole('button', { name: 'Copy' })).toHaveClass(
      'own',
    )
  })
})
