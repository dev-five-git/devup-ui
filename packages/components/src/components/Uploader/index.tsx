'use client'

import { Box, css } from '@devup-ui/react'
import { clsx } from 'clsx'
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
import { useBrowserLayoutEffect } from '../../utils/useBrowserLayoutEffect'
import { Button } from '../Button'
import { droppedFiles, rulesText, sizeText } from './files'
import { Icon } from './Icon'
import { UploaderItem } from './UploaderItem'
import { type UploaderFile, useFiles } from './useFiles'

export type { UploaderFile } from './useFiles'

export interface UploaderLabels {
  /** Over the button, where files can be dropped */
  drop?: string
  /** The button while there are no files */
  pick?: string
  /** The button while there are some */
  add?: string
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
    /** The line around the box, and what is behind the ring and a picture that is missing */
    border?: string
    /** Icons, and the line around a file */
    icon?: string
    /** Where files are dropped and listed */
    background?: string
    /** Behind the name of a file */
    itemBackground?: string
    disabledText?: string
  }
}

const NO_FILES: UploaderFile[] = []
const LABELS = {
  pick: 'Choose from device',
  remove: (name: string) => `Remove ${name}`,
  tooLarge: (maxSize: string) => `Larger than ${maxSize}`,
  tooMany: (maxFiles: number) =>
    `No more than ${maxFiles} ${maxFiles === 1 ? 'file' : 'files'}`,
  wrongType: 'Not a type that can be uploaded',
}

/** Whether what is dragged is files, and not a piece of the page */
const holdsFiles = ({ dataTransfer }: DragEvent) =>
  dataTransfer.types.includes('Files')

/** Files or pictures the user picks or drops, and how far each of them is sent */
export const Uploader = forwardRef<HTMLDivElement, UploaderProps>(
  function Uploader(
    {
      type = 'file',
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
    const image = type === 'image'
    const accepted = accept ?? (image ? 'image/*' : undefined)
    const max = multiple ? maxFiles : 1
    const words = {
      ...LABELS,
      add: image ? 'Add images' : 'Add files',
      drop: image ? 'Drag and drop images here' : 'Drag and drop files here',
      ...labels,
    }

    const { files, shown, crowded, full, add, remove, reset } = useFiles({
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
      rules: { accept: accepted, maxSize },
    })
    // Those the page came with do not fade in
    const [firstIds] = useState(() => new Set(files.map((file) => file.id)))
    const empty = shown.length === 0
    const [dragged, setDragged] = useState(false)
    const over = dragged && !disabled && !full

    // The button goes as the only file comes, and comes back as it goes
    const focusNextRef = useRef<'button' | 'file'>(undefined)
    useBrowserLayoutEffect(() => {
      if (focusNextRef.current !== (empty ? 'button' : 'file')) return
      const next = empty
        ? buttonRef.current
        : listRef.current?.querySelector('button')
      next?.focus()
      focusNextRef.current = undefined
    }, [empty])

    const removeAt = (file: UploaderFile, item: Element | null | undefined) => {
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

    const messages = [
      ...files
        .filter((file) => file.error)
        .map((file) => ({
          key: file.id,
          text: `${file.name}: ${file.error}`,
        })),
      ...(crowded ? [{ key: 'crowded', text: words.tooMany(max) }] : []),
      ...(error ? [{ key: 'error', text: error }] : []),
    ]
    const counts = multiple && Number.isFinite(max) && !empty
    const hintId = `${id}-hint`
    const messageId = `${id}-message`

    return (
      <Box
        aria-describedby={describedBy}
        role="group"
        {...props}
        ref={ref}
        containerType="inline-size"
        onDragEnter={(event) => {
          if (!holdsFiles(event)) return
          event.preventDefault()
          setDragged(true)
        }}
        onDragLeave={(event) => {
          // What is in it takes no part while files are over it
          if (event.target === event.currentTarget) setDragged(false)
        }}
        onDragOver={(event) => {
          if (!holdsFiles(event)) return
          // Without it the browser opens the file in place of the page
          event.preventDefault()
          event.dataTransfer.dropEffect = disabled || full ? 'none' : 'copy'
        }}
        onDrop={(event) => {
          if (!holdsFiles(event)) return
          event.preventDefault()
          setDragged(false)
          if (!disabled && !full) add(droppedFiles(event.dataTransfer))
        }}
        pos="relative"
        styleOrder={1}
        styleVars={{
          primary: colors?.primary,
          primaryText: colors?.primaryText ?? colors?.primary,
          primaryFocus: colors?.primaryFocus,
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
            onFocus={() => buttonRef.current?.focus()}
            required={required && files.every((file) => file.error)}
            tabIndex={-1}
            type="file"
          />
        )}
        <Box
          _media={{
            '(hover: hover) and (pointer: fine)': {
              _container: { '(min-width: 480px)': { gap: '10px' } },
            },
          }}
          display="flex"
          flexDirection="column"
          gap="6px"
          pointerEvents={dragged ? 'none' : 'auto'}
          pos="relative"
          styleOrder={1}
        >
          {(empty || multiple) && (
            <Box
              _media={{
                '(hover: hover) and (pointer: fine)': {
                  _container: {
                    '(min-width: 480px)': empty && {
                      alignItems: 'center',
                      bg: 'var(--uploaderBackground, light-dark(#F5F5F5, #202020))',
                      border: '2px dashed',
                      borderColor: over
                        ? 'var(--primary, light-dark(#634AF8, #7B6CFE))'
                        : 'var(--uploaderBorder, var(--border, light-dark(#E6E6E9, #43434C)))',
                      gap: '20px',
                      justifyContent: 'center',
                      minH: image ? '200px' : '192px',
                      px: '18px',
                      py: '28px',
                    },
                  },
                },
              }}
              alignItems="flex-start"
              borderRadius="8px"
              boxSizing="border-box"
              className={empty ? classNames?.zone : undefined}
              data-over={(empty && over) || undefined}
              display="flex"
              flexDirection="column"
              gap="6px"
              styleOrder={1}
            >
              {empty && (
                <Box
                  _media={{
                    '(hover: hover) and (pointer: fine)': {
                      _container: {
                        '(min-width: 480px)': {
                          alignItems: 'center',
                          fontSize: '14px',
                          order: 0,
                          textAlign: 'center',
                        },
                      },
                    },
                  }}
                  color={
                    disabled
                      ? 'var(--inputDisabledText, light-dark(#93939B, #595963))'
                      : 'var(--caption, light-dark(#595963, #D4D4D9))'
                  }
                  display="flex"
                  flexDirection="column"
                  fontSize="13px"
                  letterSpacing="-0.02em"
                  lineHeight="1.2"
                  maxW="100%"
                  order={1}
                  overflowWrap="anywhere"
                  styleOrder={1}
                >
                  <Box
                    _media={{
                      '(hover: hover) and (pointer: fine)': {
                        _container: {
                          '(min-width: 480px)': { display: 'flex' },
                        },
                      },
                    }}
                    alignItems="center"
                    display="none"
                    flexDirection="column"
                    gap="10px"
                    styleOrder={1}
                  >
                    <Box
                      as="span"
                      color={
                        disabled
                          ? 'inherit'
                          : 'var(--inputIcon, light-dark(#75757F, #93939B))'
                      }
                      display="flex"
                      styleOrder={1}
                    >
                      <Icon of={image ? 'imageAdd' : 'import'} />
                    </Box>
                    {words.drop}
                  </Box>
                  {hint && <span id={hintId}>{hint}</span>}
                </Box>
              )}
              <Button
                ref={buttonRef}
                aria-describedby={joinIds(
                  empty && !!hint && hintId,
                  messages.length > 0 && messageId,
                )}
                className={clsx(
                  css({ h: '44px', maxW: '100%', styleOrder: 2 }),
                  empty &&
                    over &&
                    css({
                      bg: 'var(--uploaderBorder, var(--border, light-dark(#E6E6E9, #43434C)))',
                      color: 'var(--inputIcon, light-dark(#75757F, #93939B))',
                      styleOrder: 3,
                    }),
                  classNames?.button,
                )}
                disabled={disabled || (!empty && full)}
                icon={<Icon of={empty ? 'folder' : 'folderAdd'} />}
                id={id}
                onClick={() => pickerRef.current?.click()}
                variant="primary"
              >
                {empty ? words.pick : words.add}
              </Button>
            </Box>
          )}
          {!empty && (
            <Box
              ref={listRef}
              _media={{
                '(hover: hover) and (pointer: fine)': {
                  _container: {
                    '(min-width: 480px)': {
                      flexDirection: 'row',
                      flexWrap: 'wrap',
                      gap: image ? '20px 16px' : '10px',
                    },
                  },
                },
              }}
              as="ul"
              bg="var(--uploaderBackground, light-dark(#F5F5F5, #202020))"
              borderRadius="8px"
              className={classNames?.list}
              data-over={over || undefined}
              display="flex"
              flexDirection={image ? 'row' : 'column'}
              gap="10px"
              listStyle="none"
              m="0"
              outline={
                over
                  ? '2px dashed var(--primary, light-dark(#634AF8, #7B6CFE))'
                  : 'none'
              }
              outlineOffset="-2px"
              overflowX={image ? 'auto' : 'visible'}
              p="10px"
              styleOrder={1}
            >
              {shown.map(({ file, leaving }) => (
                <UploaderItem
                  key={file.id}
                  className={classNames?.item}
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
                />
              ))}
            </Box>
          )}
          {(messages.length > 0 || counts) && (
            <Box
              _media={{
                '(hover: hover) and (pointer: fine)': {
                  _container: { '(min-width: 480px)': { fontSize: '14px' } },
                },
              }}
              display="flex"
              fontSize="13px"
              gap="10px"
              justifyContent="space-between"
              letterSpacing="-0.02em"
              lineHeight="1.2"
              styleOrder={1}
            >
              {messages.length > 0 && (
                <Box
                  className={classNames?.message}
                  color="var(--error, light-dark(#DB0F50, #FA6F84))"
                  display="flex"
                  flexDirection="column"
                  gap="4px"
                  id={messageId}
                  minW="0"
                  overflowWrap="anywhere"
                  role="alert"
                  styleOrder={1}
                >
                  {messages.map(({ key, text }) => (
                    <span key={key}>{text}</span>
                  ))}
                </Box>
              )}
              {counts && (
                <Box
                  as="span"
                  className={classNames?.count}
                  color="var(--caption, light-dark(#595963, #D4D4D9))"
                  flexShrink="0"
                  ml="auto"
                  styleOrder={1}
                >
                  {files.length}/{max}
                </Box>
              )}
            </Box>
          )}
        </Box>
      </Box>
    )
  },
)
