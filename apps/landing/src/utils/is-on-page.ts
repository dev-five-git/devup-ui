/** Whether a path is a page or one under it. `/components/table` is not under `/components/tab` */
export function isOnPage(path: string, page: string | undefined): boolean {
  return !!page && (path === page || path.startsWith(`${page}/`))
}
