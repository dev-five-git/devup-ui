// Omit already tests each key of T against the keys it receives.
export type Merge<T, U> = Omit<T, keyof U> & U

export type Conditional<T> = keyof T extends undefined ? string : keyof T
