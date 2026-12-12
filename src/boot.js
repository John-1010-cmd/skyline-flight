import {
  landscapeGate,
  fullscreen,
  isFullscreen,
  fullscreenHint,
  guardGestures,
  touchDevice,
} from './display.js'
import { registerOffline } from './install.js'

const game = document.getElementById('game')
const notice = document.getElementById('rotateNotice')
const full = document.getElementById('rotateFull')
const hint = document.getElementById('rotateHint')
let started = false
guardGestures(game)
function syncFullscreen() {
  const active = isFullscreen()
  const label = active ? '退出全屏' : '进入全屏'
  full.lastChild.textContent = active ? label : '全屏打开'
  for (const btn of [full, document.getElementById('fullHome'), document.getElementById('fullFlight')]) {
    btn.hidden = !touchDevice.matches
    btn.setAttribute('aria-label', label)
    btn.dataset.hint = label
    btn.querySelector('use').setAttribute('href', active ? '#i-contract' : '#i-expand')
  }
  document.querySelector('#fullHome span').textContent = active ? '退出全屏' : '全屏'
  const toggle = document.getElementById('fullscreen')
  if (toggle) toggle.textContent = label
}
function orient() {
  const blocked = landscapeGate.matches
  game.inert = blocked
  game.hidden = blocked
  notice.hidden = !blocked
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
  if (landscapeGate.matches) hint.textContent = ok ? '请关闭系统的竖屏锁定，再将设备横过来' : fullscreenHint()
}
landscapeGate.addEventListener('change', orient)
touchDevice.addEventListener('change', syncFullscreen)
document.addEventListener('fullscreenchange', syncFullscreen)
document.addEventListener('webkitfullscreenchange', syncFullscreen)
syncFullscreen()
registerOffline()
orient()
