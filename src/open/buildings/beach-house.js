// What Port Amara is made of: white and pastel houses with balconies, hotel towers, and palms.
// Object frame like the town houses: front wall on z = 0 facing -z, body behind it, x centred.
import { P, DARK, GRANITE, WARM, lit, put, storey, windowFill, doorFill, shopFill, spread, hip, flatRoof, balcony, glassRail } from './kit.js'
import { GLOW } from './mesh.js'
import { SHOP_SIGNS } from './atlas.js'
import { umbrella } from './props.js'
import { townLettering } from './town-garages.js'

const TONES = [0xfbf7ef, 0xfbf7ef, 0xf7ecd2, 0xfbf7ef, 0xf4cdb0, 0xf1c1b6, 0xfaf4e6, 0xc4dde5, 0xcbe3d3, 0xf6e6aa, 0xe9a588], SHUTTER = [0x3f8f98, 0x2f6690, 0x5b8f76, 0xf4f1e8, 0x3a7a8c], AWNING = [0x2f8f9a, 0xe0694a, 0x2f5f8f, 0xe6b13c, 0xd9567a], BLOOM = [0xd8347a, 0xe4583c, 0xe86aa6]
const SIGNS = [15, 8, 5, 7, 9, 12, 13, 1, 4] // Shop signs that suit the seaside.
const WHITE = P.plaster(0xfdfbf5), pick = (r, list) => list[Math.floor(r() * list.length)]

/** Palm with a leaning trunk and feathered leaves. */
export function palm(w, r, h = 7, { fronds = 11, solid = true } = {}) {
  const lean = r() * 6.28, bend = h * (.05 + r() * .09), bx = Math.cos(lean) * bend, bz = Math.sin(lean) * bend, bark = P.beam(0xa18a6c), at = t => [bx * t * t, h * t, bz * t * t]
  const trunk = n => w.loft(bark, Array.from({ length: n + 1 }, (_, i) => { const t = i / n, [x, y, z] = at(t); return w.ring(x, y - (i ? 0 : .25), z, .19 - .08 * t + (i ? 0 : .08), .19 - .08 * t + (i ? 0 : .08), 6) }))
  trunk(5); w.farOnly(() => trunk(2))
  const [x, y, z] = at(1), start = r() * 6
  w.noCast(() => w.blob(P.leaf(0x8a7a3c), x, y - .1, z, [.24, .3, .24], { seg: 6, rows: 4 }))
  for (let i = 0; i < fronds; i++) {
    const a = start + i * 2.399, up = .75 - i / fronds * 1.05, long = h * .11 + 1.7 + r() * .5, c = Math.cos(a), s = Math.sin(a), m = P.leaf([0x5f8a3c, 0x6e9a45, 0x547a35][i % 3], { scale: .7 })
    // The rib rises and then hangs over; q: point on it at u, v metres to the side.
    const q = (u, v, d = 0) => { const l = long * u, e = up * l - 1.05 * long * u * u * .62 - d; return [x + c * l - s * v, y + e, z + s * l + c * v] }
    const blade = (p, k, t) => { w.quad(m, p, k, t, t, { n: [0, 1, 0], shade: [.75, .95, 1.1, 1.1] }); w.quad(m, k, p, t, t, { n: [0, 1, 0], shade: [.6, .7, .8, .8] }) }
    for (let j = 0; j < 7; j++) { const u = .1 + j * .125, v = long * .27 * Math.sin((u + .1) * 2.7); for (const side of [-1, 1]) blade(q(u, 0), q(u + .115, 0), q(u + .17, side * v, .16 + u * .25)) }
    blade(q(.95, -.08), q(.95, .08), q(1.12, 0))
    if (i % 2 === 0) w.farOnly(() => { for (const f of [1, -1]) w.quad(P.leaf(0x5f8a3c), q(.05, -.1 * f), q(.05, .1 * f), q(.6, long * .2 * f, .1), q(.6, -long * .2 * f, .1), { n: [0, 1, 0] }); for (const f of [1, -1]) w.quad(P.leaf(0x5f8a3c), q(.6, -long * .2 * f, .1), q(.6, long * .2 * f, .1), q(1.1, .05 * f), q(1.1, -.05 * f), { n: [0, 1, 0] }) })
  }
  if (solid) w.post(0, 0, .22, h, 'tree')
}

/** spec: { width, depth, floors, shop, roof: 'flat' | 'tiles', open: [left, right] sides one can see } */
export function beachHouse(w, r, { width: W, depth: D, floors, shop = false, roof = r() < .55 ? 'flat' : 'tiles', open = [true, true], tone = pick(r, TONES) }) {
  const g0 = shop ? 4 : 3.35, fh = 3.05, top = g0 + (floors - 1) * fh, a = W / 2, wall = P.plaster(tone), trim = tone === 0xfbf7ef ? P.plaster(0xe9dfca) : WHITE, shutter = P.louvre(pick(r, SHUTTER)), bloom = pick(r, BLOOM), kind = pick(r, ['long', 'single', 'single', 'shutters']), sign = pick(r, SIGNS)
  const far = len => ({ m: (kind === 'shutters' ? P.farShutter : P.farPlain)(tone), bays: Math.max(1, Math.round(len / 3.3)) })
  w.wall(a, 0, -a, 0, len => {
    const holes = [], door = { w: 1.2, y: .1, h: 2.4, fill: doorFill({ pic: pick(r, ['doorWood', 'doorGreen', 'doorModern']), wall, lamp: !shop, home: true }) }
    if (shop) {
      const frame = P.flat(pick(r, [0xf3efe4, 0x2f5f6b, 0x2a3440, 0xf3efe4])), front = s => shopFill({ interior: SHOP_SIGNS[s][4], offset: r() * .5, sign: s, frame, awning: pick(r, AWNING), seed: r() })
      if (len > 13.5) { const s = (len - 1.2 - 2.4) / 2; holes.push({ x: .5, w: s, y: .05, h: 2.9, fill: front(sign) }, { ...door, x: .5 + s + .7 }, { x: len - .5 - s, w: s, y: .05, h: 2.9, fill: front(SIGNS[(SIGNS.indexOf(sign) + 3) % SIGNS.length]) }) } else holes.push({ x: .5, w: len - 2.9, y: .05, h: 2.9, fill: front(sign) }, { ...door, x: len - 1.75 })
    } else {
      const n = Math.max(3, Math.round(len / 3.2)), d = Math.floor(n / 2)
      spread(len, n, 1.2).forEach((x, i) => holes.push(i === d ? { ...door, x } : { x, w: 1.2, y: .85, h: 1.6, fill: windowFill({ pic: `win0${Math.floor(r() * 8)}`, wall, sill: WHITE, trim, shutter: kind === 'shutters' ? shutter : null, flowers: r() < .4 ? bloom : 0, seed: r() }) }))
    }
    storey(w, len, 0, g0, wall, holes, { ground: true, far: far(len) })
    for (let f = 1; f < floors; f++) {
      const y = g0 + (f - 1) * fh, wide = kind === 'long', hw = wide ? 2.1 : 1.25, xs = spread(len, Math.max(2, Math.floor(len / (wide ? 3.7 : kind === 'shutters' ? 3.3 : 2.9))), hw)
      const french = i => wide || (kind === 'single' ? i % 2 === f % 2 || xs.length < 4 : i % 3 === 1)
      const fill = (x, i) => french(i) ? windowFill({ pic: wide ? 'slide' : 'french0', wall, r: .22, seed: r(), trim: wide ? null : trim }) : windowFill({ pic: `win0${Math.floor(r() * 8)}`, wall, sill: WHITE, trim: kind === 'shutters' ? null : trim, shutter: kind === 'shutters' ? shutter : null, flowers: r() < .3 ? bloom : 0, seed: r() })
      storey(w, len, y, y + fh, wall, xs.map((x, i) => ({ x, w: hw, y: french(i) ? .06 : .85, h: french(i) ? 2.35 : 1.5, fill: fill(x, i) })), { far: far(len) })
      if (wide) balcony(w, .35, len - .35, y + .03, 1.45, { kind: 'glass', slab: WHITE })
      else xs.forEach((x, i) => { if (french(i)) balcony(w, x - .4, x + hw + .4, y + .03, .95, { kind: 'iron', slab: WHITE, flowers: r() < .35 ? bloom : 0 }) })
      if (wide) w.farOnly(() => w.box(WHITE, .35, y - .2, 0, len - .35, y + .9, 1.4, 'n'))
    }
    w.noCast(() => { w.box(trim, -.04, top - .28, 0, len + .04, top, .22, 'n'); if (floors > 2) w.box(trim, 0, g0 - .16, 0, len, g0, .1, 'n') })
  })
  const side = (len, free, back) => {
    w.both(() => w.pane(wall, 0, -.3, len, top, 0, { shade: [.78, .78, 1, 1] }))
    if (free) w.noCast(() => { for (let f = 0; f < floors; f++) spread(len, Math.max(1, Math.round(len / 5)), 1.15).forEach(x => { const y = f ? g0 + (f - 1) * fh : 0; put(w, `win0${Math.floor(r() * 8)}`, x, y + .9, x + 1.15, y + 2.4, .03, { glow: 1.5, mode: GLOW.window, seed: r() }); w.box(WHITE, x - .08, y + .8, 0, x + 1.23, y + .9, .07, 'nb') }) })
    if (back) put(w, 'doorModern', len / 2 + 1.6, 0, len / 2 + 2.7, 2.2, .03)
  }
  w.wall(-a, 0, -a, D, len => side(len, open[1])); w.wall(a, D, a, 0, len => side(len, open[0])); w.wall(-a, D, a, D, len => side(len, true, true))
  w.in(0, 0, D / 2, 0, () => {
    const b = D / 2
    if (roof === 'tiles') { const rise = Math.min(2.6, b * .42); hip(w, { a, b, y: top, rise, eave: .55, m: P.tiles(pick(r, [0xc9774c, 0xbf6a44, 0xd08a5c])), soffit: WHITE }); w.solid(-a, -b, a, b, -.5, top + rise * .5); return }
    flatRoof(w, -a, -b, a, b, top, { wall, parapet: .95, coping: trim, deck: P.paving(pick(r, [0xdba985, 0xe6d8bd])) }); w.solid(-a, -b, a, b, -.3, top, 'building', true)
    // Roof terrace: a small house for the stairs, a parasol, and the water tank with its panel.
    w.both(() => w.box(WHITE, a - 3.4, top, b - 3.6, a - .4, top + 2.5, b - .4)); w.solid(a - 3.4, b - 3.6, a - .4, b - .4, top, top + 2.5, 'roof')
    w.noCast(() => { w.in(-a + 2.4, top, -b + 2.6, 0, () => umbrella(w, pick(r, [0xf4efe2, 0xe0694a, 0x2f8f9a]), 1.4, 2.5)); w.frame([0, 0, 1], [0, 1, 0], [-1, 0, 0], a - 1.9, top + 2.95, b - 2.9, 0, () => w.box(P.metal(0xd4d7d6), 0, -.35, -.5, 1.4, .35, .5, '')); w.quad(P.flat(0x1b2a44, { rough: .3 }), [a - 2.9, top + 2.55, b - 3.5], [a - .9, top + 2.55, b - 3.5], [a - .9, top + 3.2, b - 2.9], [a - 2.9, top + 3.2, b - 2.9]) })
  })
  return top
}

/** Hotel tower: long balconies on every floor, front and back, a glazed lobby and its name on the roof. */
export function hotel(w, r, { width: W, depth: D, floors, name, accent = 0x2f8f9a }) {
  const g0 = 4.8, fh = 3.05, top = g0 + floors * fh, a = W / 2, stone = P.plaster(0xf2ead9), colour = P.plaster(accent), n = Math.round(W / 4.4)
  const face = (len, front) => {
    const lobby = P.ashlar(0xe8dcc6), m = P.flat(0x2a3034), holes = spread(len, 7, 3.3).map((x, i) => front && i === 3 ? { x: x + .95, w: 1.4, y: .05, h: 2.6, fill: doorFill({ pic: 'doorModern', wall: lobby, home: true }) } : { x, w: 3.3, y: .1, h: 3.6, fill: windowFill({ pic: 'slide', wall: lobby, r: .4, seed: .1, glow: 2.4 }) })
    storey(w, len, 0, g0, lobby, holes, { ground: true, far: { m: P.farModern(0xe8dcc6), bays: 7 } })
    for (let f = 0; f < floors; f++) {
      const y = g0 + f * fh
      w.pane(stone, 0, y, len, y + fh); w.farOnly(() => { w.pane(P.farModern(0xf2ead9), 0, y, len, y + fh, 0, { uv: [0, 0, n, 1] }); w.box(WHITE, 0, y - .2, 0, len, y + .85, 1.4, 'n') })
      w.noCast(() => { for (const x of spread(len, n, 2.9)) put(w, 'slide', x, y + .06, x + 2.9, y + 2.5, .03, { glow: 1.6, mode: GLOW.window, seed: r() }) })
      w.box(WHITE, 0, y - .22, 0, len, y + .02, 1.6, 'n'); glassRail(w, .1, len - .1, y + .02, 1.52, { post: 4.4, m: P.flat(0xe9e7e1) })
      w.noCast(() => { for (let i = 1; i < n; i++) w.box(WHITE, len * i / n - .06, y + .02, 0, len * i / n + .06, y + fh - .22, 1.3, 'nb') })
    }
    w.both(() => w.box(WHITE, 0, top - .22, 0, len, top + .5, 1.7, 'n'))
    if (front) { w.both(() => w.box(P.flat(0xf6f3ea), len / 2 - 6, 3.6, 0, len / 2 + 6, 3.95, 4.4, 'n')); w.noCast(() => { for (const s of [-1, 1]) { w.cyl(P.metal(0xc9a45c), len / 2 + s * 5.5, 0, 3.6, 4, .1, .1, 8, false); w.box(lit(0xffe0ae, 6), len / 2 + s * 2.4 - .5, 3.57, 1.6, len / 2 + s * 2.4 + .5, 3.6, 2, 'nsewt') } w.box(m, len / 2 - 6, 3.7, 4.4, len / 2 + 6, 3.86, 4.44, 'n'); w.glow(len / 2, 3.3, 2, 3, WARM) }); w.post(len / 2 - 5.5, 4, .15, 3.6); w.post(len / 2 + 5.5, 4, .15, 3.6) }
  }
  w.wall(a, 0, -a, 0, len => face(len, true)); w.wall(-a, D, a, D, len => face(len, false))
  for (const [x, z0, z1] of [[-a, 0, D], [a, D, 0]]) w.wall(x, z0, x, z1, len => { w.both(() => { w.pane(stone, 0, -.3, len, top + .5); w.box(colour, len * .32, g0, 0, len * .68, top + 2.2, .3, 'nb') }); w.noCast(() => { for (let f = 0; f < floors; f++) put(w, `win2${f % 8}`, len * .44, g0 + f * fh + .7, len * .56, g0 + f * fh + 2.4, .32, { glow: 1.6, mode: GLOW.window, seed: r() }) }) })
  w.in(0, 0, D / 2, 0, () => {
    const b = D / 2
    flatRoof(w, -a, -b, a, b, top + .4, { wall: stone, parapet: .9, deck: P.deck(0xb98f66) }); w.solid(-a, -b, a, b, -.3, top + .4, 'building', true)
    w.both(() => w.box(WHITE, -5, top + .4, -b + 5, 7, top + 3.6, b - 2)); w.solid(-5, -b + 5, 7, b - 2, top + .4, top + 3.6, 'roof', true)
    w.both(() => w.box(DARK, -a * .8, top + 1.3, b - .5, a * .8, top + 1.5, b - .3, '')); w.noCast(() => { for (const x of [-9, -12, 10, 13]) w.in(x, top + .4, 0, 0, () => umbrella(w, 0xf4efe2, 1.5, 2.6)); w.wall(-a, b + .02, a, b + .02, len => w.in(len / 2, 0, 0, 0, () => townLettering(w, name, top + 3.4, .1, .36))); w.wall(a, -b - .02, -a, -b - .02, len => w.in(len / 2, 0, 0, 0, () => townLettering(w, name, top + 3.4, .1, .36))) })
    // Frames that carry the letters.
    w.both(() => { for (const s of [-1, 1]) w.box(P.plaster(0x2f3a40), -11, top + 1.35, s * (b - .1) - .06, 11, top + 3.6, s * (b - .1) + .06, 'b') })
    for (const s of [-1, 1]) w.glow(s * (a - .6), top + 1.8, 0, 2.2, 0xff4a38, { blink: 1, always: true })
  })
  return top
}
export { GRANITE, WHITE }
