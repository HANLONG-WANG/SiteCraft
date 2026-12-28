export const request = 'sitecraft:douyin:dash'
export const response = 'sitecraft:douyin:dash-result'
export type Command = { kind: 'sources' } | { kind: 'switch' | 'restore', url: string }

// Isolated world. The response is synchronous and contains only player URLs.
// No extension APIs or settings are exposed to the page.
export function dash(v: HTMLVideoElement, message: Command) {
  let result: string[] | undefined
  function receive(event: Event) {
    result = JSON.parse((event as CustomEvent).detail)
  }
  v.addEventListener(response, receive, { once: true })
  v.dispatchEvent(new CustomEvent(request, { detail: message }))
  v.removeEventListener(response, receive)
  return result
}
