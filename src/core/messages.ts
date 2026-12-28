export interface PanelState<Action extends string = string> {
  fields?: Record<string, string>
  status: string
  hint?: string
  actions?: { id: Action, label: string, disabled?: boolean }[]
}

export interface Exchange<Request = unknown, Reply = unknown> {
  request: Request
  reply: Reply
}

export interface Protocol {
  action: string
  worker: Exchange
  page: Exchange
}

export interface PanelOnly<Action extends string> {
  action: Action
  worker: Exchange<never, never>
  page: Exchange<never, never>
}

export function readPanel(tabId: number, key: string, action?: string): Promise<PanelState> {
  return chrome.tabs.sendMessage(tabId, { key, target: 'panel', action }, { frameId: 0 })
}

export type PanelHandler<Action extends string> = (action?: Action) => PanelState<Action>

// Bind a feature's protocol once. Individual calls cannot choose their own response type.
export function featureMessages<P extends Protocol>(key: string) {
  function requestBackground(payload: P['worker']['request']): Promise<P['worker']['reply'] | null> {
    return chrome.runtime.sendMessage({ key, target: 'worker', payload })
  }

  function listen(handlers: {
    panel?: PanelHandler<P['action']>
    background?: (payload: P['page']['request']) => P['page']['reply']
  }) {
    const listener: Parameters<typeof chrome.runtime.onMessage.addListener>[0] = (message, sender, reply) => {
      if (sender.id !== chrome.runtime.id || message?.key !== key) return
      if (message.target === 'panel' && sender.url === chrome.runtime.getURL('popup.html')) {
        reply(handlers.panel?.(message.action))
      }
      if (message.target === 'page' && !sender.tab && sender.url === chrome.runtime.getURL('background.js')) {
        reply(handlers.background?.(message.payload))
      }
    }
    chrome.runtime.onMessage.addListener(listener)
    return () => chrome.runtime.onMessage.removeListener(listener)
  }

  return { requestBackground, listen }
}
