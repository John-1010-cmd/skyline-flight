import { clamp } from './flight.js'
import { porch } from './districts.js'

// Refine only the occupied hillside blocks. The outer row sits exactly on the
// original terrain triangles so a local bench never opens a seam in the hills.
export function gradeVillages(network, ground, cell, smooth) {
  const detail = cell / 12
  const tiles = new Map()
  const key = (x, z) => Math.floor(x / cell) * 1024 + Math.floor(z / cell)
  const { loops, plots, stairs } = network
  function grade(streets, homes, lanes) {
    const anchors = [...streets.flatMap((street) => street.nodes), ...homes]
    if (!anchors.length) return
    const xs = anchors.map((p) => p.x),
      zs = anchors.map((p) => p.z)
    const left = Math.floor((Math.min(...xs) - 32) / cell) * cell,
      top = Math.floor((Math.min(...zs) - 32) / cell) * cell
    const right = Math.ceil((Math.max(...xs) + 32) / cell) * cell,
      bottom = Math.ceil((Math.max(...zs) + 32) / cell) * cell
    const nx = (right - left) / detail + 1,
      nz = (bottom - top) / detail + 1
    let field = new Float32Array(nx * nz)
    const original = new Float32Array(nx * nz),
      strength = new Float32Array(nx * nz)
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const x = left + i * detail,
          z = top + j * detail
        field[j * nx + i] = original[j * nx + i] = ground(x, z)
      }
    function area(x0, z0, x1, z1, callback) {
      const i0 = Math.max(1, Math.ceil((x0 - left) / detail)),
        i1 = Math.min(nx - 2, Math.floor((x1 - left) / detail))
      const j0 = Math.max(1, Math.ceil((z0 - top) / detail)),
        j1 = Math.min(nz - 2, Math.floor((z1 - top) / detail))
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) callback(j * nx + i, left + i * detail, top + j * detail)
    }
    function pin(index, level, weight) {
      if (weight <= 0) return
      field[index] += weight * (level - field[index])
      strength[index] = Math.max(strength[index], weight)
    }

    const closestHome = new Float32Array(field.length).fill(Infinity)
    for (const { x, z, y, width, depth, sn, cs, steps, run, street } of homes) {
      area(x - 26, z - 26, x + 26, z + 26, (index, px, pz) => {
        const u = (px - x) * cs - (pz - z) * sn,
          v = (px - x) * sn + (pz - z) * cs
        const front = v - depth / 2
        const d = Math.hypot(Math.max(0, Math.abs(u) - width / 2), Math.max(0, -v - depth / 2, front - 4.85))
        const apron = clamp((front - porch) / (steps * run), 0, 1)
        const target = y - 0.43 - (y - street.y) * apron
        const influence = 1 - smooth(2.5, 8.5, d)
        if (d < closestHome[index]) {
          closestHome[index] = d
          field[index] = original[index]
          pin(index, target, influence)
        }
      })
    }

    // Orthogonal projection onto the nearest segment avoids scallops between
    // road samples. Stair profiles notch the uphill verge at each landing.
    function ribbon(lines, width, shoulder, level) {
      const nearest = new Float32Array(field.length).fill(Infinity)
      const heights = new Float32Array(field.length)
      for (const nodes of lines)
        for (let i = 1; i < nodes.length; i++) {
          const a = nodes[i - 1],
            b = nodes[i],
            dx = b.x - a.x,
            dz = b.z - a.z
          area(
            Math.min(a.x, b.x) - shoulder,
            Math.min(a.z, b.z) - shoulder,
            Math.max(a.x, b.x) + shoulder,
            Math.max(a.z, b.z) + shoulder,
            (index, x, z) => {
              const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1)
              const d = (x - a.x - t * dx) ** 2 + (z - a.z - t * dz) ** 2
              if (d >= nearest[index]) return
              nearest[index] = d
              heights[index] = level(a, b, t)
            },
          )
        }
      for (let i = 0; i < nearest.length; i++) {
        const d = Math.sqrt(nearest[i])
        if (d < shoulder) pin(i, heights[i], 1 - smooth(width, shoulder, d))
      }
    }
    ribbon(
      streets.map((s) => s.nodes),
      5.26,
      7.05,
      (a, b, t) => a.y + t * (b.y - a.y) - 0.37,
    )
    ribbon(lanes, 3.25, 5.2, (a, b, t) => a.y + t * (b.y - a.y) - 0.57)

    // Let the banks relax into the untouched hillside, holding finished floors
    // and pavement fixed. Smooth the transitions between neighbouring terraces.
    let next = field.slice()
    for (let pass = 0; pass < 22; pass++) {
      for (let j = 1; j < nz - 1; j++)
        for (let i = 1; i < nx - 1; i++) {
          const k = i + j * nx
          const offset =
            field[k - 1] -
            original[k - 1] +
            field[k + 1] -
            original[k + 1] +
            field[k - nx] -
            original[k - nx] +
            field[k + nx] -
            original[k + nx]
          const target = original[k] + offset * 0.242
          next[k] = field[k] + (target - field[k]) * (1 - strength[k])
        }
      ;[field, next] = [next, field]
    }
    function sample(x, z) {
      const u = (x - left) / detail,
        v = (z - top) / detail
      const i = Math.floor(u),
        j = Math.floor(v),
        a = u - i,
        b = v - j,
        k = j * nx + i
      return a + b < 1
        ? field[k] * (1 - a - b) + field[k + 1] * a + field[k + nx] * b
        : field[k + nx + 1] * (a + b - 1) + field[k + nx] * (1 - a) + field[k + 1] * (1 - b)
    }
    // Cells with no effective cut or fill keep the original coarse mesh.
    for (let j = 1; j < nz - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const k = j * nx + i
        if (Math.abs(field[k] - original[k]) < 0.02) {
          field[k] = original[k]
          continue
        }
        const x = left + i * detail,
          z = top + j * detail
        tiles.set(key(x, z), sample)
        if (x % cell === 0) tiles.set(key(x - 1, z), sample)
        if (z % cell === 0) tiles.set(key(x, z - 1), sample)
        if (x % cell === 0 && z % cell === 0) tiles.set(key(x - 1, z - 1), sample)
      }
  }
  for (const side of [-1, 1]) {
    grade(
      loops.filter((loop) => loop.nodes[0].x * side > 0),
      plots.filter((p) => !p.keeper && p.x * side > 0),
      stairs.filter(([a]) => a.x * side > 0),
    )
  }
  grade(
    [],
    plots.filter((p) => p.keeper),
    [],
  )
  return { detail, patch: (x, z) => tiles.get(key(x, z)) }
}
