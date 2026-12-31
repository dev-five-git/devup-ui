/**
 * The class names given, without the missing ones, as one `className`. The build
 * knows the function by this name and joins the classes it can.
 */
export function clsx(
  ...classes: (string | false | null | undefined)[]
): string {
  return classes.filter(Boolean).join(' ')
}
