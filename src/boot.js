import { landscapeGate, fullscreen, canFullscreen } from './display.js'
import { registerOffline } from './install.js'

const game = document.getElementById('game')
const notice = document.getElementById('rotateNotice')
const full = document.getElementById('rotateFull')
const hint = document.getElementById('rotateHint')
let started = false
function orient() {
  const blocked = landscapeGate.matches
  game.inert = blocked
  game.hidden = blocked
  notice.hidden = !blocked
  full.hidden = !canFullscreen()
  const fullLabel = document.fullscreenElement ? '退出全屏' : '全屏打开'
  full.lastChild.textContent = fullLabel
  const toggle = document.getElementById('fullscreen')
  if (toggle) toggle.textContent = document.fullscreenElement ? '退出全屏' : '进入全屏'
  if (blocked) {
    hint.textContent =
      game.dataset.screen === 'flight' && game.dataset.state === 'flying'
        ? '飞行已暂停，横过设备后可继续'
        : '将设备横过来，进入高山海湾'
  } else if (!started) {
    started = true
    // The WebGL world and its textures are only needed after the first rotation.
    import('./main.js').catch((error) => {
      console.error(error)
      const message = document.querySelector('#loading span')
      if (!message.textContent.includes('WebGL')) message.textContent = '启动失败，请刷新后重试。'
    })
  }
}
full.onclick = async () => {
  const ok = await fullscreen()
  if (landscapeGate.matches)
    hint.textContent = ok ? '请关闭系统的竖屏锁定，再将设备横过来' : '浏览器未允许全屏，直接横过设备即可'
}
landscapeGate.addEventListener('change', orient)
document.addEventListener('fullscreenchange', orient)
registerOffline()
orient()
