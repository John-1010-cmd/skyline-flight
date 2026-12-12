import { TextureLoader } from 'three'
import { fleet, types } from './fleet.js'
import art from './fleet-art.json' with { type: 'json' }

// Baked from the playable models. Each card and shadow has its own image,
// independent of the device's multisample framebuffer and readPixels support.
export function shadowMap(kind) {
  return new TextureLoader().load(art[kind].shadow)
}

export function fleetCards(container, select) {
  for (const kind of types) {
    const b = document.createElement('button')
    b.className = 'fleet-item'
    b.dataset.kind = kind
    b.setAttribute('aria-label', fleet[kind].name)
    b.innerHTML =
      '<img alt="" draggable="false"><span><b>' +
      fleet[kind].name +
      '</b><small>' +
      fleet[kind].code +
      '</small></span>'
    b.firstElementChild.src = art[kind].card
    b.onclick = () => select(kind)
    container.appendChild(b)
  }
}
