// Use the viewport as the final authority. ScreenOrientation.lock is optional.
export const landscapeGate = matchMedia(
  '(orientation: portrait) and (any-pointer: coarse), (orientation: portrait) and (max-width: 1024px)',
)
export const touchDevice = matchMedia('(any-pointer: coarse)')
export const isFullscreen = () => !!(document.fullscreenElement || document.webkitFullscreenElement)

export function canFullscreen() {
  const root = document.documentElement
  return !!(
    (document.fullscreenEnabled && root.requestFullscreen) ||
    (document.webkitFullscreenEnabled && root.webkitRequestFullscreen)
  )
}
export function fullscreenHint() {
  if (navigator.standalone || matchMedia('(display-mode: standalone)').matches)
    return '已从主屏幕打开，游戏正在使用整个可用画面。'
  if (/iPhone|iPad|iPod/.test(navigator.userAgent))
    return '当前浏览器无法直接全屏。用 Safari 打开游戏，点「分享」→「添加到主屏幕」。如有「作为网页 App 打开」选项，请开启它，再从主屏幕启动。'
  if (canFullscreen()) return '浏览器没有允许全屏，请检查网站权限，或直接横屏飞行。'
  return '当前浏览器不支持网页全屏。可从浏览器菜单将游戏安装到主屏幕后打开。'
}
export async function fullscreen() {
  if (!canFullscreen()) return false
  try {
    if (isFullscreen()) {
      await (document.exitFullscreen ?? document.webkitExitFullscreen).call(document)
    } else {
      const root = document.documentElement
      const request = (document.fullscreenEnabled && root.requestFullscreen) || root.webkitRequestFullscreen
      await request.call(root)
      if (touchDevice.matches) {
        try {
          await window.screen.orientation?.lock?.('landscape')
        } catch {
          /* Rotation prompt stays available. */
        }
      }
    }
    return true
  } catch {
    return false
  }
}

// WebKit can still start browser magnification with two thumbs on separate
// controls. Cancel native gestures, leaving pointer events to the camera and stick.
export function guardGestures(game) {
  const cancel = (e) => {
    if (e.cancelable) e.preventDefault()
  }
  const opts = { passive: false, capture: true }
  for (const event of ['gesturestart', 'gesturechange', 'gestureend'])
    game.addEventListener(event, cancel, opts)
  for (const event of ['touchstart', 'touchmove']) {
    game.addEventListener(
      event,
      (e) => {
        if (e.touches.length > 1 || e.target.closest('#pad, #lever, #look')) cancel(e)
      },
      opts,
    )
  }
  game.addEventListener('contextmenu', (e) => {
    if (e.target.closest('#pad, #lever, #look')) cancel(e)
  })
}
