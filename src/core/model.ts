export interface Site {
  name: string
  hosts: string[]
  icon?: string
}

type Option =
  | { label: string, default: boolean, choices?: never }
  | { label: string, default: string, choices: Record<string, string> }

export type FeatureValues = Record<string, boolean | string>

export interface Feature {
  name: string
  description: string
  defaultEnabled?: boolean
  options?: Record<string, Option>
  enable: (values: FeatureValues) => () => void
}

export function defineFeature(feature: Feature) {
  return feature
}

export type Settings = Record<string, unknown>
export const siteKey = (id: string) => `site:${id}`
export const featureKey = (id: string, feature: string) => `feature:${id}:${feature}`
export const optionKey = (site: string, feature: string, key: string) =>
  `option:${site}:${feature}:${key}`

export function optionValue(settings: Settings, key: string, option: Option) {
  const value = settings[key]
  if (option.choices) {
    return typeof value === 'string' && Object.hasOwn(option.choices, value) ? value : option.default
  }
  return typeof value === 'boolean' ? value : option.default
}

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
