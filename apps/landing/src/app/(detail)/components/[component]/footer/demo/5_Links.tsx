'use client'

import { Footer } from '@devup-ui/components'

function Logo() {
  return (
    <strong style={{ fontSize: 20, fontWeight: 600, lineHeight: '28px' }}>
      DEVFIVE
    </strong>
  )
}

const stay = (_: string, event: React.MouseEvent) => event.preventDefault()

function Medal({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 58 58" width="40">
      <circle cx="29" cy="29" fill={color} r="28" />
      <path
        d="M29 13l4.7 9.6 10.6 1.5-7.7 7.5 1.8 10.5-9.4-5-9.4 5 1.8-10.5-7.7-7.5 10.6-1.5z"
        fill="#FFF"
      />
    </svg>
  )
}

/**
 * **Links and awards**
 * `links` are in a row over everything, with `linksDivider` between them. Where they do not fit, they fold under `labels.links`. `awards` go from the oldest to the newest, and the last six show under `labels.awards`.
 */
export default function Links() {
  return (
    <Footer
      awards={[
        {
          image: <Medal color="#C79A3B" />,
          label: (
            <>
              Start-up demo day
              <br />
              <strong>5th place</strong>
            </>
          ),
        },
        {
          image: <Medal color="#674DC7" />,
          label: (
            <>
              Favorite brand of the year
              <br />
              <strong>Grand prize</strong>
            </>
          ),
        },
      ]}
      copyright="Copyright © 2021-2026 Devfive. All Rights Reserved."
      labels={{ links: 'Policies' }}
      links={[
        { href: '/privacy', label: 'Privacy' },
        { href: '/terms', label: 'Terms' },
        { href: '/cookies', label: 'Cookies' },
      ]}
      linksDivider="dot"
      logo={<Logo />}
      onNavigate={stay}
    />
  )
}
