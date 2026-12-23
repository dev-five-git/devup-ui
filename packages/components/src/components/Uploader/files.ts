import type { UploaderFile } from './useFiles'

/** Why a file cannot be uploaded: it is of another type, or too large */
export type Refusal = 'type' | 'size'

export interface FileRules {
  /** As `accept` of a file input: extensions, types and groups of types */
  accept?: string
  /** Bytes */
  maxSize?: number
}

/** Whether `accept` takes a file. Browsers only check it in their dialog, which can be told not to, and not for a file that is dropped */
export function accepts(
  { name, type }: Pick<File, 'name' | 'type'>,
  accept = '',
): boolean {
  const rules = accept
    .toLowerCase()
    .split(',')
    .map((rule) => rule.trim())
    .filter(Boolean)
  if (rules.length === 0) return true

  const fileName = name.toLowerCase()
  const fileType = type.toLowerCase()
  return rules.some((rule) => {
    if (rule === '*/*') return true
    if (rule.startsWith('.')) return fileName.endsWith(rule)
    if (rule.endsWith('/*')) return fileType.startsWith(rule.slice(0, -1))
    return fileType === rule
  })
}

/** Why a file is refused, if it is */
export function refusalOf(
  file: Pick<File, 'name' | 'size' | 'type'>,
  { accept, maxSize = Number.POSITIVE_INFINITY }: FileRules,
): Refusal | undefined {
  if (!accepts(file, accept)) return 'type'
  return file.size > maxSize ? 'size' : undefined
}

const UNITS = ['B', 'KB', 'MB', 'GB']

/** A size as people write it, with a digit after the point where it has one */
export function sizeText(bytes: number): string {
  let size = bytes
  let unit = 0
  while (size >= 1024 && unit < UNITS.length - 1) {
    size /= 1024
    unit++
  }
  return `${Math.round(size * 10) / 10}${UNITS[unit]}`
}

/** Characters before the extension that stay with it */
const TAIL = 2

/** A name in two parts, the first of which can be cut short: the second has the extension */
export function splitName(name: string): [string, string] {
  const dot = name.lastIndexOf('.')
  // A name that starts with its only dot has no extension
  const characters = [...name.slice(0, dot > 0 ? dot : name.length)]
  const extension = dot > 0 ? name.slice(dot) : ''
  return [
    characters.slice(0, -TAIL).join(''),
    characters.slice(-TAIL).join('') + extension,
  ]
}

/** What may be picked, for people: `pdf, hwp · up to 10MB` */
export function rulesText({ accept = '', maxSize }: FileRules): string {
  const types = accept
    .split(',')
    .map((rule) =>
      rule
        .trim()
        .toLowerCase()
        .replace(/^\.|\/\*$|^[^/]+\/(?!\*)/, ''),
    )
    .filter(Boolean)
    .join(', ')
  const most = maxSize === undefined ? '' : sizeText(maxSize)
  if (!types) return most && `Up to ${most}`
  return most ? `${types} · up to ${most}` : types
}

/** The files of a drop, without the folders among them, which cannot be read as files */
export function droppedFiles({
  files,
  items,
}: Pick<DataTransfer, 'files' | 'items'>): File[] {
  const entries = [...items].filter(({ kind }) => kind === 'file')
  return [...files].filter(
    (_, index) => !entries[index]?.webkitGetAsEntry?.()?.isDirectory,
  )
}

/** Whether a file has something to make a picture of */
export const hasPicture = ({ error, file, progress, src }: UploaderFile) =>
  !error && progress === undefined && !!(src || file)

/** What there is to say under the name of a file: why it is not uploaded, how much of it is, or its size */
export function noteOf(
  { error, file, progress, size = file?.size }: UploaderFile,
  uploading: (percent?: number) => string,
): string | undefined {
  if (error) return error
  if (progress === undefined) {
    return size === undefined ? undefined : sizeText(size)
  }
  return uploading(
    progress === 'unknown'
      ? undefined
      : Math.round(Math.min(Math.max(progress, 0), 1) * 100),
  )
}
