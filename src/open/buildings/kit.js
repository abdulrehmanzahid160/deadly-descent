// Building parts: palette, walls with real window openings, roofs, railings.
// Wall parts work in a wall frame (x along the wall, y up, z out of it), roofs in an object frame (front faces -z).
import { mat, GLOW } from './mesh.js'
import { L } from './textures.js'
import { rect, crop } from './atlas.js'

const cache = new Map()
const make = (layer, scale, rough) => (color = 0xffffff, opt = {}) => {
  const key = `${layer}|${color}|${opt.glow || 0}|${opt.mode || 0}|${opt.rough || 0}|${opt.set || ''}|${opt.scale || 0}`
  if (!cache.has(key)) cache.set(key, mat(opt.set || 'solid', L[layer], color, { scale: opt.scale || scale, rough: opt.rough || rough, glow: opt.glow, mode: opt.mode }))
  return cache.get(key)
}
/** Surfaces: P.plaster(0xeeddcc) and so on. The colour tints a light texture. */
export const P = {
  flat: make('flat', 1, .55), plaster: make('plaster', 4, 1), rubble: make('rubble', 3, 1), ashlar: make('ashlar', 2.4, 1), boards: make('boards', 2.4, 1), beam: make('beam', 2, 1), tiles: make('tiles', 2.4, 1),
  seam: make('seam', 2.4, 1), slate: make('slate', 2.2, 1), concrete: make('concrete', 5, 1), paving: make('paving', 3, 1), asphalt: make('asphalt', 5, 1), setts: make('setts', 2, 1), deck: make('deck', 1.8, 1),
  grass: make('grass', 5, 1), leaf: make('leaf', 1.5, 1), corrugated: make('corrugated', 2.4, 1), louvre: make('louvre', 1, 1), brick: make('brick', 1.6, 1), awning: make('awning', 1.6, 1), gravel: make('gravel', 3, 1),
  flowers: make('flowers', 1.1, 1), metal: make('metal', 1.5, 1), water: make('water', 4, 1), fabric: make('fabric', .5, 1), farShutter: make('farShutter', 1, 1), farPlain: make('farPlain', 1, 1), farModern: make('farModern', 1, 1),
}
export const DARK = P.flat(0x23272a), IRON = P.flat(0x1b2023, { rough: .5 }), WHITE = P.flat(0xe9e7e1), STEEL = P.metal(0xb9bfc3), GRANITE = P.ashlar(0xb4b1aa), LARCH = 0x9a6a42, WARM = 0xffc27a
export const lit = (color, glow, mode = GLOW.night) => P.flat(color, { glow, mode })
export const glassMat = (color = 0x6d8894, cover = .2, glow = 0, mode = 0) => mat('glass', 0, color, { rough: cover * 255 / 128, glow, mode })
export const paint = (color = 0xe8e8e2) => P.flat(color, { set: 'marks', rough: 1.6 })
/** A picture from the atlas. seed decides if and when a window lights up. */
export const picture = (name, { glow = 0, mode = GLOW.night, seed = .5, tint = 0xffffff } = {}) => mat('atlas', rect(name).layer, tint, { glow, mode, rough: seed * 255 / 128 })
export function put(w, name, x0, y0, x1, y1, z, opt = {}) { w.pane(picture(name, opt), x0, y0, x1, y1, z, { uv: opt.crop ? crop(name, ...opt.crop).uv : rect(name).uv }) }

// ---- walls ----
/** Hole in a wall: the four inner faces. */
export function reveal(w, m, x0, y0, x1, y1, r, { floor = true, inner = .5 } = {}) {
  w.quad(m, [x0, y0, 0], [x0, y0, -r], [x0, y1, -r], [x0, y1, 0], { shade: [1, inner, inner, 1] })
  w.quad(m, [x1, y0, -r], [x1, y0, 0], [x1, y1, 0], [x1, y1, -r], { shade: [inner, 1, 1, inner] })
  w.quad(m, [x0, y1, -r], [x1, y1, -r], [x1, y1, 0], [x0, y1, 0], { shade: inner * .8 })
  if (floor) w.quad(m, [x0, y0, 0], [x1, y0, 0], [x1, y0, -r], [x0, y0, -r], { shade: .85 })
}
/** One storey of wall. holes: [{ x (left), w, y (from the floor), h, fill(w, hole) }], sorted by x.
 *  far: { m, bays } is the flat picture used at a distance. */
export function storey(w, len, y0, y1, m, holes, { ground = false, far, z = 0 } = {}) {
  const low = ground ? .72 : 1, at = y => ground ? low + (1 - low) * Math.min(1, (y - y0) / 1.6) : 1
  const piece = (a, b, c, d) => { if (c - a > .005 && d - b > .005) w.pane(m, a, b, c, d, z, { shade: [at(b), at(b), at(d), at(d)] }) }
  let x = 0
  for (const h of holes) {
    const b = y0 + h.y, t = b + h.h
    piece(x, y0, h.x, y1); piece(h.x, y0, h.x + h.w, b); piece(h.x, t, h.x + h.w, y1)
    w.frame([1, 0, 0], [0, 1, 0], [0, 0, 1], h.x, b, z, 0, () => w.noCast(() => h.fill(w, h)))
    x = h.x + h.w
  }
  piece(x, y0, len, y1)
  if (far) w.farOnly(() => w.pane(far.m, 0, y0, len, y1, z, { uv: [0, 0, far.bays, 1] }))
}
/** Fills a hole with a recessed window; options add sill, frame trim, shutters and a flower box. */
export const windowFill = ({ pic, wall, r = .2, seed = .5, sill, trim, shutter, flowers, lintel, glow = 1.5 }) => (w, { w: hw, h: hh }) => {
  reveal(w, wall, 0, 0, hw, hh, r, { floor: !sill })
  put(w, pic, 0, 0, hw, hh, -r, { glow, mode: GLOW.window, seed })
  if (sill) { const o = .07; w.quad(sill, [-.08, 0, o], [hw + .08, 0, o], [hw + .08, 0, -r], [-.08, 0, -r]); w.pane(sill, -.08, -.09, hw + .08, 0, o); w.quad(sill, [hw + .08, -.09, o], [-.08, -.09, o], [-.08, -.09, 0], [hw + .08, -.09, 0], { shade: .5 }) }
  if (trim) { const t = .13, z = .035, low = sill ? -.02 : -t; w.pane(trim, -t, hh, hw + t, hh + t + .03, z); w.pane(trim, -t, low, 0, hh, z); w.pane(trim, hw, low, hw + t, hh, z); if (!sill) w.pane(trim, 0, -t, hw, 0, z) }
  if (lintel) w.box(lintel, -.2, hh, -.02, hw + .2, hh + .2, .06, 'nb')
  if (shutter) for (const [a, b] of [[-hw / 2 - .05, -.03], [hw + .03, hw * 1.5 + .05]]) {
    const z = .05, e = a < 0 ? a : b, near = a < 0 ? 0 : z, off = a < 0 ? z : 0
    w.pane(shutter, a, -.02, b, hh + .02, z, { uv: [0, 0, 1, 1] }); w.quad(shutter, [e, -.02, near], [e, -.02, off], [e, hh + .02, off], [e, hh + .02, near], { uv: [0, 0, .05, 1], shade: .6 })
  }
  if (flowers) flowerBox(w, -.05, hw + .05, -.02, .08, flowers)
}
export function flowerBox(w, x0, x1, y, z, colour) {
  w.box(P.beam(0x6b4428), x0, y - .02, z, x1, y + .17, z + .2, 'nb')
  const n = P.flowers(colour); w.box(n, x0 - .03, y + .14, z - .03, x1 + .03, y + .36, z + .27, 'n'); w.pane(n, x0, y - .14, x1, y + .16, z + .23)
}
/** Evenly spaced hole positions for a wall. */
export const spread = (len, count, hw) => { const gap = (len - count * hw) / count; return Array.from({ length: count }, (_, i) => gap / 2 + i * (hw + gap)) }

/** Shop front: a real display space behind glass, with frame, door, sign board, awning and lamps. Fills a hole. */
export const shopFill = ({ interior, offset = 0, sign, frame, awning, depth = 1.7, seed = .3 }) => (w, { w: hw, h: hh }) => {
  const inside = P.flat(0xb9a58c, { glow: .7, mode: GLOW.interior }), stall = .42, z = -.14
  // Recess: floor, ceiling, sides and the picture of the shop behind.
  w.flat(P.deck(0x9b8468, { glow: .45, mode: GLOW.interior }), 0, -depth, hw, 0, .02)
  w.quad(inside, [0, hh, -depth], [hw, hh, -depth], [hw, hh, 0], [0, hh, 0], { shade: .8 })
  w.quad(inside, [0, 0, 0], [0, 0, -depth], [0, hh, -depth], [0, hh, 0], { shade: .75 }); w.quad(inside, [hw, 0, -depth], [hw, 0, 0], [hw, hh, 0], [hw, hh, -depth], { shade: .75 })
  const u = Math.min(1, hw / 9), o = Math.min(offset, 1 - u); put(w, interior, 0, 0, hw, hh, -depth, { crop: [o, 0, o + u, 1], glow: 2.2, mode: GLOW.interior })
  w.pane(lit(0xffe2b4, 2.5, GLOW.interior), .2, hh - .07, hw - .2, hh - .02, -.5)
  const door = hw > 3.4 ? 1.15 : 0, dx = hw - door - .12, bar = (a, b, c, d) => w.box(frame, a, b, z - .04, c, d, z + .09, 'n')
  // Low wall under the glass, display goods on a shelf.
  const end = door ? dx - .08 : hw
  w.box(frame, 0, 0, z - .06, end, stall, z + .1, 'nb'); w.box(P.beam(0xc9ad88, { glow: .35, mode: GLOW.interior }), .08, stall - .06, -.75, end - .04, stall, z - .06, 'ns')
  for (let i = 0, n = Math.floor(end / .75); i < n; i++) { const r = (seed * 97 + i * .37) % 1, s = .14 + r * .16; w.block(P.flat([0xd9b27a, 0x9d3f35, 0x3f5e74, 0xe6ddca, 0x55704a][Math.floor(r * 5)], { glow: .3, mode: GLOW.interior }), .45 + i * .75, stall, -.45, s * 1.5, s * (1 + r * 1.6), .26) }
  bar(0, 0, .1, hh); bar(hw - .1, 0, hw, hh); bar(.1, hh - .12, hw - .1, hh); bar(.1, hh - .72, hw - .1, hh - .65)
  if (door) { bar(dx - .08, 0, dx, hh); bar(dx, 0, dx + door, .16); w.box(STEEL, dx + .1, .95, z + .09, dx + .14, 1.45, z + .14, 'nb') }
  const n = Math.max(1, Math.round(end / 1.9)); for (let i = 1; i < n; i++) bar(end * i / n - .035, stall, end * i / n + .035, hh)
  w.pane(glassMat(0x5a6e78, .1), .05, .1, hw - .05, hh - .05, z)
  if (sign === undefined) return
  const sw = Math.min(hw + .2, 4.6), c = hw / 2, sh = sw / 6.1
  w.box(frame, -.12, hh, -.02, hw + .12, hh + sh + .1, .12, 'n'); put(w, `sign${sign}`, c - sw / 2 + .06, hh + .05, c + sw / 2 - .06, hh + sh + .03, .135, { glow: 1.6 })
  for (const k of sw > 3 ? [.25, .75] : [.5]) { const x = c - sw / 2 + sw * k; w.bar(IRON, [x, hh + sh + .1, .1], [x, hh + sh + .22, .5], .018, 4); w.block(IRON, x, hh + sh + .14, .5, .16, .08, .12); w.glow(x, hh + sh + .1, .52, .5, WARM) }
  if (awning) {
    const y = hh - .04, d = 1.25, dy = .52, a = P.awning(awning)
    w.casts = true; w.quad(a, [-.05, y - dy, d], [hw + .05, y - dy, d], [hw + .05, y, .13], [-.05, y, .13]); w.casts = false
    w.quad(a, [hw + .05, y - dy, d], [-.05, y - dy, d], [-.05, y, .13], [hw + .05, y, .13], { shade: .55 })
    w.pane(a, -.05, y - dy - .24, hw + .05, y - dy, d); w.quad(a, [hw + .05, y - dy - .24, d], [-.05, y - dy - .24, d], [-.05, y - dy, d], [hw + .05, y - dy, d], { shade: .6 })
  }
}
export const doorFill = ({ pic, wall, r = .28, step = true, canopy, lamp = true, home = false }) => (w, { w: hw, h: hh }) => {
  if (home && !w.far && w.plan.doors) { const at = w.world(hw / 2, 0, .85), out = w.world(hw / 2, 0, 1.85); w.plan.doors.push({ x: at.x, y: at.y, z: at.z, heading: Math.atan2(out.x - at.x, -(out.z - at.z)) }) }
  reveal(w, wall, 0, 0, hw, hh, r); put(w, pic, 0, 0, hw, hh, -r, { glow: 1.2, mode: GLOW.window, seed: .1 })
  if (step) w.box(GRANITE, -.25, -.02, -r, hw + .25, .1, .45, 'nb')
  if (canopy) w.box(canopy, -.35, hh + .15, 0, hw + .35, hh + .25, .85, 'n')
  if (lamp) { w.block(IRON, hw + .3, hh - .45, .1, .14, .24, .14); w.block(lit(0xffd9a0, 5), hw + .3, hh - .42, .1, .1, .16, .16); w.glow(hw + .3, hh - .34, .2, .9, WARM) }
}

// ---- roofs (object frame, centred, ridge along x) ----
/** a, b: half length along the ridge and half depth of the walls. y: wall top. */
export function gable(w, { a, b, y, rise, eave = .8, verge = .6, m, soffit = P.beam(0x8a6444), edge = P.beam(0x5c412b), t = .16, ridge = true, rafters = false }) {
  const k = rise / b, A = a + verge, B = b + eave, low = y - k * eave, top = y + rise
  for (const s of [-1, 1]) {
    // The back half is the front half turned by 180 degrees.
    const p = (x, yy, z) => [x * -s, yy, z * -s]
    w.both(() => w.quad(m, p(A, low + t, -B), p(-A, low + t, -B), p(-A, top + t, 0), p(A, top + t, 0)))
    w.noCast(() => {
      w.quad(soffit, p(-A, low, -B), p(A, low, -B), p(A, top, 0), p(-A, top, 0), { shade: .62 })
      w.quad(edge, p(A, low, -B), p(-A, low, -B), p(-A, low + t, -B), p(A, low + t, -B))
      w.quad(edge, p(-A, low, -B), p(-A, top, 0), p(-A, top + t, 0), p(-A, low + t, -B)); w.quad(edge, p(A, top, 0), p(A, low, -B), p(A, low + t, -B), p(A, top + t, 0))
      if (rafters) for (let i = 0, n = Math.round(A * 2 / 1.1); i <= n; i++) {
        const x = -A + .12 + i * (A * 2 - .24) / n, l = x - .06, r = x + .06, z = -B + .1, d = low - .14
        w.quad(edge, p(r, d, z), p(l, d, z), p(l, low, z), p(r, low, z)); w.quad(edge, p(l, d, z), p(l, y - .14, -b), p(l, y, -b), p(l, low, z)); w.quad(edge, p(r, y - .14, -b), p(r, d, z), p(r, low, z), p(r, y, -b))
      }
    })
  }
  if (ridge) w.bar(m, [-A, top + t, 0], [A, top + t, 0], .11, 5)
}
/** Triangle of wall under a gable, in a wall frame. */
export const gableWall = (w, len, y, rise, m) => w.both(() => w.quad(m, [0, y, 0], [len, y, 0], [len / 2, y + rise, 0], [len / 2, y + rise, 0], { n: [0, 0, 1] }))
/** Hipped roof (a pyramid when a = b). */
export function hip(w, { a, b, y, rise, eave = .6, m, t = .18, soffit = P.flat(0xd8d3c8) }) {
  const A = a + eave, B = b + eave, r = Math.max(0, a - b), top = y + rise, u = y + t
  w.both(() => { w.quad(m, [A, u, -B], [-A, u, -B], [-r, top, 0], [r, top, 0]); w.quad(m, [-A, u, B], [A, u, B], [r, top, 0], [-r, top, 0]); w.quad(m, [A, u, B], [A, u, -B], [r, top, 0], [r, top, 0]); w.quad(m, [-A, u, -B], [-A, u, B], [-r, top, 0], [-r, top, 0]) })
  w.noCast(() => w.box(soffit, -A, y, -B, A, u, B, 't'))
}
/** Flat roof with a parapet. */
export function flatRoof(w, x0, z0, x1, z1, y, { parapet = .5, wall, coping = P.flat(0xc6c4bd), deck = P.gravel(0xb5b1a8), t = .3, hole } = {}) {
  w.both(() => { if (!hole) w.flat(deck, x0, z0, x1, z1, y); else for (const [a, b, c, d] of [[x0, z0, x1, hole[1]], [x0, hole[3], x1, z1], [x0, hole[1], hole[0], hole[3]], [hole[2], hole[1], x1, hole[3]]]) w.flat(deck, a, b, c, d, y) })
  const o = .06, ring = (a, b, c, d) => { w.both(() => w.box(wall, a, y - .02, b, c, y + parapet, d, 'bt')); w.noCast(() => w.box(coping, a - o, y + parapet, b - o, c + o, y + parapet + .08, d + o, '')) }
  ring(x0, z0, x1, z0 + t); ring(x0, z1 - t, x1, z1); ring(x0, z0 + t, x0 + t, z1 - t); ring(x1 - t, z0 + t, x1, z1 - t)
}
export function chimney(w, x, y0, y1, z, m = P.plaster(0xd8cdbb), s = .75) {
  w.both(() => w.block(m, x, y0, z, s, y1 - y0, s)); w.noCast(() => { w.block(P.concrete(0xb7b2a8), x, y1, z, s + .2, .12, s + .2, ''); w.block(DARK, x, y1 + .12, z, s * .5, .25, s * .5); w.block(P.seam(0x4a4f52), x, y1 + .42, z, s + .1, .05, s + .1, '') })
}
/** Dormer with its own little gable, front face at z, on a slope that rises toward +z. */
export function dormer(w, x, y, z, { dw = 1.5, dh = 1.5, back = 2.4, m, wall, pic, seed }) {
  w.in(x, y, z, 0, () => {
    const h = dw / 2
    w.wall(h, 0, -h, 0, len => { storey(w, len, 0, dh, wall, [{ x: .2, w: len - .4, y: .15, h: dh - .3, fill: windowFill({ pic, wall, r: .1, seed }) }]); w.quad(wall, [0, dh, 0], [len, dh, 0], [len / 2, dh + .55, 0], [len / 2, dh + .55, 0], { n: [0, 0, 1] }) })
    w.quad(wall, [h, 0, back], [h, 0, 0], [h, dh, 0], [h, dh, back], { shade: .85 }); w.quad(wall, [-h, 0, 0], [-h, 0, back], [-h, dh, back], [-h, dh, 0], { shade: .85 })
    w.in(0, 0, back / 2, Math.PI / 2, () => gable(w, { a: back / 2, b: h, y: dh, rise: .55, eave: .16, verge: .16, m, t: .08, ridge: false }))
  })
}

// ---- railings and balconies (wall frame: from x0 to x1 at depth z) ----
export function glassRail(w, x0, x1, y, z, { h = 1.05, m = DARK, post = 1.6 } = {}) {
  w.noCast(() => { w.box(m, x0, y + h - .04, z - .03, x1, y + h, z + .03, ''); w.pane(glassMat(0x9fc0c8, .1), x0, y + .06, x1, y + h - .04, z); const n = Math.max(1, Math.round((x1 - x0) / post)); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; w.box(m, x - .02, y, z - .03, x + .02, y + h - .04, z + .01, 'bt') } })
}
export function barRail(w, x0, x1, y, z, { h = 1.05, m = IRON, gap = .16 } = {}) {
  w.noCast(() => { w.box(m, x0, y + h - .05, z - .025, x1, y + h, z + .025, ''); w.box(m, x0, y + .08, z - .015, x1, y + .12, z + .015, ''); for (let i = 0, n = Math.max(1, Math.round((x1 - x0) / gap)); i <= n; i++) { const x = x0 + (x1 - x0) * i / n; w.pane(m, x - .014, y + .1, x + .014, y + h - .04, z); w.quad(m, [x + .014, y + .1, z], [x - .014, y + .1, z], [x - .014, y + h - .04, z], [x + .014, y + h - .04, z]) } })
}
/** kind: 'timber' (boards, alpine), 'iron' or 'glass'. */
export function balcony(w, x0, x1, y, depth, { kind = 'timber', wood = P.boards(0x8a5a36), flowers, slab = P.beam(0x7a5233), ends = true } = {}) {
  w.box(slab, x0, y - .2, 0, x1, y, depth, 'n')
  w.noCast(() => {
    const rail = (a, b, zz) => { if (kind === 'iron') barRail(w, a, b, y, zz - .05); else if (kind === 'glass') glassRail(w, a, b, y, zz - .06); else { w.box(wood, a, y - .1, zz - .05, b, y + .9, zz, 'b'); w.box(slab, a - .04, y + .9, zz - .09, b + .04, y + .98, zz + .05, '') } }
    rail(x0, x1, depth)
    if (ends) { w.frame([0, 0, 1], [0, 1, 0], [-1, 0, 0], x0, 0, 0, 0, () => rail(0, depth, 0)); w.frame([0, 0, -1], [0, 1, 0], [1, 0, 0], x1, 0, depth, 0, () => rail(0, depth, 0)) }
    if (flowers) flowerBox(w, x0 + .1, x1 - .1, y + .62, depth, flowers)
    if (kind === 'timber') for (const x of [x0 + .2, x1 - .2]) w.quad(slab, [x - .07, y - .9, .02], [x + .07, y - .9, .02], [x + .07, y - .2, depth - .1], [x - .07, y - .2, depth - .1], { shade: .7, n: [0, -.7, .7] })
  })
}
