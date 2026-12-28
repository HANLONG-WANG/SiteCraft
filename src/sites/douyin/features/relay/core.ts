import type { FeatureValues } from '../../../../core/model'
import { defaults } from './defaults.ts'

export const nap = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

interface Sample {
  eligible: boolean
  now: number
  time: number
  rate: number
  ready: number
  ahead: number
}
export function media(raw: unknown) {
  if (typeof raw !== 'string' || raw.length > 16384 || !raw.startsWith('https://')) return null
  try {
    const u = new URL(raw)
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return null
    const host = u.hostname
    const alias = host === 'www.douyin.com' && /^\/aweme\/v1\/play\/?$/.test(u.pathname)
    const zj = host.endsWith('.zjcdn.com')
    if (!alias && !(zj || host.endsWith('.douyinvod.com'))) return null
    if (!u.pathname || u.pathname === '/') return null
    // Keep the exact address intact, including order and escaping of all parameters.
    const score = alias ? 3 : host === 'v5-dy-ov-experiment.zjcdn.com' ? 0 : zj ? 1 : 2
    return { raw, host, score }
  } catch {
    return null
  }
}
export function choices(current: string | null, rawList: string[]) {
  // DASH has no directly replaceable HTTP source to exclude.
  const old = media(current)
  if (current !== null && !old) return []
  const seen = new Set(old ? [old.host] : [])
  // For DASH fallback, prefer Douyin's MP4 play entry to a direct link on the stalled CDN.
  const rank = (score: number) => !old && score === 3 ? 1.5 : score
  return rawList
    .map(media)
    .filter(x => x !== null)
    .sort((a, b) => rank(a.score) - rank(b.score))
    .filter(x => {
      if (seen.has(x.host)) return false
      seen.add(x.host)
      return true
    })
    .slice(0, 4)
}
export function lead(v: Pick<HTMLVideoElement, 'currentTime' | 'buffered'>) {
  try {
    const t = v.currentTime,
      b = v.buffered
    for (let i = 0; i < b.length; i++) if (b.start(i) <= t + 0.03 && b.end(i) > t) return b.end(i) - t
  } catch {}
  return 0
}
export const sameLength = (a: number, b: number) =>
  Number.isFinite(a) &&
  a > 0 &&
  Number.isFinite(b) &&
  b > 0 &&
  Math.abs(a - b) <= Math.min(1.1, Math.max(0.18, a * 0.005))
export class Detector {
  private history: Sample[] = []
  private readonly stallMs: number
  private readonly bufferMs: number
  private readonly progressRatio: number

  constructor(values: FeatureValues = {}) {
    this.stallMs = values.trigger === 'buffering' ? 0 : Number(values.stallSeconds ?? defaults.stallSeconds) * 1000
    this.bufferMs = values.trigger === 'stall' ? 0 : Number(values.bufferSeconds ?? defaults.bufferSeconds) * 1000
    this.progressRatio = Number(values.progressPercent ?? defaults.progressPercent) / 100
  }

  reset() {
    this.history = []
  }

  // Include the sample just before the cutoff so timer jitter cannot shorten the window.
  private windowSince(cutoff: number) {
    let start = 0
    while (start + 1 < this.history.length && this.history[start + 1].now <= cutoff) start++
    return this.history.slice(start)
  }

  // Calls arrive approximately twice a second. Discard seeks, pauses and timer gaps.
  tick(s: Sample) {
    if (!s.eligible || !Number.isFinite(s.time) || !(s.rate > 0)) {
      this.reset()
      return null
    }
    const prev = this.history.at(-1)
    if (prev) {
      const elapsed = s.now - prev.now,
        moved = s.time - prev.time
      if (
        elapsed > 2400 ||
        elapsed <= 0 ||
        s.rate !== prev.rate ||
        moved < -0.15 ||
        moved > (elapsed * s.rate) / 1000 + 1.3
      )
        this.reset()
    }
    this.history.push(s)
    this.history = this.windowSince(s.now - Math.max(this.stallMs, this.bufferMs))
    if (s.ready > 2 && !(s.ready === 3 && s.ahead < 0.45)) return null
    if (this.stallMs && s.now - this.history[0].now >= this.stallMs) {
      const samples = this.windowSince(s.now - this.stallMs)
      if (s.time - samples[0].time < 0.22 && samples.filter(x => x.ready <= 2).length >= 4)
        return '连续停顿'
    }
    if (this.bufferMs && s.now - this.history[0].now >= this.bufferMs) {
      const samples = this.windowSince(s.now - this.bufferMs)
      const expected = (s.now - samples[0].now) / 1000 * s.rate
      if (s.time - samples[0].time < expected * this.progressRatio &&
          samples.filter(x => x.ready <= 2).length >= samples.length * 0.3)
        return '反复缓冲'
    }
    return null
  }
}
