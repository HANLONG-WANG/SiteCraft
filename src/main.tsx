import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowUpRight, Globe, Monitor, Moon, Search, Sun } from 'lucide-react'
import { catalog, matchesHost } from './catalog'
import { enabled, featureKey, observeSettings, siteKey, type Settings } from './core/model'
import './style.css'

const popup = location.pathname === '/popup.html'
const themes = [
  { id: 'system', label: '跟随系统', Icon: Monitor },
  { id: 'light', label: '浅色', Icon: Sun },
  { id: 'dark', label: '深色', Icon: Moon },
]

function Toggle({ label, checked, onToggle, disabled = false }: {
  label: string, checked: boolean, onToggle: () => void, disabled?: boolean
}) {
  return <button className="switch" role="switch" aria-label={label} aria-checked={checked}
    disabled={disabled} onClick={onToggle}><span /></button>
}

function App() {
  const [settings, setSettings] = useState<Settings>()
  const [host, setHost] = useState<string>()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('全部网站')
  useEffect(() => observeSettings(setSettings), [])
  useEffect(() => {
    if (popup) chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
      const url = tab?.url && new URL(tab.url)
      setHost(url && /^https?:$/.test(url.protocol) ? url.hostname : '')
    })
  }, [])

  if (!settings || (popup && host === undefined)) return null
  const globalOn = enabled(settings, 'global')
  const theme = String(settings.theme ?? 'system')
  function toggle(key: string, label: string, disabled = false, fallback = true) {
    const checked = enabled(settings!, key, fallback)
    return <Toggle label={label} checked={checked} disabled={disabled}
      onToggle={() => chrome.storage.local.set({ [key]: !checked })} />
  }

  const term = query.trim().toLowerCase()
  const visible = catalog.flatMap(site => {
    if (popup && !site.hosts.some(pattern => matchesHost(host!, pattern))) return []
    const siteOn = enabled(settings, siteKey(site.id))
    if (filter !== '全部网站' && siteOn !== (filter === '已启用')) return []
    const match = [site.name, ...site.hosts].some(value => value.toLowerCase().includes(term))
    const items = site.items.filter(item => match ||
      (item.name + item.description).toLowerCase().includes(term))
    if (!items.length) return []
    return <section key={site.id} className="card">
      <div className="row site">
        <div className="badge">{site.icon ? <img src={site.icon} alt="" /> : <Globe size={21} />}</div>
        <div className="flex-1 min-w-0"><h2>{site.name}</h2><p>{host || site.hosts.join(' · ')}</p></div>
        {toggle(siteKey(site.id), site.name, !globalOn)}
      </div>
      {items.map(item => <div className="row feature" key={item.id}>
        <div className="flex-1 min-w-0"><h3>{item.name}</h3><p>{item.description}</p></div>
        {toggle(featureKey(site.id, item.id), site.name + ' · ' + item.name,
          !globalOn || !siteOn, item.defaultEnabled)}
      </div>)}
    </section>
  })
  return <div className={popup ? 'popup' : 'options'} data-theme={theme}>
    <header>
      <div className="bar flex items-center">
        <img src="/logo.svg" width="32" height="32" alt="" /><strong>SiteCraft</strong>
        <div className="ml-auto flex items-center gap-3">
          {!popup && <div className="theme flex" role="group" aria-label="外观">
            {themes.map(({ id, label, Icon }) => <button key={id} title={label} aria-label={label}
              aria-pressed={theme === id} onClick={() => chrome.storage.local.set({ theme: id })}>
              <Icon size={16} />
            </button>)}
          </div>}
          <span className="font-medium">全局开关</span>{toggle('global', '全局开关')}
        </div>
      </div>
    </header>
    <main>
      {!popup && <>
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <h1>网站管理</h1>
          <label className="search flex items-center gap-2.5">
            <Search size={17} />
            <input type="search" placeholder="搜索网站或功能" aria-label="搜索网站或功能"
              value={query} onChange={e => setQuery(e.target.value)} />
          </label>
        </div>
        <nav className="flex gap-7" aria-label="按网站开关筛选">
          {['全部网站', '已启用', '已停用'].map(name =>
            <button key={name} aria-pressed={filter === name} onClick={() => setFilter(name)}>
              {name}{name === '全部网站' && <span>{catalog.length}</span>}
            </button>)}
        </nav>
      </>}
      <div className="grid gap-4">
        {visible.length ? visible : <div className="empty card">
          <img src="/empty.svg" alt="" />
          <h2>{popup ? '当前页面暂无适配功能' : !catalog.length ? '暂无适配网站' :
            term ? '未找到匹配的网站或功能' : `暂无${filter}的网站`}</h2>
          {!popup && !catalog.length && <p>添加首个网站后，就能在这里管理它的功能。</p>}
        </div>}
      </div>
    </main>
    {popup && <button className="manage flex items-center justify-between"
      onClick={() => chrome.runtime.openOptionsPage()}>管理全部功能<ArrowUpRight size={17} /></button>}
  </div>
}

createRoot(document.getElementById('root')!).render(<App />)
