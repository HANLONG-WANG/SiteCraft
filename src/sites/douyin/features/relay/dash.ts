export const request = 'sitecraft:douyin:dash'
export const response = 'sitecraft:douyin:dash-result'

export interface StreamState {
  url: string
  protocol: string
  sources: string[]
  currentTime: number
  duration: number
  readyState: number
  playbackRate: number
  paused: boolean
  seeking: boolean
  ahead: number
}

type Switch = { kind: 'switch' | 'restore', url: string, stream?: boolean }
export type Command = { kind: 'sources' } | { kind: 'inspect' } | Switch

// The page owns both the Blob and MediaStream engines. Calls are synchronous.
export function dash(v: HTMLVideoElement, message: { kind: 'sources' }): string[] | undefined
export function dash(v: HTMLVideoElement, message: { kind: 'inspect' }): StreamState | undefined
export function dash(v: HTMLVideoElement, message: Switch): boolean | undefined
export function dash(v: HTMLVideoElement, message: Command) {
  let result: string[] | StreamState | boolean | undefined
  function receive(event: Event) {
    result = JSON.parse((event as CustomEvent).detail)
  }
  v.addEventListener(response, receive, { once: true })
  v.dispatchEvent(new CustomEvent(request, { detail: message }))
  v.removeEventListener(response, receive)
  return result
}
