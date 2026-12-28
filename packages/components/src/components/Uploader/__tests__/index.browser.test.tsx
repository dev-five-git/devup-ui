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
  {
    files = [file('a.pdf')],
    relatedTarget = null as Element | null,
    target = group(),
    // Whether the browser tells of the files before they are dropped
    tells = true,
    types = ['Files'],
  } = {},
) => {
  const dataTransfer = {
    dropEffect: '',
    files,
    items: tells ? files.map(({ type }) => ({ kind: 'file', type })) : [],
    types,
  }
  const event = createEvent[type](target, { dataTransfer })
  Object.defineProperty(event, 'relatedTarget', { value: relatedTarget })
  fireEvent(target, event)
  const { dropEffect } = (event as DragEvent).dataTransfer!
  return { dropEffect, taken: event.defaultPrevented }
}
const over = () => document.querySelectorAll('[data-over]').length
const refused = () => document.querySelectorAll('[data-over=refused]').length
const names = () =>
  [...document.querySelectorAll('[title]')].map((name) =>
    name.getAttribute('title'),
  )
const alerts = () =>
  screen.queryAllByRole('alert').map(({ textContent }) => textContent)
const button = (name: string) => screen.getByRole('button', { name })
const remove = (name: string) => fireEvent.click(button(`Remove ${name}`))

describe('Uploader', () => {
  let scrollTo = mock()
  beforeEach(() => {
    jest.useFakeTimers()
    // A smooth one takes time of its own, which a clock that stands still never has
    scrollTo = mock()
    spyOn(Element.prototype, 'scrollTo').mockImplementation(scrollTo)
  })
  afterEach(() => {
    jest.useRealTimers()
    mock.restore()
  })

  const states: UploaderFile[] = [
    { id: '1', name: 'waiting.pdf', progress: 0 },
    { id: '2', name: 'unknown.pdf', progress: 'unknown' },
    { id: '3', name: 'done.pdf', size: 1536 },
    { error: 'Too large', id: '4', name: 'wrong.pdf' },
  ]
  it.each<[string, UploaderProps]>([
    ['nothing yet', { accept: '.pdf', maxSize: 1024 }],
    ['no pictures yet', { type: 'image' }],
    ['files', { files: states, maxFiles: 10, multiple: true }],
    [
      'pictures',
      {
        files: states.map((item) => ({ ...item, src: 'blob:a' })),
        multiple: true,
        type: 'image',
      },
    ],
    ['no room', { files: states, maxFiles: 4, multiple: true }],
    [
      'no room, low',
      { files: states, maxFiles: 4, multiple: true, size: 'sm' },
    ],
    ['nothing to do', { disabled: true }],
    ['a low one', { size: 'sm' }],
    ['the only file', { defaultFiles: [states[2]!] }],
    ['the only file, low', { defaultFiles: [states[2]!], size: 'sm' }],
    ['the only file on its way', { defaultFiles: [states[1]!] }],
    ['the only file, which failed', { defaultFiles: [states[3]!] }],
    [
      'the only picture',
      { defaultFiles: [{ ...states[2]!, src: 'blob:a' }], type: 'image' },
    ],
    ['the only file to keep', { defaultFiles: [states[2]!], disabled: true }],
  ])('renders %s', (_, props) => {
    const { container } = render(<Uploader id="files" {...props} />)
    expect(stableAnimations(container)).toMatchSnapshot()
  })

  it('opens the dialog of the browser from its button', () => {
    render(<Uploader accept=".pdf" maxSize={1024} multiple />)
    const click = spyOn(picker(), 'click').mockImplementation(() => {})
    const open = button('Choose files')
    fireEvent.click(open)
    expect(click).toHaveBeenCalledTimes(1)
    expect(picker()).toHaveAttribute('accept', '.pdf')
    expect(picker()).toHaveAttribute('multiple')
    expect(open).toHaveAccessibleDescription('pdf · up to 1KB')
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
    // Each where it is
    expect(alerts()).toEqual([
      'Larger than 5B',
      'Not a type that can be uploaded',
    ])
    expect(screen.getByRole('list', { name: 'Files 3 / 10' })).toBeVisible()
    expect(group()).toHaveTextContent('good.pdf1B')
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

  it('has no room for more than the most files', () => {
    render(<Uploader maxFiles={2} multiple />)
    drag('drop', {
      files: ['a.pdf', 'b.pdf', 'c.pdf'].map((name) => file(name)),
    })
    expect(names()).toEqual(['a.pdf', 'b.pdf'])
    expect(alerts()).toEqual(['No more than 2 files'])
    expect(button('Choose files')).toBeDisabled()
    expect(group()).toHaveTextContent('All 2 files are there')
    expect(group()).toHaveTextContent('Remove one from the list')

    expect(drag('dragOver')).toEqual({ dropEffect: 'none', taken: true })
    drag('dragEnter')
    expect(over()).toBe(0)
    drag('drop')
    expect(names()).toEqual(['a.pdf', 'b.pdf'])

    remove('a.pdf')
    expect(alerts()).toEqual([])
    expect(button('Choose files')).toBeEnabled()
  })

  describe('with one file', () => {
    it('takes another one in its place, picked or dropped', () => {
      const onAdd = mock<NonNullable<UploaderProps['onAdd']>>()
      const onFilesChange = mock<NonNullable<UploaderProps['onFilesChange']>>()
      const onRemove = mock<NonNullable<UploaderProps['onRemove']>>()
      render(
        <Uploader
          onAdd={onAdd}
          onFilesChange={onFilesChange}
          onRemove={onRemove}
        />,
      )
      drag('drop', { files: [file('a.pdf'), file('b.pdf')] })
      expect(names()).toEqual(['a.pdf'])
      expect(alerts()).toEqual(['No more than 1 file'])
      expect(drag('dragOver')).toEqual({ dropEffect: 'copy', taken: true })
      act(() => button('Replace a.pdf').focus())
      drag('dragEnter')
      expect(over()).toBe(1)
      expect(group()).toHaveTextContent('Drop to replace it')
      // Only out of sight, with the focus in it
      expect(button('Replace a.pdf')).toHaveFocus()
      drag('dragLeave')
      expect(over()).toBe(0)
      expect(group()).not.toHaveTextContent('Drop to replace it')
      drag('dragEnter')
      drag('drop', { files: [file('c.pdf')] })
      expect(over()).toBe(0)
      expect(names()).toEqual(['c.pdf'])
      expect(alerts()).toEqual([])

      const click = spyOn(picker(), 'click').mockImplementation(() => {})
      fireEvent.click(button('Replace c.pdf'))
      expect(click).toHaveBeenCalledTimes(1)
      pick(file('d.pdf'))
      expect(names()).toEqual(['d.pdf'])
      expect(button('Replace d.pdf')).toHaveFocus()

      const all = (calls: UploaderFile[][]) =>
        calls.map((files) => files.map(({ name }) => name))
      expect(all(onAdd.mock.calls.map(([files]) => files))).toEqual([
        ['a.pdf'],
        ['c.pdf'],
        ['d.pdf'],
      ])
      expect(all(onFilesChange.mock.calls.map(([files]) => files))).toEqual([
        ['a.pdf'],
        ['c.pdf'],
        ['d.pdf'],
      ])
      expect(onRemove.mock.calls.map(([{ name }]) => name)).toEqual([
        'a.pdf',
        'c.pdf',
      ])
    })

    it('keeps it where another one cannot be uploaded, and tells why', () => {
      const onFilesChange = mock()
      render(<Uploader accept=".pdf" onFilesChange={onFilesChange} />)
      const wrong = file('wrong.txt', 'text/plain')
      pick(wrong)
      expect(alerts()).toEqual(['Not a type that can be uploaded'])
      // Nothing is lost with one that failed
      pick(file('worse.txt', 'text/plain'))
      expect(names()).toEqual(['worse.txt'])
      pick(file('a.pdf'))
      expect(alerts()).toEqual([])
      expect(onFilesChange).toHaveBeenCalledTimes(3)

      pick(wrong)
      expect(names()).toEqual(['a.pdf'])
      expect(alerts()).toEqual(['wrong.txt: Not a type that can be uploaded'])
      expect(onFilesChange).toHaveBeenCalledTimes(3)
      expect(button('Replace a.pdf')).toHaveAccessibleDescription(
        'wrong.txt: Not a type that can be uploaded',
      )
      remove('a.pdf')
      expect(screen.queryByText(/wrong.txt/)).toBeNull()
      // Pressed twice
      remove('a.pdf')
      expect(onFilesChange).toHaveBeenCalledTimes(4)
    })

    it('can only be cancelled while it is on its way', () => {
      const onRemove = mock()
      render(
        <Uploader
          defaultFiles={[{ id: '1', name: 'a.pdf', progress: 0.64 }]}
          onRemove={onRemove}
        />,
      )
      expect(group()).toHaveTextContent('64% uploaded')
      expect(screen.getAllByRole('button')).toEqual([button('Cancel a.pdf')])
      fireEvent.click(button('Cancel a.pdf'))
      expect(onRemove).toHaveBeenCalledTimes(1)
      pass(100)
      expect(button('Choose a file')).toHaveFocus()
    })

    it('has the picture of its file, and gives another one a chance', () => {
      const picture = (src: string): UploaderFile[] => [
        { id: '1', name: 'a.png', src },
      ]
      const { rerender } = render(
        <Uploader files={picture('blob:a')} type="image" />,
      )
      const image = () => group().querySelector('img')
      expect(image()).toHaveAttribute('src', 'blob:a')
      fireEvent.error(image()!)
      expect(image()).toBeNull()
      rerender(<Uploader files={picture('blob:b')} type="image" />)
      expect(image()).toHaveAttribute('src', 'blob:b')
    })
  })

  it.each<[string, UploaderProps]>([
    ['the only file', {}],
    ['the only file, which cannot be changed', { disabled: true }],
    ['a file of a list', { multiple: true }],
    ['a picture', { multiple: true, type: 'image' }],
  ])('downloads %s by its name', (_, props) => {
    const [own] = sent('계약서.pdf')
    const link = () => screen.queryByRole('link')
    const { rerender } = render(
      <Uploader {...props} files={[{ ...own!, href: '/files/1' }]} />,
    )
    expect(link()).toHaveAccessibleName('Download 계약서.pdf')
    expect(link()).toHaveAttribute('href', '/files/1')
    expect(link()).toHaveAttribute('download', '계약서.pdf')
    expect(link()).toHaveTextContent('계약서.pdf')
    // There is nothing to download until it is there
    for (const more of [{ progress: 0.5 }, { error: 'Too large' }]) {
      rerender(
        <Uploader
          {...props}
          files={[{ ...own!, ...more, href: '/files/1' }]}
        />,
      )
      expect(link()).toBeNull()
    }
    rerender(<Uploader {...props} files={[own!]} />)
    expect(link()).toBeNull()
  })

  it.each([
    [false, 'smooth'],
    [true, 'instant'],
  ])(
    'brings a picture that comes in into view, with reduced motion %p',
    (reduced, behavior) => {
      spyOn(window, 'matchMedia').mockImplementation(
        (query) => ({ matches: reduced, media: query }) as MediaQueryList,
      )
      render(<Uploader defaultFiles={sent('a.png')} multiple type="image" />)
      expect(scrollTo).not.toHaveBeenCalled()
      pick(file('b.png', 'image/png'))
      expect(scrollTo.mock.calls).toEqual([[{ behavior, left: 0 }]])
      remove('a.png')
      pass(100)
      expect(scrollTo).toHaveBeenCalledTimes(1)
    },
  )

  it('brings all of a picture into view as the keys get to it, and not as it is pressed', () => {
    const into = mock()
    spyOn(Element.prototype, 'scrollIntoView').mockImplementation(into)
    render(
      <Uploader defaultFiles={sent('a.png', 'b.png')} multiple type="image" />,
    )
    const cross = button('Remove a.png')
    const matches = spyOn(cross, 'matches').mockReturnValue(true)
    act(() => cross.focus())
    expect(matches).toHaveBeenCalledWith(':focus-visible')
    expect(into.mock.calls).toEqual([[{ block: 'nearest', inline: 'nearest' }]])
    act(() => cross.blur())
    matches.mockReturnValue(false)
    act(() => cross.focus())
    expect(into).toHaveBeenCalledTimes(1)
  })

  it('stays marked while files are over what is in it', () => {
    render(<Uploader />)
    const inner = button('Choose a file')
    drag('dragEnter', { target: inner })
    expect(over()).toBe(1)
    drag('dragLeave', { target: inner })
    expect(over()).toBe(1)
    drag('dragLeave', { relatedTarget: group(), target: inner })
    expect(over()).toBe(1)
    // Gone before it is drawn
    drag('dragLeave', { relatedTarget: document.body, target: inner })
    expect(over()).toBe(0)
    drag('dragEnter', { target: inner })
    expect(drag('dragOver')).toEqual({ dropEffect: 'copy', taken: true })
    drag('dragLeave')
    expect(over()).toBe(0)

    drag('dragEnter')
    drag('drop')
    expect(over()).toBe(0)
    expect(names()).toEqual(['a.pdf'])
  })

  describe('with files that cannot be taken', () => {
    const png = file('a.png', 'image/png')
    const jpg = file('b.jpg', 'image/jpeg')

    it('says so while they are over it, and takes none of them', () => {
      render(<Uploader accept=".pdf,.hwp" multiple />)
      const files = [png, jpg]
      // From the start, for the cursor to be right before it moves
      expect(drag('dragEnter', { files }).dropEffect).toBe('none')
      expect(refused()).toBe(1)
      expect(group()).toHaveTextContent('Not a type that can be uploaded')
      expect(group()).toHaveTextContent('pdf, hwp')
      expect(button('Choose files')).toBeEnabled()
      expect(drag('dragOver', { files })).toEqual({
        dropEffect: 'none',
        taken: true,
      })
      drag('dragLeave', { files })
      expect(over()).toBe(0)
      expect(group()).not.toHaveTextContent('Not a type that can be uploaded')

      drag('dragEnter', { files })
      // A browser that drops them anyway would open one of them
      expect(drag('drop', { files }).taken).toBe(true)
      expect(over()).toBe(0)
      expect(names()).toEqual([])
      expect(alerts()).toEqual([])
    })

    it('says so in the place of the only file', () => {
      render(<Uploader accept=".pdf" defaultFiles={sent('a.pdf')} />)
      drag('dragEnter', { files: [png] })
      expect(refused()).toBe(1)
      expect(group()).toHaveTextContent('Not a type that can be uploaded')
      expect(group()).not.toHaveTextContent('Drop to replace it')
      drag('dragLeave')
      expect(over()).toBe(0)
      expect(names()).toEqual(['a.pdf'])
    })

    it.each([
      ['one of them can', [png, file('c.pdf')], true],
      ['one of them may', [png, file('c.hwp', '')], true],
      ['the browser does not tell', [png], false],
    ])('waits for the drop where %s', (_, files, tells) => {
      render(<Uploader accept=".pdf,.hwp" multiple />)
      expect(drag('dragEnter', { files, tells }).dropEffect).toBe('copy')
      expect(refused()).toBe(0)
      expect(over()).toBe(1)
      expect(drag('dragOver', { files, tells }).dropEffect).toBe('copy')
      drag('drop', { files })
      expect(names()).toEqual(files.map(({ name }) => name))
      expect(alerts()).toEqual(['Not a type that can be uploaded'])
    })

    it.each([
      ['disabled', { disabled: true }],
      ['full', { defaultFiles: sent('a.pdf'), maxFiles: 1 }],
    ])('looks as it does while it is %s', (_, props) => {
      render(<Uploader accept=".pdf" multiple {...props} />)
      drag('dragEnter', { files: [png] })
      expect(over()).toBe(0)
      expect(drag('dragOver', { files: [png] }).dropEffect).toBe('none')
    })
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
    expect(screen.getAllByRole('button')).toEqual([button('Choose files')])
    expect(button('Choose files')).toBeDisabled()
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
    expect(group()).toHaveTextContent('Files 2 / 10')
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
    expect(button('Choose files')).toHaveFocus()
  })

  it('moves focus between the button and the only file', () => {
    render(<Uploader />)
    button('Choose a file').focus()
    pick(file('a.pdf'))
    expect(screen.queryByRole('button', { name: /Choose/ })).toBeNull()
    expect(button('Replace a.pdf')).toHaveFocus()
    remove('a.pdf')
    pass(100)
    expect(button('Choose a file')).toHaveFocus()
  })

  it('leaves focus alone when a file is dropped', () => {
    render(<Uploader />)
    drag('drop')
    expect(button('Replace a.pdf')).not.toHaveFocus()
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
    expect(button('Choose files')).toHaveFocus()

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

  it('asks for another file where the only one failed', () => {
    render(
      <form>
        <Uploader accept=".pdf" name="file" required />
      </form>,
    )
    pick(file('wrong.txt', 'text/plain'))
    act(() => button('Remove wrong.txt').focus())
    document.querySelector<HTMLInputElement>('[name="file"]')!.focus()
    expect(button('Replace wrong.txt')).toHaveFocus()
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
    expect(alerts()).toEqual(['Not a type that can be uploaded'])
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
        cancel: '취소',
        count: (count, max) => `파일 ${count} / ${max}`,
        delete: '지우기',
        drop: '파일을 끌어다 놓아 주세요',
        dropHere: '여기에 놓아 주세요',
        full: (max) => `파일을 ${max}개 모두 올렸습니다`,
        fullHint: '더 올리려면 목록에서 지워 주세요',
        pick: '내 기기에서 가져오기',
        remove: (name) => `${name} 지우기`,
        replace: '바꾸기',
        tooLarge: (size) => `${size}보다 큽니다`,
        tooMany: (max) => `최대 ${max}개까지 첨부할 수 있습니다`,
        upload: '파일을 올려 주세요',
        uploading: (percent) => `${percent}% 올리는 중`,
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
    expect(ref.current).toHaveTextContent(
      '파일을 끌어다 놓아 주세요파일을 올려 주세요최대 10MB',
    )
    drag('dragEnter')
    expect(ref.current).toHaveTextContent('여기에 놓아 주세요')
    drag('dragLeave')
    expect(button('내 기기에서 가져오기')).toHaveAccessibleDescription(
      '최대 10MB 파일을 첨부해 주세요',
    )
    expect(['zone', 'button', 'list'].map(count)).toEqual([1, 1, 0])

    pick(file('a.pdf', '', 1025), file('b.pdf'), file('c.pdf'))
    expect(button('내 기기에서 가져오기')).toHaveAccessibleDescription(
      '더 올리려면 목록에서 지워 주세요 최대 2개까지 첨부할 수 있습니다 파일을 첨부해 주세요',
    )
    expect(ref.current).toHaveTextContent('파일을 2개 모두 올렸습니다')
    expect(ref.current).toHaveTextContent('파일 2 / 2')
    expect(button('b.pdf 지우기')).toBeInTheDocument()
    expect(alerts()).toEqual([
      '최대 2개까지 첨부할 수 있습니다',
      '파일을 첨부해 주세요',
      '1KB보다 큽니다',
    ])
    expect(['zone', 'list', 'item', 'message', 'count'].map(count)).toEqual([
      1, 1, 2, 1, 1,
    ])
    const style = ref.current?.getAttribute('style')
    for (const color of Object.values(colors)) {
      expect(style).toContain(`: ${color}`)
    }
  })
})
