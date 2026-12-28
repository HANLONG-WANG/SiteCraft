import type { Protocol } from './messages'

export type BackgroundHandler<P extends Protocol> = (payload: P['worker']['request'], context: {
  key: string
  tab: chrome.tabs.Tab & { id: number }
  url: string
  requestPage: (tabId: number, payload: P['page']['request']) => Promise<P['page']['reply']>
}) => Promise<P['worker']['reply']>

// Called synchronously at service worker startup for each bundled feature.
export function registerBackground<P extends Protocol>(key: string, handler: BackgroundHandler<P>) {
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (message?.target !== 'worker' || message.key !== key || sender.id !== chrome.runtime.id ||
        sender.frameId !== 0 || !sender.url || sender.tab?.id === undefined) return
    const tab = { ...sender.tab, id: sender.tab.id }
    handler(message.payload, {
      key, tab, url: sender.url,
      requestPage: (tabId, payload) =>
        chrome.tabs.sendMessage(tabId, { key, target: 'page', payload }, { frameId: 0 }),
    }).then(reply, error => {
      console.error('[SiteCraft]', key, error)
      reply(null)
    })
    return true
  })
}
