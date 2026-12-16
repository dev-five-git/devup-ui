import type { createViteReservation, FileEvent } from './reservation'

/** The file events chokidar names, as Vite's hooks name them */
const FILE_EVENTS: ReadonlyMap<string, FileEvent> = new Map([
  ['add', 'create'],
  ['change', 'update'],
  ['unlink', 'delete'],
])

interface Watcher {
  add(paths: string[]): unknown
  on(event: 'all', listener: (event: string, file: string) => void): unknown
  off(event: 'all', listener: (event: string, file: string) => void): unknown
}

export function createServerWatch(
  watcher: Watcher,
  reservation: Pick<
    ReturnType<typeof createViteReservation>,
    'watch' | 'invalidate' | 'reserve'
  >,
  unlink: (file: string) => void,
) {
  const registered = new Set<string>()
  const add = (paths: readonly string[]) => {
    const added = [...new Set(paths)].filter((path) => !registered.has(path))
    if (!added.length) return
    watcher.add(added)
    for (const path of added) registered.add(path)
  }
  let scheduled: ReturnType<typeof setTimeout> | undefined
  const changed = (event: string, file: string) => {
    reservation.invalidate(
      event === 'addDir' || event === 'unlinkDir' ? undefined : file,
      undefined,
      FILE_EVENTS.get(event),
    )
    if (event === 'unlink') unlink(file)
    // Reserve soon rather than at the next transform: a change no module
    // Vite serves again sees (a file added, or one nothing imports yet) may
    // change what the session plans as well. Not at once: Vite handles the
    // same change next, and the page then requests the modules it updates
    // while the reservation runs. A failure reaches the transform that
    // waits for the reservation.
    scheduled ??= setTimeout(() => {
      scheduled = undefined
      reservation.reserve().catch(() => {})
    })
  }
  reservation.watch(add)
  watcher.on('all', changed)
  return {
    add,
    close() {
      watcher.off('all', changed)
      clearTimeout(scheduled)
      scheduled = undefined
      reservation.watch(() => {})
    },
  }
}
