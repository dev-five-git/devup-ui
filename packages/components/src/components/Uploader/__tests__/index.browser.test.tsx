import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
  mock,
  spyOn,
} from 'bun:test'
import { act, createEvent, fireEvent, render, screen } from 'bun-test-env-dom'
import { createRef, useState } from 'react'

import { stableAnimations } from '../../../__tests__/stable-animations'
import { Uploader, type UploaderFile, type UploaderProps } from '../index'

const file = (name: string, type = 'application/pdf', size = 1) =>
  new File(['a'.repeat(size)], name, { type })
const sent = (...names: string[]): UploaderFile[] =>
  names.map((name) => ({ id: name, name }))
const pass = (ms: number) => act(() => jest.advanceTimersByTime(ms))

const group = () => screen.getByRole('group')
const picker = () =>
  document.querySelector<HTMLInputElement>('input[type="file"][hidden]')!
const pick = (...files: File[]) =>
  fireEvent.change(picker(), { target: { files } })
const drag = (
  type: 'dragEnter' | 'dragOver' | 'dragLeave' | 'drop',
  { files = [file('a.pdf')], target = group(), types = ['Files'] } = {},
) => {
  const dataTransfer = {
    dropEffect: '',
    files,
    items: files.map(() => ({ kind: 'file' })),
    types,
  }
  const event = createEvent[type](target, { dataTransfer })
  fireEvent(target, event)
  const { dropEffect } = (event as DragEvent).dataTransfer!
  return { dropEffect, taken: event.defaultPrevented }
}
const over = () => document.querySelectorAll('[data-over]').length
const names = () =>
  screen
    .queryAllByRole('listitem')
    .map((item) => item.querySelector('[title]')?.getAttribute('title'))
const button = (name: string) => screen.getByRole('button', { name })
const remove = (name: string) => fireEvent.click(button(`Remove ${name}`))

describe('Uploader', () => {
  beforeEach(() => {
    jest.useFakeTimers()
  })
  afterEach(() => {
    jest.useRealTimers()
    mock.restore()
  })

  const states: UploaderFile[] = [
    { id: '1', name: 'waiting.pdf', progress: 0 },
    { id: '2', name: 'unknown.pdf', progress: 'unknown' },
    { id: '3', name: 'done.pdf' },
    { error: 'Too large', id: '4', name: 'wrong.pdf' },
  ]
  it.each<[string, UploaderProps]>([
    ['nothing yet', { accept: '.pdf', maxSize: 1024 }],
    ['no pictures yet', { type: 'image' }],
    ['files', { files: states, maxFiles: 10, multiple: true }],
    [
      'pictures',
      {
        files: states.map((item) => ({ ...item, src: '/a.png' })),
        type: 'image',
      },
    ],
    ['nothing to do', { disabled: true }],
  ])('renders %s', (_, props) => {
    const { container } = render(<Uploader id="files" {...props} />)
    expect(stableAnimations(container)).toMatchSnapshot()
  })

  it('opens the dialog of the browser from its button', () => {
    render(<Uploader accept=".pdf" maxSize={1024} multiple />)
    const click = spyOn(picker(), 'click').mockImplementation(() => {})
    const open = button('Choose from device')
    fireEvent.click(open)
    expect(click).toHaveBeenCalledTimes(1)
    expect(picker()).toHaveAttribute('accept', '.pdf')
    expect(picker()).toHaveAttribute('multiple')
    expect(open).toHaveAccessibleDescription('Up to 1KB · pdf')
  })

  it.each<[string, UploaderProps, string | null]>([
    ['anything', {}, null],
    ['pictures', { type: 'image' }, 'image/*'],
    ['some pictures', { accept: '.png', type: 'image' }, '.png'],
  ])('takes %s', (_, props, accept) => {
    render(<Uploader {...props} />)
    expect(picker().getAttribute('accept')).toBe(accept)
  })

  it('lists what is picked, and tells which of it can be sent', () => {
    const onAdd = mock<NonNullable<UploaderProps['onAdd']>>()
    const onFilesChange = mock<NonNullable<UploaderProps['onFilesChange']>>()
    render(
      <Uploader
        accept=".pdf"
        maxFiles={10}
        maxSize={5}
        multiple
        onAdd={onAdd}
        onFilesChange={onFilesChange}
      />,
    )
    const good = file('good.pdf')
    pick(good, file('large.pdf', undefined, 6), file('text.txt', 'text/plain'))

    expect(names()).toEqual(['good.pdf', 'large.pdf', 'text.txt'])
    expect(screen.getByRole('alert').textContent).toBe(
      'large.pdf: Larger than 5Btext.txt: Not a type that can be uploaded',
    )
    expect(group()).toHaveTextContent('3/10')
    expect(onAdd.mock.calls[0]?.[0].map((item) => item.file)).toEqual([good])
    const [all] = onFilesChange.mock.calls[0]!
    expect(all.map(({ error }) => !!error)).toEqual([false, true, true])
    expect(new Set(all.map(({ id }) => id)).size).toBe(3)

    pick(file('wrong.txt', 'text/plain'))
    expect(onAdd).toHaveBeenCalledTimes(1)
    expect(names()).toHaveLength(4)
  })

  it('does nothing when the dialog is left', () => {
    const onFilesChange = mock()
    render(<Uploader onFilesChange={onFilesChange} />)
    pick()
    expect(onFilesChange).not.toHaveBeenCalled()
    expect(names()).toEqual([])
  })

  it.each<[string, UploaderProps, string[], string[], string]>([
    [
      'the most files',
      { maxFiles: 2, multiple: true },
      ['a.pdf', 'b.pdf', 'c.pdf'],
      ['a.pdf', 'b.pdf'],
      'No more than 2 files',
    ],
    ['one file', {}, ['a.pdf', 'b.pdf'], ['a.pdf'], 'No more than 1 file'],
  ])('has no room for more than %s', (_, props, dropped, kept, text) => {
    render(<Uploader {...props} />)
    drag('drop', { files: dropped.map((name) => file(name)) })
    expect(names()).toEqual(kept)
    expect(screen.getByRole('alert')).toHaveTextContent(text)
    if (props.multiple) expect(button('Add files')).toBeDisabled()

    expect(drag('dragOver')).toEqual({ dropEffect: 'none', taken: true })
    drag('dragEnter')
    expect(over()).toBe(0)
    drag('drop')
    expect(names()).toEqual(kept)

    remove('a.pdf')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('stays marked while files are over what is in it', () => {
    render(<Uploader />)
    const inner = button('Choose from device')
    drag('dragEnter', { target: inner })
    expect(over()).toBe(1)
    drag('dragLeave', { target: inner })
    expect(over()).toBe(1)
    expect(drag('dragOver')).toEqual({ dropEffect: 'copy', taken: true })
    drag('dragLeave')
    expect(over()).toBe(0)

    drag('dragEnter')
    drag('drop')
    expect(over()).toBe(0)
    expect(names()).toEqual(['a.pdf'])
  })

  it.each(['dragEnter', 'dragOver', 'drop'] as const)(
    'leaves other things that are dragged alone on %s',
    (type) => {
      render(<Uploader />)
      expect(drag(type, { types: ['text/plain'] }).taken).toBe(false)
      expect(over()).toBe(0)
      expect(names()).toEqual([])
    },
  )

  it('takes and gives up nothing while it is disabled', () => {
    render(<Uploader defaultFiles={sent('a.pdf')} disabled multiple />)
    expect(screen.getAllByRole('button')).toEqual([button('Add files')])
    expect(button('Add files')).toBeDisabled()
    drag('dragEnter')
    expect(over()).toBe(0)
    // The browser would open the file
    expect(drag('drop').taken).toBe(true)
    expect(names()).toEqual(['a.pdf'])
  })

  it.each([
    [false, 99],
    [true, 0],
  ])('fades a file out, with reduced motion %p', (reduced, until) => {
    spyOn(window, 'matchMedia').mockImplementation(
      (query) => ({ matches: reduced, media: query }) as MediaQueryList,
    )
    const onRemove = mock()
    const onFilesChange = mock()
    render(
      <Uploader
        defaultFiles={sent('a.pdf', 'b.pdf', 'c.pdf')}
        maxFiles={10}
        multiple
        onFilesChange={onFilesChange}
        onRemove={onRemove}
      />,
    )
    remove('b.pdf')
    expect(onRemove).toHaveBeenCalledWith({ id: 'b.pdf', name: 'b.pdf' })
    expect(onFilesChange).toHaveBeenCalledWith(sent('a.pdf', 'c.pdf'))
    expect(group()).toHaveTextContent('2/10')
    if (until) pass(until)
    expect(names()).toEqual(['a.pdf', 'b.pdf', 'c.pdf'])
    // Pressed twice
    remove('b.pdf')
    expect(onRemove).toHaveBeenCalledTimes(1)
    pass(reduced ? 0 : 1)
    expect(names()).toEqual(['a.pdf', 'c.pdf'])
  })

  it('keeps files that go together in their places', () => {
    render(<Uploader defaultFiles={sent('a', 'b', 'c', 'd')} multiple />)
    remove('c')
    pass(50)
    remove('a')
    expect(names()).toEqual(['a', 'b', 'c', 'd'])
    pass(50)
    expect(names()).toEqual(['a', 'b', 'd'])
    pass(50)
    expect(names()).toEqual(['b', 'd'])
  })

  it('hands focus on as files go', () => {
    render(<Uploader defaultFiles={sent('a', 'b', 'c')} multiple />)
    remove('b')
    expect(button('Remove c')).toHaveFocus()
    remove('c')
    expect(button('Remove a')).toHaveFocus()
    remove('a')
    pass(100)
    expect(button('Choose from device')).toHaveFocus()
  })

  it('moves focus between the button and the only file', () => {
    render(<Uploader />)
    button('Choose from device').focus()
    pick(file('a.pdf'))
    expect(screen.queryByRole('button', { name: /Choose|Add/ })).toBeNull()
    expect(button('Remove a.pdf')).toHaveFocus()
    remove('a.pdf')
    pass(100)
    expect(button('Choose from device')).toHaveFocus()
  })

  it('leaves focus alone when a file is dropped', () => {
    render(<Uploader />)
    drag('drop')
    expect(button('Remove a.pdf')).not.toHaveFocus()
  })

  it('leaves its files to an owner', () => {
    function Owner() {
      const [files, setFiles] = useState(() => sent('kept.pdf', 'a.pdf'))
      return (
        <Uploader
          files={files}
          multiple
          onAdd={([added]) =>
            setFiles((current) =>
              current.map((item) =>
                item.id === added?.id ? { ...item, progress: 0.25 } : item,
              ),
            )
          }
          onFilesChange={(next) =>
            next.some(({ id }) => id === 'kept.pdf') && setFiles(next)
          }
        />
      )
    }
    render(<Owner />)
    remove('kept.pdf')
    pass(100)
    expect(names()).toEqual(['kept.pdf', 'a.pdf'])
    pick(file('b.pdf'))
    expect(names()).toEqual(['kept.pdf', 'a.pdf', 'b.pdf'])
    expect(screen.getByRole('progressbar', { name: 'b.pdf' })).toHaveAttribute(
      'aria-valuenow',
      '25',
    )
  })

  it('is sent, asked for and reset with a form', () => {
    render(
      <form>
        <Uploader accept=".pdf" multiple name="files" required />
      </form>,
    )
    const form = document.querySelector('form')!
    const field = form.querySelector<HTMLInputElement>('[name="files"]')!
    const inForm = () =>
      new FormData(form).getAll('files').map((item) => (item as File).name)
    expect(field.required).toBe(true)
    field.focus()
    expect(button('Choose from device')).toHaveFocus()

    pick(file('wrong.txt', 'text/plain'))
    expect(field.required).toBe(true)
    pick(file('a.pdf'), file('b.pdf'))
    expect(field.required).toBe(false)
    expect(inForm()).toEqual(['a.pdf', 'b.pdf'])

    act(() => form.reset())
    pass(0)
    expect(names()).toEqual([])
    expect(field.files).toHaveLength(0)
  })

  it('shows pictures of files, and lets go of them', () => {
    const create = spyOn(URL, 'createObjectURL').mockReturnValue('blob:a')
    const revoke = spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const picture = file('a.png', 'image/png')
    render(<Uploader multiple type="image" />)
    pick(picture, file('a.pdf'))
    expect(create.mock.calls).toEqual([[picture]])
    const images = () => [...group().querySelectorAll('img')]
    expect(images().map((image) => image.src)).toEqual(['blob:a'])

    // One the browser cannot draw is not wrong
    fireEvent.error(images()[0]!)
    expect(images()).toEqual([])
    expect(revoke).toHaveBeenCalledWith('blob:a')
    expect(screen.getByRole('alert').textContent).toBe(
      'a.pdf: Not a type that can be uploaded',
    )
  })

  it('takes words, class names, colors, native props and a ref', () => {
    const ref = createRef<HTMLDivElement>()
    const colors = {
      background: 'ivory',
      border: 'gray',
      caption: 'tan',
      disabledText: 'silver',
      error: 'red',
      icon: 'plum',
      itemBackground: 'azure',
      primary: 'blue',
      primaryFocus: 'teal',
      text: 'black',
    }
    const props: UploaderProps = {
      'aria-label': '첨부',
      className: 'own',
      classNames: {
        button: 'button',
        count: 'count',
        item: 'item',
        list: 'list',
        message: 'message',
        zone: 'zone',
      },
      colors,
      error: '파일을 첨부해 주세요',
      hint: '최대 10MB',
      labels: {
        add: '파일 추가 첨부하기',
        drop: '이 곳에 놓아 주세요',
        pick: '내 기기에서 가져오기',
        remove: (name) => `${name} 지우기`,
        tooLarge: (size) => `${size}보다 큽니다`,
        tooMany: (max) => `최대 ${max}개까지 첨부할 수 있습니다`,
        wrongType: '첨부할 수 없는 형식입니다',
      },
      maxFiles: 2,
      maxSize: 1024,
      multiple: true,
    }
    const { container } = render(<Uploader ref={ref} {...props} />)
    const count = (name: string) =>
      container.querySelectorAll(`.${name}`).length
    expect(ref.current).toBe(screen.getByRole('group', { name: '첨부' }))
    expect(ref.current).toHaveClass('own')
    expect(ref.current).toHaveTextContent('이 곳에 놓아 주세요최대 10MB')
    expect(button('내 기기에서 가져오기')).toHaveAccessibleDescription(
      '최대 10MB 파일을 첨부해 주세요',
    )
    expect(['zone', 'button', 'list'].map(count)).toEqual([1, 1, 0])

    pick(file('a.pdf', '', 1025), file('b.pdf'), file('c.pdf'))
    expect(button('파일 추가 첨부하기')).toHaveClass('button')
    expect(button('b.pdf 지우기')).toBeInTheDocument()
    expect(
      [...screen.getByRole('alert').children].map((line) => line.textContent),
    ).toEqual([
      'a.pdf: 1KB보다 큽니다',
      '최대 2개까지 첨부할 수 있습니다',
      '파일을 첨부해 주세요',
    ])
    expect(['zone', 'list', 'item', 'message', 'count'].map(count)).toEqual([
      0, 1, 2, 1, 1,
    ])
    const style = ref.current?.getAttribute('style')
    for (const color of Object.values(colors)) {
      expect(style).toContain(`: ${color}`)
    }
  })
})
