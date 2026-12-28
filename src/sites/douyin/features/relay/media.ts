import { lead, media, nap, sameLength } from './core'
import { dash } from './dash'

interface PlaybackJob {
  v: HTMLVideoElement
  slot: NonNullable<ReturnType<typeof base>>
  duration: number
  valid: () => boolean
}
type Change = PlaybackJob & { at: number; rate: number; replacement: string }
const cap = (time: number, d: number) => Math.min(Math.max(0, time), Math.max(0, d - 0.15))
export function targets(v: HTMLVideoElement) {
  return [
    v.currentSrc,
    v.src,
    ...Array.from(v.querySelectorAll<HTMLSourceElement>('source[src]'), s => s.src),
  ].filter(Boolean)
}
export function base(v: HTMLVideoElement) {
  if (v.currentSrc.startsWith('blob:')) {
    const sources = dash(v, { kind: 'sources' })
    if (!sources) return null
    return { node: v, url: v.currentSrc, sources }
  }
  // Prefer the active source child. An injected src attribute could mask sources on later slides.
  const other = Array.from(v.querySelectorAll<HTMLSourceElement>('source[src]'))
  const node = v.hasAttribute('src') ? v : other.find(s => s.src === v.currentSrc)
  if (!node || !media(node.src) || node.src !== v.currentSrc) return null
  return { node, attr: node.getAttribute('src')!, url: node.src }
}
export async function test(v: HTMLVideoElement, candidate: string, keep: () => boolean) {
  if (!media(candidate) || !keep()) return false
  const probe = document.createElement('video')
  const d = v.duration,
    pos = cap(v.currentTime, d)
  try {
    probe.muted = true
    probe.playsInline = true
    probe.preload = 'auto'
    if (v.hasAttribute('crossorigin')) probe.crossOrigin = v.crossOrigin
    probe.src = candidate
    const end = Date.now() + 8000
    let sent = false
    while (Date.now() < end && keep()) {
      if (probe.error) break
      if (probe.readyState >= 1) {
        if (!sameLength(d, probe.duration)) return false
        if (!sent) {
          sent = true
          if (pos > 0.08) probe.currentTime = pos
        }
        if (
          !probe.seeking &&
          Math.abs(probe.currentTime - pos) < 0.65 &&
          probe.readyState >= 3 &&
          lead(probe) >= Math.min(2.5, (d - pos) * 0.75)
        )
          return true
      }
      await nap(150)
    }
  } catch {
    /* A failed test leaves the original untouched. */
  } finally {
    probe.removeAttribute('src')
    probe.load()
  }
  return false
}
async function change(job: Change, raw: string, undo = false) {
  const { v, slot, valid, at, duration, rate } = job
  if (!valid()) return 'cancel'
  const node = slot.node
  if (!undo && node.src !== slot.url) return 'cancel'
  if (slot.sources) {
    if (!dash(v, { kind: undo ? 'restore' : 'switch', url: job.replacement })) return 'cancel'
  } else {
    if (undo && node.src !== job.replacement) return 'cancel'
    node.setAttribute('src', undo ? slot.attr : raw)
    // Source children require an explicit load().
    if (node !== v) v.load()
  }
  const end = Date.now() + (undo ? 15000 : 12000)
  let requested = false,
    denied = false,
    failed = false
  try {
    v.currentTime = at
  } catch {}
  while (Date.now() < end) {
    await nap(130)
    if (!valid() || (!slot.sources && node.src !== raw)) return 'cancel'
    if (v.error) return 'failed'
    if (v.readyState < 1) continue
    if (!sameLength(duration, v.duration)) return 'failed'
    if (undo && slot.sources) {
      if (!v.currentSrc.startsWith('blob:')) continue
    } else if (v.currentSrc && v.currentSrc !== raw) return 'failed'
    if (!requested) {
      requested = true
      if (Math.abs(v.currentTime - at) > 0.45) v.currentTime = cap(at, v.duration)
      v.playbackRate = rate
      if (v.paused) {
        v.play().catch(e => {
          if (e.name === 'NotAllowedError') denied = true
          else failed = true
        })
      }
    }
    if (denied) return 'gesture'
    if (failed) return 'failed'
    if (!v.seeking && v.readyState >= 2 && !v.paused && v.currentTime - at > 0.45) return 'ok'
  }
  return 'failed'
}
export async function replace(input: PlaybackJob, raw: string) {
  if (!input.valid() || input.v.paused || input.v.seeking || !media(raw)) return 'cancel'
  const job: Change = { ...input, at: input.v.currentTime, rate: input.v.playbackRate, replacement: raw }
  let result: Awaited<ReturnType<typeof change>>
  try {
    result = await change(job, raw)
  } catch {
    result = 'failed'
  }
  if (result !== 'failed' || !job.valid()) return result
  if (!job.slot.sources && job.slot.node.src !== raw) return result
  // Only our own unchanged slot may be rolled back, never the next video.
  try {
    const status = await change(job, job.slot.url, true)
    return status === 'ok' ? 'restored' : status === 'cancel' ? status : 'restored-wait'
  } catch {
    return 'restored-wait'
  }
}
