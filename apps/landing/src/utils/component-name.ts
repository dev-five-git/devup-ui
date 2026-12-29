/** `date-picker` -> `Date Picker`; the component name stays English. */
export function getComponentName(component: string) {
  return component
    .split('-')
    .map((item) => item.charAt(0).toUpperCase() + item.slice(1))
    .join(' ')
}
