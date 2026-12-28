export interface Site {
  name: string
  hosts: string[]
  icon?: string
  hostPermissions?: string[]
}

type Option = (
  | { label: string, default: boolean, choices?: never }
  | { label: string, default: string, choices: Record<string, string> }
) & { parent?: string, hint?: string, visible?: (values: FeatureValues) => boolean }

export type FeatureValues = Record<string, boolean | string>

export interface FeatureMeta {
  name: string
  description: string
  defaultEnabled?: boolean
  options?: Record<string, Option>
  showPanel?: (url: URL) => boolean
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

export function featureValues(settings: Settings, site: string, id: string, feature: FeatureMeta): FeatureValues {
  return Object.fromEntries(Object.entries(feature.options ?? {}).map(([key, option]) =>
    [key, optionValue(settings, optionKey(site, id, key), option)]))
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
