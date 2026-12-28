export const origin = 'https://www.douyin.com'

export const validId = (id: unknown): id is string => typeof id === 'string' && /^\d{15,22}$/.test(id)
function sitePath(raw: string) {
  try {
    const u = new URL(raw)
    return u.origin === origin && !u.username && !u.password ? u.pathname : null
  } catch {
    return null
  }
}
export function feed(raw: string) {
  const p = sitePath(raw)
  return p === '/' || p === '/recommend' || p === '/recommend/'
}
export function detail(raw: string | undefined, id: string) {
  if (!raw || !validId(id)) return false
  const p = sitePath(raw)
  return p === '/video/' + id || p === '/video/' + id + '/'
}
