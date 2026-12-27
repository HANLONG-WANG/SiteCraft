import {
  enabled, featureKey, observeSettings, optionKey, optionValue, siteKey,
  type Feature, type FeatureValues,
} from './model'

export function start(site: string, features: Record<string, Feature>) {
  const running = new Map<string, { stop: () => void, values: FeatureValues }>()
  observeSettings(settings => {
    const active = enabled(settings, 'global') && enabled(settings, siteKey(site))
    for (const [id, feature] of Object.entries(features)) {
      const wanted = active && enabled(settings, featureKey(site, id), feature.defaultEnabled)
      const current = running.get(id)
      const values = Object.fromEntries(Object.entries(feature.options ?? {}).map(([key, option]) =>
        [key, optionValue(settings, optionKey(site, id, key), option)]))
      if (wanted && current && Object.keys(values).every(key => values[key] === current.values[key])) continue
      try {
        if (current) {
          running.delete(id)
          current.stop()
        }
        if (wanted) running.set(id, { stop: feature.enable(values), values })
      } catch (error) {
        console.error(`[SiteCraft] ${site}/${id}`, error)
      }
    }
  })
}
