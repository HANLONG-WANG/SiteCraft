import { lead, media, sameLength } from './core.ts'
import type { StreamState } from './dash'

interface Source { src: string }
interface PlaybackConfig {
  protocol: string
  url: string
  urlList: Source[]
  startTime: number
}

interface StreamPlayer {
  video: HTMLVideoElement
  isLive: boolean
  baseConfig: PlaybackConfig & {
    mediaInfo: { id: string, duration: number }
    degrade?: { sourceList?: Source[] }
    replaceVideo?: boolean
  }
  currentSrc: string
  currentTime: number
  duration: number
  readyState: number
  buffered: TimeRanges
  paused: boolean
  seeking: boolean
  playbackRate: number
  changeCore: (type: 'media' | 'mediastream', config: { baseConfig: PlaybackConfig }) => void
}

// Douyin renders some VODs through a MediaStream. The element reports Infinity
// and no buffered ranges. Only the matched player's own timeline is meaningful.
export function streamState(player: StreamPlayer, work: string): StreamState | undefined {
  const config = player.baseConfig
  const info = config?.mediaInfo
  if (player.isLive !== false || info?.id !== work || !sameLength(info.duration, player.duration) ||
      !['dash', 'mp4'].includes(config.protocol) || !media(player.currentSrc) ||
      typeof player.changeCore !== 'function' || config.replaceVideo) return
  const sources = config.degrade?.sourceList ?? (config.protocol === 'mp4' ? config.urlList : [])
  return {
    url: player.currentSrc, protocol: config.protocol, sources: sources.map(s => s.src).filter(raw => media(raw)),
    duration: player.duration, currentTime: player.currentTime, readyState: player.readyState,
    paused: player.paused, seeking: player.seeking, playbackRate: player.playbackRate, ahead: lead(player),
  }
}

export function streamControls() {
  const previous = new WeakMap<HTMLVideoElement, {
    player: StreamPlayer, work: string, replacement: string, original: PlaybackConfig
  }>()
  return (v: HTMLVideoElement, work: string, action: 'inspect' | 'switch' | 'restore', url: string) => {
    const player = (window as Window & { player?: StreamPlayer }).player
    if (!player || player.video !== v || player.baseConfig?.mediaInfo?.id !== work || player.isLive !== false) return
    if (action === 'restore') {
      const saved = previous.get(v)
      if (!saved || saved.player !== player || saved.work !== work || saved.replacement !== url ||
          player.baseConfig.url !== url) return
      previous.delete(v)
      player.changeCore('mediastream', { baseConfig: saved.original })
      return true
    }
    if (!v.srcObject) return
    const state = streamState(player, work)
    if (action === 'inspect') return state
    if (!state || !media(url) || state.paused || state.seeking) return
    const { protocol, urlList, url: originalUrl } = player.baseConfig
    const startTime = state.currentTime
    previous.set(v, { player, work, replacement: url, original: { protocol, urlList, url: originalUrl, startTime } })
    const source = player.baseConfig.degrade?.sourceList?.find(s => s.src === url) ?? { src: url }
    player.changeCore('media', { baseConfig: { protocol: 'mp4', url, urlList: [source], startTime } })
    return true
  }
}
