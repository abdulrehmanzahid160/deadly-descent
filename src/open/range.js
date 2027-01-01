// The proving ground beside the player's own airfield: a dirt range with a firing stand in the west, earth banks in the east
// and rows of things to destroy in between. What breaks belongs to fracture.js; everything else here is merged.
import * as THREE from 'three'
import { clamp, fbm, lerp, seeded, smoothstep } from './core/noise.js'
import { SKIN, createSheet, createSkinMaterial } from './fracture.js'

const Y = 106, EAST = Math.PI / 2, WEST = -EAST
const GATE = -540, LANE = 794 // The gate, and the line the track and the tank's stand lie on.
const SPOTS = { stand: { x: -513.5, z: 783.6, heading: EAST }, tank: { x: -511, z: LANE, heading: EAST } }
const SLAB = { hx: 8, hz: 5 } // Concrete under the tank. Its edges lie on the squares of the floor, which leaves it out.
const MASTS = [[-506, 758], [-466, 757], [-428, 757]] // Floodlights along the north side, away from the runway.

const MARKERS = [50, 75, 100].flatMap((d, i) => [764, 829.4].map(z => [i, SPOTS.tank.x + d, z])) // Distance boards: metres from the tank.

/** Height of the earth banks over the range: a high one behind the targets, with arms, and low ones along both sides. */
function bank(x, z) {
  const rag = fbm(x / 7, z / 7, 3), ridge = (d, half, h) => h * smoothstep(half, half * .18, Math.abs(d) + rag * 1.1)
  const ends = smoothstep(757, 763, z) * smoothstep(837.5, 831, z)
  const back = ridge(x + 377, 8.5, 4.6 + rag * .9) * ends
  const arm = smoothstep(-409, -395, x) * smoothstep(-370, -376, x), north = ridge(z - 760, 5, 2.7) * arm, south = ridge(z - 832, 5, 2.5) * arm
  const long = smoothstep(-500, -490, x) * smoothstep(-392, -402, x) * (.75 + rag * .5), low = Math.max(ridge(z - 758.5, 2.9, .95), ridge(z - 833.6, 2.9, .85)) * long
  return Math.max(0, Math.max(back, north, south, low) - .06)
}

/** How bare the ground is, 0..1. Blurred: the material makes the ragged edge. */
function bare(x, z) {
  const field = Math.min(smoothstep(-547, -537, x), smoothstep(-368, -378, x), smoothstep(753, 762, z), smoothstep(838.5, 830.5, z))
  const track = smoothstep(7.6, 3.4, Math.abs(z - LANE)) * smoothstep(-561.5, -558.5, x) * smoothstep(-530, -540, x)
  return Math.max(field * (1.02 + fbm(x / 21, z / 21, 3) * .5), track)
}

function drawGround(sheet, rnd) {
  // The floor: coarse squares, a few centimetres over the grass.
  const x0 = -563, z0 = 751, step = 2, nx = 100, nz = 45, at = new Map(), up = [0, 1, 0]
  const corner = (i, j) => {
    const key = i * 64 + j
    if (!at.has(key)) {
      const x = x0 + i * step, z = z0 + j * step, patch = fbm(x / 13 + 4, z / 13, 3), tone = .9 + patch * .3 + .1 * smoothstep(9, 2, Math.abs(z - LANE)) * smoothstep(-440, -500, x)
      at.set(key, sheet.point([x, Y + .03, z], up, SKIN.soil, 0xfff4e4, { shade: bare(x, z), tone: Math.min(1, tone) }))
    }
    return at.get(key)
  }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = x0 + i * step, z = z0 + j * step
    if (Math.max(bare(x, z), bare(x + step, z), bare(x, z + step), bare(x + step, z + step)) < .05 || Math.abs(x + 1 - SPOTS.tank.x) < SLAB.hx && Math.abs(z + 1 - LANE) < SLAB.hz) continue
    const a = corner(i, j), b = corner(i + 1, j), c = corner(i, j + 1), d = corner(i + 1, j + 1)
    sheet.tri(a, c, b); sheet.tri(b, c, d)
  }
  /** A soft dark band along a line: wheel ruts and tank tracks. */
  const rut = (points, wide, color, strength) => {
    let last = null
    points.forEach(([x, z], i) => {
      const [ax, az] = points[Math.max(0, i - 1)], [bx, bz] = points[Math.min(points.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az), px = -(bz - az) / l * wide, pz = (bx - ax) / l * wide
      const fade = strength * smoothstep(0, 2, i) * smoothstep(points.length - 1, points.length - 4, i) * (.85 + fbm(x / 5, z / 5, 2) * .5), row = [-1, 0, 1].map(k => sheet.point([x + px * k, Y + .034, z + pz * k], up, SKIN.soil, color, { shade: k ? 0 : fade, uv: [x + px * k, z + pz * k] }))
      if (last) for (const k of [0, 1]) { sheet.tri(last[k], last[k + 1], row[k]); sheet.tri(last[k + 1], row[k + 1], row[k]) }
      last = row
    })
  }
  const path = (f, from, to, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const x = lerp(from, to, i / n); return [x, f(x)] })
  for (const s of [-1, 1]) {
    rut(path(() => LANE + s * 1.35, -559, -498, 30), .62, 0x9a876e, .8)
    rut(path(x => LANE + s * 1.3 + Math.sin((x + 505) / 23) * 6 * smoothstep(-505, -480, x), -504, -398), .55, 0x9c8a72, .7)
    rut(path(x => 801 + s * .85 + 14 * smoothstep(-535, -490, x) - 4 * Math.sin((x + 490) / 30), -538, -404), .36, 0x95836c, .66)
    rut(path(x => 788 + s * .85 - 13 * smoothstep(-535, -498, x) + 3 * Math.sin((x + 490) / 19), -538, -412), .36, 0x95836c, .62)
  }
  // Burnt and churned patches where shells have landed.
  for (let i = 0; i < 26; i++) {
    const x = lerp(-492, -390, rnd()), z = lerp(767, 826, rnd()), r = .8 + rnd() * 1.9, dark = rnd() < .6, hub = sheet.point([x, Y + .037, z], up, SKIN.soil, dark ? 0x4b433b : 0xa8957b, { shade: .62, uv: [x, z] }), n = 9
    const ring = Array.from({ length: n }, (_, k) => { const t = k / n * Math.PI * 2, q = r * (.7 + rnd() * .6), px = x + Math.cos(t) * q, pz = z + Math.sin(t) * q; return sheet.point([px, Y + .037, pz], up, SKIN.soil, dark ? 0x4b433b : 0xa8957b, { shade: 0, uv: [px, pz] }) })
    for (let k = 0; k < n; k++) sheet.tri(hub, ring[(k + 1) % n], ring[k])
  }
}

function drawBanks(sheet) {
  const step = 1.3, ids = new Map()
  const corner = (i, j) => {
    const key = i * 128 + j
    if (!ids.has(key)) {
      const x = -502 + i * step, z = 754 + j * step, h = bank(x, z), e = .7, sx = bank(x - e, z) - bank(x + e, z), sz = bank(x, z - e) - bank(x, z + e), l = Math.hypot(sx, 2 * e, sz)
      // Grass has taken the top and the back of the banks; the side that is shot at stays bare.
      const green = clamp(smoothstep(.1, -.35, sx / l) * .9 + smoothstep(.75, 1, 2 * e / l) * smoothstep(.5, 1.2, h) * .8 + fbm(x / 3, z / 3, 2) * .7 - .25, 0, 1), mix = (a, b) => Math.round(lerp(a, b, green))
      ids.set(key, sheet.point([x, Y + h - (h <= 0 ? .12 : 0), z], [sx / l, 2 * e / l, sz / l], SKIN.soil, mix(0xf2, 0x8e) << 16 | mix(0xdc, 0xa4) << 8 | mix(0xc0, 0x5c), { uv: [x, z + h * .8] }))
    }
    return ids.get(key)
  }
  for (let i = 0; i < 104; i++) for (let j = 0; j < 65; j++) {
    const x = -502 + i * step, z = 754 + j * step
    if (Math.max(bank(x, z), bank(x + step, z), bank(x, z + step), bank(x + step, z + step)) <= 0) continue
    const a = corner(i, j), b = corner(i + 1, j), c = corner(i, j + 1), d = corner(i + 1, j + 1)
    sheet.tri(a, c, b); sheet.tri(b, c, d)
  }
}

/** One filled sandbag, lying along x with its foot at y = 0. */
function sandbag(sheet, x, y, z, heading, rnd) {
  const from = sheet.mark, a = .31, h = .17, c = .19, tone = .78 + rnd() * .22, color = rnd() < .25 ? 0xb5a878 : 0xd2bd8e, rows = [[-1, .42], [-.7, .92 + rnd() * .1], [.7, .92 + rnd() * .1], [1, .42]], ring = 8, ids = []
  for (const [s, k] of rows) ids.push(Array.from({ length: ring }, (_, i) => { const t = i / ring * Math.PI * 2, cy = Math.sin(t), cz = Math.cos(t), flat = Math.sign(cy) * Math.abs(cy) ** .7, l = Math.hypot(s * .5 * (k < .9 ? 1.6 : .3), cy, cz); return sheet.point([s * a, h * .5 + flat * h * .5 * k, cz * c * k], [s * .5 * (k < .9 ? 1.6 : .3) / l, cy / l, cz / l], SKIN.concrete, color, { tone, uv: [s * a + x, t * .14 + z] }) }))
  for (let r = 0; r < 3; r++) for (let i = 0; i < ring; i++) { const j = (i + 1) % ring; sheet.tri(ids[r][i], ids[r + 1][i], ids[r][j]); sheet.tri(ids[r][j], ids[r + 1][i], ids[r + 1][j]) }
  for (const r of [0, 3]) for (let i = 1; i < ring - 1; i++) if (r) sheet.tri(ids[r][0], ids[r][i + 1], ids[r][i]); else sheet.tri(ids[r][0], ids[r][i], ids[r][i + 1])
  sheet.place(from, x, y, z, heading)
}

/** targets: what scores when it breaks (watch piece.broken, or fracture's onBreak). spots: where the player and the tank stand. */
export function createRange({ scene, colliders, fracture, quality = 'medium' }) {
  const root = new THREE.Group(); root.name = 'proving ground'; scene.add(root)
  const rnd = seeded(90210), fixed = createSheet(), floor = createSheet(), shapes = [], built = [], targets = [], geometries = [], materials = []
  const keep = shape => { shapes.push(shape); return shape }
  const solid = (x, z, hx, hz, h, heading = 0, tag = 'prop', y = 0) => keep(colliders.addBox({ x, z, hx, hz, heading, minY: Y + y - .5, maxY: Y + y + h, tag }))
  const post = (x, z, r, h) => keep(colliders.addCircle({ x, z, r, minY: Y - .5, maxY: Y + h, tag: 'pole' }))

  drawGround(floor, rnd); drawBanks(fixed)
  for (const z of [766, 778, 790, 802, 814, 826]) solid(-377, z, 4.6, 6.2, 3.8)
  for (const [z, h] of [[760, 2.1], [832, 1.9]]) solid(-391, z, 10, 2.5, h)

  /** Sandbag wall along local x, n bags long. */
  function bags(x, z, heading, n, rows) {
    const c = Math.cos(heading), s = Math.sin(heading)
    for (let j = 0; j < rows; j++) for (let i = 0; i < n - (j % 2); i++) { const u = (i - (n - 1 - (j % 2)) / 2) * .6 + (rnd() - .5) * .05, v = (rnd() - .5) * .07; sandbag(fixed, x + u * c - v * s, Y + j * .155, z + u * s + v * c, heading + (rnd() - .5) * .14, rnd) }
    solid(x, z, n * .3, .22, rows * .155, heading)
  }
  // ---- the firing line ----
  const from = fixed.mark
  fixed.box(-SLAB.hx, -.1, -SLAB.hz, SLAB.hx, .045, SLAB.hz, SKIN.concrete, 0xe4e1da, { skip: [2] })
  for (const s of [-1, 1]) { fixed.box(-7.7, .045, s * 4.5 - .13, 7.7, .05, s * 4.5 + .13, SKIN.concrete, 0xd9a322, { skip: [2] }); fixed.box(7.45, .045, s * 2.2 - 2.1, 7.7, .05, s * 2.2 + 2.1, SKIN.concrete, 0xb0362a, { skip: [2] }) }
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) fixed.box(-6.2 + i * 2.1, .045, s * 1.75 - .06, -5.2 + i * 2.1, .049, s * 1.75 + .06, SKIN.concrete, 0xf1eee6, { skip: [2] })
  fixed.place(from, SPOTS.tank.x, Y, SPOTS.tank.z)
  bags(-510.6, 783.6, EAST, 5, 6); bags(-511.8, 781.9, 0, 3, 6); bags(-511.8, 785.3, 0, 3, 6)
  // Ammunition boxes by the stand.
  for (const [x, z, h, y] of [[-515.9, 781.4, .2, 0], [-515.8, 782.3, -.1, 0], [-515.85, 781.8, .1, .34]]) { const k = fixed.mark; fixed.box(-.5, 0, -.24, .5, .32, .24, SKIN.wood, 0x8a9468, { grain: 0 }); for (const e of [-.3, .3]) fixed.box(e - .03, -.005, -.252, e + .03, .33, .252, SKIN.metal, 0x3c4238); fixed.place(k, x, Y + y, z, h) }
  solid(-515.85, 781.8, .55, .8, .66)
  /** Earth-filled baskets along z, as military camps use them for walls. */
  const baskets = (x, z0, n) => {
    for (let i = 0; i < n; i++) {
      const z = z0 + i * 1.12, k = fixed.mark, tone = .84 + rnd() * .16, tall = 1.34 + rnd() * .08, rings = [[0, 1], [.34, 1.05], [.72, 1.06], [1, .98]].map(([y, r]) => [[-1, -.8], [-.8, -1], [.8, -1], [1, -.8], [1, .8], [.8, 1], [-.8, 1], [-1, .8]].map(([a, b]) => [a * .55 * r, y * tall, b * .55 * r]))
      for (let r = 0; r < 3; r++) for (let j = 0; j < 8; j++) { const e = (j + 1) % 8; fixed.poly([rings[r][j], rings[r + 1][j], rings[r + 1][e], rings[r][e]], SKIN.concrete, 0xcbb78d, { tone, shade: r ? 1 : .8 }) }
      const top = rings[3]; for (let j = 0; j < 8; j++) fixed.poly([[0, tall + .09 + rnd() * .05, 0], top[(j + 1) % 8], top[j]], SKIN.soil, 0xf2dcc0)
      for (const s of [-1, 1]) for (const y of [.02, .5, .98]) fixed.box(s * .585 - .008, y * tall - .012, -.56, s * .585 + .008, y * tall + .012, .56, SKIN.metal, 0x8f9488)
      fixed.place(k, x, Y, z)
    }
    solid(x, z0 + (n - 1) * .56, .58, n * .56, 1.4)
  }
  baskets(-503, 763.4, 12); baskets(-503, 813, 11)
  /** A shipping container: 6.06 m long, doors towards +x. */
  const container = (x, y, z, heading, color, rust) => {
    const k = fixed.mark, a = 3.03, h = 2.59, c = 1.22, o = { extra: rust }, trim = { extra: rust, tone: .86 }
    fixed.box(-a + .05, .12, -c + .05, a - .05, h - .05, c - .05, SKIN.metal, color, o)
    for (const s of [-1, 1]) { for (let i = 0; i < 20; i++) { const u = -a + .26 + i * .283; fixed.box(u - .06, .18, s * (c - .025) - .025, u + .06, h - .14, s * (c - .025) + .025, SKIN.metal, color, o) } for (const e of [-1, 1]) fixed.box(e * (a - .08) - .08, 0, s * (c - .08) - .08, e * (a - .08) + .08, h, s * (c - .08) + .08, SKIN.metal, color, trim) }
    for (const s of [-1, 1]) for (const q of [.08, h - .07]) fixed.box(-a, q - .07, s * (c - .05) - .05, a, q + .07, s * (c - .05) + .05, SKIN.metal, color, trim)
    for (const q of [-.9, -.32, .32, .9]) fixed.box(a - .03, .2, q - .02, a + .02, h - .2, q + .02, SKIN.metal, 0x9aa09c, o)
    fixed.place(k, x, Y + y, z, heading); solid(x, z, a, c, h, heading, 'building', y)
  }
  container(-526, 0, 763.5, .05, 0x5d6b4b, .12); container(-526.3, 0, 766.6, -.02, 0x8a4a2f, .3); container(-525.4, 2.6, 764.9, .09, 0x6c7f88, .18); container(-527, 0, 823, -.3, 0x5d6b4b, .16)

  // ---- the gate ----
  for (const s of [-1, 1]) {
    fixed.box(GATE - .17, Y - .2, LANE + s * 5.6 - .17, GATE + .17, Y + 5.5, LANE + s * 5.6 + .17, SKIN.metal, 0x46504a); fixed.box(GATE - .4, Y - .1, LANE + s * 5.6 - .4, GATE + .4, Y + .5, LANE + s * 5.6 + .4, SKIN.stripes, 0xffffff)
    post(GATE, LANE + s * 5.6, .4, 5.5); fixed.lathe(GATE, LANE + s * 5.6, [[0, Y + 7.96], [.045, Y + 7.94], [.03, Y + 7.9], [.03, Y + 5.4]], 8, SKIN.metal, 0xc9cdc9)
  }
  for (const y of [4.02, 5.34]) fixed.box(GATE - .09, Y + y, LANE - 5.6, GATE + .09, Y + y + .14, LANE + 5.6, SKIN.metal, 0x46504a)
  for (let i = 0; i < 8; i++) { const z = LANE - 5.2 + i * 1.3; if (Math.abs(z + .65 - LANE) > 3.9) fixed.box(GATE - .04, Y + 4.1, z, GATE + .04, Y + 5.4, z + .09, SKIN.metal, 0x46504a) }

  // ---- lamps ----
  const lamps = createSheet()
  for (const [x, z] of MASTS) {
    fixed.lathe(x, z, [[.07, Y + 7], [.12, Y]], 8, SKIN.metal, 0x8d979b); fixed.box(x - .3, Y - .1, z - .3, x + .3, Y + .25, z + .3, SKIN.concrete, 0xd8d5cd); post(x, z, .28, 7)
    fixed.box(x - .75, Y + 6.86, z - .05, x + .75, Y + 6.96, z + .05, SKIN.metal, 0x5a6468)
    for (const k of [-.5, .5]) { const a = fixed.mark; fixed.box(-.26, -.19, -.11, .26, .19, .09, SKIN.metal, 0x394042); fixed.place(a, x + k, Y + 7.16, z + .1); lamps.poly([[x + k - .22, Y + 7.02, z + .2], [x + k + .22, Y + 7.02, z + .2], [x + k + .22, Y + 7.3, z + .2], [x + k - .22, Y + 7.3, z + .2]], 0, 0xffffff) }
  }

  // ---- odds and ends that stay: tyres, steel hedgehogs, a cable drum ----
  const tyre = (x, y, z, r = .36) => fixed.lathe(x, z, [[r * .56, y + .17], [r * .64, y + .21], [r * .9, y + .21], [r, y + .15], [r, y + .06], [r * .9, y], [r * .64, y], [r * .56, y + .04], [r * .56, y + .17]], 14, SKIN.soil, 0x393a3b)
  for (const [x, z, n] of [[-474.5, 804.2, 4], [-474.9, 828.9, 3], [-473.9, 829.6, 2], [-437, 798.8, 4], [-436.1, 799.3, 2]]) { for (let i = 0; i < n; i++) tyre(x + (rnd() - .5) * .07, Y + i * .215, z + (rnd() - .5) * .07); keep(colliders.addCircle({ x, z, r: .36, minY: Y - .5, maxY: Y + n * .215, tag: 'prop' })) }
  for (const [x, z, turn] of [[-459, 788.5, .3], [-456.6, 805, 1.1], [-440, 823, .7], [-441, 779, 1.9], [-421, 798.5, .2]]) {
    const k = fixed.mark, l = .92, arms = [[1, 1, 1], [-1, 1, 1], [0, 1, -1.35]]
    for (const dir of arms) { // Three crossed girders, each a pair of plates.
      const n = Math.hypot(...dir), d = dir.map(v => v / n), side = [d[2], 0, -d[0]], q = Math.hypot(...side), e = side.map(v => v / q), f = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]]
      for (const [wide, thin, g, t] of [[.085, .012, e, f], [.012, .085, e, f]]) {
        const c = [-1, 1].flatMap(s => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [0, 1, 2].map(i => d[i] * l * s + g[i] * wide * u + t[i] * thin * v + (i === 1 ? .56 : 0))))
        for (const loop of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) { const pts = loop.map(i => c[i]), m = pts.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4 - .14, s[2] + p[2] / 4], [0, 0, 0]), [a, b, h] = pts, nx = (b[1] - a[1]) * (h[2] - a[2]) - (b[2] - a[2]) * (h[1] - a[1]), ny = (b[2] - a[2]) * (h[0] - a[0]) - (b[0] - a[0]) * (h[2] - a[2]), nz = (b[0] - a[0]) * (h[1] - a[1]) - (b[1] - a[1]) * (h[0] - a[0]); fixed.poly(nx * m[0] + ny * m[1] + nz * m[2] < 0 ? pts.reverse() : pts, SKIN.metal, 0x6b5a4d, { extra: .8 }) }
      }
    }
    fixed.place(k, x, Y, z, turn); keep(colliders.addCircle({ x, z, r: .6, minY: Y - .5, maxY: Y + 1.1, tag: 'prop' }))
  }
  for (const [, x, z] of MARKERS) { fixed.box(x - .03, Y - .1, z - .04, x + .03, Y + 1.66, z + .04, SKIN.wood, 0xcdbf9f, { grain: 1 }); fixed.box(x - .03, Y + .86, z - .46, x - .01, Y + 1.64, z + .46, SKIN.wood, 0xcdbf9f, { grain: 2 }) }
  bags(-493.4, 809, EAST, 9, 4); bags(-491.2, 804.9, 0, 4, 4)

  // ---- things to destroy ----
  const put = (points, x, y, z, heading, size, kind, more) => { const piece = fracture.add({ x, y: Y + y, z, heading, size, kind, ...more }); built.push(piece); if (points) targets.push({ piece, kind, points }); return piece }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) put(5, GATE, 0, LANE + s * (7.6 + i * 2.66), EAST, [2.6, 1.15, .1], 'wood', { style: 'fence' })
  // Crates and pallets.
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3 - j; i++) put(10, -489 + (rnd() - .5) * .1, j, 770.4 + (i + j * .5) * 1.06, EAST + (rnd() - .5) * .07, [1, 1, 1], 'wood', { tag: 'crate', colour: [0xe8dccb, 0xcdbf9f, 0xb9b58e][(i + j) % 3] })
  put(10, -484.4, 0, 772.3, .35, [1, 1, 1], 'wood', { tag: 'crate' }); put(10, -484.3, 1, 772.2, .1, [.8, .8, .8], 'wood', { tag: 'crate', colour: 0xb9b58e }); put(10, -482.2, 0, 775.3, -.2, [1.2, .9, 1], 'wood', { tag: 'crate' })
  for (let i = 0; i < 4; i++) put(5, -487.6, i * .145, 766.4, (rnd() - .5) * .16, [1.2, .145, 1], 'wood')
  // Oil drums, some of them on top of the others.
  for (const [x, z, y] of [[-490.4, 806.8, 0], [-490.45, 807.5, 0], [-489.75, 807.1, 0], [-490.3, 809.3, 0], [-489.6, 809.7, 0], [-488.2, 811.9, 0], [-490.1, 807.12, .88]]) put(25, x, y, z, rnd() * 6, [.6, .88, .6], 'metal', { tag: 'drum' })
  // Panes of glass in steel frames.
  for (let i = 0; i < 4; i++) { const z = 786.8 + i * 2.5, frame = put(0, -479, 0, z, EAST, [1.8, 2.3, .07], 'metal', { style: 'frame' }); put(15, -479, .47, z, EAST, [1.66, 1.76, .014], 'glass', { on: [frame] }) }
  /** A brick wall with a window: 5.76 m long, in the sizes of whole bricks. */
  const wall = (x, z, heading) => {
    const c = Math.cos(heading), s = Math.sin(heading), brick = (u, y, w, h) => put(10, x + u * c, y, z + u * s, heading, [w, h, .24], 'brick')
    for (const u of [-1.92, 0, 1.92]) brick(u, 0, 1.92, .96)
    brick(-1.92, .96, 1.92, 1.12); brick(1.92, .96, 1.92, 1.12)
    brick(-2.04, 2.08, 1.68, .8); brick(0, 2.08, 2.4, .8); brick(2.04, 2.08, 1.68, .8)
  }
  wall(-469, 769.5, EAST)
  // Jersey barriers in a staggered line.
  for (const [x, z, h] of [[-470, 807.4, 0], [-470, 810.5, 0], [-470.1, 813.6, .03], [-467.5, 818.2, .5], [-469.8, 822.2, -.12]]) put(20, x, 0, z, EAST + h, [3, .86, .62], 'concrete', { style: 'barrier' })
  // Cast blocks in a stepped pile.
  for (const [u, y] of [[-1.66, 0], [0, 0], [1.66, 0], [-.83, .8], [.83, .8], [0, 1.6]]) put(20, -451 + (rnd() - .5) * .05, y, 796 + u, EAST + (rnd() - .5) * .04, [1.6, .8, .8], 'concrete')
  for (const [x, z, h] of [[-431, 785, .12], [-430.6, 790, -.1]]) put(20, x, 0, z, EAST + h, [2.4, 2, .26], 'concrete')
  // The watchtower: two braced pairs of legs, a platform, a parapet and a roof on four posts.
  {
    const x = -452, z = 769
    for (const s of [-1, 1]) put(15, x, 0, z + s * 1.15, 0, [2.6, 3.84, .18], 'wood', { style: 'trestle' })
    put(20, x, 3.84, z, 0, [2.9, .14, 2.9], 'wood', { style: 'panel' })
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) put(0, x + u * 1.34, 3.98, z + v * 1.34, 0, [.12, 2.05, .12], 'wood')
    for (const [u, v, h] of [[0, -1, 0], [0, 1, 0], [-1, 0, EAST], [1, 0, EAST]]) put(10, x + u * 1.34, 3.98, z + v * 1.34, h, [2.5, .95, .06], 'wood', { colour: 0xa9a78a })
    put(25, x, 6.03, z, 0, [3.3, .1, 3.3], 'wood', { style: 'panel', colour: 0x8f9276 })
  }
  // A roofless house: the front with its window, and what is left of the side walls.
  wall(-433, 772.5, EAST)
  for (const s of [-1, 1]) { const z = 772.5 + s * 2.76, side = (u, y, w, h) => put(10, -433 + .12 + u, y, z, 0, [w, h, .24], 'brick'); side(.96, 0, 1.92, .96); side(2.88, 0, 1.92, .96); side(.96, .96, 1.92, 1.12) }
  // Old cars.
  put(40, -454, 0, 816, 2.25, [1.74, 1.36, 4.2], 'metal', { tag: 'wreck', colour: 0x7e9aa4 }); put(40, -436, 0, 809, .5, [1.74, 1.36, 4.2], 'metal', { tag: 'wreck', colour: 0xb08a4a })
  // Round targets: the further away, the more they count.
  for (const [x, z, points] of [[-466, 826, 30], [-442, 785, 50], [-411, 768.5, 100], [-409, 780, 100], [-408, 791.5, 100], [-409, 803, 100], [-411, 815, 100]]) put(points, x, 0, z, WEST, [2, 2.9, .05], 'wood', { style: 'target' })

  // ---- meshes ----
  const show = (geometry, material, options = {}) => { const mesh = new THREE.Mesh(geometry, material); geometries.push(geometry); if (!materials.includes(material)) materials.push(material); mesh.matrixAutoUpdate = false; Object.assign(mesh, options); root.add(mesh); return mesh }
  show(floor.geometry(), createSkinMaterial(quality, { edge: true }), { receiveShadow: true, renderOrder: 1, name: 'range floor' })
  const yard = show(fixed.geometry(), createSkinMaterial(quality), { receiveShadow: true, castShadow: true, name: 'range yard' })
  const lampMaterial = new THREE.MeshBasicMaterial({ color: 0x9aa4a6 }); show(lamps.geometry(), lampMaterial, { name: 'range lamps' })

  // Signs: everything written is on one canvas.
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas'), g = canvas.getContext('2d'); canvas.width = 1024; canvas.height = 512
    const text = (words, x, y, size, color, weight = 800, wide) => { g.font = `${weight} ${size}px "Arial Narrow", "Roboto Condensed", Arial, sans-serif`; g.fillStyle = color; g.fillText(words, x, y, wide) }
    g.textAlign = 'center'; g.textBaseline = 'middle'
    g.fillStyle = '#26332b'; g.fillRect(0, 0, 1024, 168); g.strokeStyle = '#e9e3cf'; g.lineWidth = 5; g.strokeRect(13, 13, 998, 142)
    text('PROVING GROUND', 512, 71, 92, '#f2ecd8', 800, 900); text('LIVE FIRING RANGE   ·   HOME AIRFIELD', 512, 131, 27, '#d9b34a', 700)
    g.fillStyle = '#b3261c'; g.fillRect(0, 176, 300, 200); g.strokeStyle = '#fff'; g.lineWidth = 7; g.strokeRect(12, 188, 276, 176); text('DANGER', 150, 229, 62, '#fff'); text('LIVE FIRING', 150, 283, 40, '#fff', 700); text('STAY BEHIND THE LINE', 150, 332, 25, '#fff', 700)
    for (const [i, n] of ['50', '75', '100'].entries()) { const x = 316 + i * 176; g.fillStyle = '#efe9d8'; g.fillRect(x, 176, 168, 140); g.strokeStyle = '#22251f'; g.lineWidth = 6; g.strokeRect(x + 8, 184, 152, 124); text(n, x + 84, 238, 84, '#22251f'); text('METRES', x + 84, 290, 24, '#22251f', 700) }
    // Weather: streaks and dust, so that the boards do not look new.
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '60,48,34' : '205,190,160'},${.02 + rnd() * .05})`; g.fillRect(rnd() * 1024, rnd() * 380, 1 + rnd() * 5, 8 + rnd() * 90) }
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4
    const pos = [], uv = [], nor = [], index = []
    /** A board w by h whose front looks along heading. cut: its part of the canvas in pixels. */
    const board = (x, y, z, heading, w, h, [x0, y0, x1, y1]) => {
      const c = Math.cos(heading), s = Math.sin(heading), first = pos.length / 3
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x - u * w / 2 * c, Y + y + v * h / 2, z - u * w / 2 * s); nor.push(s, 0, -c); uv.push(u < 0 ? x0 / 1024 : x1 / 1024, 1 - (v < 0 ? y1 : y0) / 512) }
      index.push(first, first + 1, first + 2, first, first + 2, first + 3)
    }
    const title = [0, 0, 1024, 168], plate = i => [316 + i * 176, 176, 484 + i * 176, 316]
    board(GATE - .13, 4.75, LANE, WEST, 7.6, 1.24, title); board(GATE + .13, 4.75, LANE, EAST, 7.6, 1.24, title)
    board(GATE - .22, 1.75, LANE - 5.6, WEST, 1.2, .8, [0, 176, 300, 376]); board(GATE - .22, 1.75, LANE + 5.6, WEST, 1.2, .8, [0, 176, 300, 376])
    for (const [i, x, z] of MARKERS) board(x - .04, 1.25, z, WEST, .9, .75, plate(i))
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geometry.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geometry.setIndex(index)
    show(geometry, new THREE.MeshStandardMaterial({ map: texture, roughness: .6, metalness: .1 }), { receiveShadow: true, name: 'range signs' })
  }

  // Red flags: the range is in use.
  const wind = { value: 0 }, cloth = new THREE.PlaneGeometry(1.7, 1, 12, 5).translate(.85, 0, 0), flags = new THREE.BufferGeometry(), pos = [], index = []
  const FLAGS = [[GATE, LANE - 5.6, 7.38], [GATE, LANE + 5.6, 7.38]], along = []
  for (const [x, z, y] of FLAGS) { const first = pos.length / 3, p = cloth.attributes.position; for (let i = 0; i < p.count; i++) { pos.push(x + p.getX(i) * .82, Y + y + p.getY(i), z + p.getX(i) * .57); along.push(p.getX(i) / 1.7) } for (const i of cloth.index.array) index.push(first + i) }
  flags.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); flags.setAttribute('along', new THREE.Float32BufferAttribute(along, 1)); flags.setIndex(index); flags.computeVertexNormals(); cloth.dispose()
  const red = new THREE.MeshStandardMaterial({ color: 0x9c1a14, roughness: .85, side: THREE.DoubleSide })
  red.onBeforeCompile = shader => {
    shader.uniforms.uWind = wind
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float along;\nuniform float uWind;')
      .replace('#include <beginnormal_vertex>', 'float wave = along * 7. - uWind * 6.5 + position.z * .3;\nvec3 objectNormal = normalize(vec3(-.57, 0., .82) + vec3(.82, .1, .57) * cos(wave) * along * .75);')
      .replace('#include <begin_vertex>', 'vec3 transformed = position + vec3(-.57, 0., .82) * sin(wave) * along * .17 - vec3(0., along * along * .14, 0.);')
  }
  red.customProgramCacheKey = () => 'range-flag'
  show(flags, red, { frustumCulled: true, castShadow: true, name: 'range flags' })

  // At night: pools of light under the masts, and a glow on each lamp. No real lights.
  const night = { value: 0 }, pool = createSheet(), halo = []
  for (const [x, z] of MASTS) {
    const hub = pool.point([x, Y + .06, z + 11], [0, 1, 0], 0, 0xffffff), n = 20, ring = Array.from({ length: n }, (_, i) => { const t = i / n * Math.PI * 2; return pool.point([x + Math.cos(t) * 17, Y + .06, z + 12 + Math.sin(t) * 15], [0, 1, 0], 0, 0xffffff, { shade: 0 }) })
    for (let i = 0; i < n; i++) pool.tri(hub, ring[(i + 1) % n], ring[i])
    halo.push(x, Y + 7.16, z + .25)
  }
  const light = (vertexShader, fragmentShader) => new THREE.ShaderMaterial({ uniforms: { uNight: night }, vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 })
  const pools = show(pool.geometry(), light('attribute vec4 tint; varying float vA; void main() { vA = tint.a; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', 'uniform float uNight; varying float vA; void main() { gl_FragColor = vec4(vec3(1., .86, .62) * vA * vA * (3. - 2. * vA) * .5 * uNight, 1.); }'), { renderOrder: 2, visible: false, name: 'range light' })
  const glowGeometry = new THREE.BufferGeometry(); glowGeometry.setAttribute('position', new THREE.Float32BufferAttribute(halo, 3)); glowGeometry.computeBoundingSphere()
  const glowMaterial = light('void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = clamp(2600. / gl_Position.w, 3., 160.); }', 'uniform float uNight; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(1., .88, .66) * (pow(max(0., 1. - d), 3.) * 1.3) * uNight, 1.); }')
  const glows = new THREE.Points(glowGeometry, glowMaterial); glows.renderOrder = 4; glows.visible = false; root.add(glows); geometries.push(glowGeometry); materials.push(glowMaterial)

  const dark = new THREE.Color(0x9aa4a6), lit = new THREE.Color(3.2, 2.7, 1.9)
  return {
    spots: SPOTS, targets,
    update(dt, focus, camera) {
      wind.value = (wind.value + dt) % 1000
      const eye = camera?.position || focus
      if (eye) { const d = Math.hypot(Math.max(0, Math.abs(eye.x + 455) - 95), eye.y - Y, Math.max(0, Math.abs(eye.z - 794) - 42)); root.visible = d < (quality === 'low' ? 900 : 1600); yard.castShadow = d < 220 }
    },
    setNight(n) { night.value = clamp(n, 0, 1); lampMaterial.color.lerpColors(dark, lit, night.value); pools.visible = glows.visible = night.value > .02 },
    destroy() {
      for (const shape of shapes) colliders.remove(shape)
      for (const piece of built) fracture.remove(piece)
      scene.remove(root); for (const g of geometries) g.dispose(); for (const m of materials) { m.map?.dispose(); m.dispose() }
    },
  }
}
