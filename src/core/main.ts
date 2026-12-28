// Only lifecycle signals cross into MAIN. Settings and Chrome APIs stay isolated.
export function registerMain(key: string, enable: () => () => void) {
  let dispose: (() => void) | undefined
  window.addEventListener(`sitecraft:${key}:start`, () => { dispose ??= enable() })
  window.addEventListener(`sitecraft:${key}:stop`, () => {
    const stop = dispose
    dispose = undefined
    stop?.()
  })
  window.dispatchEvent(new Event(`sitecraft:${key}:ready`))
}

export function startMain(key: string) {
  // The two worlds may initialize in either order at document_start.
  const start = () => window.dispatchEvent(new Event(`sitecraft:${key}:start`))
  window.addEventListener(`sitecraft:${key}:ready`, start)
  start()
  return () => {
    window.removeEventListener(`sitecraft:${key}:ready`, start)
    window.dispatchEvent(new Event(`sitecraft:${key}:stop`))
  }
}
