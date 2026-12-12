// Use the viewport as the final authority. ScreenOrientation.lock is optional.
export const landscapeGate = matchMedia(
  '(orientation: portrait) and (any-pointer: coarse), (orientation: portrait) and (max-width: 1024px)',
)
export const touchDevice = matchMedia('(any-pointer: coarse)')
export function canFullscreen() {
  return document.fullscreenEnabled && !!document.documentElement.requestFullscreen
}
export async function fullscreen() {
  if (!canFullscreen()) return false
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen()
    } else {
      await document.documentElement.requestFullscreen()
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
