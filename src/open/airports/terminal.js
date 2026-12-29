// The terminal of Valley International: a long glass hall under one curved timber-lined roof, gates and boarding bridges behind it.
// Object frame: centred on AIRPORT.terminal, the road side is -z, the apron side +z.
import { P, DARK, STEEL, WHITE, WARM, lit, glassMat, glassRail, put, paint } from '../buildings/kit.js'
import { GLOW } from '../buildings/mesh.js'
import { bench, bollard, lightPool, planter, hedge, gardenTree } from '../buildings/props.js'
import { inside } from '../buildings/luxury.js'
import { sheet, curve, letters, wheel } from './shapes.js'
import { show } from './pictures.js'

const HALF = 72, HALL = 66, FRONT = -9, MID = 5, BACK = 13.5, FLOOR = 4.6 // Upper floor level.
const wave = curve([[0, 12.9], [.18, 11.9], [.45, 10.3], [.75, 9.1], [1, 8.9]])
const frontEdge = x => -15 + 2.4 * (x / HALF) ** 2
const top = (x, z) => { const f = frontEdge(x), t = (z - f) / (15 - f); return wave(t)[0] + 2.4 * (1 - (x / HALF) ** 2) }
const under = (x, z) => { const f = frontEdge(x), t = Math.max(0, Math.min(1, (z - f) / (15 - f))); return top(x, z) - .3 - .8 * Math.sin(Math.PI * t) ** .7 }
const LINEAR = lit(0xfff0d8, 6, GLOW.interior), TIMBER = inside(P.boards, 0xb98554, .5), DOORS = [{ x: 0, half: 6, gap: 2.1 }, { x: -33, half: 3, gap: 1.6 }, { x: 33, half: 3, gap: 1.6 }]

function roof(w) {
  const at = (f, u, v) => { const x = (u * 2 - 1) * HALF, a = frontEdge(x), z = a + (15 - a) * v; return [x, f(x, z), z] }
  const skin = P.seam(0xe3e6e7), edge = P.flat(0xf0f1ef, { rough: .7 })
  sheet(w, skin, 36, 10, (u, v) => at(top, u, v), { flip: true }); w.farOnly(() => sheet(w, P.flat(0xc9cdcf), 12, 4, (u, v) => at(top, u, v), { flip: true }))
  w.noCast(() => {
    sheet(w, TIMBER, 36, 10, (u, v) => at(under, u, v), { shade: .8, uv: (u, v) => [u * 60, v * 12.5] })
    for (const [v, flip] of [[0, true], [1, false]]) sheet(w, edge, 36, 1, (u, k) => { const p = at(top, u, v), q = at(under, u, v); return [p[0], q[1] + (p[1] - q[1]) * k, p[2]] }, { flip })
    for (const [u, flip] of [[0, false], [1, true]]) sheet(w, edge, 10, 1, (v, k) => { const p = at(top, u, v), q = at(under, u, v); return [p[0], q[1] + (p[1] - q[1]) * k, p[2]] }, { flip })
    // Light lines run from the lip of the roof deep into the hall.
    for (let x = -63; x <= 63; x += 6) sheet(w, LINEAR, 1, 7, (u, v) => { const z = frontEdge(x) + .8 + v * 17; return [x + (u - .5) * .16, under(x, z) - .02, z] })
  })
  for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) { const x0 = -HALF + i * 18, z0 = -14.4 + j * 9.8, x = x0 + 9, z = z0 + 4.9; w.solid(x0, z0, x0 + 18, z0 + 9.8, under(x, z) - .3, top(x, z) + .05, 'building', true) }
}

/** Glazing up to the roof between two points; doors: gaps kept free of glass and bars at the bottom. */
function curtain(w, ax, az, bx, bz, { bays, y0 = 0, rails = [3.6, 7.2], doors = [], z = 0 }) {
  const frame = P.flat(0x2b3338, { rough: .8 }), at = s => [ax + (bx - ax) * s, az + (bz - az) * s]
  w.wall(ax, az, bx, bz, len => w.noCast(() => {
    const high = s => under(...at(s / len)) + .05, d = len / bays, door = s => doors.some(o => Math.abs(at(s / len)[0] - o.x) < o.half - .01)
    for (let i = 0; i <= bays; i++) { const s = i * d, open = door(s); w.box(frame, s - .05, open ? 3.6 : y0, z - .1, s + .05, high(s), z + .24, 'bt') }
    for (let i = 0; i < bays; i++) {
      const a = i * d, b = a + d, low = door(a + d / 2) ? 3.6 : y0
      w.quad(glassMat(0x86a2ac, .13), [a, low, z], [b, low, z], [b, high(b), z], [a, high(a), z])
      if (low === y0) w.box(frame, a, y0, z - .08, b, y0 + .16, z + .08, 'bew')
      for (const y of rails) if (y > low - .1) w.box(frame, a + .05, y0 + y - .05, z - .08, b - .05, y0 + y + .05, z + .08, 'ew')
    }
  }))
}

function hall(w, random) {
  w.noCast(() => w.flat(P.concrete(0xe8e4da, { scale: 1.8, rough: .42, glow: .3, mode: GLOW.interior }), -HALL, FRONT, HALL, MID, .03, { shade: .82 }))
  curtain(w, HALL, FRONT, -HALL, FRONT, { bays: 44, doors: DOORS }); curtain(w, -HALL, FRONT, -HALL, MID, { bays: 5 }); curtain(w, HALL, MID, HALL, FRONT, { bays: 5 })
  // Solid glass: three doors stay open.
  const stops = [-HALL, -33 - 1.6, -33 + 1.6, -2.1, 2.1, 33 - 1.6, 33 + 1.6, HALL]
  for (let i = 0; i < stops.length; i += 2) w.solid(stops[i], FRONT - .25, stops[i + 1], FRONT + .15, 0, 9)
  w.solid(-HALL - .2, FRONT, -HALL + .2, MID, 0, 9); w.solid(HALL - .2, FRONT, HALL + .2, MID, 0, 9)

  // Back wall: timber above, shops on the gallery, a panorama in the middle.
  w.wall(HALL, MID, -HALL, MID, len => w.noCast(() => {
    const cream = inside(P.plaster, 0xe4ddd0, .5), x = s => HALL - s
    for (let i = 0; i < 22; i++) { const a = i * 6, b = a + 6; w.quad(i > 7 && i < 14 ? cream : TIMBER, [a, 0, 0], [b, 0, 0], [b, under(x(b), MID), 0], [a, under(x(a), MID), 0], { shade: [.6, .6, .95, .95] }) }
    show(w, 'mural', 51, 5.5, 81, 10.4, .12, { glow: 2.2, mode: GLOW.interior }); w.box(WHITE, 50.8, 5.3, 0, 81.2, 5.5, .2, 'n')
    show(w, 'board', 60.5, 2.75, 66, 4.95, .14, { glow: 3.2, mode: GLOW.interior }); show(w, 'board', 66.3, 2.75, 71.8, 4.95, .14, { glow: 3.2, mode: GLOW.interior })
    show(w, 'gates', 52, 3, 59.6, 4.2, .12, { glow: 2.6, mode: GLOW.interior }); show(w, 'coffee', 72.4, 3, 80, 4.2, .12, { glow: 2.2, mode: GLOW.interior })
    // Gates below the panorama on one side, the café counter on the other.
    w.pane(inside(P.flat, 0x25323b, .5), 52, 0, 59.6, 2.9, .06); for (let i = 0; i <= 5; i++) { const s = 52.2 + i * 1.44; w.box(STEEL, s - .09, 0, .06, s + .09, 1.05, 1.5, 'nb'); w.box(LINEAR, s - .02, 1.05, .2, s + .02, 1.07, 1.4, 'nsewb'); if (i < 5) w.pane(glassMat(0x9fd0c4, .3), s + .12, .15, s + 1.32, 1.25, .8) }
    put(w, 'bakery', 72.4, 1.1, 80, 2.95, .06, { glow: 2.2, mode: GLOW.interior }); w.box(inside(P.beam, 0x8d6240, .5), 72.4, 0, .9, 80, 1.05, 1.6, 'nb'); w.box(WHITE, 72.3, 1.05, .8, 80.1, 1.12, 1.7, 'n')
    for (const s0 of [4, 85]) {
      show(w, 'lounge', s0, FLOOR, s0 + 43, 8.5, .05, { glow: 2.4, mode: GLOW.interior })
      // Below the gallery: service desks and shops set back in the shade.
      for (let k = 0; k < 4; k++) put(w, ['market', 'books', 'bakery', 'fashion'][k], s0 + .6 + k * 10.8, .05, s0 + 10.2 + k * 10.8, 3.4, .06, { glow: 2, mode: GLOW.interior })
    }
    w.solid(0, -BACK + MID, len, .1, 0, 8.4)
  }))
  for (const s of [-1, 1]) {
    const a = s < 0 ? -62 : 15, b = a + 47
    w.box(inside(P.plaster, 0xf0ece4, .5), a, FLOOR - .45, .6, b, FLOOR, MID, ''); w.box(LINEAR, a + .3, FLOOR - .47, .8, b - .3, FLOOR - .45, .9, 'nsewt')
    w.wall(b, .6, a, .6, l => glassRail(w, 0, l, FLOOR, 0, { m: STEEL, post: 2.4 }))
    for (let x = a + 5; x < b; x += 12.3) { w.cyl(WHITE, x, 0, FLOOR - .4, 1.1, .2, .2, 10, false); w.post(x, 1.1, .22, 4) }
    w.solid(a, .6, b, MID, FLOOR - .5, FLOOR + 1, 'building')
  }
  // Escalators up to the gallery.
  for (const s of [-1, 1]) w.in(s * 15, 0, -1.2, s * Math.PI / 2, () => {
    const run = 9.4, z0 = 1.5
    for (const x of [-1.1, .1]) {
      w.quad(P.metal(0x596167, { glow: .2, mode: GLOW.interior }), [x, .06, z0], [x + 1, .06, z0], [x + 1, FLOOR, z0 - run], [x, FLOOR, z0 - run]); w.noCast(() => { for (let i = 0; i < 20; i++) { const t = i / 20; w.quad(P.flat(0xe2b73a), [x + .04, .075 + t * FLOOR, z0 - t * run], [x + .96, .075 + t * FLOOR, z0 - t * run], [x + .96, .085 + t * FLOOR, z0 - t * run - .03], [x + .04, .085 + t * FLOOR, z0 - t * run - .03]) } })
      for (const e of [x - .06, x + 1.06]) { w.quad(glassMat(0xa9c6cc, .16), [e, .1, z0], [e, FLOOR, z0 - run], [e, FLOOR + .95, z0 - run], [e, 1.05, z0]); w.bar(DARK, [e, 1.05, z0], [e, FLOOR + .95, z0 - run], .045, 5) }
    }
    w.quad(WHITE, [-1.2, -.3, z0], [-1.2, FLOOR - .5, z0 - run], [-1.2, FLOOR, z0 - run], [-1.2, .06, z0]); w.quad(WHITE, [1.2, FLOOR - .5, z0 - run], [1.2, -.3, z0], [1.2, .06, z0], [1.2, FLOOR, z0 - run]); w.quad(WHITE, [1.2, 0, z0], [-1.2, 0, z0], [-1.2, FLOOR - .5, z0 - run], [1.2, FLOOR - .5, z0 - run], { shade: .6 })
    w.solid(-1.3, z0 - run, 1.3, z0, 0, 3)
  })
  // Check-in on one side, seats and trees on the other.
  const desk = inside(P.flat, 0xeceae4, .5), wood = inside(P.beam, 0x9b6c42, .45)
  for (let i = 0; i < 8; i++) {
    const x = -58 + i * 4.4
    w.box(desk, x, 0, -3.4, x + 3.6, 1.05, -2.7, 'b'); w.box(wood, x - .05, 1.05, -3.5, x + 3.65, 1.1, -2.6, ''); w.box(desk, x + 3.6, .1, -3.6, x + 4.4, .45, -.9, 'b')
    w.noCast(() => { w.box(DARK, x + 1.2, 1.1, -3.05, x + 1.8, 1.5, -3, ''); w.wall(x + 3.6, -3.62, x, -3.62, () => put(w, 'screen', .4, 2.55, 3.2, 3.15, .1, { glow: 2.4, mode: GLOW.interior })); w.box(DARK, x + .35, 2.5, -3.6, x + 3.25, 3.2, -3.5, 'n') })
    w.solid(x, -3.5, x + 4.4, -2.6, 0, 1.1, 'prop')
  }
  w.noCast(() => { w.box(P.flat(0x17303f), -58.2, 3.35, -3.72, -22.6, 4.25, -3.4, ''); for (const x of [-52, -40, -28]) w.wall(x + 3, -3.74, x - 3, -3.74, () => show(w, 'checkin', 0, 3.35, 5.6, 4.25, .02, { glow: 2.6, mode: GLOW.interior })); for (const x of [-57, -46, -35, -24]) w.bar(STEEL, [x, 4.2, -3.55], [x, under(x, -3.55), -3.55], .03, 5) })
  for (let i = 0; i < 6; i++) for (const z of [-4.6, -2.2]) w.in(22 + i * 5.6, .03, z, z < -3 ? 0 : Math.PI, () => { const m = inside(P.fabric, 0x27333c, .4); w.box(STEEL, -2, .32, -.05, 2, .38, .05, ''); for (let k = 0; k < 5; k++) { const x = -1.9 + k * .78; w.box(m, x, .4, -.3, x + .68, .47, .25, ''); w.box(m, x, .47, .2, x + .68, .95, .28, '') } for (const x of [-1.6, 1.6]) w.box(STEEL, x - .04, 0, -.25, x + .04, .34, .25); w.solid(-2, -.3, 2, .3, 0, .9, 'prop') })
  for (const x of [-18, 20, 40, 57]) w.in(x, .03, -6.6, 0, () => { w.cyl(inside(P.concrete, 0xd9d5cb, .4), 0, 0, .6, 0, 1, 1.15, 14); gardenTree(w, random, { h: 5.4, r: 1.35, color: 0x5d8242 }); w.post(0, 0, 1.15, .7, 'prop') })
}

/** Entrance portals, the canopy with the name, columns and the drop-off road. */
function arrival(w, random) {
  const frame = P.flat(0x20282d, { rough: .7 })
  for (const d of DOORS) w.in(d.x, 0, FRONT, 0, () => {
    const h = 3.6
    w.box(frame, -d.half, h - .35, -1.5, d.half, h + .1, .6, ''); for (const s of [-1, 1]) w.box(frame, s * d.half - (s > 0 ? .3 : 0), 0, -1.5, s * d.half + (s < 0 ? .3 : 0), h - .35, .6)
    w.noCast(() => {
      w.box(LINEAR, -d.half + .5, h - .37, -.9, d.half - .5, h - .35, -.7, 'nsewt')
      for (const s of [-1, 1]) { const a = s < 0 ? -d.half + .3 : d.gap, b = s < 0 ? -d.gap : d.half - .3; w.pane(glassMat(0x86a2ac, .16), a, .1, b, h - .4, -.2); for (const x of [a, (a + b) / 2, b]) w.box(STEEL, x - .03, 0, -.23, x + .03, h - .35, -.17, 'bt') }
      w.flat(P.fabric(0x33393d), -d.gap, -1.6, d.gap, 1.4, .045)
      w.wall(d.half, -1.5, -d.half, -1.5, l => show(w, 'depart', l / 2 - 1.9, h - .33, l / 2 + 1.9, h + .06, .02, { glow: 2.4 }))
    })
  })
  // Canopy, with the name standing on its edge.
  w.box(P.flat(0xf0f1ef, { rough: .7 }), -15, 4.5, -14.7, 15, 4.78, FRONT, 'b'); w.box(TIMBER, -15, 4.44, -14.7, 15, 4.5, FRONT, 'tnsew')
  w.noCast(() => { for (let x = -12; x <= 12; x += 3) { w.box(LINEAR, x - .06, 4.42, -14.2, x + .06, 4.44, -9.6, 'nsewt') } })
  for (const x of [-13.6, 13.6]) { w.cyl(STEEL, x, 0, 4.5, -13.9, .11, .11, 10, false); w.post(x, -13.9, .14, 4.5) }
  w.solid(-15, -14.7, 15, FRONT, 4.4, 4.85, 'building', true)
  w.wall(15, -14.45, -15, -14.45, len => w.noCast(() => { w.box(DARK, 1.6, 4.78, .02, len - 1.6, 4.9, .18, 'b'); letters(w, 'VALLEY INTERNATIONAL', len / 2, 4.9, 1.55, { front: lit(0xf6f8f8, 3.4), side: P.flat(0xc9ced1), depth: .2 }) }))
  // Leaning columns carry the lip of the roof.
  for (const x of [-58, -40, -22, 22, 40, 58]) { for (const s of [-1, 1]) { const tx = x + s * 4.2; w.bar(WHITE, [x + s * .12, 0, -12.6], [tx, under(tx, -12.6) + .1, -12.6], .15, 9) } w.cyl(DARK, x, 0, .3, -12.6, .42, .36, 10); w.post(x, -12.6, .4, 3) }
  // Drop-off road, pavement and planting.
  const y = .035, up = y + .013, white = paint()
  w.noCast(() => {
    w.flat(P.asphalt(0x55585b), -84, -22.2, 90, -16.4, y); w.flat(P.paving(0xc3bcae), -HALF, -16.1, HALF, FRONT, y); w.flat(P.concrete(0xd3d0c8), -HALF, -16.4, HALF, -16.1, y + .012)
    for (let x = -68; x < 66; x += 7) w.flat(white, x, -18.7, x + .12, -16.5, up); w.flat(white, -68, -18.82, 66, -18.7, up)
    for (let i = 0; i < 9; i++) w.flat(white, -4.2 + i * 1, -22, -3.7 + i * 1, -18.9, up)
    w.box(LINEAR, -HALF, y, -15.95, HALF, y + .02, -15.88, 'nsewb')
    for (let x = -60; x <= 60; x += 15) lightPool(w, x, -13.5, 9, 0xffdcaa, .07, 5)
  })
  for (let x = -14.4; x <= 14.5; x += 2.4) w.in(x, 0, -15.3, 0, () => bollard(w))
  for (const x of [-48, -28, 28, 48]) w.in(x, 0, -11, Math.PI, () => bench(w))
  for (const x of [-66, -50.5, -31, -17.5, 17.5, 31, 50.5, 66]) w.in(x, 0, -14.6, 0, () => planter(w, random, { s: 1.1, tall: 2.6 }))
  hedge(w, -80, -23.6, 88, -22.9, .8)
  // Planting between the car park gate and the hall.
  for (const [x, z, h] of [[-79, -9, 5.4], [-77.5, 0, 6], [-80, 8, 5.2]]) w.in(x, 0, z, 0, () => gardenTree(w, random, { h, r: 1.9 }))
}

function airside(w) {
  const panel = P.flat(0x37444d, { rough: 1.1 }), light = P.flat(0xd9dddf, { rough: 1 })
  w.wall(-HALL, BACK, HALL, BACK, len => {
    w.both(() => w.pane(panel, 0, 0, len, FLOOR - .1, 0, { shade: [.8, .8, 1, 1] })); w.box(light, 0, FLOOR - .1, 0, len, FLOOR + .35, .22, 'n')
    w.noCast(() => {
      for (let s = 3; s < len; s += 3) w.box(DARK, s - .02, 0, 0, s + .02, FLOOR - .1, .04, 'nbt')
      // Baggage doors, staff doors and wall lamps.
      for (let i = 0; i < 9; i++) { const s = 7 + i * 14; put(w, 'roll', s, .02, s + 3.4, 3.4, .05); w.box(DARK, s - .15, 3.4, 0, s + 3.55, 3.6, .3, 'n'); put(w, 'doorModern', s + 5.2, .02, s + 6.3, 2.2, .05); w.box(lit(0xffe9c4, 6), s + 1.4, 3.7, .02, s + 2, 3.8, .3, 'n'); w.glow(s + 1.7, 3.7, .4, 1.4, WARM) }
      for (let i = 0; i < 3; i++) show(w, `stand${i + 1}`, [47, 124, 129.6][i], 1.4, [49.4, 126.4, 132][i], 3.8, .07, { glow: 1.2 })
    })
    for (let i = 0; i < 9; i++) lightPool(w, 8.7 + i * 14, 3, 5, 0xffd9a0, .05, 4)
  })
  // Gate lounge behind the upper glass: floor, warm back wall and rows of seats.
  curtain(w, -HALL, BACK, HALL, BACK, { bays: 44, y0: FLOOR + .35, rails: [], z: -.1 })
  w.noCast(() => {
    w.flat(inside(P.fabric, 0x5d6a72, .4), -HALL, MID, HALL, BACK, FLOOR); w.wall(-HALL, 8, HALL, 8, len => { for (let i = 0; i < 6; i++) show(w, i % 2 ? 'lounge' : 'mural', i * 22, FLOOR, i * 22 + 22, 8.6, 0, { glow: 2, mode: GLOW.interior }); for (let i = 0; i < 22; i++) { const a = i * 6, h = s => under(s - HALL, 8) + .05; w.quad(TIMBER, [a, 8.4, -.02], [a + 6, 8.4, -.02], [a + 6, h(a + 6), -.02], [a, h(a), -.02]) } return len })
    for (let x = -60; x < 60; x += 4.2) { const m = inside(P.fabric, 0x24303a, .3); w.box(m, x, FLOOR + .35, 11.6, x + 3, FLOOR + .5, 12.2, ''); w.box(m, x, FLOOR + .5, 12.15, x + 3, FLOOR + 1, 12.25, '') }
  })
  // Solid ends beside the lounge.
  for (const s of [-1, 1]) { const a = s < 0 ? MID : BACK, b = s < 0 ? BACK : MID; w.wall(s * HALL, a, s * HALL, b, len => { const h = k => under(s * HALL, a + (b - a) * k); w.quad(panel, [0, 0, 0], [len, 0, 0], [len, h(1), 0], [0, h(0), 0]); w.noCast(() => { for (let q = 1; q < len; q += 1.5) w.box(DARK, q - .02, 0, 0, q + .02, h(q / len), .04, 'nbt') }) }) }
  w.farOnly(() => { w.box(P.flat(0x5b7078), -HALL, 0, FRONT, HALL, 9.2, BACK, 'bt') })
}

/** Boarding bridge from the terminal to an aircraft door. root: [x, z] at the wall, door: [x, y, z] of the sill, all in this frame. */
export function jetBridge(w, root, door, stand) {
  const white = P.flat(0xe6e9ea, { rough: .7, glow: .08 }), knee = root[1] + 4.6, beam = P.flat(0x39444c)
  const tunnel = (l, half, h, y = 0) => { // Runs from z = 0 to -l; glass sides between frames.
    w.box(beam, -half, y - .3, -l, half, y, 0, ''); w.box(white, -half - .04, y + h, -l, half + .04, y + h + .14, 0, '')
    w.noCast(() => {
      w.box(LINEAR, -.1, y + h - .03, -l + .2, .1, y + h, -.2, 'nsewt'); w.flat(inside(P.fabric, 0x4b565d, .5), -half, -l, half, 0, y + .01); w.quad(inside(P.flat, 0xe8e6e0, .5), [-half, y + h, -l], [half, y + h, -l], [half, y + h, 0], [-half, y + h, 0])
      const n = Math.round(l / 1.6)
      for (const s of [-1, 1]) { const x = s * half; w.box(white, x - .05, y, -l, x + .05, y + .75, 0, 'ns'); w.quad(glassMat(0x7f9ba5, .22), [x, y + .75, s > 0 ? 0 : -l], [x, y + .75, s > 0 ? -l : 0], [x, y + h, s > 0 ? -l : 0], [x, y + h, s > 0 ? 0 : -l]); for (let i = 0; i <= n; i++) { const z = -l * i / n; w.box(white, x - .06, y, z - .06, x + .06, y + h, z + .06, 'bt') } }
    })
  }
  // Fixed part, rotunda on its column.
  w.in(root[0], FLOOR, root[1] - .2, Math.PI, () => tunnel(3.4, 1.35, 2.6))
  w.in(root[0], 0, knee, 0, () => {
    w.cyl(white, 0, FLOOR - .35, FLOOR + 2.85, 0, 1.95, 1.95, 18); w.cyl(beam, 0, 0, FLOOR - .35, 0, .5, .5, 12, false); w.noCast(() => { w.cyl(P.flat(0x2a333a), 0, FLOOR + 1, FLOOR + 2.1, 0, 1.97, 1.97, 18, false); w.cyl(P.flat(0xe0b324), 0, 0, .9, 0, .62, .62, 12) })
    w.post(0, 0, .62, 5)
  })
  // Moving part: two sections sliding into each other, then a cab that meets the door square on.
  const dx = door[0] - 1.75 - root[0], dz = door[2] - knee, flat = Math.hypot(dx, dz), drop = door[1] - FLOOR, yaw = Math.atan2(dx, -dz), pitch = Math.atan2(drop, flat), l = Math.hypot(flat, drop)
  w.in(root[0], FLOOR, knee, yaw, () => {
    w.in(0, 0, -1.6, 0, () => tunnel(l * .55, 1.5, 2.62)); w.in(0, .06, -l * .5, 0, () => tunnel(l * .5 - 1, 1.32, 2.4))
    const a = -2.2, b = -1.8 - l * .5
    w.noCast(() => { for (const s of [-1, 1]) w.wall(s * 1.56, s > 0 ? a : b, s * 1.56, s > 0 ? b : a, k => show(w, 'bridge', .2, .02, k - .2, .72, .02, { glow: 1.6 })) })
  }, pitch)
  w.in(root[0], 0, knee, yaw, () => {
    // Wheeled support.
    const z = -l * .78, y = FLOOR + drop * .78 - .3
    for (const s of [-1, 1]) { w.box(white, s * 1.62 - .14, .9, z - .16, s * 1.62 + .14, y + 1.4, z + .16, 'b'); wheel(w, s * 1.15, z - .1, .48, .42); w.box(beam, s * 1.62 - .2, .35, z - .5, s * 1.62 + .2, .95, z + .5, '') }
    w.box(beam, -1.7, .5, z - .16, 1.7, .85, z + .16, ''); w.box(beam, -1.7, y - .1, z - .16, 1.7, y + .15, z + .16, ''); w.solid(-1.85, z - .6, 1.85, z + .6, 0, y + 1.4, 'building')
    w.solid(-1.55, -l + .8, 1.55, 0, Math.min(door[1], FLOOR) - .35, FLOOR + 2.9, 'building')
  })
  w.in(door[0] - .1, door[1], door[2], Math.PI / 2, () => {
    w.box(beam, -1.55, -.32, 0, 1.55, 0, 3, ''); w.box(white, -1.6, 2.42, -.1, 1.6, 2.6, 3.05, ''); for (const s of [-1, 1]) w.box(white, s * 1.55 - .05, 0, 1.1, s * 1.55 + .05, 2.42, 3, 'b')
    // Folding hood against the fuselage.
    w.noCast(() => { for (let i = 0; i < 4; i++) for (const s of [-1, 1]) w.box(P.fabric(0x23292d), s * (1.5 - i * .03) - .06, 0, i * .27, s * (1.5 - i * .03) + .06, 2.42, i * .27 + .2, ''); w.flat(inside(P.fabric, 0x4b565d, .5), -1.5, 0, 1.5, 3, .01); w.quad(glassMat(0x7f9ba5, .25), [1.55, 1, 3.02], [-1.55, 1, 3.02], [-1.55, 2.4, 3.02], [1.55, 2.4, 3.02]) })
    w.wall(1.5, -.1, -1.5, -.1, k => show(w, `stand${stand}`, k / 2 - .4, 2.6, k / 2 + .4, 3.4, 0, { glow: 2.4 })); w.box(beam, -.45, 2.6, -.08, .45, 3.42, .02, 'n')
    w.solid(-1.6, .1, 1.6, 3, -.35, 2.6, 'building')
  })
}

export function terminal(w, random) { roof(w); hall(w, random); arrival(w, random); airside(w) }
