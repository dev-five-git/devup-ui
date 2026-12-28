const INITIALS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'
const VOWELS = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'
const FINALS = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'
/** Letters that are typed as two */
const PAIRS: Record<string, string> = {
  ㄳ: 'ㄱㅅ',
  ㄵ: 'ㄴㅈ',
  ㄶ: 'ㄴㅎ',
  ㄺ: 'ㄹㄱ',
  ㄻ: 'ㄹㅁ',
  ㄼ: 'ㄹㅂ',
  ㄽ: 'ㄹㅅ',
  ㄾ: 'ㄹㅌ',
  ㄿ: 'ㄹㅍ',
  ㅀ: 'ㄹㅎ',
  ㅄ: 'ㅂㅅ',
  ㅘ: 'ㅗㅏ',
  ㅙ: 'ㅗㅐ',
  ㅚ: 'ㅗㅣ',
  ㅝ: 'ㅜㅓ',
  ㅞ: 'ㅜㅔ',
  ㅟ: 'ㅜㅣ',
  ㅢ: 'ㅡㅣ',
}
/** What the keys of a Korean keyboard say while it does not write Korean */
const KEYS: Record<string, string> = Object.fromEntries(
  [...'qwertasdfgzxcvQWERT'].map((key, index) => [
    key,
    'ㅂㅈㄷㄱㅅㅁㄴㅇㄹㅎㅋㅌㅊㅍㅃㅉㄸㄲㅆ'[index]!,
  ]),
)

const plain = (text: string) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[ㄳ-ㅢ]/g, (letter) => PAIRS[letter] ?? letter)

/** A text with each of its Korean syllables as the letters it is typed with, or the first of them alone */
const lettersOf = (text: string, first: boolean) =>
  plain(text).replace(/[가-힣]/g, (syllable) => {
    const code = syllable.charCodeAt(0) - 0xac00
    const initial = INITIALS[Math.floor(code / 588)]!
    if (first) return initial
    return plain(
      initial + VOWELS[Math.floor(code / 28) % 21] + FINALS[code % 28],
    )
  })

/**
 * Whether one of the texts has what is typed in it, whatever its spaces and capitals are. Korean is
 * compared by letters, as `서울` is `성` and `서우` on the way, and by the first ones of its
 * syllables where there are no others: `ㅅㅇ` is `서울` as well
 */
export function finds(query: string): (...texts: string[]) => boolean {
  // The first key of a search opens it, and Windows does not write Korean before that
  const typed = plain(
    query.replace(/^[a-z](?=[ㄱ-ㅣ])/i, (key) => KEYS[key] ?? key),
  )
  const first = [...typed].every((letter) => INITIALS.includes(letter))
  const wanted = lettersOf(typed, first)
  return (...texts) =>
    texts.some((text) => lettersOf(text, first).includes(wanted))
}
