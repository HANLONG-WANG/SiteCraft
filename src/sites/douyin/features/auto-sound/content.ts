export default function enable() {
  const controller = new AbortController()
  const options = { capture: true, signal: controller.signal }
  const handled = new WeakMap<HTMLVideoElement, string>()
  let needsGesture = false

  function openSound() {
    if (document.hidden) return
    if (needsGesture && !navigator.userActivation.hasBeenActive) return
    // Ignore offscreen preloads and smaller previews alongside the main player.
    let video: HTMLVideoElement | undefined
    let largest = 0
    for (const candidate of document.querySelectorAll('video')) {
      if (candidate.paused || candidate.ended) continue
      const rect = candidate.getBoundingClientRect()
      const width = Math.min(innerWidth, rect.right) - Math.max(0, rect.left)
      const height = Math.min(innerHeight, rect.bottom) - Math.max(0, rect.top)
      if (width > 0 && height > 0 && width * height > largest) {
        largest = width * height
        video = candidate
      }
    }
    if (!video) return
    // A CDN switch changes currentSrc but should preserve the user's mute choice.
    const work = video.closest('[data-e2e-vid]')?.getAttribute('data-e2e-vid') || video.currentSrc
    if (handled.get(video) === work) return
    handled.set(video, work)
    if (!video.muted && video.volume > 0) return
    const volume = video.volume
    if (!volume) video.volume = 0.5
    video.muted = false
    if (video.paused) {
      // Chrome can immediately pause muted autoplay when the track becomes audible.
      needsGesture = true
      handled.delete(video)
      video.muted = true
      video.volume = volume
      void video.play().catch(error => {
        if (error.name !== 'AbortError') console.warn('[SiteCraft] 恢复静音播放失败', error)
      })
    }
  }

  for (const event of ['playing', 'visibilitychange', 'scrollend', 'pointerup', 'keydown']) {
    document.addEventListener(event, openSound, options)
  }
  openSound()
  return () => controller.abort()
}
