import type { FeatureValues } from '../../../../core/model'

const nextEpisode = '[data-uia="next-episode-seamless-button"], [data-uia="next-episode-seamless-button-draining"]'
const skip = '.watch-video--skip-content-button, [data-uia="player-skip-intro"], [data-uia="player-skip-recap"]'

function action(button: HTMLElement) {
  if (button.matches(nextEpisode)) return 'credits'
  const hint = [button.dataset.uia, button.getAttribute('aria-label'), button.textContent].join(' ')
  if (/recap|前情|回顾|回顧|あらすじ|résumé|resumen|rückblick/i.test(hint)) return 'recap'
  if (/intro|片头|片頭|开场|開場|オープニング|イントロ|오프닝|générique|abertura/i.test(hint)) return 'intro'
}

export default function enable(values: FeatureValues) {
  let pending: { button: HTMLElement, kind: string, due: number } | undefined
  function check() {
    if (!location.pathname.startsWith('/watch/')) {
      pending = undefined
      return
    }
    for (const button of document.querySelectorAll<HTMLElement>(`${skip}, ${nextEpisode}`)) {
      if (button.matches(':disabled, [aria-disabled=true]') || !button.getClientRects().length ||
          getComputedStyle(button).visibility !== 'visible') continue
      const kind = action(button)
      if (!kind || !values[kind]) continue
      if (pending?.button !== button || pending.kind !== kind) {
        pending = { button, kind, due: performance.now() + Number(values.delay) * 1000 }
      }
      if (performance.now() >= pending.due) {
        pending.due = Infinity
        button.click()
      }
      return
    }
    pending = undefined
  }
  check()
  const timer = window.setInterval(check, 400)
  return () => clearInterval(timer)
}
