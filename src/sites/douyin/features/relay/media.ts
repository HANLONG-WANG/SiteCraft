import { lead, media, nap, sameLength } from './core'
import { dash, type StreamState } from './dash'

interface PlaybackJob {
  v: HTMLVideoElement
  slot: NonNullable<ReturnType<typeof base>>
  duration: number
  paused: boolean
  valid: () => boolean
}
type Change = PlaybackJob & { at: number; rate: number; replacement: string }
const probeTimeout = 8000
const cap = (time: number, d: number) => Math.min(Math.max(0, time), Math.max(0, d - 0.15))
export function targets(v: HTMLVideoElement) {
  return [
    v.currentSrc,
    v.src,
    ...Array.from(v.querySelectorAll<HTMLSourceElement>('source[src]'), s => s.src),
  ].filter(Boolean)
}
export function base(v: HTMLVideoElement, stream?: StreamState) {
  if (v.mediaKeys) return null
  if (v.srcObject) return stream ? { node: v, url: stream.url, sources: stream.sources, stream } : null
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

function httpError(status: number) {
  if (status === 403) return '服务器拒绝访问（HTTP 403）'
  if (status === 404) return '视频不存在（HTTP 404）'
  return '请求失败（HTTP ' + status + '）'
}

function httpStatus(url: string, start: number) {
  const entries = performance.getEntriesByName(url, 'resource') as PerformanceResourceTiming[]
  return entries.reverse().find(entry => entry.initiatorType === 'video' && entry.startTime >= start)?.responseStatus
}

function loadError(error: MediaError, status?: number) {
  if (status && status >= 400) return httpError(status)
  switch (error.code) {
    case 1: return '媒体加载已中止'
    case 2: return '网络错误，加载中断'
    case 3: return '视频解码失败'
    case 4: return '地址不可用或格式不支持'
    default: return '媒体加载失败'
  }
}

// Chrome can report both HTTP errors and unsupported codecs as code 4 with
// no status. Only in that case, check the same URL within the original time budget.
async function probeError(error: MediaError, url: string, start: number) {
  const status = httpStatus(url, start)
  const reason = loadError(error, status)
  const remaining = Math.floor(start + probeTimeout - performance.now())
  if (error.code !== 4 || status || remaining <= 0) return reason
  try {
    const response = await fetch(url, {
      headers: { Range: 'bytes=0-0' },
      signal: AbortSignal.timeout(Math.min(1500, remaining)),
    })
    void response.body?.cancel()
    if (response.status >= 400) return '复查发现' + httpError(response.status)
  } catch {
    // CORS or a network failure may also prevent the diagnostic request.
  }
  return reason
}

// A successful probe returns no failure message. Cancellation is handled by the caller.
export async function probeFailure(v: HTMLVideoElement, candidate: string, keep: () => boolean, duration: number) {
  if (!media(candidate)) return '不支持的备用地址'
  const state = v.srcObject ? dash(v, { kind: 'inspect' }) : v
  if (!state || !keep()) return '播放器状态已变化'
  const probe = document.createElement('video')
  const pos = cap(state.currentTime, duration)
  const start = performance.now()
  let sent = false
  let playingFrom: number | undefined
  let denied = false
  try {
    probe.muted = true
    probe.playsInline = true
    probe.preload = 'auto'
    if (v.hasAttribute('crossorigin')) probe.crossOrigin = v.crossOrigin
    probe.src = candidate
    while (performance.now() - start < probeTimeout && keep()) {
      if (probe.error) return probeError(probe.error, candidate, start)
      if (probe.readyState >= 1) {
        if (!sameLength(duration, probe.duration)) return '视频时长与原片不符'
        if (!sent) {
          sent = true
          if (pos > 0.08) probe.currentTime = pos
        }
        const atTarget = Math.abs(probe.currentTime - pos) < 0.65
        if (!probe.seeking && probe.readyState >= 3) {
          if (playingFrom !== undefined && !probe.paused && probe.currentTime - playingFrom >= 0.5) return
          if (atTarget && lead(probe) >= Math.min(2.5, (duration - pos) * 0.75)) return
        }
        // A short buffer can still be playable. Only the detached, muted probe plays here.
        if (playingFrom === undefined && atTarget) {
          playingFrom = probe.currentTime
          void probe.play().catch(error => { denied = error.name === 'NotAllowedError' })
        }
      }
      await nap(150)
    }
    if (!sent) return '加载超时（' + probeTimeout / 1000 + ' 秒）'
    if (probe.seeking || probe.currentTime < pos - 0.65) return '无法定位到原播放进度'
    if (denied) return '浏览器阻止了静音试播'
    return '试播超时，原进度附近缓冲不足'
  } catch (error) {
    if (error instanceof DOMException && error.name === 'InvalidStateError') return '无法定位到原播放进度'
    console.warn('[SiteCraft] 备用源试播失败', error)
    return '无法启动试播'
  } finally {
    probe.pause()
    probe.removeAttribute('src')
    probe.load()
  }
}

type Outcome = 'ok' | 'gesture' | 'cancel' | { error: string }

async function change(job: Change, raw: string, undo = false): Promise<Outcome> {
  const { v, slot, valid, at, duration, rate, paused } = job
  if (!valid()) return 'cancel'
  const node = slot.node
  if (!undo && !slot.stream && node.src !== slot.url) return 'cancel'
  const start = performance.now()
  if (slot.sources) {
    if (!dash(v, { kind: undo ? 'restore' : 'switch', url: job.replacement, stream: !!slot.stream })) return 'cancel'
  } else {
    if (undo && node.src !== job.replacement) return 'cancel'
    node.setAttribute('src', undo ? slot.attr : raw)
    if (node !== v) v.load()
  }
  if (paused) v.pause()
  const end = start + (undo ? 15000 : 12000)
  let requested = false
  let playError: string | undefined
  if (!(undo && slot.stream)) {
    try { v.currentTime = at } catch { /* Retry when metadata arrives. */ }
  }
  while (performance.now() < end) {
    await nap(130)
    if (!valid() || (!slot.sources && node.src !== raw)) return 'cancel'
    if (v.error) return { error: loadError(v.error, httpStatus(raw, start)) }
    if (undo && slot.stream) {
      const state = dash(v, { kind: 'inspect' })
      if (!state || state.seeking || state.readyState < 2) continue
      if (paused ? state.paused && Math.abs(state.currentTime - at) <= 0.45 :
          !state.paused && state.currentTime - at > 0.45) return 'ok'
      continue
    }
    if (v.readyState < 1) continue
    if (!sameLength(duration, v.duration)) return { error: '视频时长与原片不符' }
    if (undo && slot.sources) {
      if (!v.currentSrc.startsWith('blob:')) continue
    } else if (v.currentSrc && v.currentSrc !== raw) return { error: '播放器切换到了其他地址' }
    if (!requested) {
      requested = true
      if (Math.abs(v.currentTime - at) > 0.45) v.currentTime = cap(at, v.duration)
      v.playbackRate = rate
      if (!paused && v.paused) void v.play().catch(error => { playError = error.name })
    }
    if (playError === 'NotAllowedError') return 'gesture'
    if (playError) return { error: '播放器无法开始播放' }
    if (v.seeking || v.readyState < 2) continue
    if (paused ? v.paused && Math.abs(v.currentTime - at) <= 0.45 :
        !v.paused && v.currentTime - at > 0.45) return 'ok'
  }
  return { error: v.seeking ? '无法定位到原播放进度' : '播放器加载超时' }
}

export async function replace(input: PlaybackJob, raw: string) {
  const { v, paused } = input
  const state = input.slot.stream ? dash(v, { kind: 'inspect' }) : v
  const cancelled = '播放器状态已变，已停止切换'
  if (!input.valid() || !state || state.paused !== paused || state.seeking || !media(raw)) return cancelled
  const job: Change = { ...input, at: state.currentTime, rate: state.playbackRate, replacement: raw }
  // Site players may call play() themselves when changing engines, including on rollback.
  const hold = () => { if (job.valid()) v.pause() }
  if (paused) v.addEventListener('play', hold)
  try {
    const result = await change(job, raw).catch(error => {
      console.warn('[SiteCraft] 播放器切换失败', error)
      return { error: '播放器切换失败' }
    })
    if (result === 'ok') return paused ? '已换源，保持暂停' : '已续播'
    if (result === 'gesture') return '新源已就绪，请点击播放'
    if (result === 'cancel' || !job.valid()) return cancelled
    // Only our own unchanged slot may be rolled back, never the next video.
    if (!job.slot.sources && job.slot.node.src !== raw) return result.error
    const restored = await change(job, job.slot.url, true).catch(() => null)
    if (restored === 'cancel') return cancelled
    if (restored === 'ok') return result.error + '，已恢复原视频'
    if (restored === 'gesture') return result.error + '，已还原地址，请点击播放'
    return result.error + '，原视频恢复失败'
  } finally {
    if (paused) v.removeEventListener('play', hold)
  }
}
