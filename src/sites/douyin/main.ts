declare global { interface Window { navigation: EventTarget } }
export {}

// Run in the page world so dynamically created frames and window.open are intercepted
// before Chrome hands a custom protocol to the desktop.
function isAppLink(value: unknown) {
  return /^\s*(?:douyin[\w+.-]*|snssdk\d+|aweme[\w+.-]*|bytedance|bitbrowser|iesdouyin):/i.test(String(value))
}

function intercept() {
  const controller = new AbortController()
  const options = { capture: true, signal: controller.signal }
  window.navigation.addEventListener('navigate', event => {
    const { destination } = event as Event & { destination: { url: string } }
    if (isAppLink(destination.url)) event.preventDefault()
  }, options)
  document.addEventListener('click', event => {
    const link = event.composedPath().find(node => node instanceof HTMLAnchorElement)
    if (link && isAppLink(link.href)) event.preventDefault()
  }, options)

  const open = window.open
  const guardedOpen: typeof open = (...args) => isAppLink(args[0]) ? null : open.apply(window, args)
  window.open = guardedOpen

  const frame = HTMLIFrameElement.prototype
  const src = Object.getOwnPropertyDescriptor(frame, 'src')!
  function setSource(this: HTMLIFrameElement, value: string) {
    if (!isAppLink(value)) src.set!.call(this, value)
  }
  Object.defineProperty(frame, 'src', { ...src, set: setSource })
  const setAttribute = Element.prototype.setAttribute
  function setFrameAttribute(this: HTMLIFrameElement, name: string, value: string) {
    if (name.toLowerCase() !== 'src' || !isAppLink(value)) setAttribute.call(this, name, value)
  }
  frame.setAttribute = setFrameAttribute

  return () => {
    controller.abort()
    if (window.open === guardedOpen) window.open = open
    if (Object.getOwnPropertyDescriptor(frame, 'src')?.set === setSource) {
      Object.defineProperty(frame, 'src', src)
    }
    if (frame.setAttribute === setFrameAttribute) Reflect.deleteProperty(frame, 'setAttribute')
  }
}

let restore: (() => void) | undefined
window.addEventListener('sitecraft:douyin:block', () => { restore ??= intercept() })
window.addEventListener('sitecraft:douyin:allow', () => {
  restore?.()
  restore = undefined
})
