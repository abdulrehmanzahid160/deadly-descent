// Skyscrapers designed from a number. Pure logic, no Three.js, so it runs in Node: the same seed always gives the same building.
// A design is a list of boxes, glass panes and plants, each with the second in which it appears (see WAY). The drawing, and with it
// the whole growth of the tower, is in index.js. Local axes like every building here: x right, y up, the front faces -z.
import { clamp, lerp, seeded, smoothstep } from '../core/noise.js'

/** Six free building plots. hx: half the width along the front, hz: half the depth. */
export const PLOTS = [
  { id: 'north-gate', name: 'North Gate, Marlow Town', x: 452, z: 11, hx: 15, hz: 15, heading: 0 },
  { id: 'avenue-east', name: 'Avenue East, Marlow Town', x: 545, z: 11, hx: 15, hz: 15, heading: 0 },
  { id: 'orchard-row', name: 'Orchard Row, Marlow Town', x: 616, z: 24, hx: 15, hz: 15, heading: 0 },
  { id: 'palm-heights', name: 'Palm Heights, Port Amara', x: -1374, z: 1327, hx: 15, hz: 13.5, heading: Math.PI },
  { id: 'beach-drive', name: 'Beach Drive, Port Amara', x: -1312, z: 1327, hx: 15, hz: 13.5, heading: Math.PI },
  { id: 'coast-gate', name: 'Coast Gate, Port Amara', x: -1000, z: 1327, hx: 15, hz: 13.5, heading: Math.PI },
]
export const STYLES = { needle: 'Glass needle', twist: 'Twisted tower', deco: 'Art deco tower', garden: 'Garden terraces', twin: 'Twin towers', diagrid: 'Steel diagrid' }
const NAMES = {
  needle: ['Aurora Spire', 'Meridian Point', 'Northlight Tower', 'Halcyon One', 'Silver Birch Spire', 'The Lantern'],
  twist: ['Kestrel Turn', 'The Spindle', 'Vantage Nine', 'Coriolis Tower', 'Swan House', 'Saltwind Tower'],
  deco: ['The Ledger', 'Marlow Exchange', 'Crown Building', 'Foundry House', 'Beaumont Tower', 'The Clarion'],
  garden: ['Juniper Terraces', 'Orchard Heights', 'Fernhill Court', 'The Hanging Gardens', 'Linden Steps', 'Moss House'],
  twin: ['Castor and Pollux', 'The Bridge House', 'Two Harbours', 'Sisters Quay', 'Gemini Court', 'Handshake Towers'],
  diagrid: ['The Lattice', 'Ironwood Tower', 'Harlequin House', 'Basalt Tower', 'Keystone Tower', 'Beacon Works'],
}

/** Seconds of building work for which all the times below are written. */
export const BUILD_TIME = 40
export const PLINTH = .42
const FIRST = 3.2, LAST = 29.8, FOLD = 35, SPIRE = 35.2, LIGHTS = 36.2, TIDY = 37.3 // First slab, roof, crane folds, spire, lights, gardeners.
/** How a part appears. drop: a slab opens and settles. rise: grows upwards. fly: slides in from outside. pop. core, skin and mast are cut off at the
 *  height reached so far. ride: moves up on top of the core. hoist: lifted from the ground. hull: only throws the shadow. */
export const WAY = { drop: 1, rise: 2, fly: 3, pop: 4, core: 5, skin: 6, mast: 7, ride: 8, hoist: 9, hull: 10 }
export const STUFF = { concrete: 0, paint: 1, steel: 2, stone: 3, gold: 4, led: 5, wood: 6, louvre: 7, soil: 8, paving: 9, hoarding: 10, dark: 11, lamp: 12, grass: 13 }
/** Added to the material of parts that are too thin to be seen from far away. */
export const FINE = 32
export const PANE = { office: 0, lobby: 1, plant: 2, crown: 3, home: 4, deco: 5, pit: 6 }
export const BOX_STRIDE = 16, PANE_STRIDE = 20, PLANT_STRIDE = 8

const S = STUFF, paint = (colour, stuff) => [colour, stuff], fine = look => [look[0], look[1] + FINE]
const CONCRETE = paint(0xa9a7a1, S.concrete), RAW = paint(0x8f8d88, S.concrete), PAVING = paint(0xc4beb3, S.paving), EARTH = paint(0x6f5a43, S.soil), TIMBER = paint(0x9b6b43, S.wood), DARK = paint(0x2a2e31, S.paint), STEEL = paint(0xc3c8cb, S.steel), LAWN = paint(0x5f7a3c, S.grass), ROOF = paint(0x8d8b86, S.dark)
const STILL = [0, 0, 0, 1], turned = a => [0, Math.sin(a / 2), 0, Math.cos(a / 2)]
/** Rotation whose columns are the three axes. */
function axes(X, Y, Z) {
  const t = X[0] + Y[1] + Z[2]
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; return [(Y[2] - Z[1]) / s, (Z[0] - X[2]) / s, (X[1] - Y[0]) / s, s / 4] }
  if (X[0] > Y[1] && X[0] > Z[2]) { const s = Math.sqrt(1 + X[0] - Y[1] - Z[2]) * 2; return [s / 4, (Y[0] + X[1]) / s, (Z[0] + X[2]) / s, (Y[2] - Z[1]) / s] }
  if (Y[1] > Z[2]) { const s = Math.sqrt(1 + Y[1] - X[0] - Z[2]) * 2; return [(Y[0] + X[1]) / s, s / 4, (Z[1] + Y[2]) / s, (Z[0] - X[2]) / s] }
  const s = Math.sqrt(1 + Z[2] - X[0] - Y[1]) * 2; return [(Z[0] + X[2]) / s, (Z[1] + Y[2]) / s, s / 4, (X[1] - Y[0]) / s]
}

// ---- outlines: [[x, z], ...], counter-clockwise seen from above, so that each edge runs from left to right seen from outside ----
/** Rectangle with cut corners. */
export const plate = (hx, hz, cut = 0) => cut < .01 ? [[-hx, hz], [hx, hz], [hx, -hz], [-hx, -hz]]
  : [[-hx + cut, hz], [hx - cut, hz], [hx, hz - cut], [hx, -hz + cut], [hx - cut, -hz], [-hx + cut, -hz], [-hx, -hz + cut], [-hx, hz - cut]]
const ring = (n, r) => Array.from({ length: n }, (_, i) => { const a = -Math.PI / 2 - Math.PI / n + i * Math.PI * 2 / n; return [Math.cos(a) * r, -Math.sin(a) * r] })
const scaled = (pts, k) => pts.map(([x, z]) => [x * k, z * k])
const spun = (pts, a) => { const c = Math.cos(a), s = Math.sin(a); return pts.map(([x, z]) => [x * c + z * s, -x * s + z * c]) }
const moved = (pts, dx, dz) => pts.map(([x, z]) => [x + dx, z + dz])
const middle = pts => { let x = 0, z = 0; for (const p of pts) { x += p[0] / pts.length; z += p[1] / pts.length } return [x, z] }
/** Edges of an outline: ends, length, outward normal and the turn that makes +z point outwards. */
const edges = pts => pts.map((a, i) => { const b = pts[(i + 1) % pts.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len; return { a, b, len, nx, nz, yaw: Math.atan2(nx, nz) } })
/** The same outline, `by` metres further out on every side. */
function grown(pts, by) {
  const list = edges(pts), n = pts.length
  return pts.map((p, i) => { const e = list[(i + n - 1) % n], f = list[i], d = 1 + e.nx * f.nx + e.nz * f.nz; return [p[0] + (e.nx + f.nx) / d * by, p[1] + (e.nz + f.nz) / d * by] })
}

/** Collects the parts. back: added to every z, so that the tower stands behind the middle of its plot. hull is listed first and only drawn for shadows; outer shows from any distance, minor from near, inner only while building. */
class Parts {
  constructor() { this.groups = { hull: [], outer: [], minor: [], inner: [] }; this.panes = []; this.plants = []; this.lamps = []; this.signs = []; this.back = 0 }
  /** Box by its middle and half sizes. time: { at, for, way, end }. */
  put(group, x, y, z, hx, hy, hz, look, time, q = STILL) {
    this.groups[group].push(x, y, z + this.back, time.at, hx, hy, hz, group === 'inner' ? -time.for : time.for, q[0], q[1], q[2], q[3], time.way, time.end ?? 1e8, look[0], look[1])
  }
  /** Box by the middle of its foot and its full size. */
  block(group, x, y, z, sx, sy, sz, look, time, yaw = 0) { this.put(group, x, y + sy / 2, z, sx / 2, sy / 2, sz / 2, look, time, yaw ? turned(yaw) : STILL) }
  /** Bar between two points, w wide and d deep, its depth pointing towards `out`. */
  bar(group, a, b, w, d, look, time, out = [0, 0, 1]) {
    const Y = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...Y); for (let i = 0; i < 3; i++) Y[i] /= l
    let X = [Y[1] * out[2] - Y[2] * out[1], Y[2] * out[0] - Y[0] * out[2], Y[0] * out[1] - Y[1] * out[0]]; const k = Math.hypot(...X) || 1; X = X.map(v => v / k)
    const Z = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]]
    this.put(group, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, w / 2, l / 2, d / 2, look, time, axes(X, Y, Z))
  }
  /** Solid slab for an outline that is symmetrical about its middle: one box between each pair of opposite edges, and a small one at each cut corner
   *  that does not lie straight across from its partner. Its top is at y. */
  deck(group, pts, y, thick, look, time, by = 0) {
    const list = edges(pts), [cx, cz] = middle(pts)
    for (let i = 0; i < pts.length; i++) {
      const e = list[i], aside = Math.abs(((e.a[0] + e.b[0]) / 2 - cx) * e.nz - ((e.a[1] + e.b[1]) / 2 - cz) * e.nx) > .01; if (i >= pts.length / 2 && !aside) continue
      const half = (e.a[0] - cx) * e.nx + (e.a[1] - cz) * e.nz + by, turn = pts.length > 4 ? Math.PI * 2 / pts.length : 0, wide = e.len / 2 + (turn ? by * Math.tan(turn / 2) : by)
      // Opposite pairs of a plain rectangle are the same box.
      if (pts.length === 4 && i) break
      if (aside) { const d = e.len / 4 + by / 2; this.put(group, (e.a[0] + e.b[0]) / 2 + e.nx * (by - d), y - thick / 2, (e.a[1] + e.b[1]) / 2 + e.nz * (by - d), wide, thick / 2, Math.abs(d), look, time, turned(e.yaw)) }
      else this.put(group, cx, y - thick / 2, cz, wide, thick / 2, half, look, time, turned(e.yaw))
    }
  }
  pane(a, b, c, d, { at, type, seed, floor, room, wide, roomSeed, lift = 0 }) { const o = this.back; this.panes.push(a[0], a[1], a[2] + o, at, b[0], b[1], b[2] + o, type + lift * 16, c[0], c[1], c[2] + o, seed, d[0], d[1], d[2] + o, floor, room, wide, roomSeed, 0) }
  bush(x, y, z, size, tall, seed, at, tint = 0) { this.plants.push(x, y, z + this.back, size, tall, seed, at, tint) }
  /** blink: 1 for warning lights. by day: how much of it also shows in daylight. */
  sign(s) { this.signs.push({ ...s, z: s.z + this.back }) }
  lamp(x, y, z, size, colour, blink = 0, day = 0) { this.lamps.push({ x, y, z: z + this.back, size, colour, blink, day }) }
}

/** Everything that the six kinds have in common. c: { r, p (parts), hx, hz, reach, ... } */
function kit(c) {
  const { p, r } = c
  /** Lists the floors from the ground up. shapesAt(i, k) gives the outlines of floor i; k runs from 0 to 1. */
  c.stack = (floors, lobby, storey, shapesAt, plantEvery = 13) => {
    let y = PLINTH; c.floors = floors; c.gap = (LAST - FIRST) / floors; c.lag = clamp(c.gap * 2.5, 1.1, 3.3); c.spread = Math.min(1.6, c.gap * 1.7)
    c.levels = Array.from({ length: floors }, (_, i) => {
      const h = i ? storey : lobby, level = { i, y, h, t: FIRST + i * c.gap, kind: !i ? 'lobby' : i % plantEvery === plantEvery - 1 && i < floors - 2 ? 'plant' : 'office', shapes: shapesAt(i, i / (floors - 1)) }
      y += h; return level
    })
    c.top = y
  }
  c.skinAt = i => c.levels[i].t + c.lag
  /** When the facade has reached height y. */
  c.timeAt = y => { const i = clamp(c.levels.findIndex(l => l.y + l.h > y), 0, c.floors - 1); return c.skinAt(i) + c.gap * .5 }

  /** Glass round one floor. It goes up in two spirals. fin: thin upright at every joint. */
  c.skin = (level, pts, { bay = 3, type = PANE.office, fin, out = 0, from = level.y, to = level.y + level.h, upper = pts, at = c.skinAt(level.i), rooms = 3, lift = 0, span = c.spread } = {}) => {
    const list = edges(pts), above = edges(upper), total = list.reduce((s, e) => s + e.len, 0); let along = 0
    for (let j = 0; j < list.length; j++) {
      const e = list[j], f = above[j], n = Math.max(1, Math.round(e.len / bay)), w = e.len / n, on = (q, k, o) => [lerp(q.a[0], q.b[0], k / n) + q.nx * o, lerp(q.a[1], q.b[1], k / n) + q.nz * o]
      let first = 0, size = 0, roomSeed = 0
      for (let k = 0; k < n; k++) {
        if (k >= first + size) { first = k; size = type === PANE.lobby ? n : Math.min(n - k, 1 + Math.floor(r() * rooms)); roomSeed = type === PANE.lobby ? .5 : r() }
        const A = on(e, k, out), B = on(e, k + 1, out), C = on(f, k + 1, out), D = on(f, k, out), t = at + ((along + w * k) / total * 2 % 1) * span
        p.pane([A[0], from, A[1]], [B[0], from, B[1]], [C[0], to, C[1]], [D[0], to, D[1]], { at: t, type, seed: r(), floor: level.i, room: (k - first) * w, wide: size * w, roomSeed, lift })
        if (fin) { const q = on(e, k, out + fin.deep / 2); p.block(fin.group || 'minor', q[0], from, q[1], fin.wide, to - from, fin.deep, fin.look, { at: t, for: 1.4, way: lift ? WAY.hoist : WAY.fly }, e.yaw) }
      }
      along += e.len
    }
  }
  /** Uprights that run over many floors and grow with the facade. */
  c.blades = (pts, bay, y0, y1, { wide, deep, look, out = 0, corners = true, only, group = 'outer' }) => {
    for (const [j, e] of edges(pts).entries()) {
      const n = Math.max(1, Math.round(e.len / bay)); if (only && !only(j, e)) continue
      for (let k = corners ? 0 : 1; k < n; k++) p.block(group, lerp(e.a[0], e.b[0], k / n) + e.nx * (out + deep / 2), y0, lerp(e.a[1], e.b[1], k / n) + e.nz * (out + deep / 2), wide, (typeof y1 === 'function' ? y1(lerp(e.a[0], e.b[0], k / n), lerp(e.a[1], e.b[1], k / n)) : y1) - y0, deep, look, { at: 0, for: 1, way: WAY.skin }, e.yaw)
    }
  }
  /** A light strip or other bar on each corner of an outline. */
  c.corners = (pts, y0, y1, wide, look, out = .1) => { const list = edges(pts), n = pts.length; pts.forEach((q, i) => { const e = list[(i + n - 1) % n], f = list[i], x = e.nx + f.nx, z = e.nz + f.nz, l = Math.hypot(x, z); p.block('outer', q[0] + x / l * out, y0, q[1] + z / l * out, wide, y1 - y0, wide, look, { at: 0, for: 1, way: WAY.skin }, Math.atan2(x, z)) }) }
  /** Low wall along the edge of a flat roof, and the roof itself. */
  c.terrace = (pts, y, { look, high = 1.1, cover = ROOF, at = c.timeAt(y - 1) }) => {
    p.deck('outer', pts, y + .06, .3, cover, { at, for: 1, way: WAY.drop }, -.1)
    for (const e of edges(pts)) p.block('outer', (e.a[0] + e.b[0]) / 2 - e.nx * .14, y, (e.a[1] + e.b[1]) / 2 - e.nz * .14, e.len, high, .28, look, { at: at + .5, for: .8, way: WAY.rise }, e.yaw)
  }
  /** Concrete skeleton: core, slabs, columns and the climbing formwork on top of the core. */
  c.skeleton = (cores, { slabs = true } = {}) => {
    for (const [x, z, hx, hz, top = c.top] of cores) {
      p.put('inner', x, top / 2 - .5, z, hx, top / 2 + 1.5, hz, RAW, { at: 1.5, for: 1, way: WAY.core })
      const form = paint(0xd6402c, S.paint), ride = { at: 2.4, for: .6, way: WAY.ride, end: FIRST - 1.1 + (LAST - FIRST) * (top - PLINTH) / (c.top - PLINTH) }
      for (const s of [-1, 1]) {
        p.put('inner', x + s * (hx + .2), -1.2, z, .12, 1.7, hz + .3, form, ride); p.put('inner', x, -1.2, z + s * (hz + .2), hx + .3, 1.7, .12, form, ride)
        p.put('inner', x + s * (hx + .75), -2.9, z, .55, .06, hz + 1.3, TIMBER, ride); p.put('inner', x, -2.9, z + s * (hz + .75), hx + 1.3, .06, .55, TIMBER, ride)
        p.put('inner', x + s * (hx + 1.28), -1.9, z, .03, .05, hz + 1.3, paint(0xf0b323, S.paint), ride); p.put('inner', x, -1.9, z + s * (hz + 1.28), hx + 1.3, .05, .03, paint(0xf0b323, S.paint), ride)
      }
    }
    if (slabs) for (const pts of c.levels.at(-1).shapes) p.deck('inner', pts, c.top, .32, CONCRETE, { at: LAST, for: 1.15, way: WAY.drop }, -.32)
    for (const level of c.levels) for (const pts of level.shapes) {
      const [cx, cz] = middle(pts), inset = grown(pts, -1)
      if (level.i && slabs) p.deck('inner', pts, level.y, .32, CONCRETE, { at: level.t, for: 1.15, way: WAY.drop }, -.32)
      for (const [j, e] of edges(inset).entries()) {
        const n = Math.max(1, Math.round(e.len / 7.5)); if (pts.length > 8 && j % 2) continue
        for (let k = 0; k < n; k++) p.block('inner', lerp(e.a[0], e.b[0], k / n), level.y, lerp(e.a[1], e.b[1], k / n), .62, level.h - .3, .62, CONCRETE, { at: level.t + .45 + (j + k / n) / pts.length * .4, for: .75, way: WAY.rise }, Math.atan2(e.a[0] - cx, e.a[1] - cz))
      }
    }
  }
  /** What throws the shadow: one plain body for each floor. */
  c.hull = () => { for (const { y, h, shapes } of c.levels) for (const pts of shapes) p.deck('hull', pts, y + h, h, RAW, { at: 0, for: 1, way: WAY.hull }) }

  /** The square in front, planters, trees, lamps, the name on a stone, and the building site before it. */
  c.grounds = ({ stone = PAVING, accent = STEEL, trees = true } = {}) => {
    const { hx, hz } = c, lay = { at: FIRST - .3, for: 1, way: WAY.drop }, late = (k = 0) => ({ at: TIDY + k, for: .9, way: WAY.pop }), edge = paint(0x8f8a82, S.stone)
    p.block('outer', 0, -1.6, .55, hx * 2 - .3, 1.6 + PLINTH, hz * 2 - 1.4, stone, lay)
    for (let i = 0; i < 3; i++) p.block('outer', 0, -1.6, -hz + .28 + i * .36 + .18, hx * 2 - .9, 1.6 + PLINTH * (i + .7) / 3.4, .4, edge, lay)
    const room = hz - c.front + c.back // Free depth before the lobby.
    for (const s of [-1, 1]) {
      // Long planters beside the way in, with two trees each.
      const x = s * (hx - 3.1), z = -hz + 2.7
      p.block('outer', x, PLINTH, z, 4.6, .55, 1.7, edge, late(.2)); p.block('minor', x, PLINTH + .5, z, 4.3, .1, 1.4, fine(EARTH), late(.5))
      if (trees) for (const k of [-1.3, 1.3]) tree(x + k, PLINTH + .5, z, 4.6 + r() * 1.5, .5 + r() * .8)
      for (let i = 0; i < 5; i++) p.bush(x - 1.9 + i * .95, PLINTH + .8, z + (r() - .5) * .6, .55 + r() * .2, .8, r(), TIDY + .8 + r() * .6)
      for (const k of [0, 1]) { const lx = s * (2.9 + k * 6.35), lz = -hz + 1.75; p.block('minor', lx, PLINTH, lz, .14, .9, .14, fine(DARK), late(.3)); p.block('minor', lx, PLINTH + .78, lz, .16, .09, .16, paint(0xffe0b0, S.lamp + FINE), late(.3)); p.lamp(lx, PLINTH + .8, lz, 1.5, 0xffc98a) }
      if (room > 5.2) { p.block('minor', s * 5.1, PLINTH + .3, -hz + 3, 2.2, .1, .55, fine(TIMBER), late(.4)); p.block('minor', s * 5.1, PLINTH, -hz + 3, 1.8, .3, .35, fine(edge), late(.4)) }
      // Raised beds in the back corners, high enough to cover ground that rises a little there.
      const bz = hz - 3.1, bx = s * (hx - 1.35); p.block('outer', bx, -1, bz, 2.3, 2, 5.4, edge, late(.15)); p.block('minor', bx, .95, bz, 2, .1, 5.1, fine(EARTH), late(.4))
      for (let i = 0; i < 6; i++) p.bush(bx + (r() - .5) * .9, 1.3, bz - 2.2 + i * .88, .6 + r() * .3, .9, r(), TIDY + .7 + r() * .7)
      if (trees) for (const k of [-1.5, 1.4]) tree(bx, 1, bz + k, 4.4 + r() * 1.6, .6 + r() * .6)
    }
    // Stone with the name, beside the steps.
    const nx = -hx + 2.9 + 5.2, nz = -hz + 2.2
    p.block('outer', nx, PLINTH, nz, 4, 1.15, .42, paint(0x34383b, S.stone), late(.1)); p.block('minor', nx, PLINTH, nz - .03, 4.2, .1, .6, fine(accent), late(.1))
    p.sign({ kind: 'name', x: nx, y: PLINTH + .62, z: nz - .225, wide: 3.7, high: .46, yaw: Math.PI, light: 0 })
    site()
  }
  function tree(x, y, z, tall, k) {
    p.block('outer', x, y, z, .2, tall * .55, .2, paint(0x5b4633, S.wood), { at: TIDY + k, for: .9, way: WAY.rise }, r() * 3)
    const crown = tall * .3; p.bush(x, y + tall * .66, z, crown, 1, r(), TIDY + k + .3, .3); p.bush(x + crown * .5, y + tall * .58, z - crown * .3, crown * .7, .9, r(), TIDY + k + .4, .3); p.bush(x - crown * .45, y + tall * .6, z + crown * .4, crown * .72, .9, r(), TIDY + k + .5, .3)
  }
  c.tree = tree
  /** Hoarding, pit, cabins and heaps. Gone when the work is done. */
  function site() {
    const { hx, hz } = c, w = hx - .25, d = hz - .25, board = paint([0x2f6ea5, 0xe9e6df, 0x2c7a5c, 0xd9dde0][Math.floor(r() * 4)], S.hoarding)
    for (const [ax, az, bx, bz] of [[-w, d, w, d], [w, d, w, -d], [w, -d, -w, -d], [-w, -d, -w, d]]) {
      const len = Math.hypot(bx - ax, bz - az), n = Math.round(len / 2.5), yaw = Math.atan2(-(bz - az), bx - ax)
      for (let k = 0; k < n; k++) p.block('inner', lerp(ax, bx, (k + .5) / n), -.6, lerp(az, bz, (k + .5) / n), len / n - .04, 2.95, .07, board, { at: .05 + (ax + bx ? 0 : .3) + k / n * .9, for: .6, way: WAY.rise, end: TIDY + .2 + k / n * .9 }, yaw)
    }
    // The pit is a picture with depth on a flat pane; an earth bank hides its edge.
    const ph = Math.min(hx, hz) - 2.3, px = Math.min(hx - 2.3, ph + 1.5)
    p.pane([-px, .04, ph], [px, .04, ph], [px, .04, -ph], [-px, .04, -ph], { at: .15, type: PANE.pit, seed: .5, floor: 0, room: 0, wide: px * 2, roomSeed: .5 })
    for (const s of [-1, 1]) { p.block('inner', s * (px + .5), -.5, 0, 1.2, .95, ph * 2 + 2, EARTH, { at: .3, for: .7, way: WAY.rise, end: FIRST + .6 }); p.block('inner', 0, -.5, s * (ph + .4), px * 2 + .4, .9, 1, EARTH, { at: .4, for: .7, way: WAY.rise, end: FIRST + .6 }) }
    const cabin = (x, z, y, colour, at) => p.block('inner', x, y, z, 5.2, 2.5, 2.3, paint(colour, S.hoarding), { at, for: .8, way: WAY.drop, end: TIDY - .2 }), fz = -hz + 1.7
    cabin(hx - 3.2, fz, PLINTH, 0xe7e4dc, 4.3); cabin(hx - 3.2, fz, PLINTH + 2.55, 0x3f7fae, 4.9)
    for (let i = 0; i < 6; i++) p.block('inner', -hx + 3.4 + (i % 2) * .2, PLINTH + Math.floor(i / 2) * .3, fz + (i % 2 - .5) * 1, 5.5, .26, .3, paint(0xa5482c, S.paint), { at: 4.5 + i * .12, for: .6, way: WAY.drop, end: 26 - i * 2.5 })
  }
  /** Roof over the way in, a frame round the doors and the name above it. */
  c.entrance = (z, { look, wood = TIMBER, accent = STEEL, wide = 9, high = 4.3, deep = 3.2 }) => {
    const y = PLINTH + high, at = c.skinAt(0) + 1.2, t = (k = 0) => ({ at: at + k, for: 1.3, way: WAY.fly }), lamp = paint(0xffe2b8, S.lamp), yaw = Math.PI
    p.block('outer', 0, y, z - deep / 2 + .1, wide, .34, deep + .4, look, t(), yaw); p.block('minor', 0, y - .07, z - deep / 2, wide - .5, .07, deep - .3, fine(wood), t(.1), yaw); p.block('outer', 0, y + .34, z - deep / 2 + .1, wide + .12, .07, deep + .5, accent, t(.2), yaw)
    for (const s of [-1, 1]) { p.block('minor', s * (wide / 2 - .9), y - .1, z - deep / 2, .09, .04, deep - .7, [0xffe2b8, S.lamp + FINE], t(.2), yaw); p.block('outer', s * (wide / 2 - .35), PLINTH, z - deep + .25, .2, high, .2, accent, { at: at - .3, for: .8, way: WAY.rise }); p.lamp(s * wide * .28, y - .25, z - deep * .55, 3, 0xffc98a) }
    // Door frame with a revolving door in the middle.
    for (const s of [-1, 1]) for (const [x, h, w, d] of [[2.3, 3.1, .26, .9], [1.05, 2.7, .12, .5]]) p.block('outer', s * x, PLINTH, z - d / 2 + .1, w, h, d, accent, { at: at + .3, for: .8, way: WAY.rise })
    p.block('outer', 0, PLINTH + 2.7, z - .35, 4.86, .4, .9, accent, t(.5), yaw); p.block('minor', 0, PLINTH + 2.66, z - .3, 4.2, .04, .5, lamp, t(.6), yaw)
    const turn = { at: at + .6, for: .8, way: WAY.rise }, frame = fine(accent), dz = z - .35; p.block('minor', 0, PLINTH, dz, .09, 2.64, .09, frame, turn)
    for (const a of [.7, .7 + Math.PI / 2]) { for (const [y0, high] of [[.02, .16], [1.05, .05], [2.54, .1]]) p.block('minor', 0, PLINTH + y0, dz, 1.76, high, .05, frame, turn, a); for (const s of [-.86, .86]) p.block('minor', Math.cos(a) * s, PLINTH, dz - Math.sin(a) * s, .05, 2.64, .05, frame, turn, a) }
    p.sign({ kind: 'name', x: 0, y: y + .41 + .5, z: z - deep + .02, wide: Math.min(wide - .6, 8), high: 1, yaw: Math.PI, light: 1 })
  }
  /** Machines on a flat roof: cooling units, a hut and two aerials. */
  c.machines = (x, z, hx, hz, y) => {
    const t = (k = 0) => ({ at: 32.5 + k, for: .9, way: WAY.drop })
    p.block('outer', x, y, z, hx * .9, 2.6, hz * .8, paint(0x9a9c9b, S.louvre), t())
    for (const s of [-1, 1]) { p.block('minor', x + s * hx * .68, y, z + hz * .2, hx * .34, 1.5, hz * .5, paint(0xb9bcbc, S.louvre + FINE), t(.3)); p.block('minor', x + s * hx * .68, y + 1.5, z + hz * .2, hx * .26, .12, hz * .4, fine(DARK), t(.5)) }
  }
  /** Mast in pieces that come out of each other, with a red light on top. */
  c.spire = (x, z, y, tall, wide, look, rings = 3) => {
    const n = 5; let at = SPIRE
    for (let i = 0; i < n; i++) { const w = wide * (1 - i / (n + .35)), h = tall / n, time = { at, for: .55, way: WAY.rise }; p.block('outer', x, y + i * h, z, w, h + .1, w, look, time); p.block('outer', x, y + i * h, z, w, h + .1, w, look, time, Math.PI / 4); if (i < rings) p.block('outer', x, y + (i + 1) * h - .25, z, w * 1.5, .22, w * 1.5, look, { at: at + .4, for: .5, way: WAY.pop }, Math.PI / 8); at += .34 }
    beacon(x, y + tall + .3, z)
  }
  const beacon = (x, y, z, s = .5) => { p.block('outer', x, y - .3, z, s, s, s, paint(0xff2a1a, S.lamp), { at: LIGHTS + .4, for: .5, way: WAY.pop }); p.lamp(x, y, z, 7, 0xff2414, 1, .3); c.peak = Math.max(c.peak || 0, y + .2) }
  c.beacon = beacon
  return c
}

const pick = (r, list) => list[Math.floor(r() * list.length)]
/** Colours of the glass (how it reflects), window frames, and the closed strip between two floors. open: metres of that strip, step: between uprights. */
const look = (glass, frame, strip, { high = .95, step = 1.5, warm = .6, lit = .5 } = {}) => ({ glass, frame, strip, high, step, warm, lit })

const BUILD = {
  /** Slender glass with setbacks; steel blades run past every setback, and a lantern carries the spire. */
  needle(c) {
    const { r, p } = c, a = c.reach - .5, floors = 34 + Math.floor(r() * 12), cut = .24 + r() * .24, metal = pick(r, [paint(0xcdd3d6, S.steel), paint(0xd9c08a, S.steel), paint(0xe8ebec, S.paint)]), led = paint(0xcfe6ff, S.led)
    const ends = r() < .5 ? [.46, .76, 1] : [.34, .6, .83, 1], sizes = ends.length === 3 ? [1, .8, .6] : [1, .85, .69, .52], tier = k => ends.findIndex(e => k <= e + 1e-6)
    const shape = n => plate(a * sizes[n], a * sizes[n], a * sizes[n] * cut * 1.15), deep = .42
    c.palette = look(pick(r, [[.30, .41, .50], [.36, .44, .44], [.47, .42, .34], [.24, .33, .46]]), metal[0], 0x4b5a64, { high: .8, warm: .45, lit: .4 })
    c.stack(floors, 8.2, 3.85, (i, k) => [shape(tier(k))], 99)
    c.front = a - .4
    const at = ends.map(e => { const l = c.levels.filter(q => q.i / (floors - 1) <= e + 1e-6).at(-1); return l.y + l.h })
    for (const level of c.levels) {
      const pts = level.shapes[0], setback = at.some(y => Math.abs(y - level.y - level.h) < .01)
      if (!level.i) { c.skin(level, grown(pts, -.6), { type: PANE.lobby, bay: 3.2 }); p.deck('outer', pts, level.y + level.h, .5, metal, { at: c.skinAt(0), for: 1.2, way: WAY.drop }, .1); continue }
      c.skin(level, pts, { bay: 3, type: setback ? PANE.plant : PANE.office })
    }
    sizes.forEach((_, n) => {
      const pts = shape(n), y0 = n ? at[n - 1] : PLINTH + 8.2, y1 = at[n]
      c.blades(pts, 1.5, n ? y0 : PLINTH + 7.7, y1 + (n === sizes.length - 1 ? 1 : 3.4), { wide: .09, deep, look: metal }); c.corners(pts, n ? y0 : PLINTH + 7.7, y1 + 1.5, .16, led, deep + .1)
      if (n < sizes.length - 1) c.terrace(pts, y1, { look: metal })
    })
    for (const q of shape(0)) p.block('outer', q[0] * .95, PLINTH, q[1] * .95, .7, 7.8, .7, metal, { at: c.skinAt(0) + .2, for: 1, way: WAY.rise }, Math.PI / 4)
    // Lantern: two glowing storeys that lean inwards.
    const top = shape(sizes.length - 1), last = c.levels.at(-1), high = 7 + r() * 4, s = sizes.at(-1)
    p.deck('outer', top, c.top + .1, .4, metal, { at: 31.4, for: 1, way: WAY.drop }, .2)
    c.skin(last, scaled(top, .84), { type: PANE.crown, bay: 1.6, from: c.top, to: c.top + high, upper: scaled(top, .5), at: 32 }); p.deck('outer', scaled(top, .52), c.top + high + .1, .5, metal, { at: 33.6, for: 1, way: WAY.drop })
    c.skeleton([[0, 0, a * s * .62, a * s * .62]]); c.spire(0, 0, c.top + high, 24 + r() * 14, a * s * .3, metal)
    c.solids = sizes.map((k, n) => ({ x: 0, z: 0, hx: a * k, hz: a * k, yaw: 0, y0: n ? at[n - 1] : 0, y1: at[n] }))
    c.entrance(-a + .2, { look: paint(0x30363a, S.paint), accent: metal })
  },

  /** Every floor is turned a little further than the one below. White floor edges and light lines on the corners show the twist. */
  twist(c) {
    const { r, p } = c, floors = 28 + Math.floor(r() * 15), out = .8, cut = .3, a = (c.reach - .2) / Math.hypot(1, 1 - cut) - out, turn = (r() < .5 ? -1 : 1) * lerp(1.9, 2.9, r()), slim = lerp(.72, .86, r()), white = pick(r, [paint(0xf1efe8, S.paint), paint(0xe3dccd, S.paint), paint(0xdfe5e8, S.paint)]), led = paint(pick(r, [0xbfe3ff, 0xffdca8, 0xa8f0e4]), S.led)
    const shape = k => spun(scaled(plate(a, a, a * cut), lerp(1, slim, smoothstep(0, 1, k))), turn * k * k * (1.6 - .6 * k))
    c.palette = look(pick(r, [[.24, .40, .48], [.27, .36, .47], [.23, .42, .41]]), 0xb9c2c6, 0x24313a, { high: .5, warm: .6, lit: .38 })
    c.stack(floors, 7.8, 3.8, (i, k) => [i ? shape(k) : shape(0)], 15)
    c.front = a - .5
    for (const level of c.levels) {
      const pts = level.shapes[0], time = { at: level.t, for: 1.15, way: WAY.drop }
      if (!level.i) { c.skin(level, grown(pts, -.7), { type: PANE.lobby, bay: 3 }); for (const q of pts) p.block('outer', q[0] * .95, PLINTH, q[1] * .95, .85, 7.6, .85, white, { at: c.skinAt(0), for: 1, way: WAY.rise }, Math.atan2(q[0], q[1])); continue }
      c.skin(level, pts, { bay: 2.6, rooms: 2, type: level.kind === 'plant' ? PANE.plant : PANE.office }); p.deck('outer', pts, level.y + .1, .44, white, time, out)
      for (const [j, e] of edges(pts).entries()) if (j % 2) for (const q of [e.a, e.b]) p.block('outer', q[0] * 1.015, level.y + .1, q[1] * 1.015, .13, level.h - .44, .13, led, { at: c.skinAt(level.i) + .5, for: 1, way: WAY.fly }, e.yaw)
    }
    // The blades on top are cut off at a slant.
    const last = shape(1), lean = r() * 6.28, rim = ([x, z]) => c.top + 3 + 5.5 * (.5 + .5 * Math.sin(Math.atan2(x, z) + lean))
    c.terrace(last, c.top, { look: white, high: .6 }); p.deck('outer', last, c.top + .1, .44, white, { at: LAST, for: 1.1, way: WAY.drop }, out)
    c.blades(last, 1.25, c.top, (x, z) => rim([x, z]), { wide: .16, deep: .8, look: white, out: -.3 }); c.machines(0, 0, a * .4, a * .4, c.top + .1)
    c.skeleton([[0, 0, a * .4, a * .4]], { slabs: false }); c.beacon(last[0][0] * .2, c.top + 11, last[0][1] * .2, .4); p.block('outer', last[0][0] * .2, c.top, last[0][1] * .2, .22, 10.8, .22, white, { at: SPIRE, for: 1.2, way: WAY.rise })
    c.solids = [0, Math.PI / 4].map(yaw => ({ x: 0, z: 0, hx: a * .92, hz: a * .92, yaw, y0: 0, y1: c.top }))
    c.entrance(-a + .5, { look: white, wide: 8 })
  },

  /** Limestone piers, dark windows, bronze panels, and a crown in steps that is lit from below at night. */
  deco(c) {
    const { r, p } = c, a = c.reach - .35, floors = 24 + Math.floor(r() * 15), stone = paint(pick(r, [0xd8c8a8, 0xcdc3b2, 0xc4a988, 0xd9d3c6]), S.stone), gold = paint(pick(r, [0xc9973f, 0xb9853a, 0xd3ab62]), S.gold), glow = paint(0xffbf70, S.led)
    const ends = [lerp(.4, .5, r()), lerp(.7, .78, r()), 1], sizes = [1, .8, .6], tier = k => ends.findIndex(e => k <= e + 1e-6), shape = n => plate(a * sizes[n], a * sizes[n], a * .07), bay = 2.45
    c.palette = look([.13, .15, .17], 0x6a5233, 0x3b2f22, { high: 1.25, step: 1.2, warm: .85, lit: .5 })
    c.stack(floors, 9, 3.75, (i, k) => [shape(tier(k))], 99)
    c.front = a - .2
    const at = ends.map(e => { const l = c.levels.filter(q => q.i / (floors - 1) <= e + 1e-6).at(-1); return l.y + l.h })
    for (const level of c.levels) c.skin(level, grown(level.shapes[0], level.i ? 0 : -.35), { bay: level.i ? bay : 3.4, type: level.i ? PANE.deco : PANE.lobby, rooms: 2 })
    p.deck('outer', shape(0), PLINTH + 9.3, .9, stone, { at: c.skinAt(0), for: 1.2, way: WAY.drop }, .5); p.deck('outer', shape(0), PLINTH + 9.42, .14, gold, { at: c.skinAt(0) + .2, for: 1.2, way: WAY.drop }, .56)
    sizes.forEach((_, n) => {
      const pts = shape(n), y0 = n ? at[n - 1] : PLINTH, y1 = at[n], tall = 1.6
      c.blades(pts, bay, n ? y0 : PLINTH + 9, y1 + tall, { wide: .78, deep: .55, look: stone, corners: false })
      if (!n) c.blades(pts, 5, PLINTH, PLINTH + 9, { wide: 1.1, deep: .6, look: stone, corners: false })
      for (const e of edges(pts)) if (e.len > 3) for (const q of [e.a, e.b]) { const s = q === e.a ? .8 : -.8, dx = (e.b[0] - e.a[0]) / e.len, dz = (e.b[1] - e.a[1]) / e.len; p.block('outer', q[0] + dx * s + e.nx * .2, y0, q[1] + dz * s + e.nz * .2, 1.9, y1 + tall + .8 - y0, .85, stone, { at: 0, for: 1, way: WAY.skin }, e.yaw) }
      else p.block('outer', (e.a[0] + e.b[0]) / 2, y0, (e.a[1] + e.b[1]) / 2, e.len + .3, y1 + tall - y0, .5, stone, { at: 0, for: 1, way: WAY.skin }, e.yaw)
      // A golden cap on every pier, and a light at its foot where the next part steps back.
      for (const e of edges(pts)) { const k = Math.round(e.len / bay); for (let i = 1; i < k; i++) { const x = lerp(e.a[0], e.b[0], i / k), z = lerp(e.a[1], e.b[1], i / k); p.block('outer', x + e.nx * .28, y1 + tall, z + e.nz * .28, .5, .55, .4, gold, { at: c.timeAt(y1 - 1) + 1 + i * .05, for: .7, way: WAY.pop }, e.yaw); if (n) p.block('outer', x + e.nx * 1, y0 + .05, z + e.nz * 1, .5, .18, .3, glow, { at: c.timeAt(y0) + 1, for: .5, way: WAY.pop }, e.yaw) } }
      if (n < 2) c.terrace(pts, y1, { look: stone, high: 1.5 })
    })
    // The crown: five steps with lit slots, then the golden mast.
    let y = c.top, w = a * .6 * .84; p.deck('outer', shape(2), y + .1, .4, stone, { at: LAST + .3, for: 1, way: WAY.drop })
    for (let n = 0; n < 5; n++) {
      const high = 4.2 - n * .45, t = 31 + n * .6, e = plate(w, w, w * .18), count = 5 - Math.min(2, n)
      p.deck('outer', e, y + high, high, stone, { at: t, for: 1, way: WAY.drop }); p.deck('outer', e, y + high + .16, .2, gold, { at: t + .3, for: .8, way: WAY.drop }, .14)
      for (const side of [0, 1, 2, 3]) { const yaw = side * Math.PI / 2, sx = Math.sin(yaw), sz = Math.cos(yaw); for (let i = 0; i < count; i++) { const o = (i - (count - 1) / 2) * w * 1.5 / count, hi = (high - .9) * (1 - Math.abs(i - (count - 1) / 2) * .2); p.block('outer', sx * (w + .03) + sz * o, y + .4, sz * (w + .03) - sx * o, w * .17, hi, .12, glow, { at: t + .6, for: .7, way: WAY.rise }, yaw); p.block('outer', sx * (w + .1) + sz * (o + w * .75 / count), y, sz * (w + .1) - sx * (o + w * .75 / count), w * .09, high + .5, .3, i % 2 ? gold : stone, { at: t + .5, for: .7, way: WAY.rise }, yaw) } }
      y += high; w *= .76
    }
    c.skeleton([[0, 0, a * .34, a * .34]]); c.spire(0, 0, y, 12 + r() * 7, w * .9, gold, 4); for (const s of [-1, 1]) p.lamp(s * a * .6, at[1] + 2, 0, 9, 0xffb060)
    c.solids = sizes.map((k, n) => ({ x: 0, z: 0, hx: a * k + .3, hz: a * k + .3, yaw: 0, y0: n ? at[n - 1] : 0, y1: at[n] }))
    c.entrance(-a + .1, { look: paint(0x2b2622, S.paint), accent: gold, wood: gold, wide: 8.4 })
  },

  /** White floors pushed to and fro, each with a deep balcony full of plants, stepping back to a garden on the roof. */
  garden(c) {
    const { r, p } = c, floors = 14 + Math.floor(r() * 13), deep = 1.9, push = .75, a = c.reach - deep - push, b = c.reach - deep - push, white = pick(r, [paint(0xf0ede5, S.paint), paint(0xe4dccb, S.paint), paint(0xe9ecec, S.paint)]), wood = paint(pick(r, [0xa8713f, 0x8c5a35, 0xb98a5a]), S.wood), steps = 3 + Math.floor(r() * 3), side = r() < .5 ? -1 : 1, rail = fine(paint(0x3a3f42, S.paint))
    const shape = (i, low = 0) => { const back = Math.max(0, i - (floors - 1 - steps * 2)), eat = Math.ceil(back / 2) * a * 1.15 / (steps + .4), s = i && !low ? (i % 2 ? 1 : -1) * push * (i % 4 < 2 ? 1 : .35) : 0; return moved(plate(a - eat / 2, b), -side * eat / 2 + s, i % 3 === 1 && i ? push * .6 : 0) }
    c.palette = look([.15, .21, .20], 0x54463a, 0xded8cb, { high: .42, step: 1.3, warm: .9, lit: .5 })
    c.stack(floors, 6.4, 3.7, i => [shape(i)], 99)
    c.front = a - .3; c.peak = c.top + 4.2
    const roofs = [...c.levels.slice(1).map(l => ({ y: l.y, pts: l.shapes[0], i: l.i, t: l.t })), { y: c.top, pts: shape(floors - 1), i: floors, t: LAST }]
    for (const level of c.levels) c.skin(level, grown(level.shapes[0], level.i ? 0 : -.3), { bay: level.i ? 2.9 : 3.1, type: level.i ? PANE.home : PANE.lobby, rooms: 2 })
    for (const [x, z] of plate(a - .1, b - .1)) p.block('outer', x, PLINTH, z, .6, 6, .6, white, { at: c.skinAt(0), for: 1, way: WAY.rise })
    for (const { y, pts, i, t } of roofs) {
      // The slab covers the floor below and its own balcony, so a step back leaves a terrace.
      const low = c.levels[i - 1].shapes[0], x0 = Math.min(pts[0][0], low[0][0]) - deep, x1 = Math.max(pts[1][0], low[1][0]) + deep, z1 = Math.max(pts[0][1], low[0][1]) + deep, z0 = Math.min(pts[2][1], low[2][1]) - deep, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0, time = { at: t, for: 1.15, way: WAY.drop }, grow = { at: t + c.lag, for: .9, way: WAY.pop }
      p.block('outer', cx, y - .36, cz, w, .42, d, white, time); p.block('outer', cx, y - .41, cz, w - .5, .06, d - .5, wood, time)
      for (const [x, z, sx, sz] of [[cx, z0 + .06, w, .05], [cx, z1 - .06, w, .05], [x0 + .06, cz, .05, d], [x1 - .06, cz, .05, d]]) { p.block('minor', x, y + 1.05, z, sx, .05, sz, rail, grow); p.block('minor', x, y + .55, z, sx, .03, sz, rail, grow) }
      // Planters along the edge; the ones on top of each other are shifted.
      const box = (x, z, sx, sz) => {
        p.block('outer', x, y + .06, z, sx, .5, sz, i % 2 ? white : wood, grow)
        const long = Math.max(sx, sz), n = Math.max(2, Math.round(long / 1.15)), along = sx > sz
        for (let k = 0; k < n; k++) { const o = ((k + .5) / n - .5) * long, big = r(); p.bush(x + (along ? o : (r() - .5) * .2), y + .75 + big * .2, z + (along ? (r() - .5) * .2 : o), .62 + big * .45, .75 + r() * .4, r(), t + c.lag + .6 + r() * 1.6, r() < .12 ? .8 : r() * .2); if (r() < .4) p.bush(x + (along ? o : Math.sign(x - cx) * .42), y + .05, z + (along ? Math.sign(z - cz) * .42 : o), .42, 1.7, r(), t + c.lag + 1.4 + r(), .15) }
      }
      const shift = (i % 3 - 1) * w * .16
      for (const s of [-1, 1]) { box(cx + s * shift + s * w * .12, s < 0 ? z0 + .45 : z1 - .45, w * .42, .6); box(s < 0 ? x0 + .45 : x1 - .45, cz - s * shift * .6, .6, d * .36) }
      const free = (pts[1][0] - pts[0][0]) / 2, gone = (low[1][0] - low[0][0]) / 2 - free
      if (gone > 1.2 && i < floors) { const tx = side > 0 ? pts[1][0] + gone + .6 : pts[0][0] - gone - .6; c.tree(tx, y, cz + d * .24, 3.6 + r(), .2 + r()); if (r() < .7) c.tree(tx, y, cz - d * .26, 3.2 + r(), .5 + r()) }
    }
    // Roof garden with a pergola.
    const end = shape(floors - 1), [cx, cz] = middle(end), w = end[1][0] - end[0][0], t = (k = 0) => ({ at: 32.4 + k, for: .9, way: WAY.drop })
    p.block('outer', cx, c.top + .05, cz, w - .8, .1, b * 1.7, LAWN, t()); for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.block('outer', cx + sx * w * .24, c.top + .1, cz + sz * b * .34, .2, 2.7, .2, wood, { at: 33 + sx * .1, for: .8, way: WAY.rise })
    for (let k = 0; k < 9; k++) p.block('outer', cx, c.top + 2.75, cz + (k / 8 - .5) * b * .86, w * .62, .18, .12, wood, t(.9 + k * .07))
    for (const [x, z] of [[-.38, .62], [.36, -.6], [.38, .55], [-.36, -.55]]) c.tree(cx + w * x, c.top + .1, cz + b * z, 4 + r() * 1.4, .2 + r())
    c.skeleton([[-side * a * .3, 0, a * .3, b * .42]], { slabs: false }); c.beacon(-side * a * .3, c.top + 5.2, 0, .3); p.block('outer', -side * a * .3, c.top, 0, .12, 5, .12, white, { at: SPIRE, for: 1, way: WAY.rise })
    for (const s of [-1, 1]) p.lamp(cx + s * w * .2, c.top + 2.5, cz, 5, 0xffc98a)
    const full = c.levels.filter(l => l.i <= floors - 1 - steps * 2).at(-1)
    c.solids = [{ x: 0, z: 0, hx: a + deep, hz: b + deep, yaw: 0, y0: 0, y1: full.y + full.h }, ...c.levels.slice(full.i + 1).map(l => { const [x, z] = middle(l.shapes[0]); return { x, z, hx: (l.shapes[0][1][0] - l.shapes[0][0][0]) / 2, hz: b, yaw: 0, y0: l.y, y1: l.y + l.h } })]
    c.entrance(-b + .1, { look: white, wood, accent: paint(0x4a3b2e, S.paint), wide: 7.4, high: 3.9 })
  },

  /** Two slabs of different height on one base. A glass bridge between them is lifted up from the ground in one piece. */
  twin(c) {
    const { r, p } = c, floors = 28 + Math.floor(r() * 15), less = 4 + Math.floor(r() * 7), hx = c.reach * .35, cx = c.reach - hx - .5, hz = Math.min(c.reach - .6, 9.6), flip = r() < .5 ? -1 : 1, dark = pick(r, [paint(0x2b3034, S.paint), paint(0x6b4e32, S.gold), paint(0xd5d9da, S.paint)]), led = paint(pick(r, [0xffd9a0, 0xbfe3ff]), S.led)
    const tower = s => moved(plate(hx, hz, .9), s * cx, 0), base = plate(cx + hx, hz, .9), bridge = Math.round((floors - less) * lerp(.55, .72, r())), gap = cx - hx
    c.palette = look(pick(r, [[.34, .39, .44], [.48, .37, .26], [.28, .36, .43]]), dark[0], 0x1f2529, { high: .85, step: 1.5, warm: .5, lit: .4 })
    c.stack(floors, 8.4, 3.9, i => !i ? [base] : i < floors - less ? [tower(flip), tower(-flip)] : [tower(flip)], 14)
    c.front = hz - .5
    const low = c.levels[floors - less].y, roofs = [[flip, c.top], [-flip, low]]
    for (const level of c.levels) for (const pts of level.shapes) {
      if (!level.i) { c.skin(level, grown(pts, -.5), { type: PANE.lobby, bay: 3.1 }); p.deck('outer', pts, level.y + level.h, .7, dark, { at: c.skinAt(0), for: 1.2, way: WAY.drop }, .15); continue }
      c.skin(level, pts, { bay: 2.9, type: level.kind === 'plant' ? PANE.plant : PANE.office })
      if (level.i % 2) p.deck('outer', pts, level.y + .08, .2, dark, { at: c.skinAt(level.i) + .7, for: .9, way: WAY.drop }, .22)
    }
    for (const [s, y] of roofs) {
      const pts = tower(s), slant = ([, z]) => y + 2.4 + (z * s * flip / hz + 1) * 3.2
      c.blades(pts, 1.45, PLINTH + 8.3, (x, z) => slant([x, z]), { wide: .1, deep: .5, look: dark, only: (j, e) => e.len > 5 }); c.terrace(pts, y, { look: dark, high: .8, at: c.timeAt(y - 1) + .6 }); c.machines(s * cx, 0, hx * .7, hz * .5, y + .1)
      // One bright line down the inner face of each tower, seen from both ends.
      for (const e of [-1, 1]) p.block('outer', s * (gap + 1), PLINTH + 8.4, e * (hz + .3), .22, y - PLINTH - 7.4, .16, led, { at: 0, for: 1, way: WAY.skin }, 0)
    }
    // The bridge: two storeys of glass on a truss, with struts down to both towers.
    const B = c.levels[bridge], tb = B.t + c.lag + 4 * c.gap, hw = hz * .36, lift = { at: tb, for: 3.2, way: WAY.hoist }, box = plate(gap + .1, hw), y1 = B.y + B.h * 2
    for (const y of [B.y, B.y + B.h, y1]) p.block('outer', 0, y - .4, 0, gap * 2 + .3, .5, hw * 2 + .5, dark, lift)
    for (let n = 0; n < 2; n++) c.skin(B, box, { type: PANE.office, bay: 1.7, from: B.y + n * B.h + .1, to: B.y + (n + 1) * B.h - .4, at: tb, lift: 1, span: 0 })
    for (const z of [-hw, hw]) { for (const s of [-1, 1]) { p.bar('outer', [s * (gap + .1), B.y - 7.5, z * .8], [s * .3, B.y - .3, z], .34, .34, dark, { at: tb + 3, for: .9, way: WAY.pop }); p.bar('outer', [0, B.y, z * 1.06], [s * gap, y1 - .3, z * 1.06], .16, .2, dark, lift) } p.block('outer', 0, B.y - .5, z * 1.07, gap * 2, .1, .1, led, lift) }
    c.skeleton([[flip * cx, 0, hx * .45, hz * .4], [-flip * cx, 0, hx * .45, hz * .4, low]])
    c.beacon(flip * cx, c.top + 13, hz * .3, .4); p.block('outer', flip * cx, c.top + 2, hz * .3, .24, 11, .24, STEEL, { at: SPIRE, for: 1.2, way: WAY.rise }); c.beacon(-flip * cx, low + 7, hz * .3, .35); p.block('outer', -flip * cx, low + 2, hz * .3, .18, 5, .18, STEEL, { at: SPIRE + .3, for: 1, way: WAY.rise })
    c.solids = [{ x: 0, z: 0, hx: cx + hx, hz, yaw: 0, y0: 0, y1: PLINTH + 8.4 }, ...roofs.map(([s, y]) => ({ x: s * cx, z: 0, hx: hx + .3, hz: hz + .3, yaw: 0, y0: PLINTH + 8.4, y1: y })), { x: 0, z: 0, hx: gap, hz: hw, yaw: 0, y0: B.y - .4, y1 }]
    c.entrance(-hz + .3, { look: dark, wide: 9.6 })
  },

  /** Round glass body inside a net of steel, with a helipad on top. */
  diagrid(c) {
    const { r, p } = c, n = 12, every = 4, modules = 6 + Math.floor(r() * 4), floors = modules * every + 2, a = c.reach - .7, belly = lerp(.05, .13, r()), tip = lerp(.74, .84, r()), steel = pick(r, [paint(0xe9ecec, S.paint), paint(0x33393d, S.paint), paint(0xc8ced1, S.steel)]), led = paint(0xd8ecff, S.led)
    // The radius changes only between nodes, so the straight bars lie flat on the glass.
    const wide = k => a * (lerp(.9, tip, k ** 1.7) + belly * Math.sin(Math.min(1, k * 1.25) * Math.PI)), node = m => wide(m / modules), size = f => { const m = clamp((f - 1) / every, 0, modules), i = Math.min(modules - 1, Math.floor(m)); return lerp(node(i), node(i + 1), m - i) }
    c.palette = look(pick(r, [[.24, .38, .50], [.28, .42, .42], [.38, .40, .42]]), 0x8f999e, 0x232e36, { high: .9, step: 1.6, warm: .5, lit: .4 })
    c.stack(floors, 8, 3.85, i => [ring(n, size(i))], 99)
    c.front = a * .9
    for (const level of c.levels) { const pts = level.shapes[0]; if (!level.i) c.skin(level, scaled(pts, .9), { type: PANE.lobby, bay: 2.9 }); else c.skin(level, pts, { bay: 2.9, upper: ring(n, size(level.i + 1)), type: PANE.office }) }
    p.deck('outer', ring(n, node(0)), PLINTH + 8.1, .5, steel, { at: c.skinAt(0), for: 1.2, way: WAY.drop }, .1)
    const at = (k, m) => { const q = ring(n, (node(Math.max(0, m)) + .42) * (m < 0 ? 1.02 : 1))[((k % n) + n) % n], y = m < 0 ? PLINTH - .1 : c.levels[Math.min(floors - 1, 1 + m * every)].y; return [q[0], y, q[1]] }
    for (let m = -1; m < modules; m++) for (let k = 0; k < n; k++) {
      const base = m < 0, t = c.skinAt(Math.max(0, base ? 0 : 1 + m * every)) + (base ? 0 : c.gap * 2.2) + k / n * c.gap * 1.5, P = at(k, m), out = [P[0], 0, P[2]], time = { at: t, for: 1.3, way: WAY.fly }
      if ((k + m) % 2) continue
      for (const s of [-1, 1]) p.bar('outer', P, at(k + s, m + 1), .5, .42, steel, time, out)
      if (!base) { const yaw = Math.atan2(P[0], P[2]); p.block('outer', P[0], P[1] - .75, P[2], .95, 1.5, .62, steel, { at: t - .2, for: .8, way: WAY.pop }, yaw); p.block('outer', P[0] * 1.035, P[1] - .2, P[2] * 1.035, .4, .4, .16, led, { at: t + .4, for: .6, way: WAY.pop }, yaw) }
    }
    for (let m = 1; m <= modules; m++) { const pts = ring(n, node(m) + .3), y = at(0, m)[1]; for (const [k, e] of edges(pts).entries()) { const x = (e.a[0] + e.b[0]) / 2, z = (e.a[1] + e.b[1]) / 2, time = { at: c.skinAt(Math.min(floors - 1, m * every)) + k / n, for: 1.2, way: WAY.fly }; p.block('outer', x, y - .2, z, e.len, .34, .3, steel, time, e.yaw); p.block('outer', x + e.nx * .14, y - .34, z + e.nz * .14, e.len, .12, .12, led, time, e.yaw) } }
    // Helipad on a short neck.
    const top = ring(n, node(modules)), R = Math.max(7.6, node(modules) * .98), y = c.top + 4.4; c.terrace(top, c.top, { look: steel, high: 1 })
    p.deck('outer', ring(n, R * .55), y - .5, 4.2, paint(0x7d8588, S.louvre), { at: 32, for: 1, way: WAY.drop }); p.deck('outer', ring(n, R), y, .55, paint(0x4d565a, S.dark), { at: 33, for: 1.2, way: WAY.drop })
    for (const [k, q] of ring(n, R * .9).entries()) { p.bar('outer', [q[0] * .58, c.top, q[1] * .58], [q[0], y - .5, q[1]], .22, .22, steel, { at: 32.8 + k * .03, for: .8, way: WAY.pop }); p.lamp(q[0] * 1.1, y + .15, q[1] * 1.1, 1.6, 0x63ff9a) }
    for (const e of edges(ring(n, R + .5))) p.block('minor', (e.a[0] + e.b[0]) / 2, y - .3, (e.a[1] + e.b[1]) / 2, e.len, .08, .9, fine(STEEL), { at: 34, for: .8, way: WAY.pop }, e.yaw)
    p.sign({ kind: 'pad', x: 0, y: y + .03, z: 0, wide: R * 1.7, high: R * 1.7, flat: true, light: 1 })
    c.skeleton([[0, 0, a * .36, a * .36]]); c.beacon(R * .97, y + 1.1, 0, .25)
    c.solids = [0, Math.PI / 4].map(yaw => ({ x: 0, z: 0, hx: a * .9, hz: a * .9, yaw, y0: 0, y1: c.top + 1 })); c.solids.push({ x: 0, z: 0, hx: R * .96, hz: R * .96, yaw: 0, y0: y - .6, y1: y, landable: true })
    c.entrance(-a * .81, { look: steel, wide: 7.6, deep: 3.4 })
  },
}

/** Designs a tower for a plot. Returns what the player is told (name, floors, height, cost, style) and everything needed to draw it. */
export function design({ hx, hz }, { seed = 1, style } = {}) {
  seed = Math.abs(Math.round(Number(seed) || 0)) % 1e9
  const r = seeded(seed * 7919 + 13), kinds = Object.keys(STYLES), any = kinds[Math.floor(r() * kinds.length)]
  style = Object.hasOwn(STYLES, style ?? '') ? style : any
  const name = NAMES[style][Math.floor(r() * NAMES[style].length)], p = new Parts(), reach = Math.min(hx - 2.9, hz - 2.1), back = Math.min(2.2, hz - reach - .5), c = kit({ r, p, hx, hz, reach, back })
  for (let i = 0; i < 4; i++) r()
  p.back = back; BUILD[style](c); c.hull(); p.back = 0; c.grounds({ accent: style === 'deco' ? paint(0xc9973f, S.gold) : STEEL })
  // Crane mast: a lattice beside the tower, tied to it now and then. Only as high as it has to be.
  const mast = { x: reach + 1.5, z: back, top: c.top + ({ twist: 19, deco: 21 }[style] || 17) }, yellow = paint(0xf0b323, S.paint), rise = { at: .8, for: 1, way: WAY.mast }, h = .72; p.back = back
  p.block('inner', mast.x, -.6, 0, 2.1, 1.2, 2.5, CONCRETE, { at: .5, for: .7, way: WAY.rise, end: TIDY + .6 })
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.block('inner', mast.x + sx * h, 0, sz * h, .17, mast.top, .17, yellow, rise)
  for (let y = 0, k = 0; y < mast.top; y += 2.4, k++) for (const s of [-1, 1]) {
    const d = k % 2 ? 1 : -1, hi = Math.min(mast.top, y + 2.4)
    p.bar('inner', [mast.x - h * d, y, s * h], [mast.x + h * d, hi, s * h], .07, .07, yellow, rise); p.bar('inner', [mast.x + s * h, y, h * d], [mast.x + s * h, hi, -h * d], .07, .07, yellow, rise, [1, 0, 0])
    p.block('inner', mast.x, y, s * h, h * 2, .09, .09, yellow, rise)
  }
  for (const level of c.levels) if (level.i && level.i % 8 === 0) { const near = Math.max(...level.shapes.flat().map(q => q[0])); if (mast.x - near > .9) for (const s of [-1, 1]) p.bar('inner', [near - .8, level.y - .2, s * 1.9], [mast.x - h, level.y - .2, s * h], .14, .14, yellow, { at: level.t + c.lag, for: .8, way: WAY.pop, end: FOLD + .1 }, [0, 1, 0]) }
  const area = c.levels.reduce((sum, l) => sum + l.shapes.reduce((s, pts) => s + Math.abs(pts.reduce((t, q, i) => { const o = pts[(i + 1) % pts.length]; return t + q[0] * o[1] - o[0] * q[1] }, 0)) / 2, 0), 0)
  const height = Math.round(Math.max(c.top, c.peak || 0)), rate = { needle: 9.2, twist: 9.8, deco: 9, garden: 9.5, twin: 9, diagrid: 10 }[style]
  return {
    seed, style, kind: STYLES[style], name, floors: c.floors, height, cost: Math.round(area * rate / 1000 / 5) * 5, // Millions.
    top: c.top, peak: Math.max(c.top + 8, c.peak || 0), lag: c.lag, palette: c.palette, solids: c.solids, mast, back, half: { x: reach - .6, z: Math.min(reach, style === 'twin' ? 9.4 : reach) - .4 }, lobby: { front: c.front - back, high: c.levels[0].h },
    steps: c.levels.map(l => [l.t, l.y]).concat([[LAST, c.top]]), ...pack(p),
  }
}
function pack(p) {
  const { hull, outer, minor, inner } = p.groups, boxes = new Float32Array(hull.length + outer.length + minor.length + inner.length), n = list => list.length / BOX_STRIDE
  boxes.set(hull); boxes.set(outer, hull.length); boxes.set(minor, hull.length + outer.length); boxes.set(inner, hull.length + outer.length + minor.length)
  return { boxes, count: { hull: n(hull), outer: n(hull) + n(outer), minor: n(hull) + n(outer) + n(minor), all: boxes.length / BOX_STRIDE }, panes: new Float32Array(p.panes), plants: new Float32Array(p.plants), lamps: p.lamps, signs: p.signs }
}

const along = (steps, t) => { // Height reached at time t, a straight line between floors.
  if (t <= steps[0][0]) return 0
  for (let i = 1; i < steps.length; i++) if (t < steps[i][0]) return lerp(steps[i - 1][1], steps[i][1], (t - steps[i - 1][0]) / (steps[i][0] - steps[i - 1][0]))
  return steps.at(-1)[1] + Math.min(3, (t - steps.at(-1)[0]) * 2)
}
const ease = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k) }
/** How far the work is at a time 0..BUILD_TIME: heights of the core, the facade, the crane and the lit windows, and how far the crane is folded. */
export function stages(d, t, out = {}) {
  const { steps, lag, top, mast } = d, far = top + 60
  out.core = t < 1.6 ? 0 : Math.max(lerp(0, 5, ease((t - 1.6) / 1.4)), along(steps, t + 1.5)) + .4
  out.skin = t > LAST + lag ? top + Math.min(1, (t - LAST - lag) / 2) * 24 : along(steps, t - lag) * ease((t - FIRST - lag) / .8)
  out.fold = ease((t - FOLD) / 1)
  out.mast = Math.min(mast.top, Math.max(lerp(0, 26, ease((t - .8) / 2.6)), along(steps, t + 1.6) + 15)) * (1 - ease((t - FOLD - .7) / 2))
  out.lit = t < LIGHTS ? -1 : t >= BUILD_TIME - .6 ? 1e6 : far * ((t - LIGHTS) / (BUILD_TIME - .6 - LIGHTS))
  out.working = t > 3.4 && t < 34.5; out.slab = along(steps, t)
  return out
}
