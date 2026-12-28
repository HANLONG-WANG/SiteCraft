import type { ReactElement } from 'react'
import { featureValues, optionKey, type FeatureMeta, type Settings } from './core/model'
import { Hint } from './Hint'

export function SettingSwitch({ storageKey, label, checked, disabled = false }: {
  storageKey: string, label: string, checked: boolean, disabled?: boolean
}) {
  return <button className="switch" role="switch" aria-label={label} aria-checked={checked}
    disabled={disabled} onClick={() => chrome.storage.local.set({ [storageKey]: !checked })}><span /></button>
}

export function FeatureSettings({ site, feature, settings }: {
  site: string, feature: FeatureMeta & { id: string }, settings: Settings
}) {
  const options = Object.entries(feature.options ?? {})
  const values = featureValues(settings, site, feature.id, feature)

  function rows(parent?: string): ReactElement[] {
    return options.filter(([, option]) =>
      option.parent === parent && (!option.visible || option.visible(values))
    ).map(([name, option]) => {
      const key = optionKey(site, feature.id, name)
      const children = rows(name)
      return <div key={name} className="setting">
        <div className="setting-row">
          <div className="flex items-center gap-1.5">
            <span id={key}>{option.label}</span>
            {option.hint && <Hint text={option.hint} />}
          </div>
          {option.choices
            ? <select aria-labelledby={key} value={String(values[name])}
                onChange={e => chrome.storage.local.set({ [key]: e.target.value })}>
                {Object.entries(option.choices).map(([value, text]) =>
                  <option key={value} value={value}>{text}</option>)}
              </select>
            : <SettingSwitch storageKey={key} label={option.label} checked={values[name] === true} />}
        </div>
        {children.length > 0 && <div className="subsettings" role="group" aria-labelledby={key}>
          {children}
        </div>}
      </div>
    })
  }

  return rows()
}
