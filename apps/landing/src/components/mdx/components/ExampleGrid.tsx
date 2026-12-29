import { Grid } from '@devup-ui/react'
import { ReactNode } from 'react'

interface ExampleGridProps {
  children: ReactNode
}

export function ExampleGrid({ children }: ExampleGridProps) {
  return (
    <Grid
      gap="16px"
      gridTemplateColumns={['minmax(0, 1fr)', 'repeat(2, minmax(0, 1fr))']}
    >
      {children}
    </Grid>
  )
}
