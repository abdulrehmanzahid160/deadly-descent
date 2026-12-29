// Valley International: control tower, gate, car park, fences, lights and everything standing on the apron.
import { AIRPORT } from '../core/mapData.js'
import { seeded } from '../core/noise.js'
import { P, DARK, STEEL, WHITE, WARM, lit, glassMat, put, paint, barRail } from '../buildings/kit.js'
import { GLOW } from '../buildings/mesh.js'
import { lightPool, hedge, mast, gardenTree } from '../buildings/props.js'
import { inside } from '../buildings/luxury.js'
import { fence, letters, sheet } from './shapes.js'
import { show } from './pictures.js'
import { airliner, lightAircraft, AIRLINER } from './aircraft.js'
import { terminal, jetBridge } from './terminal.js'
import { hangar } from './hangar.js'
import { fuelTruck, tug, baggageTrain, airStairs, beltLoader, powerUnit, cone } from './vehicles.js'

/** Stands from west to east: x of the centre line. All aircraft park nose-in, with the nose wheel line at NOSE. */
const NOSE = 1335
const STANDS = [{ x: 602, livery: 0, bridge: 588.6 }, { x: 681, livery: 1, bridge: 667.4 }, { x: 722, livery: 0 }]

function tower(w) {
  const white = P.plaster(0xe4e4df), dark = P.flat(0x2b343a, { rough: .9 }), lamp = P.flat(0x7a7364, { glow: 8, mode: GLOW.window, rough: .3 })
  // Round base with a glazed entrance.
  w.both(() => { w.cyl(dark, 0, 0, 4.2, 0, 6.5, 6.5, 24, false); w.cyl(WHITE, 0, 4.2, 4.7, 0, 6.8, 6.8, 24) })
  w.noCast(() => { for (let i = 0; i < 24; i++) { const a = (i + .5) / 24 * Math.PI * 2; w.in(0, 0, 0, a, () => { w.box(STEEL, -.05, 0, -6.62, .05, 4.2, -6.44, 'sbt'); if (i % 3) w.wall(.62, -6.5, -.62, -6.5, l => w.pane(lamp, 0, .9, l, 3.3, .02)) }) } })
  w.both(() => w.lathe(white, 0, 0, [[3.3, 4.6], [2.75, 9], [2.55, 15], [2.6, 20], [3.1, 23], [4.6, 25.2], [5.5, 25.8]], 24))
  // Four slots of light run up the shaft.
  for (let i = 0; i < 4; i++) w.in(0, 0, 0, i * Math.PI / 2 + Math.PI / 4, () => { w.box(dark, -.42, 4.7, -3.14, .42, 21.5, -2, 'sb'); w.noCast(() => { for (let k = 0; k < 9; k++) w.wall(.32, -3.15, -.32, -3.15, l => w.pane(P.flat(0x7a7364, { glow: 8, mode: GLOW.window, rough: ((k * 37 + i * 23) % 60) / 60 * 1.3 + .05 }), 0, 5 + k * 1.82, l, 6.74 + k * 1.82, .02)) }) })
  // Gallery and cab.
  w.both(() => w.cyl(WHITE, 0, 25.8, 26.1, 0, 6.6, 6.6, 24)); w.noCast(() => w.cap(WHITE, w.ring(0, 25.8, 0, 6.6, 6.6, 24), true, .7))
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, b = (i + 1) / 12 * Math.PI * 2; w.wall(Math.cos(b) * 6.45, Math.sin(b) * 6.45, Math.cos(a) * 6.45, Math.sin(a) * 6.45, l => barRail(w, 0, l, 26.1, 0, { gap: .4 })) }
  w.cyl(dark, 0, 26.1, 27, 0, 4.7, 4.85, 12, false)
  const low = w.ring(0, 27, 0, 4.85, 4.85, 12), high = w.ring(0, 30.4, 0, 5.75, 5.75, 12)
  for (let i = 0; i < 12; i++) {
    const j = (i + 1) % 12; w.quad(glassMat(0x4f7a80, .22), low[i], low[j], high[j], high[i]); w.noCast(() => w.bar(dark, low[i], high[i], .07, 5))
    // Consoles below the windows, seen from outside as a ring of screens.
    w.in(0, 27.1, 0, (i + .5) / 12 * Math.PI * 2, () => w.noCast(() => { w.box(DARK, -.9, -.9, -4.3, .9, 0, -3.5, ''); if (i % 2) w.wall(-.55, -3.9, .55, -3.9, () => put(w, 'screen', 0, .02, 1.1, .55, 0, { glow: 3, mode: GLOW.interior })) }))
  }
  w.noCast(() => { w.cap(inside(P.fabric, 0x55606a, .4), w.ring(0, 26.2, 0, 4.7, 4.7, 12)); w.cap(inside(P.flat, 0x4b4e50, .3), w.ring(0, 30.35, 0, 5.7, 5.7, 12), true); w.cyl(inside(P.beam, 0x8b6240, .5), 0, 26.2, 30.3, 0, .9, .9, 12, false); for (let i = 0; i < 6; i++) { const a = i * 1.05; w.cyl(lit(0xffd9a0, 5, GLOW.interior), Math.cos(a) * 2.6, 30.3, 30.34, Math.sin(a) * 2.6, .16, .16, 8, false) } })
  w.farOnly(() => w.loft(P.flat(0x3c5a62), [low, high]))
  w.both(() => w.lathe(dark, 0, 0, [[5.75, 30.4], [6.7, 30.55], [6.7, 30.95], [5.2, 31.3], [.01, 31.6]], 24))
  w.cyl(WHITE, 0, 31.4, 32.6, 0, 1.3, 1.2, 14)
  w.noCast(() => { for (const [x, z, h] of [[2.6, 1, 35.6], [-2.4, -1.4, 34.6], [.3, 0, 36]]) w.bar(STEEL, [x, 31, z], [x, h, z], .04, 5); w.cyl(lit(0xff3b2c, 6), .3, 36, 36.25, 0, .12, .09, 8); w.glow(.3, 36.2, 0, 3.2, 0xff3524, { blink: 1 }); w.lathe(lit(0xeafff2, 5), -.5, .4, [[.35, 32.6], [.38, 33], [.05, 33.25]], 10); w.glow(-.5, 32.95, .4, 7, 0xd6ffe6, { blink: 2 }) })
  w.solid(-5.5, -5.5, 5.5, 5.5, 0, 4.7); w.post(0, 0, 6.6, 4.7, 'building'); w.solid(-2.9, -2.9, 2.9, 2.9, 4, 26); w.solid(-5.2, -5.2, 5.2, 5.2, 25.2, 31.5, 'building', true)
}

/** Tall mast with a ring of floodlights. */
function floodMast(w, { h = 20, pool = 38, dz = 12, y = .09 } = {}) {
  const m = P.flat(0x7f898e)
  w.cyl(m, 0, 0, h, 0, .26, .13, 9); w.box(P.concrete(0xaaa9a3), -.6, -.2, -.6, .6, .35, .6)
  w.noCast(() => {
    w.box(m, -1.7, h - .1, -.12, 1.7, h + .1, .12, '')
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) w.in(-1.4 + i * 1.4, h + .05, s * .3, s > 0 ? Math.PI : 0, () => { w.box(DARK, -.5, -.3, -.25, .5, .35, .05, 'n'); w.quad(lit(0xeef4ff, 8), [.46, -.26, -.26], [-.46, -.26, -.26], [-.46, .3, -.26], [.46, .3, -.26]) }, -.6)
    w.glow(0, h, 0, 9, 0xdde9ff); lightPool(w, 0, dz, pool, 0xe6edff, y)
  })
  w.post(0, 0, .5, h)
}

/** Entrance gate: a dark portal over the road with the airport's name on top. */
function gate(w) {
  const dark = P.flat(0x222b31, { rough: .8 })
  for (const s of [-1, 1]) { w.box(dark, s * 17.6 - .8, -.6, -.45, s * 17.6 + .8, 6.3, .45); w.noCast(() => { w.box(lit(0xffe3b3, 5), s * 16.78 - .02, .4, -.06, s * 16.78 + .02, 6.1, .06, ''); w.box(P.ashlar(0xb9b3a6), s * 17.6 - .9, -.6, -.55, s * 17.6 + .9, 1.1, .55) }); w.solid(s * 17.6 - .9, -.55, s * 17.6 + .9, .55, -.5, 6.3, 'sign') }
  w.box(dark, -18.4, 6.3, -.5, 18.4, 8.1, .5, ''); w.solid(-18.4, -.5, 18.4, .5, 6.3, 9.9, 'sign')
  w.noCast(() => {
    w.wall(18.4, -.5, -18.4, -.5, len => {
      show(w, 'toTerminal', 5.6, 6.4, 11.6, 8, .03, { glow: 2.4 }); show(w, 'toApron', len / 2 - 3, 6.4, len / 2 + 3, 8, .03, { glow: 2.4 }); show(w, 'toParking', len - 11.6, 6.4, len - 5.6, 8, .03, { glow: 2.4 })
      letters(w, 'VALLEY INTERNATIONAL', len / 2, 8.1, 1.7, { front: lit(0xf6f8f8, 3.2), side: P.flat(0xc3c9cc), depth: .24 })
    })
    for (const x of [-10, 0, 10]) { w.box(lit(0xfff0d6, 6), x - 1, 6.27, -.12, x + 1, 6.3, .12, 'nsewt'); lightPool(w, x, 0, 9, 0xffdcae, .1) }
  })
}

/** Marked bays, each 2.8 m wide. Returns nothing; free bays go into plan.parking. */
function carPark(w, plan, y, random) {
  const x0 = 404, x1 = 471.8, z0 = 1296, z1 = 1326, slab = y + .03, up = slab + .013, white = paint(), kerb = P.concrete(0xcfccc4)
  w.noCast(() => {
    w.flat(P.asphalt(0x5b5e61), x0, z0, x1, z1, slab); w.box(kerb, x0 - .15, y, z0 - .15, x1, y + .13, z0, ''); w.box(kerb, x0 - .15, y, z1, x1, y + .13, z1 + .15, ''); w.box(kerb, x0 - .15, y, z0, x0, y + .13, z1, '')
    for (const [za, zb, heading, from] of [[1296.3, 1301.3, 0, 410], [1308.6, 1313.5, Math.PI, 413], [1313.5, 1318.4, 0, 413]]) {
      const n = Math.floor((467 - from) / 2.8)
      for (let i = 0; i <= n; i++) w.flat(white, from + i * 2.8 - .06, za, from + i * 2.8 + .06, zb, up)
      for (let i = 0; i < n; i++) plan.parking.push({ x: from + (i + .5) * 2.8, z: (za + zb) / 2, heading })
    }
    w.flat(white, 413, 1313.44, 466.2, 1313.56, up)
    for (const [x, z, s] of [[455, 1304.8, 1], [430, 1304.8, 1], [430, 1322.2, -1], [455, 1322.2, -1]]) { w.flat(white, x - 1.6, z - .08, x + 1.6, z + .08, up); w.quad(white, [x - s * 2.6, up, z], [x - s * 1.5, up, z + s * .5], [x - s * 1.5, up, z - s * .5], [x - s * 1.5, up, z - s * .5], { n: [0, 1, 0] }) }
  })
  for (const x of [424, 446]) w.in(x, y, 1313.5, 0, () => mast(w, { h: 7, pool: 13, y: .07 }))
  for (const x of [424, 446]) w.in(x, y, 1313.5, Math.PI, () => w.noCast(() => { w.box(P.flat(0x3a4145), -.15, 6.92, -2.2, .15, 7.01, -1.5, 'b'); lightPool(w, 0, -5, 11, 0xb9c8e8, .07) }))
  hedge(w, x0, 1326.4, 470, 1327.2, y + .9)
  for (const x of [408, 420, 432, 444, 456, 468]) w.in(x, y, 1293, 0, () => gardenTree(w, random, { h: 5.2 + random(), r: 1.8 }))
}

/** Fence round the field. It is tall only where no aircraft comes in low: near the runway ends it stays under a metre. */
export function perimeter() {
  const tall = [], low = [], { x, z, length } = AIRPORT.runway, ends = [x - length / 2, x + length / 2]
  const run = (x0, z0, x1, z1) => {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 18)), at = i => [x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n]
    let from = 0
    const near = i => { const [a, b] = at(i), [c, d] = at(i + 1); return ends.some(e => Math.min(Math.hypot(a - e, b - z), Math.hypot(c - e, d - z)) < 252) }
    for (let i = 0; i < n; i++) if (i === n - 1 || near(i) !== near(i + 1)) { (near(i) ? low : tall).push([...at(from), ...at(i + 1)]); from = i + 1 }
  }
  run(481.5, 1288.4, -54, 1288.4); run(-54, 1288.4, -54, 1470); run(-54, 1570, -54, 1587); run(-54, 1587, 1254, 1587); run(1254, 1587, 1254, 1570); run(1254, 1470, 1254, 1288.4); run(1254, 1288.4, 706, 1288.4)
  tall.push([706, 1288.4, 706, 1327.6], [706, 1327.6, 680, 1327.6], [403, 1288.4, 403, 1328], [403, 1328, 471, 1328], [529, 1328, 544, 1328])
  return { tall, low }
}

function fuelFarm(w) {
  const white = P.flat(0xeceeed, { rough: .7 })
  w.noCast(() => w.flat(P.concrete(0xb5b4ae), -14, -8, 14, 8, .03))
  for (const [a, b, c, d] of [[-14, -8, 14, -7.7], [-14, 7.7, 14, 8], [-14, -7.7, -13.7, 7.7], [13.7, -7.7, 14, 7.7]]) { w.box(P.concrete(0xc6c5bf), a, 0, b, c, .9, d); w.solid(a, b, c, d, 0, .9, 'rail') }
  for (const z of [-3.6, 3.6]) {
    const ring = (x, r) => Array.from({ length: 20 }, (_, i) => { const a = -i / 20 * Math.PI * 2; return [x, 2.9 + Math.cos(a) * r, z + Math.sin(a) * r] })
    w.both(() => w.loft(white, [ring(9.6, .01), ring(9.4, 1.3), ring(8.8, 1.9), ring(8, 2.05), ring(-8, 2.05), ring(-8.8, 1.9), ring(-9.4, 1.3), ring(-9.6, .01)])); for (const x of [-6, 0, 6]) w.box(P.concrete(0xb0afa9), x - .4, 0, z - 1.6, x + .4, 1.4, z + 1.6)
    w.noCast(() => { w.bar(STEEL, [-6, 5, z], [6, 5, z], .06, 6); w.wall(-3, z + 2.07, 3, z + 2.07, () => show(w, 'tanker', 0, 2.2, 6, 3.6)); w.wall(3, z - 2.07, -3, z - 2.07, () => show(w, 'tanker', 0, 2.2, 6, 3.6)); w.bar(P.flat(0xb9291f), [8, .5, z], [12.4, .5, z], .1, 7) })
    w.solid(-9.6, z - 2, 9.6, z + 2, 0, 4.9)
  }
}

function radarMast(w) {
  const m = P.flat(0xc9452e), white = P.flat(0xe9ebec), h = 9
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) w.bar(m, [x * 1.5, 0, z * 1.5], [x * .8, h, z * .8], .08, 5)
  w.noCast(() => { for (let k = 0; k < 4; k++) { const r = k => 1.5 - .7 * k / 4, y = k * h / 4, q = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; w.bar(k % 2 ? white : m, [a[0] * r(k), y, a[1] * r(k)], [b[0] * r(k + 1), y + h / 4, b[1] * r(k + 1)], .035, 4) } } })
  w.box(P.flat(0x59646b), -1.3, h, -1.3, 1.3, h + .15, 1.3, ''); w.cyl(white, 0, h + .15, h + 1, 0, .4, .3, 10); w.solid(-1.5, -1.5, 1.5, 1.5, 0, h + 3)
}

export function buildInternational(plan, w) {
  const { map } = plan, y = map.pads.airport.y, random = seeded(812), t = AIRPORT.terminal, tw = AIRPORT.tower
  const hall = plan.zone('terminal', { x: t.x, z: t.z, near: 460 }), apron = plan.zone('stands', { x: 660, z: 1350, near: 460 }), sheds = plan.zone('hangars', { x: 300, z: 1378, near: 460 }), field = plan.zone('field', { x: 440, z: 1330, near: 60 })
  w.at(hall, t.x, y, t.z, 0, () => terminal(w, random)); w.at(hall, tw.x, y, tw.z, 0, () => tower(w))
  AIRPORT.hangars.forEach((h, i) => w.at(sheds, h.x, y, h.z, h.opensToward, () => hangar(w, i + 1)))

  // Aircraft on their stands. The apron slab is a little above the ground around it.
  const slab = y + .06, centre = NOSE - AIRLINER.nose
  STANDS.forEach((s, i) => w.at(apron, s.x, slab, centre, 0, () => airliner(w, { livery: s.livery, seed: i + 3 })))
  STANDS.forEach((s, i) => { if (s.bridge) w.at(apron, t.x, y, t.z, 0, () => jetBridge(w, [s.bridge - t.x, 13.6], [s.x + AIRLINER.door.x - t.x, AIRLINER.door.y + .06, centre + AIRLINER.door.z - t.z], i + 1)) })
  w.at(apron, 0, slab, 0, 0, () => {
    const [a, b, c] = STANDS
    w.in(c.x + AIRLINER.door.x - .12, 0, NOSE + 5.13, Math.PI / 2, () => airStairs(w, AIRLINER.door.y))
    for (const s of [a, b]) w.in(s.x + 1.9, 0, NOSE + 8.9, -Math.PI / 2, () => beltLoader(w, 2.2))
    w.in(b.x + 11.4, 0, NOSE + 1.5, -.12, () => baggageTrain(w, random)); w.in(a.x + 11.5, 0, NOSE + 2, .1, () => baggageTrain(w, random, { carts: 2 }))
    w.in(742.6, 0, 1351, Math.PI, () => fuelTruck(w)); w.in(b.x, 0, NOSE - 3.4, Math.PI, () => tug(w)); w.in(c.x + 5.4, 0, NOSE + .4, .3, () => powerUnit(w)); w.in(a.x - 6.4, 0, NOSE + .6, -.4, () => powerUnit(w))
    for (const s of STANDS) { for (const k of [-1, 1]) { cone(w, s.x + k * 15.4, NOSE + 20.4); cone(w, s.x + k * 5, NOSE + 9.4) } cone(w, s.x, NOSE - 1.2) ; cone(w, s.x, NOSE + 35.6) }
    // Stand lines on the slab.
    const yellow = paint(0xe5b526), red = paint(0xb93a30), up = .013
    w.noCast(() => { for (const s of STANDS) { w.flat(yellow, s.x - .1, NOSE + 3.4, s.x + .1, NOSE + 54, up); w.flat(yellow, s.x - 1.2, NOSE + 4.2, s.x + 1.2, NOSE + 4.4, up); for (const k of [-1, 1]) w.flat(red, s.x + k * 16.6 - .08, 1331, s.x + k * 16.6 + .08, NOSE + 38, up) } })
    // Private aircraft on the west side.
    w.in(398, 0, 1342.4, Math.PI, () => lightAircraft(w)); w.in(413.5, 0, 1342.4, Math.PI, () => lightAircraft(w, { colour: 0x1d5a7a }))
    for (const [x, z] of [[393, 1337], [419, 1337], [405.8, 1337]]) cone(w, x, z)
  })
  for (const [x, z, dz] of [[469.8, 1329, 16], [531, 1329, 16], [640, 1328.2, 18], [749.4, 1328.6, 20], [378, 1328.4, 16], [396, 1413, -16], [480, 1413, -16], [640, 1413, -16], [742, 1413, -16]]) w.at(apron, x, y, z, 0, () => floodMast(w, { dz, y: .1 }))

  // Gate, car park, fences and the far corners of the field.
  w.at(field, 500, y, 1287.2, 0, () => gate(w)); w.at(field, 0, 0, 0, 0, () => carPark(w, plan, y, random))
  const { tall, low } = perimeter()
  w.at(field, 0, y, 0, 0, () => { for (const f of tall) fence(w, ...f, 2.4); for (const f of low) fence(w, ...f, .92) })
  w.at(field, 236, y, 1312, 0, () => fuelFarm(w))
  w.at(field, 798, y, 1306, 0, () => radarMast(w)); plan.radar = { x: 798, y: y + 10, z: 1306 }
  w.at(field, 470, y, 1427, 0, () => { w.cyl(P.flat(0xf0f0ec), 0, 0, 7.2, 0, .09, .06, 8); w.noCast(() => { w.cyl(P.concrete(0xb5b4ae), 0, 0, .12, 0, 1.4, 1.4, 14); w.glow(0, 7.4, 0, 1.4, 0xff4030); w.cyl(lit(0xff4030, 5), 0, 7.2, 7.4, 0, .06, .05, 6); lightPool(w, 0, 0, 5, WARM, .14) }); w.post(0, 0, .15, 7.2) })
  plan.flags.push({ x: 470, y: y + 6.9, z: 1427, length: 3.4, r0: .48, r1: .24, heading: 1.15, colors: ['#e8602c', '#f4f2ec'] })
}
/** The turning part of the radar, built round its own axis. */
export function radarDish(w) {
  const m = P.flat(0xd8dcde, { rough: .8 })
  sheet(w, m, 10, 4, (u, v) => { const x = (u - .5) * 5.2, k = v - .5; return [x, 1.1 + k * 1.5, -.5 + (x / 2.6) ** 2 * .55 + k * k * .7] }, { flip: true }); sheet(w, m, 10, 4, (u, v) => { const x = (u - .5) * 5.2, k = v - .5; return [x, 1.1 + k * 1.5, -.46 + (x / 2.6) ** 2 * .55 + k * k * .7] })
  w.bar(DARK, [0, 0, 0], [0, 1.1, -.35], .12, 8); w.bar(DARK, [0, .3, 0], [0, 1.1, -2], .05, 5); w.block(DARK, 0, 1, -2, .5, .3, .3)
}
