/** Gives an object another value of a property, and returns what brings the old one back. One it only inherits is its own no more: a copy left there would hide what later tests put on its prototype */
export function replace<T extends object, K extends keyof T>(
  target: T,
  key: K,
  value: T[K],
): () => void {
  const own = Object.getOwnPropertyDescriptor(target, key)
  Object.defineProperty(target, key, {
    configurable: true,
    value,
    writable: true,
  })
  return () => {
    if (own) Object.defineProperty(target, key, own)
    else delete target[key]
  }
}
