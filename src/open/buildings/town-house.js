// Town buildings. Object frame: front wall on z = 0 facing -z (the street), body behind it, x centred.
import { P, DARK, GRANITE, lit, put, storey, windowFill, doorFill, shopFill, spread, gable, gableWall, hip, flatRoof, chimney, dormer, balcony, flowerBox } from './kit.js'
import { GLOW } from './mesh.js'
import { SHOP_SIGNS } from './atlas.js'

const WALLS = { warm: [0xf0dfbd, 0xe9c98f, 0xe6b48c, 0xdfa58a, 0xf1e8d6, 0xd9c7a8, 0xe8d3b6, 0xcfd6c4, 0xc9d3d8, 0xeac9b4], stone: [0xd9cfbd, 0xcdc4b2, 0xe3dccd], pale: [0xf3eee3, 0xece5d6, 0xe7e2d8] }
const SHUTTER = [0x3f5f4a, 0x6d3f2c, 0x45606e, 0x7a2f28, 0x5b4a3a, 0x7d8c86], ROOF = [0xb0603f, 0x9d5236, 0xa86a4a, 0x8a4c38], BLOOM = [0xd6303c, 0xe45a7a, 0xe8e0ea], AWNING = [0x9c2f2a, 0x2f5b46, 0x2d4a6b, 0xb5852f, 0x7a3a55]
const pick = (r, list) => list[Math.floor(r() * list.length)]

/** Cheap window for walls that are not on the street: a picture just in front of the wall. */
const flatWindows = (w, len, y0, h, r, frame, count) => w.noCast(() => spread(len, count, 1.1).forEach(x => { put(w, `win${frame}${Math.floor(r() * 8)}`, x, y0 + .9, x + 1.1, y0 + h - .65, .025, { glow: 1.5, mode: GLOW.window, seed: r() }) }))

function flatUpper(w, len, y, h, wall, windows, shutter, bloom, far) {
  w.pane(wall, 0, y, len, y + h)
  w.farOnly(() => w.pane(far.m, 0, y, len, y + h, 0, { uv: [0, 0, far.bays, 1] }))
  w.noCast(() => {
    for (const { x, y: lift, w: width, h: height, pic, seed, french, flowers } of windows) {
      const bottom = y + lift, top = bottom + height
      put(w, pic, x, bottom, x + width, top, .035, { glow: 1.5, mode: GLOW.window, seed })
      if (french) continue
      w.pane(GRANITE, x - .1, bottom - .1, x + width + .1, bottom, .055)
      if (shutter) {
        w.pane(shutter, x - .54, bottom, x - .03, top, .04, { uv: [0, 0, 1, 1] })
        w.pane(shutter, x + width + .03, bottom, x + width + .54, top, .04, { uv: [0, 0, 1, 1] })
      }
      if (flowers) flowerBox(w, x, x + width, bottom, .07, bloom)
    }
  })
}

/** spec: { width, depth, floors, style: 'alpine'|'town'|'stone'|'modern', shop, open: [left, right] sides free, sign } */
export function townBuilding(w, r, { width: W, depth: D, floors, style, shop = true, open = [true, true], sign = Math.floor(r() * SHOP_SIGNS.length), compact = false }) {
  const g0 = shop ? 4.1 : 3.5, fh = style === 'stone' ? 3.4 : style === 'modern' ? 3.2 : 3, top = g0 + (floors - 1) * fh, x0 = -W / 2, x1 = W / 2
  const tone = style === 'stone' ? pick(r, WALLS.stone) : style === 'modern' ? pick(r, WALLS.pale) : pick(r, WALLS.warm)
  const wall = style === 'stone' ? P.ashlar(tone) : P.plaster(tone), low = style === 'stone' ? wall : style === 'alpine' ? P.plaster(0xf1ebdf) : r() < .3 ? P.rubble(0xf0e8da) : P.plaster(pick(r, WALLS.pale)), wood = P.boards(pick(r, [0x9a6540, 0x7d4f32, 0xb07d50]))
  const frame = { alpine: 1, town: r() < .7 ? 0 : 1, stone: 3, modern: 2 }[style], white = P.plaster(0xf6f1e6), sill = style === 'modern' ? P.flat(0x6b6f72) : GRANITE, shutter = style === 'town' || (style === 'alpine' && r() < .7) ? P.louvre(pick(r, SHUTTER)) : null, bloom = pick(r, BLOOM)
  const timbered = i => style === 'alpine' && i >= floors - 2 && i > 0, second = (sign + 5) % SHOP_SIGNS.length
  const farOf = (i, len) => ({ m: (shutter ? P.farShutter : style === 'modern' ? P.farModern : P.farPlain)(timbered(i) ? 0x9a6540 : tone), bays: Math.max(1, Math.round(len / 3.2)) })

  // Street front.
  w.wall(x1, 0, x0, 0, len => {
    const holes = [], door = { w: 1.15, y: .12, h: 2.35, fill: doorFill({ pic: pick(r, style === 'modern' ? ['doorModern'] : ['doorWood', 'doorGreen', 'doorPlank']), wall: low, lamp: !shop, home: true }) }
    if (shop) {
      const paint = P.flat(pick(r, [0x26352f, 0x3a2a22, 0x2a3440, 0x5a221f, 0x34383b, 0xd9d2c3])), aw = () => r() < .62 ? pick(r, AWNING) : 0, fill = (s, k) => shopFill({ interior: SHOP_SIGNS[s][4], offset: r() * .5, sign: s, frame: paint, awning: k, seed: r() })
      if (len > (compact ? 13.2 : 11.5)) { const s = (len - 1.15 - 2.2) / 2; holes.push({ x: .5, w: s, y: .05, h: 2.95, fill: fill(sign, aw()) }, { ...door, x: .5 + s + .6 }, { x: len - .5 - s, w: s, y: .05, h: 2.95, fill: fill(second, aw()) }) } else holes.push({ x: .5, w: len - 2.75, y: .05, h: 2.95, fill: fill(sign, aw()) }, { ...door, x: len - 1.65 })
    } else {
      const n = Math.max(2, Math.round(len / 3.1)), d = Math.floor(n / 2)
      spread(len, n, 1.15).forEach((x, i) => holes.push(i === d ? { ...door, x } : { x, w: 1.15, y: .95, h: 1.5, fill: windowFill({ pic: `win${frame}${Math.floor(r() * 8)}`, wall: low, sill, trim: style === 'town' ? white : null, shutter: style === 'town' ? shutter : null, seed: r() }) }))
    }
    storey(w, len, 0, g0, low, holes, { ground: true, far: farOf(0, len) })
    for (let f = 1; f < floors; f++) {
      const y = g0 + (f - 1) * fh, m = timbered(f) ? wood : wall, wide = style === 'modern', hw = wide ? 2 : 1.15, n = Math.max(2, Math.floor(len / (wide ? 3.6 : shutter ? 2.9 : 2.7))), xs = spread(len, n, hw)
      const deck = style === 'alpine' && (compact ? f === floors - 1 : f < floors - 1 + (r() < .5 ? 1 : 0)) ? [.7, len - .7] : style === 'stone' && f === 1 && n > 2 ? [xs[Math.floor((n - 1) / 2)] - .5, xs[Math.floor(n / 2)] + hw + .5] : wide && f === 1 ? [xs[0] - .3, xs[0] + hw + .3] : null
      const windows = xs.map(x => {
        const french = deck && !wide && x > deck[0] && x + hw < deck[1]
        const pic = french ? `french${frame === 1 ? 1 : 0}` : wide ? 'slide' : `win${frame}${Math.floor(r() * 8)}`
        const flowers = !deck && !wide && style !== 'stone' && r() < (compact ? .13 : .3) ? bloom : 0
        return { x, w: hw, y: french ? .05 : wide ? .5 : .85, h: french ? 2.3 : wide ? 2.2 : 1.5, pic, flowers, french, seed: r() }
      })
      const far = farOf(f, len)
      if (compact && f > 1) flatUpper(w, len, y, fh, m, windows, shutter, bloom, far)
      else storey(w, len, y, y + fh, m, windows.map(hole => ({ ...hole, fill: windowFill({ ...hole, wall: m, sill: hole.french ? null : sill, trim: style === 'stone' || (style === 'town' && !shutter) ? white : null, shutter: hole.french ? null : shutter, lintel: !compact && style === 'stone' && f < 3 ? white : null, r: wide ? .3 : .2 }) })), { far })
      if (deck) balcony(w, deck[0], deck[1], y + .02, style === 'alpine' ? 1.15 : .95, { kind: style === 'alpine' ? 'timber' : style === 'stone' ? 'iron' : 'glass', wood, flowers: style === 'alpine' ? bloom : 0, slab: style === 'alpine' ? P.beam(0x6b482f) : GRANITE })
    }
    w.noCast(() => {
      if (style !== 'modern') w.box(style === 'alpine' ? P.beam(0x6b482f) : white, -.03, g0 - .2, 0, len + .03, g0, .12, 'n')
      if (style === 'town' || style === 'stone') { w.box(white, -.05, top - .34, 0, len + .05, top, .3, 'n'); w.box(white, -.02, top - .5, 0, len + .02, top - .34, .14, 'n') }
      if (style === 'stone') for (let f = 2; f < floors; f++) w.box(white, 0, g0 + (f - 1) * fh - .1, 0, len, g0 + (f - 1) * fh + .06, .09, 'n')
    })
  })
  // Other sides.
  const plainSide = (len, free) => {
    w.both(() => { w.pane(low, 0, -.3, len, g0, 0, { shade: [.7, .7, .95, .95] }); w.pane(style === 'alpine' && floors > 2 ? wood : wall, 0, g0, len, top, 0, { shade: .95 }) })
    if (free) for (let f = 0; f < floors; f++) flatWindows(w, len, f ? g0 + (f - 1) * fh : 0, f ? fh : g0, r, frame, Math.max(1, Math.round(len / (compact ? 5.5 : 4.4))))
  }
  w.wall(x0, 0, x0, D, len => plainSide(len, open[1])); w.wall(x1, D, x1, 0, len => plainSide(len, open[0])); w.wall(x0, D, x1, D, len => { plainSide(len, true); put(w, 'doorModern', len / 2 + 1.4, 0, len / 2 + 2.5, 2.2, .03) })

  // Roof.
  w.in(0, 0, D / 2, 0, () => {
    const a = W / 2, b = D / 2, tiles = style === 'stone' ? P.slate(0x7d858c) : P.tiles(pick(r, ROOF)), pic = `win${frame}4`
    if (style === 'modern') {
      flatRoof(w, -a, -b, a, b, top, { wall, parapet: .7 }); w.both(() => w.block(P.plaster(0xd7d3ca), -a * .3, top, b * .2, 3.4, 2.4, 3)); w.noCast(() => { for (let i = 0; i < 2; i++) { w.block(P.corrugated(0xb5babd), a * .4, top, -b * .3 + i * 1.8, 1.5, .9, 1); w.cyl(DARK, a * .4, top + .9, top + .95, -b * .3 + i * 1.8, .36, .36, 10) } })
      w.solid(-a, -b, a, b, -.3, top, 'building', true)
      w.solid(-a * .3 - 1.7, b * .2 - 1.5, -a * .3 + 1.7, b * .2 + 1.5, top, top + 2.4, 'roof', true)
      return
    }
    if (style === 'alpine') {
      const rise = a * .52; w.in(0, 0, 0, Math.PI / 2, () => gable(w, { a: b, b: a, y: top, rise, eave: 1.1, verge: 1.4, m: tiles, rafters: !compact && r() < .6 }))
      w.wall(a, -b, -a, -b, len => { gableWall(w, len, top, rise, wood); put(w, 'win14', len / 2 - .55, top + rise * .18, len / 2 + .55, top + rise * .18 + 1.35, .03, { glow: 1.5, mode: GLOW.window, seed: r() }) }); w.wall(-a, b, a, b, len => gableWall(w, len, top, rise, wood))
      chimney(w, a * .45, top, top + rise + .5, b * .2)
      pitchedCollider(w, a, b, top, rise, true)
    } else if (style === 'stone' && W > 11) {
      const rise = 3.6, n = compact ? 1 : Math.floor((W - 5) / 3); hip(w, { a, b, y: top, rise, m: tiles, eave: .5 }); for (let i = 0; i < n; i++) dormer(w, (i - (n - 1) / 2) * 3, top + .5, -b + .6, { m: tiles, wall: white, pic, seed: r(), back: 2.2 })
      for (const s of [-1, 1]) chimney(w, s * a * .4, top + 1, top + rise + 1.1, b * .1)
      pitchedCollider(w, a, b, top, rise, false, true)
    } else {
      const rise = b * .72, n = compact ? 1 : Math.floor(W / 4.2); gable(w, { a, b, y: top, rise, eave: .65, verge: .25, m: tiles, soffit: P.flat(0xe5ddcd), edge: P.flat(0xcfc6b5) })
      w.wall(-a, -b, -a, b, len => gableWall(w, len, top, rise, wall)); w.wall(a, b, a, -b, len => gableWall(w, len, top, rise, wall))
      for (let i = 0; i < n; i++) dormer(w, (i - (n - 1) / 2) * 3.7, top + .76, -b + 1.2, { m: tiles, wall: white, pic, seed: r(), dw: 1.4, dh: 1.35, back: 2 })
      chimney(w, a * (r() < .5 ? -.6 : .6), top + rise * .4, top + rise + .8, b * .25)
      pitchedCollider(w, a, b, top, rise)
    }
    w.solid(-a, -b, a, b, -.5, top)
  })
  return top
}

// The collision grid supports boxes, so step the roof in height toward its ridge.
function pitchedCollider(w, a, b, base, rise, across = false, hipped = false) {
  const ridge = Math.max(0, a - b)
  for (let i = 0; i < 3; i++) {
    const inset = i / 3, x = a - inset * (across ? a : hipped ? a - ridge : 0), z = b * (1 - (across ? 0 : inset))
    w.solid(-x, -z, x, z, base + rise * inset, base + rise * (i + 1) / 3, 'roof')
  }
}

/** Detached house with a pitched roof (outskirts and farms). Front at z = 0. */
export function cottage(w, r, { width: W = 11, depth: D = 9, floors = 2, color = pick(r, WALLS.warm) } = {}) {
  const wall = P.plaster(color), wood = P.boards(pick(r, [0x8a5a3a, 0x6f4730, 0xa87449])), fh = 2.85, top = floors * fh, a = W / 2, b = D / 2, shutter = P.louvre(pick(r, SHUTTER)), bloom = pick(r, BLOOM), tiles = r() < .7 ? P.tiles(pick(r, ROOF)) : P.slate(0x6f767c), beam = P.beam(0x6b482f)
  const face = len => {
    for (let f = 0; f < floors; f++) {
      const n = Math.max(2, Math.round(len / 3.4)), m = f && f === floors - 1 ? wood : wall, d = f ? -1 : Math.floor(n / 2), bal = f > 0, lift = f ? 0 : .3
      storey(w, len, f * fh - lift, (f + 1) * fh, m, spread(len, n, 1.15).map((x, i) => i === d ? { x, w: 1.15, y: .42, h: 2.2, fill: doorFill({ pic: 'doorPlank', wall, canopy: beam, home: true }) } : { x, w: 1.15, y: (bal ? .05 : .85) + lift, h: bal ? 2.25 : 1.4, fill: windowFill({ pic: bal ? 'french1' : `win1${Math.floor(r() * 8)}`, wall: m, sill: bal ? null : GRANITE, shutter: bal ? null : shutter, flowers: !bal && r() < .4 ? bloom : 0, seed: r() }) }), { ground: !f, far: { m: P.farShutter(f ? 0x8a5a3a : color), bays: n } })
      if (bal) balcony(w, .5, len - .5, f * fh + .02, 1.2, { wood, flowers: bloom, slab: beam })
    }
  }
  w.wall(a, 0, -a, 0, face)
  w.wall(-a, D, a, D, len => {
    for (let f = 0; f < floors; f++) {
      const m = f ? wood : wall
      w.both(() => w.pane(m, 0, f ? f * fh : -.3, len, (f + 1) * fh))
      flatWindows(w, len, f * fh, fh, r, 1, 3)
    }
  })
  for (const s of [-1, 1]) w.wall(s * a, s < 0 ? 0 : D, s * a, s < 0 ? D : 0, len => { w.both(() => { w.pane(wall, 0, -.3, len, fh, 0, { shade: [.7, .7, 1, 1] }); if (floors > 1) w.pane(wood, 0, fh, len, top, 0) }); for (let f = 0; f < floors; f++) flatWindows(w, len, f * fh, fh, r, 1, 2) })
  const rise = a * .5
  w.in(0, 0, b, 0, () => {
    w.in(0, 0, 0, Math.PI / 2, () => gable(w, { a: b, b: a, y: top, rise, eave: 1, verge: 1.5, m: tiles }))
    w.wall(a, -b, -a, -b, len => { gableWall(w, len, top, rise, wood); put(w, 'win15', len / 2 - .5, top + rise * .15, len / 2 + .5, top + rise * .15 + 1.2, .03, { glow: 1.5, mode: GLOW.window, seed: r() }) }); w.wall(-a, b, a, b, len => gableWall(w, len, top, rise, wood))
    chimney(w, a * .5, top + rise * .3, top + rise + .6, 0, P.rubble(0xf0e8da)); w.solid(-a, -b, a, b, -.5, top)
    pitchedCollider(w, a, b, top, rise, true)
  })
}
/** Fuel station: canopy with pumps in front (z 0..12), shop behind (z 15..23). Drive-through side is z = 0. */
export function fuelStation(w, r, { sign = 'fuel', shopWidth = 16 } = {}) {
  const red = P.flat(0xc3261f), white = P.flat(0xf0efea), h = 5
  for (const x of [-7, 7]) { w.cyl(white, x, 0, h, 6, .28, .28, 12, false); w.post(x, 6, .4, h) }
  w.both(() => w.box(white, -11, h, .5, 11, h + .9, 11.5, 'b')); w.noCast(() => {
    w.quad(P.flat(0xe9e8e2), [-11, h, .5], [11, h, .5], [11, h, 11.5], [-11, h, 11.5]); w.box(red, -11.05, h + .1, .45, 11.05, h + .5, 11.55, 'tb')
    for (let i = 0; i < 5; i++) for (const z of [3.4, 8.6]) { const x = -8 + i * 4; w.box(lit(0xf4f8ff, 6), x - .7, h - .03, z - .25, x + .7, h - .01, z + .25, 'nsewt'); w.glow(x, h - .15, z, 1.8, 0xeaf2ff) }
    w.wall(3.2, .43, -3.2, .43, len => put(w, sign, 0, h - .02, len, h + 1, 0, { glow: 1.8 }))
  })
  w.solid(-11, .5, 11, 11.5, h, h + .9, 'building', true)
  const pump = (x, z) => { w.block(P.flat(0xe9ebe9), x, .16, z, .75, 1.75, .5); const q = [.376, .252], face = len => put(w, 'pump', 0, .3, len, 1.86, .005, { glow: 1.4 }); w.wall(x + q[0], z + q[1], x + q[0], z - q[1], face); w.wall(x - q[0], z - q[1], x - q[0], z + q[1], face); w.wall(x + q[0], z - q[1], x - q[0], z - q[1], face); w.wall(x - q[0], z + q[1], x + q[0], z + q[1], face) }
  for (const x of [-5, 0, 5]) { w.block(P.concrete(0xbdbab2), x, 0, 6, 1, .16, 4.6); pump(x, 4.8); pump(x, 7.2); w.solid(x - .5, 3.7, x + .5, 8.3, 0, 1.9, 'prop') }
  const a = shopWidth / 2, z0 = 15, z1 = 23, t = 4.1
  w.wall(a, z0, -a, z0, len => storey(w, len, 0, t, white, [{ x: .6, w: len - 1.2, y: .05, h: 2.9, fill: shopFill({ interior: 'market', frame: P.flat(0x2a2d30), depth: 2.4, seed: r() }) }], { ground: true, far: { m: P.farModern(0xf0efea), bays: 5 } }))
  w.both(() => w.box(P.corrugated(0xd9dcdc), -a, -.2, z0, a, t, z1, 'nbt')); flatRoof(w, -a, z0, a, z1, t, { wall: red, parapet: .5 }); w.solid(-a, z0, a, z1, 0, t + .1, 'building', true)
  w.in(-13.5, 0, 1, 0, () => { w.box(P.flat(0x2a2d30), -.8, 0, -.12, .8, 5.4, .12, 'b'); const face = len => put(w, 'prices', 0, 1.4, len, 5.3, .005, { glow: 2 }); w.wall(.75, -.13, -.75, -.13, face); w.wall(-.75, .13, .75, .13, face); w.solid(-.8, -.12, .8, .12, 0, 5.4, 'sign') })
}
