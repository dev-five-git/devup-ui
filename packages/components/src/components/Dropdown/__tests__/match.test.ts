import { describe, expect, it } from 'bun:test'

import { finds } from '../match'

/** What a Korean keyboard writes on the way to a word */
const STEPS = {
  서울: ['ㅅ', '서', '성', '서우', '서울'],
  뉴욕: ['ㄴ', '뉴', '늉', '뉴요', '뉴욕'],
  괌: ['ㄱ', '고', '과', '괌'],
  닭갈비: ['ㄷ', '다', '달', '닭', '닭ㄱ', '닭가', '닭갈', '닭갋', '닭갈비'],
  값진: ['ㄱ', '가', '갑', '값', '값ㅈ', '값지', '값진'],
  의왕: ['ㅇ', '으', '의', '읭', '의오', '의와', '의왕'],
  까치: ['ㄲ', '까', '깣', '까치'],
}

describe('finds', () => {
  it.each(Object.entries(STEPS))('%s at every step of it', (word, steps) => {
    for (const step of steps)
      expect([step, finds(step)(word)]).toEqual([step, true])
  })

  it.each([
    ['ㅅㅇ', '서울', true],
    ['ㅅ ㅇ', '서울', true],
    ['ㅇ', '서울', true],
    ['ㅇㅅ', '서울', false],
    // Two that a keyboard writes as one
    ['ㄳ', '강서', true],
    ['ㅄ', '부산', true],
    ['서ㅇ', '서울', true],
    ['ㅏ', '서울', false],
    ['도쿄', '서울', false],
    ['미국', '뉴욕', false],
    ['new york', 'New York', true],
    ['NEWY', 'New York', true],
    ['utc+9', '서울 (UTC+9)', true],
    // As another system stores it
    ['서울', '서울'.normalize('NFD'), true],
    // The first key, before Korean is written
    ['tㅓ울', '서울', true],
    ['Rㅏ', '까치', true],
    ['yㅓ', '서울', false],
    ['t', '서울', false],
    ['at', 'Seattle', true],
  ])('"%s" in "%s": %p', (query, text, has) => {
    expect(finds(query)(text)).toBe(has)
  })

  it('looks in each of the texts', () => {
    const has = finds('미국')
    expect(has('뉴욕', 'New York', '미국')).toBe(true)
    expect(has('뉴욕', 'New York')).toBe(false)
    expect(has()).toBe(false)
  })
})
