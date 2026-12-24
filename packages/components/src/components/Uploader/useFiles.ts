import { useEffect, useId, useRef, useState } from 'react'

import { prefersReducedMotion } from '../../utils/prefersReducedMotion'
import { type FileRules, type Refusal, refusalOf } from './files'

export interface UploaderFile {
  /** Tells it from the others */
  id: string
  name: string
  /** What the user picked, for a file that is not on a server yet */
  file?: File
  /** The address of its picture, for one that is */
  src?: string
  /** Where it is downloaded from, for one that is. Its name is a link then */
  href?: string
  /** Bytes, for one that is. That of what the user picked is known */
  size?: number
  /** How much of it is sent, from 0 to 1, or `unknown`; left out once it is done */
  progress?: number | 'unknown'
  /** Why it is not uploaded */
  error?: string
}

interface UseFilesOptions {
  files?: UploaderFile[]
  defaultFiles: UploaderFile[]
  /** The most files there can be */
  max: number
  /** Whether another file takes the place of the only one */
  replaces: boolean
  rules: FileRules
  /** Says why a file is refused */
  explain: (refusal: Refusal) => string
  onFilesChange?: (files: UploaderFile[]) => void
  onAdd?: (files: UploaderFile[]) => void
  onRemove?: (file: UploaderFile) => void
}

/** A file on its way out, and where it was */
interface Gone {
  file: UploaderFile
  index: number
}

/** Milliseconds a removed file takes to go */
const LEAVE = 100

/** The files of an uploader, those on their way out among them */
export function useFiles({
  files: filesProp,
  defaultFiles,
  max,
  replaces,
  rules,
  explain,
  onFilesChange,
  onAdd,
  onRemove,
}: UseFilesOptions) {
  const baseId = useId()
  const countRef = useRef(0)
  const timersRef = useRef(new Set<ReturnType<typeof setTimeout>>())
  const [innerFiles, setInnerFiles] = useState(defaultFiles)
  const [gone, setGone] = useState<Gone[]>([])
  const [crowded, setCrowded] = useState(false)
  const [refused, setRefused] = useState<UploaderFile>()
  const files = filesProp ?? innerFiles

  useEffect(() => {
    const timers = timersRef.current
    return () => {
      for (const timer of timers) clearTimeout(timer)
      timers.clear()
    }
  }, [])

  const shown = files.map((file) => ({ file, leaving: false }))
  for (const { file, index } of [...gone].sort((a, b) => a.index - b.index)) {
    // Its owner may have kept it
    if (files.every(({ id }) => id !== file.id)) {
      shown.splice(index, 0, { file, leaving: true })
    }
  }

  const change = (next: UploaderFile[]) => {
    setInnerFiles(next)
    onFilesChange?.(next)
  }

  return {
    files,
    shown,
    /** Whether there were more files than room for them */
    crowded,
    /** One that could not take the place of the file there is */
    refused,
    full: !replaces && files.length >= max,
    add: (picked: File[]) => {
      if (picked.length === 0) return
      const added = picked
        .slice(0, replaces ? 1 : Math.max(max - files.length, 0))
        .map((file): UploaderFile => {
          const refusal = refusalOf(file, rules)
          countRef.current += 1
          return {
            id: `${baseId}${countRef.current}`,
            name: file.name,
            file,
            ...(refusal && { error: explain(refusal) }),
          }
        })
      setCrowded(added.length < picked.length)
      const [first] = added
      if (!first) return
      const old = replaces ? files[0] : undefined
      // What is there stays where the other one cannot be uploaded
      const stays = !!old && !old.error && !!first.error
      setRefused(stays ? first : undefined)
      if (stays) return
      if (old) onRemove?.(old)
      change(replaces ? added : [...files, ...added])
      const sound = added.filter(({ error }) => !error)
      if (sound.length > 0) onAdd?.(sound)
    },
    remove: (file: UploaderFile) => {
      const index = shown.findIndex((item) => item.file.id === file.id)
      setGone((current) => [...current, { file, index }])
      const timer = setTimeout(
        () => {
          timersRef.current.delete(timer)
          setGone((current) => current.filter((item) => item.file !== file))
        },
        prefersReducedMotion() ? 0 : LEAVE,
      )
      timersRef.current.add(timer)
      setCrowded(false)
      setRefused(undefined)
      onRemove?.(file)
      change(files.filter(({ id }) => id !== file.id))
    },
    reset: () => {
      setInnerFiles(defaultFiles)
      setCrowded(false)
      setRefused(undefined)
    },
  }
}
