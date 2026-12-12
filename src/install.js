let pending, registration
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone
function syncInstall() {
  const update = !!registration?.waiting && !!navigator.serviceWorker?.controller
  document.querySelector('#deviceHome i').hidden = !update
  const install = document.getElementById('installGame')
  if (!install) return
  install.hidden = !pending || installed()
  document.getElementById('applyUpdate').hidden = !update
  const note = document.getElementById('offlineInfo')
  if (location.protocol === 'file:') {
    note.textContent = '离线单文件版'
  } else {
    note.textContent = update
      ? '新版本已就绪，更新将返回首页。'
      : (registration?.active ? '已缓存，可离线飞行。' : '可从浏览器菜单添加到主屏幕。') +
        (installed()
          ? '已安装。'
          : pending
            ? ''
            : registration?.active
              ? '在浏览器菜单中选择「添加到主屏幕」。'
              : '')
  }
}
export function attachInstallButtons() {
  document.getElementById('installGame').onclick = async () => {
    const request = pending
    pending = undefined
    if (request) {
      try {
        await request.prompt()
      } catch {
        /* A browser may invalidate the request. */
      }
    }
    syncInstall()
  }
  document.getElementById('applyUpdate').onclick = () => {
    const worker = registration?.waiting
    if (!worker) return location.reload()
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true })
    worker.postMessage('activate')
  }
  syncInstall()
}
export function registerOffline() {
  if (!/^https?:$/.test(location.protocol)) return
  for (const [rel, href] of [
    ['manifest', 'manifest.webmanifest'],
    ['apple-touch-icon', 'icon-180.png'],
  ]) {
    const link = document.createElement('link')
    link.rel = rel
    link.href = './' + href
    document.head.appendChild(link)
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    pending = e
    syncInstall()
  })
  window.addEventListener('appinstalled', syncInstall)
  // Don't put the hot development server behind a cached copy of the game.
  if (!('serviceWorker' in navigator) || !document.querySelector('meta[name="skyline-build"]')) return
  navigator.serviceWorker
    .register('./sw.js', { scope: './', updateViaCache: 'none' })
    .then((reg) => {
      registration = reg
      const track = () => reg.installing?.addEventListener('statechange', syncInstall)
      reg.addEventListener('updatefound', track)
      track()
      syncInstall()
      navigator.serviceWorker.ready.then(syncInstall)
    })
    .catch(() => {
      /* Private browsing and embedded previews can disable offline storage. */
    })
}
