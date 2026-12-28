import { describe, expect, it } from 'bun:test'

import {
  accepts,
  droppedFiles,
  hasPicture,
  noteOf,
  refusalOf,
  refusesAll,
  rulesText,
  sizeText,
  splitName,
} from '../files'

describe('accepts', () => {
  it.each<[string, string, string | undefined, boolean]>([
    ['a.pdf', 'application/pdf', undefined, true],
    ['a.pdf', 'application/pdf', ' , ', true],
    ['a.pdf', '', '*/*', true],
    ['A.PDF', '', '.pdf', true],
    ['a.pdf', '', '.PDF, .hwp', true],
    ['a.hwp', '', '.pdf,.hwp', true],
    ['a.txt', 'text/plain', '.pdf,.hwp', false],
    ['pdf', '', '.pdf', false],
    ['a.png', 'image/png', 'image/*', true],
    ['a.png', '', 'image/*', false],
    ['a.png', 'image/png', 'image/jpeg,image/png', true],
    ['a.gif', 'image/gif', 'image/jpeg,image/png', false],
    ['a.png', 'imagery/png', 'image/*', false],
  ])('%s of type "%s" by "%s": %p', (name, type, accept, taken) => {
    expect(accepts({ name, type }, accept)).toBe(taken)
  })
})

describe('refusalOf', () => {
  it.each([
    [10, {}, undefined],
    [10, { maxSize: 10 }, undefined],
    [11, { maxSize: 10 }, 'size'],
    [11, { accept: '.hwp', maxSize: 10 }, 'type'],
    [1, { accept: '.hwp' }, 'type'],
  ] as const)('of %d bytes of pdf by %p: %p', (size, rules, refusal) => {
    const file = { name: 'a.pdf', size, type: 'application/pdf' }
    expect(refusalOf(file, rules)).toBe(refusal)
  })
})

describe('sizeText', () => {
  it.each([
    [0, '0B'],
    [1023, '1023B'],
    [1024, '1KB'],
    [1536, '1.5KB'],
    [10 * 1024 ** 2, '10MB'],
    [2.25 * 1024 ** 3, '2.3GB'],
    [2048 * 1024 ** 3, '2048GB'],
  ])('writes %d as %s', (bytes, text) => {
    expect(sizeText(bytes)).toBe(text)
  })
})

describe('splitName', () => {
  it.each([
    ['report.pdf', 'repo', 'rt.pdf'],
    ['회사소개서 최종.pdf', '회사소개서 ', '최종.pdf'],
    ['archive.tar.gz', 'archive.t', 'ar.gz'],
    ['a.pdf', '', 'a.pdf'],
    ['README', 'READ', 'ME'],
    ['.env', '.e', 'nv'],
    ['👩‍💻🙂🙂.png', '👩‍💻', '🙂🙂.png'],
    ['', '', ''],
  ])('%s', (name, start, end) => {
    expect(splitName(name)).toEqual([start, end])
    expect(start + end).toBe(name)
  })
})

describe('rulesText', () => {
  it.each([
    [{}, ''],
    [{ maxSize: 10 * 1024 ** 2 }, 'Up to 10MB'],
    [{ accept: '.pdf, .HWP' }, 'pdf, hwp'],
    [{ accept: 'image/png,audio/*' }, 'png, audio'],
    [{ accept: '.zip', maxSize: 1024 }, 'zip · up to 1KB'],
  ])('tells %p as "%s"', (rules, text) => {
    expect(rulesText(rules)).toBe(text)
  })
})

describe('what there is of a file', () => {
  const own = { id: '1', name: 'a.png' }
  const file = new File(['abc'], 'a.png')
  const uploading = (percent?: number) => `${percent ?? 'some'} sent`
  it.each([
    [{}, false, undefined],
    [{ size: 2048 }, false, '2KB'],
    [{ file }, true, '3B'],
    [{ src: '/a.png' }, true, undefined],
    [{ file, progress: 0.256 }, false, '26 sent'],
    [{ file, progress: 7 }, false, '100 sent'],
    [{ file, progress: 'unknown' as const }, false, 'some sent'],
    [{ error: 'Lost', file, progress: 0.5 }, false, 'Lost'],
  ])(
    'of %p there is a picture: %p, and it tells "%s"',
    (more, picture, note) => {
      expect(hasPicture({ ...own, ...more })).toBe(picture)
      expect(noteOf({ ...own, ...more }, uploading)).toBe(note)
    },
  )
})

describe('refusesAll', () => {
  const files = (...types: string[]) =>
    types.map((type) => ({ kind: 'file' as const, type }))

  it.each([
    [['image/png'], '.pdf,.hwp', true],
    [['image/png', 'video/mp4'], '.pdf,.hwp', true],
    [['application/pdf'], 'image/*', true],
    [['application/pdf'], '.jpg, .PNG', true],
    [['application/zip'], '.pdf', true],
    [['image/png'], 'image/jpeg', true],
    // Of a type without a list, a file can still have an extension that is asked for
    [['text/plain'], 'image/*', true],
    [['text/plain'], '.md, .pdf', false],
    [['application/x-hwp'], '.hwp', false],
    [['text/plain'], 'image/*, .txt', false],
    // Any of them is enough
    [['image/png', 'application/pdf'], '.pdf', false],
    [['image/jpeg'], '.JPEG', false],
    [['IMAGE/PNG'], 'image/*', false],
    [['application/x-zip-compressed'], '.zip', false],
    [['image/png'], '*/*', false],
    [['image/png'], undefined, false],
    // Not known
    [[''], 'image/*', false],
    [['application/octet-stream'], '.pdf', false],
    [['image/png', ''], '.pdf', false],
    [[], '.pdf', false],
  ])('of %p by "%s": %p', (types, accept, all) => {
    expect(refusesAll(files(...types), accept)).toBe(all)
  })

  it('leaves out what is no file', () => {
    const text = { kind: 'string' as const, type: 'text/plain' }
    expect(refusesAll([text], 'image/*')).toBe(false)
    expect(refusesAll([text, ...files('image/png')], '.pdf')).toBe(true)
  })
})

describe('droppedFiles', () => {
  const entry = (kind: string, isDirectory?: boolean) => ({
    kind,
    ...(isDirectory !== undefined && {
      webkitGetAsEntry: () => ({ isDirectory }),
    }),
  })
  it.each([
    ['all files', [entry('file', false), entry('file', false)], ['a', 'b']],
    ['no folder', [entry('file', true), entry('file', false)], ['b']],
    [
      'nothing for text',
      [entry('string'), entry('file', false), entry('file', true)],
      ['a'],
    ],
    ['files of a browser that cannot tell', [entry('file')], ['a', 'b']],
  ])('has %s', (_, items, names) => {
    const files = [new File([], 'a'), new File([], 'b')]
    const dropped = droppedFiles({ files, items } as unknown as DataTransfer)
    expect(dropped.map(({ name }) => name)).toEqual(names)
  })
})
