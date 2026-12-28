import { featureMessages, type PanelHandler } from '../../../../core/messages'
import type { FeatureValues } from '../../../../core/model'
import { choices, Detector, lead, media, sameLength } from './core'
import { detail, feed, origin, validId } from './routes'
import type { DetailRequest, RelayMessages } from './messages'
import { dash } from './dash'
import * as playback from './media'

function current() {
  if (!feed(location.href) || document.hidden) return
  const root = document.querySelector('[data-e2e="feed-active-video"][data-e2e-vid]')
  const id = root?.getAttribute('data-e2e-vid')
  if (!root || !validId(id)) return
  // Both xgplayer and douyin-player render videos. Ignore hidden preloads and thumbnails.
  const visible = Array.from(root.querySelectorAll('video')).filter(v => {
    const r = v.getBoundingClientRect()
    return r.width >= 100 && r.height >= 90 && r.right > 0 && r.left < innerWidth &&
      Math.min(r.bottom, innerHeight) - Math.max(0, r.top) >= Math.min(innerHeight, r.height) * 0.5
  })
  const v = visible.find(v => !v.paused && !v.ended) ?? visible[0]
  if (!v) return
  const stream = v.srcObject && !v.mediaKeys ? dash(v, { kind: 'inspect' }) : undefined
  return { v, id, root, url: stream?.url ?? v.currentSrc, stream, state: stream ?? v, ahead: stream?.ahead ?? lead(v) }
}
type Playing = NonNullable<ReturnType<typeof current>>

function blocked(info?: Playing, slot = info && playback.base(info.v, info.stream)) {
  if (!info) return '请在推荐页播放视频'
  const { v, state } = info
  if (v.mediaKeys) return '受保护的视频不支持换源'
  if (v.srcObject && !info.stream) return '当前流未提供可核对的点播信息'
  if (v.ended) return '视频已结束'
  if (!slot) return v.currentSrc.startsWith('blob:') ? '该播放器未提供可切换的备用源' : '未找到可替换的视频地址'
  if (v.error) return '原视频加载失败'
  if (state.seeking) return '正在定位播放进度'
  if (!Number.isFinite(state.duration)) return '正在读取视频时长'
  if (state.duration - state.currentTime < 3) return '视频即将结束'
  if (state.playbackRate <= 0) return '当前播放速度不支持换源'
  return ''
}

function fromDetail({ work, duration }: DetailRequest) {
  if (!detail(location.href, work)) return []
  const list = [...document.querySelectorAll<HTMLVideoElement>('.xgplayer video')].filter(v => {
    const r = v.getBoundingClientRect()
    const associated = v.closest('[data-e2e-vid]')?.getAttribute('data-e2e-vid')
    return (!associated || associated === work) && !v.srcObject && !v.mediaKeys &&
      r.width > 160 && r.height > 90 && r.right > 0 && r.bottom > 0 &&
      r.top < innerHeight && r.left < innerWidth && sameLength(duration, v.duration)
  })
  if (list.length !== 1) return []
  return [...new Set(playback.targets(list[0]).filter(raw => media(raw)))].slice(0, 8)
}

export default function startRelay(values: FeatureValues, key: string) {
  if (location.origin !== origin) return () => {}
  const detector = new Detector(values)
  const attempted = new Set<string>()
  const controller = new AbortController()
  const { signal } = controller
  let active: Playing | undefined
  let busy: ReturnType<typeof jobFor> | undefined
  let lastManual = -Infinity
  let status: { id: string, text: string } | undefined
  let notice: HTMLDivElement | undefined
  let timer: number
  const { requestBackground, listen } = featureMessages<RelayMessages>(key)

  function tell(id: string, text: string) {
    status = { id, text }
    if (document.hidden || !document.body || signal.aborted) return
    if (!notice) {
      notice = document.createElement('div')
      notice.setAttribute('role', 'status')
      notice.style.cssText = 'position:fixed;top:12%;left:50%;transform:translateX(-50%);z-index:2147483646;max-width:82vw;white-space:pre-line;overflow-wrap:anywhere;pointer-events:none;background:#1d1e28ed;color:white;font:14px/1.55 system-ui,sans-serif;padding:9px 15px;border:1px solid #ffffff30;border-radius:9px;box-shadow:0 4px 20px #0003'
    }
    notice.textContent = '换源 · ' + text
    document.body.append(notice)
    clearTimeout(timer)
    timer = window.setTimeout(() => notice?.remove(), 3800)
  }

  function stop() {
    if (!busy || busy.cancelled) return
    busy.cancelled = true
    if (busy.looking && chrome.runtime?.id) void requestBackground({ kind: 'cancel', work: busy.id })
  }

  function jobFor({ v, root, id, url, stream, state }: Playing, manual: boolean) {
    const slot = playback.base(v, stream)!
    const duration = state.duration
    const initial = state.currentTime
    const job = {
      v, id, duration, slot, paused: state.paused, cancelled: false, looking: false, committing: false,
      valid(now = current()): boolean {
        return !job.cancelled && slot.node.isConnected && v.contains(slot.node) && !v.mediaKeys &&
          now?.v === v && now.root === root && now.id === id && (!v.srcObject || !!stream)
      },
      keep(): boolean {
        const now = current()
        if (!now || !job.valid(now) || v.ended || v.error || now.url !== url ||
            (!stream && slot.node.src !== slot.url)) return false
        const s = now.state
        if (s.paused !== job.paused || s.seeking || !sameLength(duration, s.duration) ||
            (!manual && Math.abs(s.currentTime - initial) > 4)) return false
        return manual || !(s.readyState >= 3 && (s.currentTime - initial >= 1.6 || now.ahead >= 4))
      },
    }
    return job
  }

  async function rescue(info: Playing, manual: boolean, reason: string) {
    if (busy || (!manual && info.state.paused) || blocked(info)) return
    const { id, v, url } = info
    const job = jobFor(info, manual)
    busy = job
    attempted.add(id)
    if (attempted.size > 150) attempted.delete(attempted.values().next().value!)
    detector.reset()
    try {
      const native = job.slot.sources ?? playback.targets(v)
      const direct = job.slot.sources && info.stream?.protocol !== 'mp4' ? null : url
      let candidates = choices(direct, native)
      const needDetail = job.slot.sources ? !candidates.length :
        media(url)?.score !== 0 && !candidates.some(x => x.score <= 1)
      if (values.detail && needDetail) {
        tell(id, reason + '，正在用静音详情页查找备用源')
        job.looking = true
        const extra = await requestBackground({ kind: 'lookup', work: id, duration: job.duration, manual })
        job.looking = false
        if (Array.isArray(extra)) candidates = choices(direct, native.concat(extra))
      }
      if (!job.keep()) return
      if (!candidates.length) return tell(id, '没有不同的可用地址，可右键进入详情页')
      const failures: string[] = []
      for (const item of candidates.slice(0, 2)) {
        if (!job.keep()) return
        tell(id, '正在验证 ' + item.host)
        const failure = await playback.probeFailure(v, item.raw, job.keep, job.duration)
        if (!job.keep()) return
        if (failure) {
          failures.push(item.host + ' · ' + failure)
          continue
        }
        job.committing = true
        tell(id, '正在原进度切换')
        const result = await playback.replace(job, item.raw)
        if (!job.valid()) return
        return tell(id, result)
      }
      if (job.keep()) tell(id, failures.join('\n'))
    } catch (error) {
      if (job.valid()) {
        console.warn('[SiteCraft] 换源失败', error)
        tell(id, '尝试未完成，可右键进入详情页')
      }
    } finally {
      if (job.cancelled || (!job.committing && !job.keep())) {
        status = { id, text: '播放状态已变化，停止尝试' }
        notice?.remove()
      }
      busy = undefined
      detector.reset()
    }
  }

  function tick() {
    if (!chrome.runtime?.id) return dispose()
    if (document.hidden || (!values.automatic && !busy)) return
    if (busy) {
      if (busy.committing ? !busy.valid() : !busy.keep()) stop()
      return
    }
    const info = current()
    if (!info || info.id !== active?.id || info.v !== active.v || info.url !== active.url) {
      detector.reset()
      active = info
      if (info?.id !== status?.id) notice?.remove()
    }
    if (!info || attempted.has(info.id)) return
    const { state, ahead } = info
    const reason = detector.tick({
      eligible: !state.paused && !blocked(info), time: state.currentTime, now: performance.now(),
      rate: state.playbackRate, ready: state.readyState, ahead,
    })
    if (reason) void rescue(info, false, reason)
  }

  const panel: PanelHandler<RelayMessages['action']> = action => {
    const info = current()
    const slot = info && playback.base(info.v, info.stream)
    const block = blocked(info, slot)
    const canTry = () => !block && !busy && Date.now() - lastManual >= 12000
    if (action === 'manual' && info && canTry()) {
      lastManual = Date.now()
      void rescue(info, true, '手动换源')
    }
    const source = media(info?.url)
    const sourceLabel = info?.stream ? info.stream.protocol.toUpperCase() + ' · ' + source?.host :
      slot?.sources ? 'DASH (Blob)' : source?.host ??
      (info?.url.startsWith('blob:') ? '流式播放 (Blob)' : '未提供直连地址')
    const latest = info && status?.id === info.id ? status : undefined
    const tried = info && attempted.has(info.id)
    let message = info?.state.paused ? '已暂停' : values.automatic ? '监测中' : '自动换源已关闭'
    if (tried) message = latest?.text || '本条已尝试'
    if (block && !(tried && latest && info?.v.error)) message = block
    if (busy) message = latest?.text || '正在尝试…'
    const cooldown = Math.ceil((lastManual + 12000 - Date.now()) / 1000)
    const label = busy ? '正在尝试…' : cooldown > 0 ? cooldown + ' 秒后重试' : '立即尝试换源'
    return {
      fields: info ? { '当前视频源': sourceLabel, '已缓冲': info.ahead.toFixed(1) + ' 秒' } : undefined,
      status: message,
      hint: tried && !busy ? '本条已尝试，不再自动换源。仍可手动尝试。' : undefined,
      actions: [{ id: 'manual', label, disabled: !canTry() }],
    }
  }

  for (const name of ['pointerdown', 'keydown', 'wheel', 'touchstart']) {
    window.addEventListener(name, event => { if (event.isTrusted) stop() }, { signal, capture: true, passive: true })
  }
  document.addEventListener('seeking', event => {
    if (busy && !busy.committing && event.target === busy.v) stop()
  }, { signal, capture: true })
  document.addEventListener('visibilitychange', () => {
    detector.reset()
    if (document.hidden) stop()
  }, { signal })
  window.addEventListener('pagehide', stop, { signal })
  const disconnect = listen({ panel, background: fromDetail })
  const interval = window.setInterval(tick, 500)
  function dispose() {
    stop()
    controller.abort()
    clearInterval(interval)
    clearTimeout(timer)
    notice?.remove()
    disconnect()
  }
  return dispose
}
