import { useEffect, useState } from 'react'
import { Hint } from './Hint'
import { readPanel, type PanelState } from './core/messages'

export function FeaturePanel({ tabId, feature }: { tabId: number, feature: string }) {
  const [state, setState] = useState<PanelState>()
  const [action, setAction] = useState<string>()

  useEffect(() => {
    let disposed = false
    let timer: number
    async function refresh() {
      const next = await readPanel(tabId, feature, action).catch(() => undefined)
      if (disposed) return
      setState(next ?? { status: '未连接到当前页面，请刷新网页' })
      if (action) setAction(undefined)
      else timer = window.setTimeout(refresh, 1000)
    }
    void refresh()
    return () => {
      disposed = true
      clearTimeout(timer)
    }
  }, [tabId, feature, action])

  if (!state) return null
  return <div className="live-panel">
    {state.fields && <dl>
      {Object.entries(state.fields).map(([label, value]) =>
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>}
    <div className="flex items-center gap-3">
      <span className="flex flex-1 min-w-0 items-center gap-1.5">
        <span role="status">{state.status}</span>
        {state.hint && <Hint text={state.hint} />}
      </span>
      {state.actions?.map(item =>
        <button key={item.id} disabled={!!action || item.disabled}
          onClick={() => setAction(item.id)}>{item.label}</button>)}
    </div>
  </div>
}
