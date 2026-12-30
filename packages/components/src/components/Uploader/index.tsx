'use client'

import { Box, css } from '@devup-ui/react'
import {
  type ComponentProps,
  type DragEvent,
  forwardRef,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'

import { joinIds } from '../../utils/dom'
import { FieldError } from '../../utils/FieldError'
import { prefersReducedMotion } from '../../utils/prefersReducedMotion'
import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'
import { droppedFiles, refusesAll, rulesText, sizeText } from './files'
import { UploaderItem } from './UploaderItem'
import { UploaderSingle } from './UploaderSingle'
import { UploaderZone } from './UploaderZone'
import { type UploaderFile, useFiles } from './useFiles'

export type { UploaderFile } from './useFiles'

export interface UploaderLabels {
  /** Over the button, where files can be dropped */
  drop?: string
  /** In place of it where there is no mouse, or little room */
  upload?: string
  /** In place of it while files are over it */
  dropHere?: string
  /** In place of the only file while another one is over it */
  dropToReplace?: string
  /** In place of it where there are as many files as there can be */
  full?: (maxFiles: number) => string
  /** Under that, what to do then */
  fullHint?: string
  /** The button that opens the dialog of the browser */
  pick?: string
  /** @deprecated Has no effect: the button is the same with files */
  add?: string
  /** Over the files there are, and how many there can be */
  count?: (count: number, maxFiles?: number) => string
  /** Tells how much of a file is sent, or that it is where there is no telling how much */
  uploading?: (percent?: number) => string
  /** The buttons of the only file */
  replace?: string
  delete?: string
  cancel?: string
  /** Names the link of a file that has an `href` */
  download?: (name: string) => string
  /** Names the button that removes a file */
  remove?: (name: string) => string
  /** Why a file of another type is refused */
  wrongType?: string
  /** Why a file is refused that is larger than this */
  tooLarge?: (maxSize: string) => string
  /** Tells that there were more files than this */
  tooMany?: (maxFiles: number) => string
}

export interface UploaderProps extends Omit<
  ComponentProps<'div'>,
  | 'children'
  | 'defaultValue'
  | 'onChange'
  | 'onDragEnter'
  | 'onDragLeave'
  | 'onDragOver'
  | 'onDrop'
> {
  /** `image` shows a picture of each file */
  type?: 'file' | 'image'
  /** 200px tall, or 72px with `sm`, which it is where there is no mouse or less than 480px of room as well */
  size?: 'sm' | 'md'
  /** The files there are, for a controlled uploader, which is what shows how far they are sent */
  files?: UploaderFile[]
  /** The files there are at first, for an uncontrolled uploader */
  defaultFiles?: UploaderFile[]
  /** Called with all files, those refused among them, as the user adds or removes some */
  onFilesChange?: (files: UploaderFile[]) => void
  /** Called with the files the user adds, without those refused, to send them */
  onAdd?: (files: UploaderFile[]) => void
  /** Called with the file the user removes, to stop sending it */
  onRemove?: (file: UploaderFile) => void
  /** As `accept` of a file input: `.pdf,.hwp` or `image/*`, which is what `image` takes when left out */
  accept?: string
  /** The most bytes a file can have */
  maxSize?: number
  /** Whether there can be more than one file. Another one takes the place of the only one without it */
  multiple?: boolean
  /** The most files there can be, with `multiple` */
  maxFiles?: number
  /** Tells what can be picked; made of `accept` and `maxSize` when left out */
  hint?: ReactNode
  /** What is wrong with the files as a whole */
  error?: ReactNode
  disabled?: boolean
  /** Whether a form around it asks for a file before it is sent */
  required?: boolean
  /** Sends the files with a form */
  name?: string
  form?: string
  labels?: UploaderLabels
  classNames?: {
    zone?: string
    button?: string
    list?: string
    item?: string
    message?: string
    count?: string
  }
  colors?: {
    primary?: string
    /** `primary` where it is text or an icon, which is lighter in the dark theme. `primary` without it */
    primaryText?: string
    primaryFocus?: string
    error?: string
    text?: string
    caption?: string
    /** The line around where files are dropped */
    border?: string
    icon?: string
    /** Where files are dropped, and behind a picture that is missing */
    background?: string
    /** Behind a file */
    itemBackground?: string
    disabledText?: string
  }
}

const NO_FILES: UploaderFile[] = []
const LABELS = {
  cancel: 'Cancel',
  delete: 'Remove',
  download: (name: string) => `Download ${name}`,
  dropHere: 'Drop here',
  dropToReplace: 'Drop to replace it',
  fullHint: 'Remove one from the list to add another',
  remove: (name: string) => `Remove ${name}`,
  replace: 'Replace',
  tooLarge: (maxSize: string) => `Larger than ${maxSize}`,
  tooMany: (maxFiles: number) =>
    `No more than ${maxFiles} ${maxFiles === 1 ? 'file' : 'files'}`,
  uploading: (percent?: number) =>
    percent === undefined ? 'Uploading' : `${percent}% uploaded`,
  wrongType: 'Not a type that can be uploaded',
}

/** As short as there is room for under a picture */
const percentOf = (percent?: number) =>
  percent === undefined ? LABELS.uploading() : `${percent}%`

/** Whether what is dragged is files, and not a piece of the page */
const holdsFiles = ({ dataTransfer }: DragEvent) =>
  dataTransfer.types.includes('Files')

/** Files or pictures the user picks or drops, and how far each of them is sent */
export const Uploader = forwardRef<HTMLDivElement, UploaderProps>(
  function Uploader(
    {
      type = 'file',
      size = 'md',
      files: filesProp,
      defaultFiles = NO_FILES,
      onFilesChange,
      onAdd,
      onRemove,
      accept,
      maxSize,
      multiple = false,
      maxFiles = Number.POSITIVE_INFINITY,
      hint = rulesText({ accept, maxSize }),
      error,
      disabled = false,
      required = false,
      name,
      form,
      id: idProp,
      labels,
      classNames,
      colors,
      'aria-describedby': describedBy,
      ...props
    },
    ref,
  ) {
    const generatedId = useId()
    const id = idProp ?? generatedId
    const pickerRef = useRef<HTMLInputElement>(null)
    const fieldRef = useRef<HTMLInputElement>(null)
    const buttonRef = useRef<HTMLButtonElement>(null)
    const listRef = useRef<HTMLUListElement>(null)
    const cardRef = useRef<HTMLDivElement>(null)
    const image = type === 'image'
    const tall = size === 'md'
    const accepted = accept ?? (image ? 'image/*' : undefined)
    const max = multiple ? maxFiles : 1
    const what = image
      ? multiple
        ? 'images'
        : 'an image'
      : multiple
        ? 'files'
        : 'a file'
    const words = {
      ...LABELS,
      count: (count: number, most?: number) =>
        `${image ? 'Images' : 'Files'} ${count}${most === undefined ? '' : ` / ${most}`}`,
      drop: `Drop ${what} here`,
      full: (most: number) =>
        `All ${most} ${image ? 'images' : 'files'} are there`,
      pick: `Choose ${what}`,
      upload: `Upload ${what}`,
      ...labels,
    }

    const { files, shown, crowded, refused, full, add, remove, reset } =
      useFiles({
        defaultFiles,
        explain: (refusal) =>
          refusal === 'type'
            ? words.wrongType
            : words.tooLarge(sizeText(maxSize ?? 0)),
        files: filesProp,
        max,
        onAdd,
        onFilesChange,
        onRemove,
        replaces: !multiple,
        rules: { accept: accepted, maxSize },
      })
    // Those the page came with do not fade in
    const [firstIds] = useState(() => new Set(files.map((file) => file.id)))
    const empty = shown.length === 0
    const [dragged, setDragged] = useState<'files' | 'refused'>()
    const over = disabled || full ? undefined : dragged
    /** Tells what is over it, and the browser whether it can be dropped, which the cursor shows */
    const meet = (event: DragEvent) => {
      // Without it the browser opens the file in place of the page
      event.preventDefault()
      const { dataTransfer } = event
      const met = refusesAll(dataTransfer.items, accepted) ? 'refused' : 'files'
      dataTransfer.dropEffect =
        disabled || full || met === 'refused' ? 'none' : 'copy'
      return met
    }

    // The button goes as the only file comes, and comes back as it goes
    const focusNextRef = useRef<'button' | 'file'>(undefined)
    useBrowserLayoutEffect(() => {
      const next =
        focusNextRef.current === 'button'
          ? buttonRef.current
          : focusNextRef.current === 'file'
            ? cardRef.current?.querySelector('button')
            : undefined
      if (!next || next.disabled) return
      next.focus()
      focusNextRef.current = undefined
    })

    const removeAt = (file: UploaderFile, item: Element | null) => {
      const items = [...(listRef.current?.children ?? [])]
      const index = items.findIndex((element) => element === item)
      const next = [
        ...items.slice(index + 1),
        ...items.slice(0, index).reverse(),
      ].find((element) => !element.hasAttribute('data-leaving'))
      if (next) next.querySelector('button')?.focus()
      else focusNextRef.current = 'button'
      remove(file)
    }

    // Pictures that come in are at the end of a row, which may be longer than there is room for
    const countRef = useRef(files.length)
    useEffect(() => {
      const more = files.length > countRef.current
      countRef.current = files.length
      const list = listRef.current
      if (!more || !image || !list) return
      list.scrollTo?.({
        behavior: prefersReducedMotion() ? 'instant' : 'smooth',
        left: list.scrollWidth,
      })
    }, [files.length, image])

    // Holds the files for a form, which cannot see them otherwise
    const syncRef = useRef<() => void>(undefined)
    syncRef.current = () => {
      if (!fieldRef.current) return
      const transfer = new DataTransfer()
      for (const { error: refused, file } of files) {
        if (file && !refused) transfer.items.add(file)
      }
      fieldRef.current.files = transfer.files
    }
    useEffect(() => syncRef.current?.(), [files, name])
    const resetRef = useRef(reset)
    resetRef.current = reset
    useEffect(() => {
      const owner = fieldRef.current?.form
      let timer: ReturnType<typeof setTimeout> | undefined
      const onReset = () => {
        resetRef.current()
        // The form empties its fields once its listeners have run
        timer = setTimeout(() => syncRef.current?.())
      }
      owner?.addEventListener('reset', onReset)
      return () => {
        clearTimeout(timer)
        owner?.removeEventListener('reset', onReset)
      }
    }, [form, name, required])

    // What is wrong with one of the files is told where it is
    const messages = [
      ...(refused
        ? [{ key: 'refused', text: `${refused.name}: ${refused.error}` }]
        : []),
      ...(crowded ? [{ key: 'crowded', text: words.tooMany(max) }] : []),
      ...(error ? [{ key: 'error', text: error }] : []),
    ]
    const hintId = `${id}-hint`
    const messageId = `${id}-message`
    const open = () => pickerRef.current?.click()
    const [only] = multiple ? [] : shown
    const told = joinIds(
      !only && !!(hint || full) && hintId,
      messages.length > 0 && messageId,
    )

    return (
      <Box
        aria-describedby={describedBy}
        role="group"
        {...props}
        ref={ref}
        containerType="inline-size"
        onDragEnter={(event) => {
          if (holdsFiles(event)) setDragged(meet(event))
        }}
        onDragLeave={(event) => {
          // What is in it takes no part while files are over it, once that is drawn. They can be gone by then
          const { currentTarget, relatedTarget, target } = event
          const isGone =
            target === currentTarget ||
            (relatedTarget && !currentTarget.contains(relatedTarget as Node))
          if (isGone) setDragged(undefined)
        }}
        onDragOver={(event) => {
          if (holdsFiles(event)) meet(event)
        }}
        onDrop={(event) => {
          if (!holdsFiles(event)) return
          event.preventDefault()
          setDragged(undefined)
          // Those that were let over it are taken, and told what is wrong with each of them. Safari does
          // not tell of their types before
          if (!disabled && !full && dragged !== 'refused') {
            add(droppedFiles(event.dataTransfer))
          }
        }}
        pos="relative"
        styleOrder={1}
        styleVars={{
          primary: colors?.primary,
          onPrimary: colors?.primary && 'initial',
          primaryLine: colors?.primary && 'initial',
          primaryText: colors?.primaryText ?? colors?.primary,
          // Those of the theme belong to its own `primary`
          primaryActive: colors?.primary && 'initial',
          primaryBg: colors?.primary && 'initial',
          primaryFocus: colors?.primaryFocus ?? (colors?.primary && 'initial'),
          primaryHover: colors?.primary && 'initial',
          error: colors?.error,
          text: colors?.text,
          caption: colors?.caption,
          uploaderBorder: colors?.border,
          inputIcon: colors?.icon,
          uploaderBackground: colors?.background,
          containerBackground: colors?.itemBackground,
          inputDisabledText: colors?.disabledText,
        }}
        w="100%"
      >
        <input
          ref={pickerRef}
          accept={accepted}
          hidden
          multiple={multiple}
          onChange={(event) => {
            const picked = [...(event.target.files ?? [])]
            // The same file can be picked again
            event.target.value = ''
            if (!multiple && picked.length > 0) focusNextRef.current = 'file'
            add(picked)
          }}
          type="file"
        />
        {(name || required) && (
          <input
            ref={fieldRef}
            aria-hidden
            className={css({
              border: 'none',
              boxSize: '100%',
              inset: '0',
              opacity: 0,
              p: '0',
              pointerEvents: 'none',
              pos: 'absolute',
              styleOrder: 1,
            })}
            disabled={disabled}
            form={form}
            multiple
            name={name}
            onFocus={() =>
              (
                buttonRef.current ?? cardRef.current?.querySelector('button')
              )?.focus()
            }
            required={required && files.every((file) => file.error)}
            tabIndex={-1}
            type="file"
          />
        )}
        <Box
          display="flex"
          flexDirection="column"
          gap="16px"
          pointerEvents={dragged ? 'none' : 'auto'}
          pos="relative"
          styleOrder={1}
        >
          <div>
            {only ? (
              // What is over the file has the same place
              <Box
                display="grid"
                gridTemplateColumns="minmax(0, 1fr)"
                styleOrder={1}
              >
                <UploaderSingle
                  key={only.file.id}
                  cardRef={cardRef}
                  className={classNames?.item}
                  covered={!!over}
                  describedBy={told}
                  disabled={disabled}
                  file={only.file}
                  id={id}
                  image={image}
                  isNew={!firstIds.has(only.file.id)}
                  labels={{
                    cancel: words.cancel,
                    download: words.download(only.file.name),
                    remove: words.delete,
                    removeName: words.remove(only.file.name),
                    replace: words.replace,
                    uploading: words.uploading,
                  }}
                  leaving={only.leaving}
                  onRemove={() => {
                    if (only.leaving) return
                    focusNextRef.current = 'button'
                    remove(only.file)
                  }}
                  onReplace={open}
                  tall={tall}
                />
                {over && (
                  <UploaderZone
                    className={classNames?.zone}
                    hint={hint}
                    image={image}
                    over={over}
                    tall={tall}
                    title={{
                      over: words.dropToReplace,
                      refused: words.wrongType,
                    }}
                  />
                )}
              </Box>
            ) : (
              <UploaderZone
                buttonClassName={classNames?.button}
                buttonRef={buttonRef}
                className={classNames?.zone}
                describedBy={told}
                disabled={disabled}
                full={full}
                hint={full ? words.fullHint : hint}
                hintId={hintId}
                id={id}
                image={image}
                onPick={open}
                over={over}
                pick={words.pick}
                tall={tall}
                title={{
                  drop: words.drop,
                  full: words.full(max),
                  over: words.dropHere,
                  refused: words.wrongType,
                  upload: words.upload,
                }}
              />
            )}
            {messages.length > 0 && (
              <Box
                className={classNames?.message}
                display="flex"
                flexDirection="column"
                id={messageId}
                styleOrder={1}
              >
                {messages.map(({ key, text }) => (
                  <FieldError key={key} id={`${messageId}-${key}`}>
                    {text}
                  </FieldError>
                ))}
              </Box>
            )}
          </div>
          {multiple && !empty && (
            <Box display="flex" flexDirection="column" gap="8px" styleOrder={1}>
              <Box
                className={classNames?.count}
                color={
                  disabled
                    ? 'var(--inputDisabledText, light-dark(#93939B, #595963))'
                    : 'var(--text, light-dark(#1B1B21, #FAFAFB))'
                }
                fontSize="14px"
                fontWeight="600"
                id={`${id}-count`}
                letterSpacing="-0.02em"
                lineHeight="20px"
                selectors={{ '&:lang(ja)': { letterSpacing: '0' } }}
                styleOrder={1}
              >
                {words.count(
                  files.length,
                  Number.isFinite(max) ? max : undefined,
                )}
              </Box>
              <Box
                ref={listRef}
                // A finger does not need the scrollbar
                _media={{
                  'not all and (hover: hover) and (pointer: fine)': image && {
                    pb: '0',
                    scrollbarWidth: 'none',
                  },
                }}
                // Where a scrollbar has no parts to draw
                _supports={{
                  'not selector(::-webkit-scrollbar)': {
                    scrollbarColor:
                      'var(--borderBold, light-dark(#93939B, #75757F)) var(--border, light-dark(#E6E6E9, #43434C))',
                    scrollbarWidth: 'thin',
                  },
                }}
                aria-labelledby={`${id}-count`}
                as="ul"
                className={classNames?.list}
                display="flex"
                flexDirection={image ? 'row' : 'column'}
                gap="8px"
                listStyle="none"
                m="0"
                overflowX={image ? 'auto' : 'visible'}
                overscrollBehaviorX="contain"
                // Room for the scrollbar
                p={image ? '0 0 8px' : '0'}
                selectors={{
                  '&::-webkit-scrollbar': { h: '4px' },
                  '&::-webkit-scrollbar-thumb': {
                    bg: 'var(--borderBold, light-dark(#93939B, #75757F))',
                    borderRadius: '2px',
                  },
                  '&::-webkit-scrollbar-track': {
                    bg: 'var(--border, light-dark(#E6E6E9, #43434C))',
                    borderRadius: '2px',
                  },
                }}
                styleOrder={1}
              >
                {shown.map(({ file, leaving }) => (
                  <UploaderItem
                    key={file.id}
                    className={classNames?.item}
                    downloadLabel={words.download(file.name)}
                    file={file}
                    isNew={!firstIds.has(file.id)}
                    leaving={leaving}
                    onRemove={
                      disabled
                        ? undefined
                        : (item) => !leaving && removeAt(file, item)
                    }
                    removeLabel={words.remove(file.name)}
                    type={type}
                    uploading={
                      image && !labels?.uploading ? percentOf : words.uploading
                    }
                  />
                ))}
              </Box>
            </Box>
          )}
        </Box>
      </Box>
    )
  },
)
