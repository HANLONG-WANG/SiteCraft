import {
  enabled, featureKey, featureValues, observeSettings, siteKey,
  type FeatureMeta, type FeatureValues,
} from './model'
import { startMain } from './main'

interface RuntimeFeature extends FeatureMeta {
  main: boolean
  enable?: (values: FeatureValues, key: string) => () => void
}

function activate(feature: RuntimeFeature, values: FeatureValues, key: string) {
  const stopMain = feature.main ? startMain(key) : undefined
  try {
    const stopContent = feature.enable?.(values, key)
    return () => {
      try { stopContent?.() } finally { stopMain?.() }
    }
  } catch (error) {
    stopMain?.()
    throw error
  }
}

export function start(site: string, features: Record<string, RuntimeFeature>) {
  const running = new Map<string, { stop: () => void, values: FeatureValues }>()
  observeSettings(settings => {
    const active = enabled(settings, 'global') && enabled(settings, siteKey(site))
    for (const [id, feature] of Object.entries(features)) {
      const key = featureKey(site, id)
      const wanted = active && enabled(settings, key, feature.defaultEnabled)
      const current = running.get(id)
      const values = featureValues(settings, site, id, feature)
      if (wanted && current && Object.keys(values).every(key => values[key] === current.values[key])) continue
      try {
        if (current) {
          running.delete(id)
          current.stop()
        }
        if (wanted) running.set(id, { stop: activate(feature, values, key), values })
      } catch (error) {
        console.error(`[SiteCraft] ${site}/${id}`, error)
      }
    }
  })
}
