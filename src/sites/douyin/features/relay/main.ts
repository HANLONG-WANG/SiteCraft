import { streamControls } from './stream'
import { feed } from './routes'
import { media } from './core'
import { request, response, type Command, type StreamState } from './dash'

// The page owns the MediaSource. Ask its player to switch engines instead of
// assigning video.src, which would detach the stream and invalidate its Blob URL.
interface Source { src: string }
interface Player {
  video: HTMLVideoElement
  config: { vid: string, downgradeUrl: Source[] }
  plugins?: {
    dashplugin?: {
      config: { defaultFormat: string, mp4Opts?: { mp4List: { url: Source[] }[] } }
      changeKernal: (start: boolean, next: boolean, type: string) => void
    }
  }
}

// MAIN world. Only operate on the active work, never a preloaded player.
export default function installDashBridge() {
  const stream = streamControls()
  const switched = new WeakMap<HTMLVideoElement, { player: Player, url: string, work: string }>()
  function onRequest(event: Event) {
    const v = event.target
    if (!(v instanceof HTMLVideoElement) || !feed(location.href) || v.mediaKeys) return
    const work = v.closest('[data-e2e="feed-active-video"]')?.getAttribute('data-e2e-vid')
    const message: Command = (event as CustomEvent).detail
    if (!work || !message) return
    const reply = (result: string[] | StreamState | boolean) => {
      v.dispatchEvent(new CustomEvent(response, { detail: JSON.stringify(result) }))
    }
    if (message.kind === 'inspect' || ('stream' in message && message.stream)) {
      const result = stream(v, work, message.kind, message.kind === 'inspect' ? '' : message.url)
      if (result) reply(result)
      return
    }
    const player = (window as Window & { player?: Player }).player
    if (v.srcObject || player?.video !== v || player.config?.vid !== work) return
    const plugin = player.plugins?.dashplugin
    const mp4 = plugin?.config?.mp4Opts?.mp4List?.[0]
    if (!plugin || typeof plugin.changeKernal !== 'function' || !Array.isArray(mp4?.url)) return
    if (message.kind === 'restore') {
      const previous = switched.get(v)
      if (previous?.player !== player || previous.work !== work || previous.url !== message.url) return
      switched.delete(v)
      plugin.config.defaultFormat = 'dash'
      plugin.changeKernal(true, false, 'DASH')
      reply(true)
      return
    }
    if (plugin.config.defaultFormat !== 'dash' || !v.currentSrc.startsWith('blob:')) return
    if (message.kind === 'sources') {
      reply(mp4.url.map(source => source.src).filter(url => media(url)))
      return
    }
    if (message.kind !== 'switch' || !media(message.url)) return
    const original = mp4.url
    const fallback = player.config.downgradeUrl
    const chosen = [{ src: message.url }]
    switched.set(v, { player, work, url: message.url })
    try {
      mp4.url = player.config.downgradeUrl = chosen
      plugin.config.defaultFormat = 'mp4'
      plugin.changeKernal(true, false, 'dash_mp4_2')
      reply(true)
    } finally {
      // Keep the site's original fallback list for subsequent loads.
      mp4.url = original
      player.config.downgradeUrl = fallback
    }
  }
  window.addEventListener(request, onRequest, true)
  return () => window.removeEventListener(request, onRequest, true)
}
