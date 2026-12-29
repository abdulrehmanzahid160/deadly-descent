// Street furniture, planting and outdoor lights (object frame: front faces -z).
import { mat, GLOW } from './mesh.js'
import { P, IRON, DARK, STEEL, GRANITE, WARM, lit, put } from './kit.js'

/** Classic lantern on a pole. arm: metres toward -z. y: ground level around it. */
export function streetLamp(w, { h = 5.2, arm = 0, pool = 8, color = WARM, y = .02 } = {}) {
  w.cyl(IRON, 0, 0, .5, 0, .13, .09, 8); w.cyl(IRON, 0, .5, h, 0, .06, .045, 6)
  w.noCast(() => {
    if (arm) w.bar(IRON, [0, h - .15, 0], [0, h + .1, -arm], .035, 5)
    const z = -arm, y0 = arm ? h - .5 : h
    w.lathe(IRON, 0, z, [[.05, y0 - .05], [.12, y0], [.13, y0 + .04]], 6); w.lathe(lit(0xffd59a, 6), 0, z, [[.12, y0 + .04], [.19, y0 + .42]], 6); w.lathe(IRON, 0, z, [[.24, y0 + .42], [.2, y0 + .5], [.06, y0 + .64], [.02, y0 + .74]], 6)
    w.glow(0, y0 + .25, z, 2.6, color); lightPool(w, 0, z, pool, color, y)
  })
  w.post(0, 0, .14, h)
}
/** Modern mast with a flat head (car parks, aprons). */
export function mast(w, { h = 7, arm = 1.6, pool = 12, y = .02 } = {}) {
  const m = P.flat(0x3a4145)
  w.cyl(m, 0, 0, h, 0, .09, .05, 6)
  w.noCast(() => { w.box(m, -.05, h - .06, -arm, .05, h + .02, 0, ''); w.box(m, -.15, h - .08, -arm - .6, .15, h + .01, -arm + .1, 'b'); w.box(lit(0xe9f1ff, 7), -.12, h - .085, -arm - .56, .12, h - .08, -arm + .06, 'nsewt'); w.glow(0, h - .15, -arm - .3, 2.4, 0xdfe9ff); lightPool(w, 0, -arm, pool, 0xb9c8e8, y) })
  w.post(0, 0, .12, h)
}
export function lightPool(w, x, z, r, color, y = .02, rz = r) { w.quad(mat('pool', 0, color), [x - r, y, z + rz], [x + r, y, z + rz], [x + r, y, z - rz], [x - r, y, z - rz], { uv: [0, 0, 1, 1] }) }
/** Soft light on a wall, in a wall frame. */
export function wallWash(w, x, y, rx, ry, color = WARM, z = .03) { w.pane(mat('pool', 0, color), x - rx, y - ry, x + rx, y + ry, z, { uv: [0, 0, 1, 1] }) }
export function bollardLight(w, { h = .7, pool = 2.6, y = .02, color = WARM } = {}) {
  w.noCast(() => { w.block(DARK, 0, 0, 0, .12, h, .12); w.box(lit(0xffe0b0, 5), -.065, h - .16, -.065, .065, h - .06, .065, 'tb'); w.glow(0, h - .1, 0, .8, color); lightPool(w, 0, 0, pool, color, y) }); w.post(0, 0, .08, h)
}
export function bench(w, { wood = P.beam(0x9a6b43) } = {}) {
  for (let i = 0; i < 3; i++) w.box(wood, -.85, .42, -.24 + i * .16, .85, .46, -.11 + i * .16, '')
  w.noCast(() => { for (let i = 0; i < 2; i++) w.box(wood, -.85, .58 + i * .17, .22 + i * .04, .85, .71 + i * .17, .26 + i * .04, ''); for (const x of [-.65, .65]) { w.box(IRON, x - .03, 0, -.22, x + .03, .42, -.16); w.box(IRON, x - .03, 0, .2, x + .03, .9, .25) } })
  w.solid(-.85, -.26, .85, .32, 0, .9, 'prop')
}
export function bin(w) { w.cyl(P.flat(0x2f4438), 0, .1, .85, 0, .2, .24, 8, false); w.noCast(() => { w.cyl(IRON, 0, .85, .93, 0, .26, .26, 8); w.cyl(IRON, 0, 0, .1, 0, .12, .12, 6, false) }); w.post(0, 0, .25, .9, 'prop') }
export function bollard(w) { w.cyl(IRON, 0, 0, .85, 0, .07, .06, 6, false); w.noCast(() => w.lathe(IRON, 0, 0, [[.08, .85], [.09, .9], [.05, .98], [.001, 1]], 6)); w.post(0, 0, .08, .9) }
/** Clipped shrub in a tub. */
export function planter(w, random, { s = .9, ball = true, tub = P.concrete(0x9a968d), flowers, tall = 0 } = {}) {
  w.box(tub, -s / 2, 0, -s / 2, s / 2, .62, s / 2, 'bt'); w.noCast(() => w.flat(P.gravel(0x5b4632), -s / 2 + .06, -s / 2 + .06, s / 2 - .06, s / 2 - .06, .58))
  if (tall) w.lathe(P.leaf(0x466633), 0, 0, [[.1, .6], [s * .42, .8], [s * .4, 1.2], [s * .22, tall * .7], [.02, tall]], 9)
  else if (ball) { w.cyl(P.beam(0x5a4330), 0, .55, 1.35, 0, .04, .035, 5, false); w.blob(P.leaf(0x55753a), 0, 1.78, 0, [.52, .55, .52], { seg: 9, rows: 6, jitter: .16, random }) } else w.blob(P.leaf(0x5c7d3f), 0, .72, 0, [s * .5, .42, s * .5], { seg: 8, rows: 5, jitter: .25, random })
  if (flowers) w.noCast(() => w.box(P.flowers(flowers), -s / 2 + .03, .58, -s / 2 + .03, s / 2 - .03, .8, s / 2 - .03))
  w.solid(-s / 2, -s / 2, s / 2, s / 2, 0, 1.2, 'prop')
}
export function hedge(w, x0, z0, x1, z1, h, color = 0x4f6f37) {
  const m = P.leaf(color); w.both(() => w.box(m, x0, -.25, z0, x1, h, z1, 'b')); w.solid(x0, z0, x1, z1, -.25, h, 'prop')
}
/** Small tree with a full crown (gardens and squares; the forest is scenery). */
export function gardenTree(w, random, { h = 5, r = 1.7, color = 0x587a38 } = {}) {
  w.cyl(P.beam(0x5d4a39), 0, -.2, h * .5, 0, .13, .08, 7, false)
  // Several leaf clumps round a taller middle one, lower ones darker.
  for (let i = 0; i < 7; i++) { const a = i * 1.05 + random() * .6, d = i ? r * (.5 + random() * .16) : 0, up = i ? (i % 2 ? -.24 : .2) + random() * .16 : .42, k = i ? .56 + random() * .1 : .66; w.blob(P.leaf(color), Math.cos(a) * d, h * .68 + up * r, Math.sin(a) * d, [r * k, r * k * .86, r * k], { seg: 7, rows: 5, jitter: .34, random, shade: .8 + up * .4 }) }
  w.post(0, 0, .2, h, 'tree')
}
export function cafeSet(w, random, { parasol } = {}) {
  w.noCast(() => {
    w.cyl(P.beam(0xb98d5f), 0, .7, .74, 0, .38, .38, 10); w.cyl(IRON, 0, .03, .7, 0, .03, .03, 5, false); w.cyl(IRON, 0, 0, .03, 0, .22, .2, 8)
    const n = 3 + Math.floor(random() * 2), start = random() * 6
    for (let i = 0; i < n; i++) w.in(0, 0, 0, start + i / n * Math.PI * 2, () => { const s = P.fabric(0x8d5b3b); w.box(s, -.2, .43, .5, .2, .47, .9, ''); w.box(s, -.2, .55, .88, .2, .85, .91, ''); for (const x of [-.18, .16]) { w.box(IRON, x, 0, .52, x + .025, .43, .545, 'bt'); w.box(IRON, x, 0, .87, x + .025, .85, .895, 'bt') } })
  })
  if (parasol) umbrella(w, parasol)
  w.post(0, 0, .4, .8, 'prop')
}
export function umbrella(w, color, r = 1.55, h = 2.72) {
  w.cyl(P.beam(0xc79e6d), 0, 0, h, 0, .028, .028, 5, false)
  const a = P.fabric(color), low = w.ring(0, h - .55, 0, r, r, 8), top = w.ring(0, h, 0, .02, .02, 8)
  w.loft(a, [low, top]); w.noCast(() => { w.loft(a, [[...low].reverse(), [...top].reverse()], { shade: .6 }); w.loft(a, [low.map(p => [p[0], h - .72, p[2]]), low]) })
}
/** Pole with a sign facing -z. */
export function signPole(w, pic, { h = 2.5, s = .6, glow = 0, sw = s } = {}) {
  const m = P.flat(0x8b9195), x = sw / 2
  w.cyl(m, 0, 0, h + s * .5, 0, .035, .035, 6)
  w.noCast(() => { w.wall(x, -.05, -x, -.05, () => put(w, pic, 0, h - s / 2, sw, h + s / 2, 0, { glow })); w.quad(m, [-x, h - s / 2, -.045], [x, h - s / 2, -.045], [x, h + s / 2, -.045], [-x, h + s / 2, -.045]) })
  w.post(0, 0, .06, h + s / 2)
}
/** Traffic light. It blinks amber at all hours, so drivers never appear to ignore it. */
export function trafficLight(w) {
  const body = P.flat(0x15181a)
  w.cyl(P.flat(0x2b3033), 0, 0, 3.6, 0, .08, .06, 7)
  w.noCast(() => {
    w.box(body, -.17, 2.55, -.24, .17, 3.5, -.04, ''); w.wall(.15, -.245, -.15, -.245, () => put(w, 'traffic', 0, 2.62, .3, 3.44, 0))
    for (let i = 0; i < 3; i++) w.box(body, -.12, 2.88 + i * .27, -.36, .12, 2.9 + i * .27, -.24, 's')
    w.box(lit(0xffa92e, 5, GLOW.blink), -.07, 2.97, -.26, .07, 3.11, -.25, 'sewtb'); w.glow(0, 3.03, -.3, 1, 0xffa030, { blink: 1, always: true })
  })
  w.post(0, 0, .1, 3.6)
}
export function boulder(w, x, z, r, random, color = 0xa9a59a) { w.blob(P.plaster(color, { scale: 1.6 }), x, r * .3, z, [r, r * .75, r * .85], { seg: 7, rows: 4, jitter: .5, random }); w.post(x, z, r * .8, r, 'rock') }
/** Tuft of ornamental grass: leaning blades. */
export function tuft(w, x, z, h, random, color = 0xa39d62, y = 0) {
  const m = P.leaf(color, { scale: .8 })
  w.noCast(() => { for (let i = 0; i < 7; i++) { const a = random() * 6.3, l = h * (.7 + random() * .4), c = Math.cos(a), s = Math.sin(a), b = .06 * h, e = .1 + l * .42; for (const f of [1, -1]) w.quad(m, [x - s * b * f, y, z + c * b * f], [x + s * b * f, y, z - c * b * f], [x + c * e, y + l, z + s * e], [x + c * e, y + l, z + s * e], { n: [0, 1, 0], shade: [.5, .5, 1.1, 1.1] }) } })
}
/** Stone steps climbing toward +z between x0 and x1. Walkable: see slab() in ground.js. */
export function steps(w, x0, x1, z0, count, { rise = .15, tread = .36, m = GRANITE, from = 0 } = {}) {
  for (let i = 0; i < count; i++) w.box(m, x0, from - .1, z0 + i * tread, x1, from + (i + 1) * rise, z0 + count * tread, 'bs')
}
export function handrail(w, a, b) { w.noCast(() => { w.bar(STEEL, [a[0], a[1] + .95, a[2]], [b[0], b[1] + .95, b[2]], .025, 5); for (const p of [a, b]) w.bar(STEEL, p, [p[0], p[1] + .95, p[2]], .02, 5) }) }
