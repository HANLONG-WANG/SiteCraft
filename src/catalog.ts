import type { FeatureMeta, Site } from './core/model'

const sites = import.meta.glob<Site>('./sites/*/site.json', { eager: true, import: 'default' })
const features = import.meta.glob<FeatureMeta>('./sites/*/features/*/meta.ts', { eager: true, import: 'default' })

export const catalog = Object.entries(sites).map(([path, site]) => {
  const id = path.split('/')[2]
  const items = Object.entries(features)
    .filter(([file]) => file.split('/')[2] === id)
    .map(([file, feature]) => ({ ...feature, id: file.split('/')[4] }))
  return { ...site, id, items }
}).filter(site => site.items.length)

export function matchesHost(host: string, pattern: string) {
  if (!pattern.startsWith('*.')) return host === pattern
  return host === pattern.slice(2) || host.endsWith(pattern.slice(1))
}
