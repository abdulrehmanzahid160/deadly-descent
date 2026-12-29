// Parts for the estate: glazed walls, furnished rooms, outdoor furniture. Rooms are real geometry behind clear glass.
import { GLOW } from './mesh.js'
import { P, DARK, STEEL, WARM, lit, glassMat, put } from './kit.js'

/** Surface inside a lit room: dim by day, warm at night. */
export const inside = (surface, color, glow = .6) => surface(color, { glow, mode: GLOW.interior })
const CREAM = 0xe6dccb, OAK = 0xb98a5c, WALNUT = 0x6d4a30

/** Floor-to-ceiling glazing in a wall frame. n: panes, rails: heights of cross bars. */
export function glassWall(w, x0, x1, y0, y1, { n = Math.max(1, Math.round((x1 - x0) / 2.2)), rails = [], frame = DARK, t = .07, d = .14, z = 0, cover = .1, color = 0x6f8a92 } = {}) {
  w.noCast(() => {
    w.box(frame, x0, y0, z - d, x1, y0 + .07, z + .02, 'nb'); w.box(frame, x0, y1 - .09, z - d, x1, y1, z + .02, 'nt')
    for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; w.box(frame, Math.max(x0, x - t / 2), y0, z - d, Math.min(x1, x + t / 2), y1, z + .03, 'nbt') }
    for (const y of rails) w.box(frame, x0, y - .035, z - d, x1, y + .035, z + .01, 'n')
    w.pane(glassMat(color, cover), x0, y0, x1, y1, z - .05)
  })
}
/** Inside faces of a room; open: letters of the glazed sides to leave out (n s e w). */
export function room(w, x0, z0, x1, z1, y0, y1, { open = 'n', floor = inside(P.deck, OAK, .6), wall = inside(P.plaster, CREAM, .7), back = wall, ceiling = inside(P.plaster, 0xf0e8da, .85), spots = true } = {}) {
  w.noCast(() => {
    w.flat(floor, x0, z0, x1, z1, y0 + .01, { shade: .9 })
    if (ceiling) w.quad(ceiling, [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1])
    // Darker near the floor, so the room has depth.
    const s = { shade: [.72, .72, 1, 1] }
    if (!open.includes('s')) w.quad(back, [x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1], s)
    if (!open.includes('n')) w.quad(back, [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], s)
    if (!open.includes('w')) w.quad(wall, [x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1], s)
    if (!open.includes('e')) w.quad(wall, [x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], s)
    if (spots && ceiling) { const nx = Math.max(1, Math.round((x1 - x0) / 3)), nz = Math.max(1, Math.round((z1 - z0) / 3.4)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = x0 + (i + .5) * (x1 - x0) / nx, z = z0 + (j + .5) * (z1 - z0) / nz; w.box(lit(0xffe6bd, 7, GLOW.interior), x - .09, y1 - .02, z - .09, x + .09, y1, z + .09, 'nsewt') } }
  })
}
const soft = (c, g = .55) => inside(P.fabric, c, g), wood = (c = WALNUT, g = .5) => inside(P.beam, c, g)
/** Sofa facing -z. */
export function sofa(w, x, z, yaw, l = 2.6, color = 0xcfc4b2, m = soft(color)) {
  w.in(x, 0, z, yaw, () => { w.box(m, -l / 2, .12, -.45, l / 2, .42, .45, ''); w.box(m, -l / 2, .42, .2, l / 2, .82, .45, ''); for (const s of [-1, 1]) w.box(m, s < 0 ? -l / 2 : l / 2 - .2, .42, -.45, s < 0 ? -l / 2 + .2 : l / 2, .6, .2, ''); const n = Math.round(l / .8); for (let i = 0; i < n; i++) w.box(m, -l / 2 + .22 + i * (l - .44) / n, .42, -.42, -l / 2 + .2 + (i + 1) * (l - .44) / n, .5, .2, 'b', .96); w.block(soft(0x9c5a3c), -l / 2 + .5, .5, .06, .42, .36, .16) })
}
export function table(w, x, z, sx, sz, h = .75, m = wood()) { w.block(m, x, h - .06, z, sx, .06, sz, ''); for (const a of [-1, 1]) for (const b of [-1, 1]) w.block(DARK, x + a * (sx / 2 - .1), 0, z + b * (sz / 2 - .1), .06, h - .06, .06) }
export function floorLamp(w, x, z, h = 1.7) { w.cyl(DARK, x, 0, h - .3, z, .015, .015, 4, false); w.cyl(DARK, x, 0, .03, z, .16, .16, 8); w.cyl(lit(0xffdca6, 3.4, GLOW.interior), x, h - .32, h, z, .24, .18, 9); w.glow(x, h - .15, z, 1.5, WARM) }
export function pendants(w, x0, x1, z, y, n = 3, drop = .9) { for (let i = 0; i < n; i++) { const x = x0 + (x1 - x0) * (i + .5) / n; w.bar(DARK, [x, y, z], [x, y - drop, z], .01, 4); w.lathe(lit(0xffd79a, 4, GLOW.interior), x, z, [[.01, y - drop - .03], [.17, y - drop], [.16, y - drop + .1], [.02, y - drop + .22]], 9); w.glow(x, y - drop, z, 1.1, WARM) } }
export function plantPot(w, x, z, h, random) { w.cyl(inside(P.concrete, 0x8d887f, .4), x, 0, h * .28, z, h * .13, h * .16, 9); for (let i = 0; i < 3; i++) w.blob(inside(P.leaf, 0x4e7439, .4), x + (random() - .5) * h * .22, h * (.5 + i * .16), z + (random() - .5) * h * .22, [h * .24, h * .2, h * .24], { seg: 7, rows: 4, jitter: .5, random }) }
/** Shelves with books on a wall frame. */
export function shelves(w, x0, x1, y0, y1, d = .32) { const m = wood(WALNUT, .5), n = Math.round((y1 - y0) / .5), c = Math.round((x1 - x0) / 1.1); w.pane(inside(P.beam, 0x4a3422, .5), x0, y0, x1, y1, .008); for (let i = 0; i < c; i += 2) put(w, 'books', x0 + (x1 - x0) * i / c, y0, x0 + (x1 - x0) * (i + 1) / c, y1, d * .6); for (let i = 0; i <= n; i++) { const y = y0 + (y1 - y0) * i / n; w.box(m, x0, y - .02, 0, x1, y + .02, d, 'n') } for (let i = 0; i <= c; i++) { const x = x0 + (x1 - x0) * i / c; w.box(m, x - .02, y0, 0, x + .02, y1, d, 'nbt') } }
export function bed(w, x, z, yaw) { w.in(x, 0, z, yaw, () => { w.box(wood(), -1.05, .1, -1.1, 1.05, .3, 1.1, ''); w.box(soft(0xe9e4da, .7), -1, .3, -1.05, 1, .56, 1.05, 'b'); w.box(soft(0x7b6a58), -1.02, .33, -1.08, 1.02, .59, .1, 'b'); w.box(wood(), -1.5, .1, 1.1, 1.5, 1.3, 1.18, ''); for (const s of [-.5, .5]) w.block(soft(0xf4efe6, .8), s, .56, .75, .75, .14, .4); for (const s of [-1.4, 1.4]) { w.block(wood(), s, 0, .9, .45, .45, .4); w.cyl(lit(0xffdca6, 3, GLOW.interior), s, .62, .86, .9, .14, .1, 7) } }) }
/** Open stair rising from x0 to x1, z0 is its front side, with a glass balustrade. */
export function stair(w, x0, z0, x1, z1, y0, y1) {
  const n = 18, m = inside(P.beam, OAK, .7)
  for (let i = 0; i < n; i++) { const a = x0 + (x1 - x0) * i / n, b = x0 + (x1 - x0) * (i + 1) / n, y = y0 + (y1 - y0) * (i + 1) / n; w.box(m, Math.min(a, b), y - .08, z0, Math.max(a, b) + .04, y, z1, '') }
  w.quad(glassMat(0xa8c4c8, .12), [x1, y1 - .1, z0], [x0, y0, z0], [x0, y0 + 1, z0], [x1, y1 + .95, z0]); w.bar(STEEL, [x0, y0 + 1, z0], [x1, y1 + .95, z0], .025, 5)
}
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
export function daySofa(w, x, z, yaw, l = 2.6, color = 0xd9d2c4) { sofa(w, x, z, yaw, l, color, P.fabric(color)); w.in(x, 0, z, yaw, () => w.solid(-l / 2, -.45, l / 2, .45, 0, .8, 'prop')) }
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
