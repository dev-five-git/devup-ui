import { ProgressBar } from '@devup-ui/components'

/**
 * **Default**
 * A bar filled to `value` out of `max` (100 by default). `label` tells what is being done and names the `progressbar`; use `aria-label` for one without it.
 */
export default function Default() {
  return <ProgressBar label="Uploading the files" value={60} />
}
