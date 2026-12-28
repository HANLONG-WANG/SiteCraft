import type { BackgroundHandler } from '../../../../core/background'
import { enabled, optionKey, siteKey } from '../../../../core/model'
import { detail, feed, origin, validId } from './routes'
import { media, nap } from './core'
import { defaults } from './defaults'
import type { RelayMessages } from './messages'

interface Helper {
  owner: number
  windowId: number
  work: string
  id?: number
  claimed?: boolean
  cancelled?: boolean
}

let helper: Helper | undefined
let lastRequest = -Infinity
chrome.tabs.onActivated.addListener(({ tabId }) => {
  if (helper?.id === tabId) helper.claimed = true
})
chrome.tabs.onRemoved.addListener(id => {
  if (helper && (id === helper.id || id === helper.owner)) helper.cancelled = true
})

async function closeOwned(h: Helper) {
  if (h.claimed || h.id === undefined) return
  const tab = await chrome.tabs.get(h.id).catch(() => undefined)
  if (!tab || tab.active || h.claimed || tab.pinned || tab.windowId !== h.windowId) return
  // Leave login, verification and other redirects alone.
  if (tab.pendingUrl && !detail(tab.pendingUrl, h.work)) return
  if (detail(tab.url, h.work) || ((!tab.url || tab.url === 'about:blank') && detail(tab.pendingUrl, h.work))) {
    await chrome.tabs.remove(h.id)
  }
}

const lookup: BackgroundHandler<RelayMessages> = async (message, { tab, url, key, requestPage }) => {
  if (!feed(url) || !validId(message.work)) return []
  const { work } = message
  if (message.kind === 'cancel') {
    if (helper?.owner === tab.id && helper.work === work) helper.cancelled = true
    return []
  }
  const { duration, manual } = message
  if (message.kind !== 'lookup' || !Number.isFinite(duration) || duration <= 0 || duration > 86400 ||
      helper || Date.now() - lastRequest < 18000) return []
  const h: Helper = { owner: tab.id, windowId: tab.windowId, work }
  helper = h
  const ownerActive = async () => {
    const owner = await chrome.tabs.get(h.owner).catch(() => undefined)
    return owner?.active && owner.url && feed(owner.url) && !h.cancelled
  }
  try {
    const settings = await chrome.storage.local.get()
    const allowed = (name: 'automatic' | 'detail') =>
      enabled(settings, optionKey('douyin', 'relay', name), defaults[name])
    if (!enabled(settings, 'global') || !enabled(settings, siteKey('douyin')) || !enabled(settings, key) ||
        !allowed('detail') || (!manual && !allowed('automatic')) || !await ownerActive()) return []
    lastRequest = Date.now()
    // Mute before navigating, including when the site autoplays the detail video.
    const blank = await chrome.tabs.create({ url: 'about:blank', active: false, windowId: h.windowId })
    h.id = blank.id
    if (h.id === undefined || blank.active || h.claimed) return []
    await chrome.tabs.update(h.id, { muted: true })
    if (h.claimed) return []
    await chrome.tabs.update(h.id, { url: origin + '/video/' + work })
    const end = Date.now() + 11000
    let best: string[] = []
    while (!h.cancelled && !h.claimed && Date.now() < end) {
      await nap(380)
      if (h.claimed || !await ownerActive()) break
      const target = await chrome.tabs.get(h.id).catch(() => undefined)
      if (!target || target.active || target.pinned || h.claimed) break
      if (!detail(target.url, work)) continue
      // The new tab may still be registering its content scripts.
      const data = await requestPage(h.id, { work, duration }).catch(() => undefined)
      if (!Array.isArray(data)) continue
      const found = data.slice(0, 8).filter(raw => media(raw))
      if (found.length) best = found
      if (found.some(raw => media(raw)!.score <= 1)) break
    }
    return h.cancelled || h.claimed ? [] : best
  } finally {
    try {
      await closeOwned(h)
    } finally {
      helper = undefined
    }
  }
}

export default lookup
