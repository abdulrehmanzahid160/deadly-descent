// The president's house from the inside: rooms one walks through from the garage to the roof, their doorways, stairs, furniture and
// everything that is solid in the house. Mansion frame: x east, z south, front at -z.
import { GLOW } from './mesh.js'
import { P, DARK, WARM, lit, glassMat, glassRail, put } from './kit.js'
import { inside, room, face, around, sofa, table, floorLamp, pendants, plantPot, shelves, bed, chandelier } from './luxury.js'

export const F = .45, C1 = 4.35, L2 = 4.75, C2 = 7.8, R2 = 8.2 // Floor, ceiling, upper floor, its ceiling, roof deck.
export const E = 8.9, RISE = 3.7 // Eaves and gable of the entrance hall.
const D = 2.5, UP = L2 - F // Height of a doorway; the upper floor seen from the hall.
/** Doorways: [from, to] along their wall. */
export const DOOR = {
  front: [-15, -13], library: [-4.6, -3.4], study: [5.4, 6.6], living: [-3.6, -2.2], lounge: [5.4, 6.6], dining: [-9.4, -8], between: [13.6, 15], coreN: [-2.9, -1.5], coreS: [4.3, 5.7], kitchenSpa: [-2.8, -1.6], cinemaSpa: [6.2, 7.4], gallery: [-1.4, 0], garage: [-.2, 2],
  terraceN: [12.466, 14.733], terraceS: [5.667, 7.933], studyOut: [-27, -25], spaOut: [0, 2.2], balcony: [6.3, 8.4],
  master: [-1.7, -.5], dressing: [-23.9, -22.7], landingN: [-.3, .8], landingS: [1.5, 2.7], upN: [-6.6, -5.4], upS: [6.4, 7.6],
}
/** The stair to the upper floor and on to the roof, east of the living room. */
export const WELL = [17.3, -1.4, 19.1, 4.2]
const ROOF = [-6, -9.9, 26, 10.6], SUITES = [[-5.5, 3.6], [3.8, 13], [13.2, 17], [19.4, 25.5]]
const d = (name, low = 0) => [...DOOR[name], low, low + D]

/** Treads one can climb, from `from` up to `to` along x or z, between s0 and s1. */
function flight(w, along, from, to, s0, s1, y0, y1, m, open = []) {
  const n = Math.round((y1 - y0) / .2), at = i => from + (to - from) * i / n, box = (fn, a, b, c, e, ...rest) => along === 'x' ? fn(Math.min(a, b), c, Math.max(a, b), e, ...rest) : fn(c, Math.min(a, b), e, Math.max(a, b), ...rest)
  for (let i = 0; i < n; i++) {
    const y = y0 + (y1 - y0) * (i + 1) / n, a = at(i), b = at(i + 1), over = Math.sign(to - from) * .04
    box((x0, z0, x1, z1) => w.box(m, x0, y - .07, z0, x1, y, z1, ''), a - over, b, s0, s1)
    box((...r) => { w.solid(...r, y - .3, y, 'stair', true).step = true }, a, b, s0, s1)
  }
  // Glass balustrades on the open sides: their own low solids follow the steps.
  for (const s of open) {
    const p = (u, y) => along === 'x' ? [u, y, s] : [s, y, u]; w.quad(glassMat(0xa8c4c8, .12), p(to, y1 - .1), p(from, y0), p(from, y0 + 1), p(to, y1 + .95)); w.bar(P.metal(0xcaa66a), p(from, y0 + 1), p(to, y1 + .95), .03, 6)
    for (let i = 0; i < n; i += 3) { const y = y0 + (y1 - y0) * i / n; box((...r) => w.solid(...r, y - .2, y + 1.2, 'rail'), at(i), at(Math.min(n, i + 3)), s - .04, s + .04) }
  }
}
/** Straight solid wall with gaps. along 'x': it runs from a to b at z t0..t1; along 'z' the other way round. */
function wall(w, along, t0, t1, a, b, y0, y1, gaps = []) {
  const piece = (p, q, lo, hi) => { if (q - p > .02 && hi - lo > .02) along === 'x' ? w.solid(p, t0, q, t1, lo, hi) : w.solid(t0, p, t1, q, lo, hi) }
  let u = a
  for (const [p, q] of [...gaps].sort((g, h) => g[0] - h[0])) { piece(u, p, y0, y1); piece(p, q, y0 + D, y1); u = q }
  piece(u, b, y0, y1)
}

/** Everything one bumps into or stands on in the house. */
export function mansionSolids(w) {
  const floor = (x0, z0, x1, z1, y0, y1) => { w.solid(x0, z0, x1, z1, y0, y1, 'building', true).step = true }, rail = (x0, z0, x1, z1, y, h = 1.1) => w.solid(x0, z0, x1, z1, y - .1, y + h, 'rail'), g = DOOR
  // Entrance hall and dining room.
  wall(w, 'x', -9.2, -8.7, -22, -6, 0, E, [g.front]); wall(w, 'x', 10.7, 11.2, -22, -6, 0, E, [g.front]); wall(w, 'x', 3, 3.2, -21.6, -6.4, F, E, [g.dining])
  wall(w, 'z', -22.2, -21.6, -9, 11, F, L2, [g.library, g.study]); wall(w, 'z', -22.2, -21.6, -9, 11, L2, E, [g.master]); wall(w, 'z', -6.4, -5.6, -9, 11, F, L2 - .1, [g.living, g.lounge]); wall(w, 'z', -6.4, -5.6, -9, 11, L2, E, [g.landingN, g.landingS])
  w.solid(-23.4, -12.7, -4.6, 12, E - .1, E + .5); w.solid(-16, -12, -12, 9, E, E + RISE)
  // West wing.
  wall(w, 'z', -32.1, -31.7, -8, 9, 0, L2, [g.gallery]); wall(w, 'z', -32.1, -31.7, -8, 9, L2, R2); wall(w, 'x', -8, -7.5, -32, -22, 0, R2); wall(w, 'x', 8.6, 9, -32, -22, F, L2, [g.studyOut]); wall(w, 'x', 8.6, 9, -32, -22, L2, R2)
  wall(w, 'x', .9, 1.1, -31.7, -22.2, F, C1); wall(w, 'x', .9, 1.1, -31.7, -22.2, L2, C2, [g.dressing]); floor(-32, -8, -22, 9, C1, L2); floor(-32, -8, -22, 9, C2, R2)
  // East wing, ground floor.
  wall(w, 'x', -8.1, -7.7, -6, 17, F, L2 - .42, [g.terraceN]); wall(w, 'x', -8.1, -7.7, 19.4, 26, 0, L2 - .42); wall(w, 'x', 8.7, 9.1, -6, 26, F, L2 - .42, [g.terraceS]); wall(w, 'x', 1, 1.2, -5.6, 17, F, C1, [g.between]); wall(w, 'x', 1, 1.2, 19.4, 26, F, C1)
  for (const [y0, y1] of [[F, L2 - .42], [L2, C2]]) for (const x of [17, 19.1]) wall(w, 'z', x, x + .3, -5.4, 9, y0, y1, [g.coreN, g.coreS])
  w.solid(17, -8.5, 19.4, -5.4, 0, 13.5); wall(w, 'z', 25.8, 26.2, -9, 9, F, C1, [g.kitchenSpa, g.cinemaSpa])
  // Spa.
  wall(w, 'x', -9, -8.6, 26, 32, 0, L2); wall(w, 'x', 8.6, 9, 26, 32, 0, L2); wall(w, 'z', 31.7, 32.1, -9, 9, F, L2, [g.spaOut]); floor(26, -9, 32, 9, C1, L2)
  // Upper floor and roof, with the hole of the stairs; balconies behind glass rails.
  around(ROOF, WELL, (x0, z0, x1, z1) => { floor(x0, z0, x1, z1, L2 - .42, L2); floor(x0, z0, x1, z1, C2, R2) })
  wall(w, 'x', -8.1, -7.8, -6, 26, L2, C2, [g.balcony]); wall(w, 'x', 8.8, 9.1, -6, 26, L2, C2, [g.balcony]); wall(w, 'x', 1, 1.2, -5.5, 17, L2, C2); wall(w, 'x', 1, 1.2, 19.4, 25.6, L2, C2); wall(w, 'z', 25.5, 26, -9.9, 10.6, L2, C2)
  for (const x of [3.6, 13]) { wall(w, 'z', x, x + .2, -8, 1, L2, C2, [g.upN]); wall(w, 'z', x, x + .2, 1.2, 9, L2, C2, [g.upS]) }
  for (const y of [L2, R2]) { rail(-6, -9.9, 26, -9.6, y); rail(-6, 10.3, 26, 10.6, y); rail(25.6, -9.9, 26, 10.6, y) } rail(-6, -9.9, -5.6, 10.6, R2)
  // Landing and bridge over the hall.
  floor(-11, -1.7, -6.4, 3, L2 - .3, L2); floor(-21.7, -1.7, -11, -.4, L2 - .3, L2); rail(-21.6, -1.74, -6.4, -1.66, L2); rail(-21.6, -.44, -11, -.36, L2); rail(-11.04, -.4, -10.96, .6, L2); rail(-11.04, 2.4, -10.96, 3, L2)
  // Bar on the roof.
  wall(w, 'x', -4.7, -4.5, 2, 17, R2, 11.05); wall(w, 'x', 6.5, 6.7, 2, 17, R2, 11.05); wall(w, 'z', 1.9, 2.1, -4.6, 6.6, R2, 11.05); wall(w, 'z', 16.7, 17, -3.3, 6.6, R2, 11.05); w.solid(.3, -6.5, 18.2, 8.5, 11.05, 11.4, 'building', true)
  rail(17.18, -1.4, 17.26, 4.3, R2); rail(19.14, -1.4, 19.22, 4.3, R2); rail(17.18, 4.22, 19.22, 4.3, R2)
  // Gallery to the garage.
  wall(w, 'x', -4.6, -3.9, -48.2, -32, 0, 4.2); wall(w, 'x', 6.4, 6.8, -48.2, -32, 0, 4.2)
}

const glow = color => lit(color, 3.4, GLOW.interior), oak = () => inside(P.beam, 0xb98a5c, .7), dark = () => inside(P.beam, 0x4e3524, .5), stone = () => inside(P.ashlar, 0xe9e4da, .8), rug = (w, x0, z0, x1, z1, color, y = .02) => { w.flat(inside(P.fabric, color, .6), x0, z0, x1, z1, y); w.flat(inside(P.fabric, 0xe2d6bd, .6), x0 + .18, z0 + .18, x1 - .18, z1 - .18, y + .004); w.flat(inside(P.fabric, color, .6), x0 + .26, z0 + .26, x1 - .26, z1 - .26, y + .008) }
const chair = (w, x, z, yaw, color = 0xcdbfa9) => w.in(x, 0, z, yaw, () => { const m = inside(P.fabric, color, .6); w.box(m, -.26, .42, -.26, .26, .5, .26, ''); w.box(m, -.26, .5, .2, .26, 1.02, .27, 'b'); for (const a of [-.22, .19]) for (const b of [-.22, .19]) w.box(DARK, a, 0, b, a + .03, .42, b + .03, 'bt') })
const solidTop = (w, m, x, z, sx, sz, h, y = 0) => { w.block(m, x, y, z, sx, h - y, sz, y ? '' : 'b'); w.solid(x - sx / 2, z - sz / 2, x + sx / 2, z + sz / 2, 0, h, 'prop') }
const stool = (w, x, z) => { w.cyl(DARK, x, 0, .03, z, .2, .2, 9); w.cyl(P.metal(0xcaa66a), x, .03, .68, z, .03, .03, 6, false); w.cyl(inside(P.fabric, 0x9c5a3c, .6), x, .68, .76, z, .2, .2, 10) }

/** The rooms as one sees them: from outside through the glass and from within. */
export function mansionRooms(w, random) {
  const c = -14, k = RISE / 8, marble = inside(P.ashlar, 0xe4dccd, .8), timber = inside(P.boards, 0xa8744a, .75), walnut = inside(P.boards, 0x8b5f3e, .75), trim = inside(P.beam, 0x6d4a30, .6), sage = inside(P.plaster, 0xb9c4ae, .5), blue = inside(P.plaster, 0xa9bccb, .5), panel = inside(P.boards, 0x6d4a30, .7), at = (y, fn) => w.in(0, y, 0, 0, fn)
  const south = (x0, x1, z, fn) => w.wall(x0, z, x1, z, fn), north = (x0, x1, z, fn) => w.wall(x1, z, x0, z, fn), chamber = (r, y0, y1, holes, opt = {}) => room(w, r[0], r[1], r[2], r[3], y0, y1, { open: '', holes, trim, ...opt })
  w.noCast(() => {
    // ---- entrance hall ----
    chamber([-21.6, -8.7, -6.4, 3], F, E, { n: [[-21, -7, 0, E - F]], s: [d('dining')], w: [d('library'), d('master', UP)], e: [d('living'), d('landingN', UP), d('landingS', UP)] }, { floor: marble, back: timber, ceiling: null, deep: { s: .1, w: .3, e: .4 } })
    for (const [z0, z1] of [[-8.7, 3], [3.2, 10.7]]) for (const s of [-1, 1]) { const p = [[c + s * 7.6, E, z0], [c + s * 7.6, E, z1], [c, E + 7.6 * k, z1], [c, E + 7.6 * k, z0]]; w.quad(timber, ...(s > 0 ? p : [p[1], p[0], p[3], p[2]]), { shade: .9 }) }
    w.quad(timber, [-6.4, E, 3], [-21.6, E, 3], [c, E + 7.6 * k, 3], [c, E + 7.6 * k, 3], { n: [0, 0, -1] }); w.quad(timber, [-21.6, E, 3.2], [-6.4, E, 3.2], [c, E + 7.6 * k, 3.2], [c, E + 7.6 * k, 3.2], { n: [0, 0, 1] })
    flight(w, 'x', -20.6, -11, .6, 2.4, F, L2, oak(), [.6, 2.4])
    // Landing and bridge: oak, a light line underneath, glass and brass on top.
    for (const [x0, z0, x1, z1] of [[-11, -1.7, -6.4, 3], [-21.6, -1.7, -11, -.4]]) { w.box(oak(), x0, L2 - .3, z0, x1, L2, z1, ''); w.box(glow(0xffd9a2), x0 + .2, L2 - .315, z0 + .1, x1 - .2, L2 - .3, z0 + .14, 'nsewt') }
    const rail = (ax, az, bx, bz) => { w.wall(ax, az, bx, bz, len => { glassRail(w, 0, len, L2, 0); w.box(P.metal(0xcaa66a), 0, L2 + 1.05, -.03, len, L2 + 1.09, .03, '') }) }
    rail(-6.4, -1.7, -21.6, -1.7); rail(-21.6, -.4, -11, -.4); rail(-11, -.4, -11, .6); rail(-11, 2.4, -11, 3)
    chandelier(w, c, 7.4, -5, 1.5)
    at(F, () => {
      rug(w, c - 2.2, -8.2, c + 2.2, -2, 0x8a3a2c); plantPot(w, -20.6, -7.6, 2.4, random); plantPot(w, -7.4, -7.6, 2.4, random)
      table(w, c, -5, 1.6, 1.6, .8); w.lathe(inside(P.flat, 0xd9d4c8, .6), c, -5, [[.12, .8], [.2, .95], [.16, 1.2], [.07, 1.3]], 10); w.blob(inside(P.flowers, 0xf1e3ea, .7), c, 1.6, -5, [.4, .36, .4], { seg: 8, rows: 5, jitter: .3, random })
      // Grand piano by the window.
      w.in(-18.6, 0, -6.2, .5, () => { const m = inside(P.flat, 0x15161a, .3); w.box(m, -.76, .62, -.95, .76, .94, .95, ''); w.box(m, -.76, .94, .1, .2, 1.8, .13, ''); w.box(inside(P.flat, 0xf4f0e6, .7), -.66, .7, -1.2, .66, .76, -.95, ''); w.box(m, -.76, .58, -1.24, .76, .7, -.95, ''); for (const [x, z] of [[-.6, -.8], [.6, -.8], [0, .75]]) w.cyl(m, x, 0, .62, z, .05, .07, 8, false); w.box(m, -.5, .42, -1.9, .5, .5, -1.5, ''); for (const x of [-.44, .4]) w.box(DARK, x, 0, -1.86, x + .04, .42, -1.54, 'bt'); w.solid(-.76, -1.24, .76, .95, 0, 1, 'prop') })
      sofa(w, -9.2, -6, -Math.PI / 2, 2.6, 0xd8cdb8)
    })
    south(-10.6, -7, 2.98, () => {}); north(-10.6, -7, 2.98, () => put(w, 'art1', .8, 5.3, 2.9, 7.5, .02, { glow: 0 })); for (const z of [-7.4, -.2]) w.box(glow(0xffd59a), -6.43, 2.6, z - .1, -6.41, 3.1, z + .1, '')
    // ---- dining room ----
    chamber([-21.6, 3.2, -6.4, 10.7], F, E, { n: [d('dining')], s: [[-21, -7, 0, E - F]], w: [d('study')], e: [d('lounge')] }, { floor: marble, back: timber, ceiling: null, deep: { n: .1, w: .3, e: .4 } })
    at(F, () => { table(w, c, 7.4, 5.2, 1.4); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) chair(w, c - 2 + i, 7.4 + s * 1.05, s > 0 ? 0 : Math.PI); chair(w, c - 3.1, 7.4, -Math.PI / 2, 0x7e2f2a); chair(w, c + 3.1, 7.4, Math.PI / 2); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) w.cyl(inside(P.flat, 0xf6f2ea, .8), c - 2 + i, .75, .765, 7.4 + s * .45, .14, .14, 12); for (const x of [c - 1, c + 1]) { w.cyl(P.metal(0xd8b065), x, .75, 1.1, 7.4, .03, .02, 7); w.lathe(lit(0xffb45a, 5, GLOW.interior), x, 7.4, [[.012, 1.1], [.018, 1.14], [.001, 1.2]], 6) } rug(w, c - 3.9, 5.4, c + 3.9, 9.4, 0x31485c); plantPot(w, -20.6, 9.6, 2.3, random); plantPot(w, -7.4, 9.6, 2.3, random) })
    pendants(w, c - 2.6, c + 2.6, 7.4, 4.4, 5, 1.7)
    // ---- library and study ----
    chamber([-31.7, -7.5, -22.2, .9], F, C1, { n: [[-30.8, -27.6, .55, 3.45], [-26.4, -23.2, .55, 3.45]], w: [d('gallery')], e: [d('library')] }, { wall: sage, deep: { n: .3, w: .35, e: .3 } })
    at(F, () => { sofa(w, -27, -2.4, Math.PI, 3); sofa(w, -29.6, -5, Math.PI / 2, 1.5, 0x7e4a32); sofa(w, -24.4, -6, -Math.PI / 2, 1.5, 0x7e4a32); solidTop(w, dark(), -27, -4.6, 1.3, .8, .42, .3); rug(w, -29.4, -6.4, -24.6, -1.8, 0x7a2f2a); floorLamp(w, -24.4, -2.4); north(-31, -22.8, .88, len => shelves(w, .3, len - .3, .1, 3.5)); w.solid(-31, .5, -22.8, .9, 0, 3.4, 'prop'); w.lathe(inside(P.flat, 0x3f6d8c, .5), -30.6, -2.6, [[.001, .82], [.2, .9], [.28, 1.1], [.2, 1.3], [.001, 1.38]], 14); w.cyl(dark(), -30.6, 0, .82, -2.6, .05, .05, 7); w.post(-30.6, -2.6, .3, 1.3, 'prop') })
    chamber([-31.7, 1.1, -22.2, 8.6], F, C1, { s: [[-31, -23, 0, 3.4]], e: [d('study')] }, { wall: panel, back: panel, deep: { s: .1, e: .3 } })
    at(F, () => {
      // The desk of the house, between two flags, with its back to the wall.
      rug(w, -31, 2.2, -26.2, 6.6, 0x1f3a63); solidTop(w, dark(), -28.8, 3.4, 2.4, 1.1, .78); w.box(inside(P.fabric, 0x24452f, .5), -29.7, .785, 3, -27.9, .79, 3.75, ''); chair(w, -28.8, 2.4, Math.PI, 0x2a2320); chair(w, -29.5, 4.7, 0, 0x7e4a32); chair(w, -28.1, 4.7, 0, 0x7e4a32); w.cyl(P.metal(0xcaa66a), -29.8, .78, 1.12, 3.1, .02, .02, 6); w.box(glow(0x7fd0a0), -29.98, 1.12, 3.02, -29.62, 1.2, 3.18, '')
      w.box(DARK, -28.9, .79, 3.25, -28.2, 1.24, 3.29, ''); w.pane(glow(0x5f8fc0), -28.87, .82, -28.23, 1.21, 3.245, {}); for (const [x, colors] of [[-30.9, [0x1d3a6e, 0xf4f1e8, 0xc89b3c]], [-26.7, [0x1d3a6e, 0xf4f1e8, 0xc89b3c]]]) { w.cyl(P.metal(0xcaa66a), x, 0, 2.5, 1.7, .025, .025, 7); w.lathe(P.metal(0xcaa66a), x, 1.7, [[.001, 2.62], [.05, 2.55], [.001, 2.48]], 8); colors.forEach((color, i) => w.box(inside(P.fabric, color, .6), x - .22 + i * .14, .9 + i * .1, 1.66 + i * .02, x - .06 + i * .14, 2.4, 1.78 - i * .02, '')); w.post(x, 1.7, .12, 2.5, 'prop') }
      south(-31, -23, 1.12, () => { put(w, 'art0', .9, 1.2, 3.6, 2.8, .03); shelves(w, 4.9, 7.6, .1, 3.2) }); w.solid(-26.1, 1.1, -23.4, 1.5, 0, 3.2, 'prop'); plantPot(w, -23.2, 8, 2, random); floorLamp(w, -31.1, 6.8)
    })
    // ---- living room, fireplace and kitchen ----
    chamber([-5.6, -7.7, 17, 1], F, C1, { n: [[-3.4, 17, 0, C1 - F]], s: [d('between')], w: [d('living')], e: [d('coreN')] }, { back: walnut, deep: { n: .1, s: .1, w: .4, e: .15 } })
    at(F, () => {
      north(-5.6, 17, .98, len => { const q = x => 17 - x; shelves(w, q(3.4), q(-4.8), .3, 3.2); w.box(inside(P.rubble, 0xf4ede2, .85), q(9.4), 0, 0, q(4.6), C1 - F, .5, 'n'); w.box(P.flat(0x0d0d0d), q(8.6), .35, .4, q(5.4), 1.15, .52, 'n'); w.box(lit(0xff8f35, 3.2, GLOW.interior), q(8.3), .42, .5, q(5.7), .62, .53, 'n'); w.box(P.flat(0x101418, { rough: .15 }), q(8.5), 1.7, .5, q(5.5), 3.35, .55, 'n'); put(w, 'art0', q(8.42), 1.76, q(5.58), 3.29, .56); put(w, 'art1', q(12.6), .9, q(10.8), 2.8, .03); return len })
      w.solid(4.6, .4, 9.4, 1, 0, 3.8, 'prop'); w.solid(-4.8, .6, 3.4, 1, 0, 3.2, 'prop')
      sofa(w, 7, -2.6, Math.PI, 4.2); sofa(w, 3.8, -4.4, Math.PI / 2, 3); sofa(w, 10.4, -4.4, -Math.PI / 2, 3); solidTop(w, dark(), 7, -4.6, 1.8, 1.1, .4, .1); rug(w, 2.8, -6.6, 11.2, -2, 0xb9ab97)
      floorLamp(w, 11.8, -2.4); floorLamp(w, 1.6, -6.2); plantPot(w, -4.6, -6.6, 2.1, random); plantPot(w, 15.9, -6.8, 2.2, random); table(w, -2, -5, 1.1, 2.6); for (const z of [-5.8, -5, -4.2]) { chair(w, -2.9, z, -Math.PI / 2); chair(w, -1.1, z, Math.PI / 2) }
    }); pendants(w, -3, -1, -5, C1, 2, 1.5)
    chamber([19.4, -7.7, 25.8, 1], F, C1, { n: [[19.4, 25, 0, C1 - F]], w: [d('coreN')], e: [d('kitchenSpa')] }, { deep: { n: .1, w: .15, e: .2 } })
    at(F, () => {
      solidTop(w, stone(), 22.6, -4.4, 3.4, 1.1, .95); w.block(inside(P.flat, 0x2c3033, .5), 22.6, .95, -4.4, .9, .02, .6, ''); for (const x of [21.4, 22.2, 23, 23.8]) stool(w, x, -5.4)
      solidTop(w, inside(P.flat, 0x2c3033, .5), 22.6, .7, 6, .6, .9); w.block(stone(), 22.6, .9, .7, 6, .05, .64, ''); w.block(inside(P.flat, 0x2c3033, .5), 22.6, 1.6, .82, 6, .9, .36, ''); w.box(glow(0xffe2b4), 19.8, 1.58, .66, 25.4, 1.6, .7, ''); w.block(P.metal(0xb9bdc0), 20.1, 0, .66, .9, 2.4, .7); w.lathe(P.metal(0xcfa04e), 24.2, .7, [[.12, .95], [.13, 1.12], [.02, 1.14]], 10)
      for (const [x, col] of [[23.2, 0xd8872c], [23.36, 0xb5392c], [23.28, 0x8aa63a]]) w.blob(inside(P.flat, col, .7), x, 1.05, -4.7, [.08, .08, .08], { seg: 7, rows: 5 })
    }); pendants(w, 21, 24.2, -4.4, C1, 3, 1.5)
    // ---- lounge, cinema ----
    chamber([-5.6, 1.2, 17, 8.7], F, C1, { s: [[-3.4, 17, 0, C1 - F]], n: [d('between')], w: [d('lounge')], e: [d('coreS')] }, { back: walnut, deep: { n: .1, s: .1, w: .4, e: .15 } })
    at(F, () => {
      sofa(w, 1, 3, Math.PI, 4); sofa(w, 4.2, 5, -Math.PI / 2, 2.6); solidTop(w, dark(), 1, 5, 1.6, 1, .4, .1); rug(w, -2, 2.4, 4.6, 7, 0x6d7f6a); floorLamp(w, -2.2, 2.4)
      w.block(inside(P.flat, 0x2a5a46, .7), 11.4, .74, 4.6, 2.8, .12, 1.5); w.block(dark(), 11.4, .62, 4.6, 3, .14, 1.7, ''); for (const x of [10.1, 12.7]) for (const z of [4, 5.2]) w.block(dark(), x, 0, z, .16, .62, .16); w.solid(9.9, 3.75, 12.9, 5.45, 0, .86, 'prop'); [0xd8b02c, 0x2c4fb0, 0xb5392c, 0x5a2f83, 0xe07a2c, 0xf4f1e8, 0x15161a].forEach((col, i) => w.blob(inside(P.flat, col, .6), 10.6 + i * .27, .9, 4.2 + (i * 37 % 9) * .1, [.035, .035, .035], { seg: 6, rows: 4 }))
      south(-5, 16, 1.23, () => { put(w, 'art1', 2, 1, 3.6, 2.7, .02); put(w, 'art0', 8, 1.1, 11, 2.6, .02) }); plantPot(w, 15.8, 7.8, 2.1, random); plantPot(w, -4.8, 7.9, 1.9, random)
      solidTop(w, dark(), 14.4, 7.6, .1, .1, .1)
    }); pendants(w, 10.2, 12.6, 4.6, C1, 3, 1.3)
    const night = inside(P.plaster, 0x3a3440, .5); chamber([19.4, 1.2, 25.8, 8.7], F, C1, { s: [[19.4, 24.6, 0, C1 - F]], w: [d('coreS')], e: [d('cinemaSpa')] }, { wall: night, back: night, floor: inside(P.fabric, 0x4c2a2e, .5), deep: { s: .1, w: .15, e: .2 } })
    at(F, () => { south(19.6, 25.6, 1.22, () => { w.box(P.flat(0x0a0b0d, { rough: .2 }), .5, .7, 0, 5.5, 3.2, .06, 'n'); put(w, 'art1', .6, .8, 5.4, 3.1, .07, { glow: 1.4, mode: GLOW.always }) }); sofa(w, 22.9, 4.6, 0, 3.4, 0x7c2430); sofa(w, 22.9, 7, 0, 3.4, 0x7c2430); for (const x of [19.7, 25.5]) solidTop(w, P.flat(0x15161a), x, 1.6, .36, .36, 1.5) })
    // ---- stairs to the upper floor and the roof ----
    const CORE = [17.3, -5.3, 19.1, 8.6]
    chamber(CORE, F, L2 - .42, { w: [d('coreN'), d('coreS')], e: [d('coreN'), d('coreS')] }, { ceiling: null, deep: { w: .15, e: .15 } }); chamber(CORE, L2, C2, { w: [d('coreN'), d('coreS')], e: [d('coreN'), d('coreS')] }, { ceiling: null, hole: WELL, deep: { w: .15, e: .15 } })
    flight(w, 'z', 4.2, -1.4, 17.3, 19.1, F, L2, oak()); flight(w, 'z', 4.2, -1.4, 17.3, 19.1, L2, R2, oak())
    for (const y of [F, L2]) for (const [z, up] of [[-4.6, 2.2], [6.8, 2.2], [1.6, 3.6]]) w.box(glow(0xffe2b4), 17.31, y + up, z - .12, 17.34, y + up + .3, z + .12, ''); south(17.3, 19.1, -5.28, len => { put(w, 'art1', .2, F + .8, len - .2, F + 2.9, .02); put(w, 'art0', .1, L2 + .9, len - .1, L2 + 2, .02) })
    // ---- upper floor ----
    chamber([-31.7, -7.4, -22.2, .9], L2, C2, { n: [[-31, -23, .5, 3]], w: [[-5, -3.8, .4, 3], [0, .9, .4, 3]], s: [d('dressing')], e: [d('master')] }, { back: walnut, deep: { n: .4, w: .25, s: .1, e: .3 } })
    chamber([-31.7, 1.1, -22.2, 8.6], L2, C2, { s: [[-30.6, -27.6, .1, 2.8], [-26.4, -23.4, .1, 2.8]], w: [[1.1, 1.2, .4, 3], [4.8, 6, .4, 3]], n: [d('dressing')] }, { floor: marble, deep: { s: .4, w: .25, n: .1 } })
    at(L2, () => {
      rug(w, -30, -4.6, -24.4, .2, 0x51607a); bed(w, -27.4, -.7, 0); floorLamp(w, -30.9, -.6); sofa(w, -27.4, -5.6, 0, 2.4, 0x51607a); solidTop(w, dark(), -23.2, -6.4, 1.2, .5, .8)
      south(-31.4, -24.4, 1.12, len => { const m = inside(P.boards, 0xe2d8c6, .7); w.box(m, 0, 0, 0, len, 2.6, .6, 'nb'); for (let i = 1; i < 8; i++) w.pane(DARK, len * i / 8 - .008, .05, len * i / 8 + .008, 2.55, .605); for (let i = 0; i < 8; i++) w.box(P.metal(0xcaa66a), len * (i + (i % 2 ? .12 : .84)) / 8, 1, .6, len * (i + (i % 2 ? .12 : .84)) / 8 + .03, 1.5, .64, '') }); w.solid(-31.4, 1.1, -24.4, 1.75, 0, 2.6, 'prop')
      w.lathe(inside(P.flat, 0xf5f2ec, .9), -27, 6.4, [[.5, 0], [.62, .1], [.76, .58], [.8, .6], [.72, .56], [.6, .3]], 20); w.cap(inside(P.water, 0x7fd3d8, .9), w.ring(-27, .48, 6.4, .7, .7, 18)); w.post(-27, 6.4, .8, .6, 'prop'); w.cyl(P.metal(0xcaa66a), -26, 0, 1, 6.4, .025, .025, 7); w.bar(P.metal(0xcaa66a), [-26, 1, 6.4], [-26.4, .94, 6.4], .02, 6); plantPot(w, -31, 8, 1.8, random); solidTop(w, stone(), -23.6, 4.4, 1, 2, .86)
    })
    const windows = [[-4.6, 3.2], [4.2, 12.6], [13.6, 16.6], [19.8, 24.6]].map(([a, b]) => [a, b, .06, 2.99])
    SUITES.forEach(([p, q], i) => {
      const core = i === 2 ? 'e' : i === 3 ? 'w' : '', sides = (up, z) => ({ [z === 'N' ? 'n' : 's']: [windows[i]], w: i === 3 ? [d('core' + z)] : i === 0 ? [d('landing' + z)] : [d(up)], e: i === 2 ? [d('core' + z)] : i === 3 ? [] : [d(up)] }), opt = { back: i < 2 ? walnut : undefined, wall: i === 3 ? blue : undefined, deep: { n: .1, s: .1, w: i === 0 ? .45 : i === 3 ? .15 : .1, e: core ? .15 : .1 } }
      chamber([p, -7.8, q, 1], L2, C2, sides('upN', 'N'), opt); chamber([p, 1.2, q, 8.8], L2, C2, sides('upS', 'S'), opt); const m = (p + q) / 2
      at(L2, () => {
        if (i === 0 || i === 3) { rug(w, m - 2, -3.4, m + 2, .4, i ? 0x31485c : 0x7a2f2a); rug(w, m - 2, 2, m + 2, 5.6, i ? 0x7a6a3a : 0x3f5a4a); bed(w, m, -.4, 0); bed(w, m, 2.6, Math.PI); if (i === 0) { sofa(w, m, -5.4, 0, 2.2); sofa(w, m, 7, Math.PI, 2.2) } else { solidTop(w, dark(), 24.9, -6.6, .8, 1.6, .78); chair(w, 24, -6.6, -Math.PI / 2) } }
        else if (i === 1) { rug(w, m - 2.6, -5, m + 2.6, -1, 0xb9ab97); sofa(w, m, -1.2, 0, 3.2); solidTop(w, dark(), m, -3.4, 1.3, .8, .4, .1); floorLamp(w, m + 2.6, -1.2); rug(w, m - 2.6, 2, m + 2.6, 6, 0xb9ab97); sofa(w, m, 2.4, Math.PI, 3.2); solidTop(w, dark(), m, 4.4, 1.3, .8, .4, .1); floorLamp(w, m - 2.6, 2.4); south(p, q, 1.22, () => put(w, 'art0', 5.6, .9, 8.4, 2.4, .02)); north(p, q, .98, () => put(w, 'art1', 5.8, .7, 7.4, 2.6, .02)) }
        else { plantPot(w, 14, -7, 1.9, random); south(13.4, 16.8, 1.22, () => shelves(w, .1, 3.2, .1, 2.7)); w.solid(13.4, 1.2, 16.8, 1.6, 0, 2.7, 'prop'); plantPot(w, 14.1, 8, 1.9, random) }
      })
    })
    // ---- roof bar, spa, gallery ----
    room(w, 2.1, -4.5, 16.9, 6.5, R2 + .02, R2 + 2.87, { open: 'nsew' })
    at(R2 + .03, () => { solidTop(w, inside(P.beam, 0x6d4a30, .6), 14, 2, .8, 6, 1.1); w.block(stone(), 14, 1.1, 2, 1, .05, 6.2, ''); for (const z of [0, 1.3, 2.6, 3.9]) stool(w, 13, z); w.box(dark(), 16.3, 0, -.8, 16.68, 2.3, 4.8, ''); for (let i = 0; i < 3; i++) { w.box(glow(0xffc277), 16.28, .8 + i * .5, -.6, 16.3, .83 + i * .5, 4.6, ''); for (let j = 0; j < 16; j++) w.cyl(inside(P.flat, [0x7a3b1c, 0x2f5a3a, 0xc9b28a, 0x3a5a8c][(i + j) % 4], .8), 16.2, .84 + i * .5, 1.12 + i * .5 + j % 3 * .03, -.4 + j * .33, .04, .025, 6) } w.solid(16.1, -.8, 16.7, 4.8, 0, 2.3, 'prop'); sofa(w, 6, 3.4, 0, 4); sofa(w, 6, -2, Math.PI, 4); solidTop(w, stone(), 6, .8, 2, 1.2, .37, .05); floorLamp(w, 3, 4) }); pendants(w, 13.99, 14.01, .2, R2 + 2.8, 1, 1); pendants(w, 13.99, 14.01, 3, R2 + 2.8, 1, 1)
    w.wall(17.22, -1.4, 17.22, 4.26, len => glassRail(w, 0, len, R2, 0)); w.wall(19.18, 4.26, 19.18, -1.4, len => glassRail(w, 0, len, R2, 0)); w.wall(17.22, 4.26, 19.18, 4.26, len => glassRail(w, 0, len, R2, 0))
    chamber([26.2, -8.6, 31.7, 8.6], F, C1, { n: [[27.4, 30.6, .55, 3.25]], s: [[27.2, 30.8, 0, 3.2]], e: [[-6.6, 6.6, 0, 3.5]], w: [d('kitchenSpa'), d('cinemaSpa')] }, { floor: stone(), wall: inside(P.ashlar, 0xd8d2c4, .6), deep: { n: .3, s: .3, e: .2, w: .2 } })
    at(F, () => { solidTop(w, stone(), 29.4, -5, 3, 3, .5); w.box(inside(P.water, 0x6fd8dc, 1.1), 28.1, .5, -6.3, 30.7, .52, -3.7, ''); w.box(stone(), 27.9, .5, -6.5, 30.9, .6, -6.3, 'b'); w.box(stone(), 27.9, .5, -3.7, 30.9, .6, -3.5, 'b'); w.glow(29.4, .6, -5, 2.6, 0x6be4ee); for (const z of [3.4, 5.2]) { w.in(29.4, 0, z, Math.PI / 2, () => { w.box(inside(P.boards, 0xb98a5c, .7), -.4, .3, -1, .4, .38, 1, ''); w.box(inside(P.fabric, 0xf4efe6, .8), -.36, .38, -.96, .36, .5, .96, 'b'); for (const a of [-.34, .28]) for (const b of [-.9, .84]) w.box(DARK, a, 0, b, a + .06, .3, b + .06, 'bt'); w.solid(-.4, -1, .4, 1, 0, .5, 'prop') }) } plantPot(w, 27, -7.6, 2.2, random); plantPot(w, 31, 7.8, 2, random) })
    chamber([-48.2, -3.9, -32.05, 6.4], F, 3.66, { e: [d('gallery')] }, { open: 'nw', back: walnut, deep: { e: .05 } })
    at(F, () => { north(-48.2, -32, 6.38, () => { put(w, 'art0', 2, .7, 5.4, 2.4, .03); put(w, 'art1', 7, .6, 8.7, 2.5, .03); put(w, 'art1', 9.4, .6, 11.1, 2.5, .03); shelves(w, 12.2, 15.6, .1, 2.9) }); w.solid(-47.6, 6, -44.2, 6.4, 0, 2.9, 'prop'); sofa(w, -40, 2.4, Math.PI, 3.6); solidTop(w, dark(), -40, .2, 1.5, .9, .4, .1); floorLamp(w, -37.4, 2.6); plantPot(w, -33.2, -2.9, 2.1, random); plantPot(w, -46.8, 5.2, 2.1, random) })
  })
}
export { WARM, face }
