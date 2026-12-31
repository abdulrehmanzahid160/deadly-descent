// Parts for the estate: glazed walls, furnished rooms, outdoor furniture. Rooms are real geometry behind clear glass.
import { GLOW } from './mesh.js'
import { P, DARK, WARM, lit, glassMat, put } from './kit.js'

/** Surface inside a lit room: dim by day, warm at night. */
export const inside = (surface, color, glow = .6) => surface(color, { glow, mode: GLOW.interior })
const OAK = 0xb98a5c, WALNUT = 0x6d4a30

/** Floor-to-ceiling glazing in a wall frame. n: panes, rails: heights of cross bars, gap: the pane that stands open as a doorway, up to the first bar. */
export function glassWall(w, x0, x1, y0, y1, { n = Math.max(1, Math.round((x1 - x0) / 2.2)), rails = [], frame = DARK, t = .07, d = .14, z = 0, cover = .1, color = 0x6f8a92, gap } = {}) {
  w.noCast(() => {
    const g0 = x0 + (x1 - x0) * gap / n, g1 = x0 + (x1 - x0) * (gap + 1) / n, runs = gap === undefined ? [[x0, x1]] : [[x0, g0], [g1, x1]], top = gap === undefined ? y1 : rails[0] ?? y1
    for (const [a, b] of runs) w.box(frame, a, y0, z - d, b, y0 + .07, z + .02, 'nb'); w.box(frame, x0, y1 - .09, z - d, x1, y1, z + .02, 'nt')
    for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; w.box(frame, Math.max(x0, x - t / 2), y0, z - d, Math.min(x1, x + t / 2), y1, z + .03, 'nbt') }
    for (const y of rails) w.box(frame, x0, y - .035, z - d, x1, y + .035, z + .01, 'n')
    for (const [a, b] of runs) if (b - a > .01) w.pane(glassMat(color, cover), a, y0, b, y1, z - .05)
    if (gap !== undefined) { if (top < y1 - .1) w.pane(glassMat(color, cover), g0, top, g1, y1, z - .05); const s = gap ? -1 : 1, l = s < 0 ? g0 : g1; for (const u of [l + s * .04, l + s * (g1 - g0) - s * .04]) w.box(frame, u - .035, y0 + .02, z - .24, u + .035, top - .02, z - .18, 'bt') } // The leaf is slid behind its neighbour.
  })
}
/** Calls fn(x0, z0, x1, z1) for the rectangles around a hole. */
export function around([x0, z0, x1, z1], hole, fn) {
  if (!hole) return fn(x0, z0, x1, z1)
  for (const [a, b, c, d] of [[x0, z0, x1, hole[1]], [x0, hole[3], x1, z1], [x0, hole[1], hole[0], hole[3]], [hole[2], hole[1], x1, hole[3]]]) if (c - a > .01 && d - b > .01) fn(a, b, c, d)
}
/** Inside face of one wall of a room. side: which wall (n s e w), at: where it stands, a..b: along it.
 *  holes: [from, to, low, high], measured from the floor; deep: how far they reach into the wall; trim: frame of the doorways. */
export function face(w, m, side, at, a, b, y0, y1, holes = [], { deep = 0, trim, floor = m } = {}) {
  const out = side === 'n' || side === 'w' ? -1 : 1, along = side === 'n' || side === 's', first = side === 'n' || side === 'e'
  const p = (u, y, k = 0) => along ? [u, y, at + out * k] : [at + out * k, y, u], tone = y => .72 + .28 * Math.min(1, (y - y0) / (y1 - y0))
  const piece = (u0, v0, u1, v1) => { if (u1 - u0 < .004 || v1 - v0 < .004) return; const [s, t] = first ? [u0, u1] : [u1, u0]; w.quad(m, p(s, v0), p(t, v0), p(t, v1), p(s, v1), { shade: [tone(v0), tone(v0), tone(v1), tone(v1)] }) }
  const slat = (u0, v0, u1, v1) => { const c = p(u0, v0, .01), e = p(u1, v1, -.035); w.box(trim, Math.min(c[0], e[0]), v0, Math.min(c[2], e[2]), Math.max(c[0], e[0]), v1, Math.max(c[2], e[2]), 'b') }
  let u = a
  for (const [h0, h1, low, high] of [...holes].sort((g, h) => g[0] - h[0])) {
    const s = Math.max(a, h0), t = Math.min(b, h1), lo = y0 + low, hi = Math.min(y1, y0 + high)
    piece(u, y0, s, y1); piece(s, y0, t, lo); piece(s, hi, t, y1); u = t
    if (deep) {
      const [l, r] = first ? [s, t] : [t, s], jamb = trim && high - low < 2.6 && t - s < 2.6 ? trim : m
      w.quad(jamb, p(l, lo), p(l, lo, deep), p(l, hi, deep), p(l, hi), { shade: .85 }); w.quad(jamb, p(r, lo, deep), p(r, lo), p(r, hi), p(r, hi, deep), { shade: .85 }); w.quad(jamb, p(l, hi, deep), p(r, hi, deep), p(r, hi), p(l, hi), { shade: .7 }); w.quad(floor, p(l, lo + .01), p(r, lo + .01), p(r, lo + .01, deep), p(l, lo + .01, deep), { shade: .85 })
    }
    if (trim && high - low < 2.6 && t - s < 2.6 && low !== .55) { slat(s - .1, lo, s, hi + .1); slat(t, lo, t + .1, hi + .1); slat(s, hi, t, hi + .1) }
  }
  piece(u, y0, b, y1)
}
/** Inside faces of a room. open: letters of the sides to leave out (n s e w); holes: { n: [[from, to, low, high]] } doorways and windows
 *  along those walls; deep: { n: metres } their depth; hole: [x0, z0, x1, z1] opening in the floor. */
export function room(w, x0, z0, x1, z1, y0, y1, { open = 'n', holes = {}, deep = {}, hole, trim, floor = inside(P.deck, OAK, .6), wall = inside(P.plaster, 0xd8c8ae, .42), back = wall, ceiling = inside(P.plaster, 0xf0e8da, .85), spots = true } = {}) {
  w.noCast(() => {
    around([x0, z0, x1, z1], hole, (a, b, c, d) => w.flat(floor, a, b, c, d, y0 + .01, { shade: .9 }))
    if (ceiling) w.quad(ceiling, [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1])
    // Darker near the floor, so the room has depth.
    for (const [side, m, at, a, b] of [['s', back, z1, x0, x1], ['n', back, z0, x0, x1], ['w', wall, x0, z0, z1], ['e', wall, x1, z0, z1]]) if (!open.includes(side)) face(w, m, side, at, a, b, y0, y1, holes[side], { deep: deep[side], trim, floor })
    if (spots && ceiling) { const nx = Math.max(1, Math.round((x1 - x0) / 3)), nz = Math.max(1, Math.round((z1 - z0) / 3.4)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = x0 + (i + .5) * (x1 - x0) / nx, z = z0 + (j + .5) * (z1 - z0) / nz; w.box(lit(0xffe6bd, 7, GLOW.interior), x - .09, y1 - .02, z - .09, x + .09, y1, z + .09, 'nsewt') } }
  })
}
const soft = (c, g = .55) => inside(P.fabric, c, g), wood = (c = WALNUT, g = .5) => inside(P.beam, c, g)
/** Sofa facing -z. Like the other furniture here it blocks the way. */
export function sofa(w, x, z, yaw, l = 2.6, color = 0xcfc4b2, m = soft(color)) {
  w.in(x, 0, z, yaw, () => { w.box(m, -l / 2, .12, -.45, l / 2, .42, .45, ''); w.box(m, -l / 2, .42, .2, l / 2, .82, .45, ''); for (const s of [-1, 1]) w.box(m, s < 0 ? -l / 2 : l / 2 - .2, .42, -.45, s < 0 ? -l / 2 + .2 : l / 2, .6, .2, ''); const n = Math.round(l / .8); for (let i = 0; i < n; i++) w.box(m, -l / 2 + .22 + i * (l - .44) / n, .42, -.42, -l / 2 + .2 + (i + 1) * (l - .44) / n, .5, .2, 'b', .96); w.block(soft(0x9c5a3c), -l / 2 + .5, .5, .06, .42, .36, .16); w.solid(-l / 2, -.45, l / 2, .45, 0, .8, 'prop') })
}
export function table(w, x, z, sx, sz, h = .75, m = wood()) { w.block(m, x, h - .06, z, sx, .06, sz, ''); for (const a of [-1, 1]) for (const b of [-1, 1]) w.block(DARK, x + a * (sx / 2 - .1), 0, z + b * (sz / 2 - .1), .06, h - .06, .06); w.solid(x - sx / 2, z - sz / 2, x + sx / 2, z + sz / 2, 0, h, 'prop') }
export function floorLamp(w, x, z, h = 1.7) { w.cyl(DARK, x, 0, h - .3, z, .015, .015, 4, false); w.cyl(DARK, x, 0, .03, z, .16, .16, 8); w.cyl(lit(0xffdca6, 3.4, GLOW.interior), x, h - .32, h, z, .24, .18, 9); w.glow(x, h - .15, z, 1.5, WARM); w.post(x, z, .1, h, 'prop') }
export function pendants(w, x0, x1, z, y, n = 3, drop = .9) { for (let i = 0; i < n; i++) { const x = x0 + (x1 - x0) * (i + .5) / n; w.bar(DARK, [x, y, z], [x, y - drop, z], .01, 4); w.lathe(lit(0xffd79a, 4, GLOW.interior), x, z, [[.01, y - drop - .03], [.17, y - drop], [.16, y - drop + .1], [.02, y - drop + .22]], 9); w.glow(x, y - drop, z, 1.1, WARM) } }
export function plantPot(w, x, z, h, random) { w.cyl(inside(P.concrete, 0x8d887f, .4), x, 0, h * .28, z, h * .13, h * .16, 9); for (let i = 0; i < 3; i++) w.blob(inside(P.leaf, 0x4e7439, .4), x + (random() - .5) * h * .22, h * (.5 + i * .16), z + (random() - .5) * h * .22, [h * .24, h * .2, h * .24], { seg: 7, rows: 4, jitter: .5, random }); w.post(x, z, h * .16, h * .8, 'prop') }
/** Shelves with books on a wall frame. */
export function shelves(w, x0, x1, y0, y1, d = .32) { const m = wood(WALNUT, .5), n = Math.round((y1 - y0) / .5), c = Math.round((x1 - x0) / 1.1); w.pane(inside(P.beam, 0x4a3422, .5), x0, y0, x1, y1, .008); for (let i = 0; i < c; i += 2) put(w, 'books', x0 + (x1 - x0) * i / c, y0, x0 + (x1 - x0) * (i + 1) / c, y1, d * .6); for (let i = 0; i <= n; i++) { const y = y0 + (y1 - y0) * i / n; w.box(m, x0, y - .02, 0, x1, y + .02, d, 'n') } for (let i = 0; i <= c; i++) { const x = x0 + (x1 - x0) * i / c; w.box(m, x - .02, y0, 0, x + .02, y1, d, 'nbt') } }
export function bed(w, x, z, yaw) { w.in(x, 0, z, yaw, () => { w.box(wood(), -1.05, .1, -1.1, 1.05, .3, 1.1, ''); w.box(soft(0xe9e4da, .7), -1, .3, -1.05, 1, .56, 1.05, 'b'); w.box(soft(0x7b6a58), -1.02, .33, -1.08, 1.02, .59, .1, 'b'); w.box(wood(), -1.5, .1, 1.1, 1.5, 1.3, 1.18, ''); for (const s of [-.5, .5]) w.block(soft(0xf4efe6, .8), s, .56, .75, .75, .14, .4); for (const s of [-1.4, 1.4]) { w.block(wood(), s, 0, .9, .45, .45, .4); w.cyl(lit(0xffdca6, 3, GLOW.interior), s, .62, .86, .9, .14, .1, 7) } w.solid(-1.6, -1.1, 1.6, 1.18, 0, .9, 'prop') }) }
export function chandelier(w, x, y, z, r = 1.1) {
  const m = lit(0xffdfa8, 4.5, GLOW.interior)
  w.bar(DARK, [x, y + 2.4, z], [x, y - .8, z], .012, 4)
  for (let k = 0; k < 3; k++) { const q = r * (1 - k * .28), h = y - k * .42, a = w.ring(x, h - .05, z, q, q, 20), b = w.ring(x, h + .05, z, q, q, 20), c = w.ring(x, h - .05, z, q - .05, q - .05, 20), d = w.ring(x, h + .05, z, q - .05, q - .05, 20); w.loft(m, [a, b]); w.loft(m, [d, c]); w.loft(m, [c, a]); w.glow(x, h, z, 1.6 + q, WARM) }
}

// ---- outdoors (these block the way) ----
export function lounger(w, x, z, yaw, towel) {
  w.in(x, 0, z, yaw, () => {
    const f = P.beam(0x9b7350), c = P.fabric(0xefeae0)
    w.box(f, -.35, .16, -1, .35, .24, .95, ''); for (const a of [-.3, .3]) for (const b of [-.9, .8]) w.block(f, a, 0, b, .06, .16, .06)
    w.box(c, -.33, .24, -.98, .33, .34, .25, 'b'); w.quad(c, [.33, .34, .25], [-.33, .34, .25], [-.33, .78, .92], [.33, .78, .92]); w.quad(f, [-.33, .2, .3], [.33, .2, .3], [.33, .76, .94], [-.33, .76, .94], { shade: .6 })
    if (towel) w.box(P.fabric(towel), -.34, .34, -.6, .34, .36, -.1, 'b')
    w.solid(-.36, -1, .36, .95, 0, .6, 'prop')
  })
}
export function daySofa(w, x, z, yaw, l = 2.6, color = 0xd9d2c4) { sofa(w, x, z, yaw, l, color, P.fabric(color)) }
/** Low bowl with flames that glow at night. */
export function firePit(w, x, z, r = .7) {
  w.lathe(P.concrete(0x84807a), x, z, [[r * .7, 0], [r, .34], [r, .42], [r * .84, .42], [r * .8, .3]], 14)
  w.noCast(() => { w.cap(P.gravel(0x3a3733), w.ring(x, .33, z, r * .8, r * .8, 12)); for (let i = 0; i < 5; i++) { const a = i * 1.257, d = i ? r * .34 : 0, h = i ? .34 : .55; w.lathe(lit(0xff8a2a, 5), x + Math.cos(a) * d, z + Math.sin(a) * d, [[.11, .33], [.09, .33 + h * .4], [.001, .33 + h]], 5) } w.glow(x, .62, z, 2.6, 0xff9440) })
  w.post(x, z, r, .5, 'prop')
}
/** Timber pergola with slats, x0..x1, z0..z1. */
export function pergola(w, x0, z0, x1, z1, h, m = P.beam(0x7b5638), y = 0) {
  const s = .16
  for (const x of [x0, x1 - s]) for (const z of [z0, z1 - s]) { w.box(m, x, y, z, x + s, y + h, z + s, 'bt'); w.post(x + s / 2, z + s / 2, .14, y + h) }
  for (const z of [z0, z1 - s]) w.box(m, x0 - .4, y + h, z, x1 + .4, y + h + .22, z + s, '')
  for (let i = 0, n = Math.round((x1 - x0) / .42); i <= n; i++) { const x = x0 + (x1 - x0 - .06) * i / n; w.box(m, x, y + h + .22, z0 - .4, x + .06, y + h + .38, z1 + .4, '') }
}
