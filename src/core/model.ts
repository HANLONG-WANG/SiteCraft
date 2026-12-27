export interface Site {
  name: string
  hosts: string[]
  icon?: string
}

export interface Feature {
  name: string
  description: string
  defaultEnabled?: boolean
  enable: () => () => void
}

export function defineFeature(feature: Feature) {
  return feature
}

export type Settings = Record<string, unknown>
export const siteKey = (id: string) => `site:${id}`
export const featureKey = (id: string, feature: string) => `feature:${id}:${feature}`
export const enabled = (settings: Settings, key: string, fallback = true) =>
  (settings[key] ?? fallback) === true

export function observeSettings(update: (settings: Settings) => void) {
  function read() {
    void chrome.storage.local.get().then(update)
  }
  chrome.storage.local.onChanged.addListener(read)
  read()
  return () => chrome.storage.local.onChanged.removeListener(read)
}
