import { enabled, featureKey, observeSettings, siteKey, type Feature } from './model'

export function start(site: string, features: Record<string, Feature>) {
  const running = new Map<string, () => void>()
  observeSettings(settings => {
    const active = enabled(settings, 'global') && enabled(settings, siteKey(site))
    for (const [id, feature] of Object.entries(features)) {
      const wanted = active && enabled(settings, featureKey(site, id), feature.defaultEnabled)
      const stop = running.get(id)
      try {
        if (wanted && !stop) running.set(id, feature.enable())
        if (!wanted && stop) {
          running.delete(id)
          stop()
        }
      } catch (error) {
        console.error(`[SiteCraft] ${site}/${id}`, error)
      }
    }
  })
}
