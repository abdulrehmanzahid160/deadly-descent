// Whitecrown, the capital: a small stone city on a snowy shelf below the peaks. The government house with its columns and dome looks
// south over the square and the runway; the missile yard lies west of the city. Snow on roofs and trees comes from the shader.
import { seeded } from '../core/noise.js'
import { CAPITAL, STATE_GARAGE, TOWERS } from '../core/mapData.js'
import { GLOW } from './mesh.js'
import { DARK, GRANITE, P, STEEL, WARM, flatRoof, hip, lit, paint, spread, storey, windowFill, doorFill } from './kit.js'
import { bench, bin, bollard, bollardLight, lightPool, mast, planter, steps, streetLamp, wallWash } from './props.js'
import { drawArea, edgeLights, helipad, line, runway, taxiLine } from './slabs.js'
import { stateHangar } from '../airports/state-hangar.js'
import { tower } from '../airports/tower.js'
import { launcher } from './battery.js'
import { townBuilding } from './town-house.js'
import { parkedCar } from './town-landmarks.js'
import { garageHall, townLettering } from './town-garages.js'
import { joinLines, polygon } from './town.js'

const W = 3.6, UP = .19
const EAST = Math.PI / 2, SOUTH = Math.PI, WEST = -Math.PI / 2, NORTH = 0
const NATION = [0x1d3a6e, 0xf4f1e8, 0xc89b3c]
const STONE = P.ashlar(0xe4ddcc), TRIM = P.plaster(0xf4efe3), BASE = P.ashlar(0xb9b2a4), COPPER = P.seam(0x5f8f80), GOLD = P.metal(0xe0b04a), SNOW = P.plaster(0xf1f6fb, { scale: 7 })

/** Dark fir; the shader lays snow on it. */
function fir(w, r, h = 7) {
  const needles = P.leaf([0x2f4a35, 0x38553c, 0x2a4433][Math.floor(r() * 3)])
  w.both(() => w.cyl(P.beam(0x4c3b2c), 0, -.2, h * .3, 0, .16, .11, 6, false))
  w.both(() => { for (let i = 0; i < 4; i++) { const y = h * (.16 + i * .2), k = (1 - i * .22) * h * .23; w.cyl(needles, 0, y, y + h * .32, 0, k, .02, 8, false, .8 + i * .07) } })
  w.post(0, 0, .25, h, 'tree')
}
/** Heap of cleared snow. */
const drift = (w, r, x, z, size) => w.in(x, 0, z, r() * 6, () => w.noCast(() => w.blob(SNOW, 0, 0, 0, [size * 1.6, size * .55, size], { seg: 9, rows: 4, jitter: .3, random: r })))

function flagpole(plan, w, h = 9, colors = NATION, length = 2.6) {
  w.cyl(STEEL, 0, 0, h, 0, .07, .045, 7); w.noCast(() => w.blob(GOLD, 0, h + .08, 0, [.12, .12, .12], { seg: 7, rows: 4 }))
  w.post(0, 0, .1, h)
  plan.flags.push({ ...w.world(0, h - .15, 0), heading: 1.9, length, r0: length * .6, colors })
}

/** The government house, seen from its own front (-z). The wall starts at z = 0, the floor lies PORCH above the square. */
const PORCH = 1.4
function governmentHouse(plan, w, r) {
  const wingTop = 12.4, midTop = 15.6, deep = 24
  const tall = { wall: STONE, r: .32, sill: GRANITE, trim: TRIM, lintel: TRIM, glow: 2 }
  const row = (len, count, y, h, pic) => spread(len, count, 1.5).map(x => ({ x, w: 1.5, y, h, seed: r() * .6, fill: windowFill({ ...tall, pic, seed: r() * .6 }) }))
  const far = count => ({ m: P.farPlain(0xe4ddcc), bays: count })
  const face = (len, count, top, { door = false } = {}) => {
    w.both(() => w.pane(BASE, 0, -.4, len, PORCH, .12)); w.noCast(() => w.box(GRANITE, -.1, PORCH - .02, 0, len + .1, PORCH + .22, .2, 'nb'))
    const low = row(len, count, 1.1, 2.9, 'win30')
    if (door) {
      const mid = low.filter(hole => Math.abs(hole.x + .75 - len / 2) > 3)
      const at = { x: len / 2 - 1.5, w: 3, y: .02, h: 4.1, fill: doorFill({ pic: 'doorWood', wall: STONE, r: .6 }) }
      low.length = 0; low.push(...[...mid, at].sort((a, b) => a.x - b.x))
    }
    storey(w, len, PORCH, PORCH + 5.4, STONE, low, { far: far(count) })
    w.noCast(() => w.box(TRIM, -.05, PORCH + 5.2, 0, len + .05, PORCH + 5.55, .22, 'n'))
    storey(w, len, PORCH + 5.4, top - .9, STONE, row(len, count, .9, 2.8, 'win31'), { far: far(count) })
    w.both(() => w.pane(STONE, 0, top - .9, len, top, 0))
    w.noCast(() => { w.box(TRIM, -.2, top - .5, 0, len + .2, top, .5, 'n'); w.box(TRIM, -.1, top - .85, 0, len + .1, top - .5, .25, 'n') })
    for (let i = 0; i <= count; i += 2) wallWash(w, Math.min(len - 1, Math.max(1, i * len / count)), 4.4, 2, 5.2, WARM, .06)
  }
  // Two wings and a taller middle that stands forward.
  for (const s of [-1, 1]) {
    const a = s < 0 ? -38 : 14, b = s < 0 ? -14 : 38
    w.wall(b, 0, a, 0, len => face(len, 7, wingTop)); w.wall(a, deep, b, deep, len => face(len, 7, wingTop))
    if (s < 0) w.wall(a, 0, a, deep, len => face(len, 7, wingTop)); else w.wall(b, deep, b, 0, len => face(len, 7, wingTop))
    w.both(() => w.flat(P.concrete(0xb8b8b2), a, 0, b, deep, wingTop))
    w.in((a + b) / 2, 0, deep / 2, 0, () => { flatRoof(w, -12, -deep / 2, 12, deep / 2, wingTop, { wall: STONE, parapet: 1, coping: TRIM }); hip(w, { a: 9, b: 8.5, y: wingTop + .2, rise: 3.4, eave: .3, m: P.slate(0x55616b) }) })
    w.solid(a, 0, b, deep, -.5, wingTop + 1)
    for (let i = 0; i < 4; i++) w.noCast(() => { const x = a + 3 + i * 6; w.lathe(TRIM, x, .15, [[.32, wingTop + 1.05], [.2, wingTop + 1.3], [.4, wingTop + 1.7], [.24, wingTop + 2.05], [.02, wingTop + 2.3]], 8) })
  }
  w.wall(14, -2, -14, -2, len => face(len, 7, midTop, { door: true })); w.wall(-14, deep + 1, 14, deep + 1, len => face(len, 7, midTop))
  w.wall(-14, -2, -14, 0, len => w.both(() => w.pane(STONE, 0, -.4, len, midTop))); w.wall(14, 0, 14, -2, len => w.both(() => w.pane(STONE, 0, -.4, len, midTop)))
  for (const [ax, az, bx, bz] of [[-14, 0, -14, deep + 1], [14, deep + 1, 14, 0]]) w.wall(ax, az, bx, bz, len => w.both(() => w.pane(STONE, 0, wingTop, len, midTop)))
  flatRoof(w, -14, -2, 14, deep + 1, midTop, { wall: STONE, parapet: .9, coping: TRIM })
  w.solid(-14, -2, 14, deep + 1, -.5, midTop + .9)
  // Portico: floor, columns, beam and pediment.
  const front = -8.4, colTop = 11.6
  w.both(() => w.box(GRANITE, -14.4, -.4, front, 14.4, PORCH, -2, 'bs'))
  w.noCast(() => w.flat(P.setts(0xd8d2c6), -14, front + .3, 14, -2, PORCH + .012))
  plan.ground.slab({ ...w.world(0, 0, (front - 2) / 2), hx: 14.4, hz: (-2 - front) / 2, heading: w.yaw, y: w.m[10] + PORCH, surface: 'paving' })
  for (let i = 0; i < 8; i++) {
    const x = -12.6 + i * 3.6
    w.both(() => { w.block(TRIM, x, PORCH, front + 1.4, 1.7, .35, 1.7); w.lathe(TRIM, x, front + 1.4, [[.8, PORCH + .35], [.66, PORCH + .7], [.68, PORCH + 3.4], [.56, colTop - .75], [.62, colTop - .6], [.86, colTop - .3]], 14); w.block(TRIM, x, colTop - .32, front + 1.4, 1.75, .32, 1.75) })
    w.post(x, front + 1.4, .72, colTop, 'building')
    w.noCast(() => { if (i % 2) { w.glow(x, PORCH + 4.6, front + .5, 1.4, WARM); w.lathe(lit(0xffd59a, 6), x, front + .55, [[.02, PORCH + 4.2], [.2, PORCH + 4.35], [.2, PORCH + 4.8], [.02, PORCH + 4.95]], 6) } })
  }
  w.both(() => w.box(TRIM, -14.4, colTop, front + .4, 14.4, colTop + 1.5, -2, ''))
  w.noCast(() => w.box(TRIM, -14.9, colTop + 1.5, front - .1, 14.9, colTop + 1.9, -2, ''))
  const peak = colTop + 5.4, eaves = colTop + 1.9
  w.both(() => {
    w.quad(STONE, [14.4, eaves, front + .4], [-14.4, eaves, front + .4], [0, peak, front + .4], [0, peak, front + .4], { n: [0, 0, -1] })
    for (const s of [-1, 1]) { const p = (x, y, z) => [x * -s, y, z]; const a = p(15, eaves + .05, front - .2), b = p(0, peak + .35, front - .2), c = p(0, peak + .35, 4), d = p(15, eaves + .05, 4); w.quad(P.slate(0x55616b), ...(s > 0 ? [a, b, c, d] : [d, c, b, a])) }
  })
  w.noCast(() => {
    for (const s of [-1, 1]) w.bar(TRIM, [s * 14.9, eaves + .1, front - .12], [0, peak + .3, front - .12], .26, 6)
    // The national emblem: a gold sun behind three peaks.
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; w.bar(GOLD, [Math.cos(a) * .95, eaves + 1.5 + Math.sin(a) * .95, front + .3], [Math.cos(a) * 1.5, eaves + 1.5 + Math.sin(a) * 1.5, front + .3], .07, 4) }
    w.in(0, eaves + 1.5, front + .34, 0, () => w.cyl(GOLD, 0, 0, .16, 0, .82, .82, 20), -Math.PI / 2)
    for (const [x, h, k] of [[-.38, .75, .5], [.4, .62, .45], [0, 1.05, .55]]) w.quad(TRIM, [x + k, eaves + .98, front + .13], [x - k, eaves + .98, front + .13], [x, eaves + .98 + h, front + .13], [x, eaves + .98 + h, front + .13], { n: [0, 0, -1] })
    w.wall(12, front + .39, -12, front + .39, len => w.in(len / 2, 0, 0, 0, () => townLettering(w, 'GOVERNMENT HOUSE', colTop + 1.15, .02, .15)))
  })
  for (const s of [-1, 1]) { w.solid(-14.4, front + .4, 14.4, -2, colTop, peak, 'roof'); for (let i = 0; i < 3; i++) wallWash(w, s * (4 + i * 4), 6, 2.4, 5, WARM, -2.05) }
  // Steps down to the square.
  const n = 9, tread = .42, foot = front - n * tread
  w.both(() => steps(w, -11, 11, foot, n, { rise: PORCH / n, tread }))
  for (let i = 0; i < n; i++) { const z = foot + (i + .5) * tread; plan.ground.slab({ ...w.world(0, 0, z), hx: 11, hz: tread / 2 + .01, heading: w.yaw, y: w.m[10] + (i + 1) * PORCH / n, surface: 'paving' }) }
  for (const s of [-1, 1]) {
    w.both(() => w.box(GRANITE, s < 0 ? -12.6 : 11, -.3, foot - .2, s < 0 ? -11 : 12.6, PORCH + .25, front, 'b')); w.solid(s < 0 ? -12.6 : 11, foot - .2, s < 0 ? -11 : 12.6, front, 0, PORCH + .25, 'prop')
    w.in(s * 11.8, PORCH + .25, foot + .7, 0, () => { w.block(TRIM, 0, 0, 0, 1.1, .5, 1.1); w.lathe(DARK, 0, 0, [[.4, .5], [.2, .8], [.14, 1.9], [.34, 2.1]], 8); w.noCast(() => { w.lathe(lit(0xffd59a, 7), 0, 0, [[.05, 2.05], [.42, 2.3], [.42, 2.75], [.05, 3]], 9); w.glow(0, 2.5, 0, 3.4, WARM) }) })
  }
  // Drum, dome and lantern.
  w.in(0, 0, 12, 0, () => {
    const y = midTop + .4
    w.both(() => { w.cyl(STONE, 0, midTop, y + 1.4, 0, 8.6, 8.6, 28, true); w.cyl(STONE, 0, y + 1.4, y + 6, 0, 7, 7, 28, false); w.lathe(TRIM, 0, 0, [[7, y + 5.8], [7.7, y + 6.1], [7.7, y + 6.6], [7.1, y + 6.7]], 28) })
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; w.both(() => w.cyl(TRIM, Math.cos(a) * 7.7, y + 1.4, y + 6, Math.sin(a) * 7.7, .3, .26, 7, false)); w.in(Math.cos(a + .196) * 7.03, y + 2.2, Math.sin(a + .196) * 7.03, a + .196 + Math.PI / 2, () => w.noCast(() => w.pane(P.flat(0x3a4854, { glow: 2.4, mode: GLOW.interior }), -.55, 0, .55, 2.7, 0, { n: [0, 0, 1] }))) }
    const dome = []; for (let i = 0; i <= 12; i++) { const t = i / 12 * 1.36; dome.push([Math.cos(t) * 7.1, y + 6.7 + Math.sin(t) * 8.2]) }
    w.both(() => w.lathe(COPPER, 0, 0, dome, 32))
    w.noCast(() => { for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; for (let k = 0; k < 11; k++) { const [r0, y0] = dome[k], [r1, y1] = dome[k + 1]; w.bar(P.seam(0x4d7a6c), [Math.cos(a) * r0, y0, Math.sin(a) * r0], [Math.cos(a) * r1, y1, Math.sin(a) * r1], .1, 4) } } })
    const top = dome.at(-1)[1]
    w.both(() => { w.cyl(TRIM, 0, top - .3, top + .4, 0, 1.9, 1.9, 14); w.cyl(TRIM, 0, top + .4, top + 3, 0, 1.15, 1.15, 10, false); w.lathe(COPPER, 0, 0, [[1.7, top + 3], [1.5, top + 3.5], [.7, top + 4.5], [.1, top + 5.4]], 14) })
    w.noCast(() => { w.cyl(lit(0xffdca4, 5), 0, top + .7, top + 2.7, 0, 1.18, 1.18, 10, false); w.glow(0, top + 1.7, 0, 9, WARM); w.cyl(GOLD, 0, top + 5.3, top + 6.2, 0, .09, .05, 6) })
    w.in(0, top + 5.9, 0, 0, () => flagpole(plan, w, 5, NATION, 3.6))
    w.solid(-7, -7, 7, 7, midTop, top + 3, 'roof')
  })
}

/** One launcher: a concrete collar with rails for the hatch. The hatch itself opens, so it lives in government/strike.js. */
function silo(w) {
  const collar = P.concrete(0x9b9d99)
  w.both(() => w.lathe(collar, 0, 0, [[4.3, -.2], [4.3, .42], [4, .55], [3.4, .55], [3.4, .3]], 24))
  w.noCast(() => {
    w.cap(P.flat(0x0c0e10), w.ring(0, .3, 0, 3.4, 3.4, 24))
    for (const s of [-1, 1]) w.box(STEEL, -7.4, .55, s * 2.6 - .1, 7.4, .68, s * 2.6 + .1, 'b')
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; if (i % 2) w.in(Math.cos(a) * 4.16, .43, Math.sin(a) * 4.16, 0, () => w.block(lit(0xff5236, 6), 0, .02, 0, .22, .16, .22)) }
    w.glow(4.2, .8, 0, 1.6, 0xff4a30, { blink: 1, always: true }); w.glow(-4.2, .8, 0, 1.6, 0xff4a30, { blink: 1, always: true })
    for (let i = 0; i < 24; i++) if (i % 2) { const a = i / 24 * Math.PI * 2, b = (i + 1) / 24 * Math.PI * 2, p = (t, q) => [Math.cos(t) * q, .02, Math.sin(t) * q]; w.quad(paint(0xe5b526), p(a, 5.4), p(a, 4.6), p(b, 4.6), p(b, 5.4), { n: [0, 1, 0] }) }
  })
  w.solid(-3.7, -3.7, 3.7, 3.7, 0, 1, 'silo')
}

function siloField(plan, w, r) {
  const { map } = plan, yard = map.areas.find(area => area.id === 'silo-yard'), zone = plan.zone('capital-silos', { x: yard.x, z: yard.z, near: 420, far: 4500 })
  w.at(zone, 0, 0, 0, 0, () => drawArea(w, yard, [], { vary: .34 }))
  for (const { x, z } of CAPITAL.silos) w.at(zone, x, yard.y, z, 0, () => silo(w))
  for (const x of [-769, -761, -753]) w.at(zone, x, yard.y, -1701, EAST, () => launcher(w))
  w.at(zone, yard.x, yard.y, yard.z, 0, () => {
    const { hx, hz } = yard, grey = P.concrete(0x8d918f), post = P.metal(0x8b9297)
    // Fence with a gap for the road in the east.
    const fence = (ax, az, bx, bz) => {
      const l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / 3))
      w.noCast(() => { for (let i = 0; i <= n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n; w.cyl(post, x, 0, 2.6, z, .05, .05, 5); w.bar(post, [x, 2.55, z], [x + (Math.abs(bx - ax) > 1 ? 0 : Math.sign(x) * .35), 2.95, z + (Math.abs(bz - az) > 1 ? 0 : Math.sign(z) * .35)], .03, 4) } for (const y of [.25, .7, 1.15, 1.6, 2.05, 2.5, 2.9]) w.bar(post, [ax, y, az], [bx, y, bz], .012, 3) })
      w.solid(Math.min(ax, bx) - .08, Math.min(az, bz) - .08, Math.max(ax, bx) + .08, Math.max(az, bz) + .08, 0, 2.6, 'fence')
    }
    fence(-hx, -hz, hx, -hz); fence(-hx, hz, hx, hz); fence(-hx, -hz, -hx, hz); fence(hx, -hz, hx, 0); fence(hx, 13, hx, hz)
    // Control bunker, half under the snow.
    w.in(17, 0, -17, 0, () => {
      w.both(() => { w.box(grey, -6, 0, -4, 6, 3.3, 4); w.loft(SNOW, [w.ring(0, 0, -1, 10, 7.5, 16), w.ring(0, 2.6, -1, 7.4, 5.4, 16), w.ring(0, 3.9, -1, 4, 3, 16), w.ring(0, 4.3, -1, .2, .2, 16)]) })
      w.wall(-6, 4.02, 6, 4.02, () => { w.noCast(() => { w.pane(P.metal(0x4f5b52), 4.6, 0, 7.4, 2.6, .05); w.box(lit(0xffd59a, 5), 5.7, 2.75, 0, 6.3, 2.9, .2, 'n') }); wallWash(w, 6, 1.6, 2.6, 2, WARM, .08) })
      w.solid(-7, -6, 7, 4, 0, 3.6)
    })
    for (const [x, z, a] of [[-27, -23, SOUTH], [27, 22, NORTH], [-27, 22, NORTH], [2, 0, NORTH], [27, -22, SOUTH]]) w.in(x, 0, z, a, () => mast(w, { h: 9, pool: 15 }))
    for (let i = 0; i < 7; i++) drift(w, r, -26 + i * 8.6, i % 2 ? hz - 2 : -hz + 2, 1.2 + r())
  })
}

export function buildCapital(plan, w) {
  const { map } = plan, r = seeded(4711), Y = map.pads.capital.y, avenue = map.roadById['capital-road'], west = map.roadById['capital-west'], east = map.roadById['capital-east']
  const area = id => map.areas.find(a => a.id === id), G = 160
  const zoneAt = (x, z) => { const i = Math.floor((x + 660) / G), j = z < -1700 ? 0 : 1; return plan.zone(`capital-${i}-${j}`, { x: -660 + (i + .5) * G, z: j ? -1660 : -1755, near: 120, far: 5200 }) }
  const place = (x, z, heading, fn, y = UP) => w.at(zoneAt(x, z), x, Y + y, z, heading, fn)
  const ground = plan.zone('capital-ground', { x: -260, z: -1720, near: 700, far: 5200, shadow: false })
  const along = (road, x, z) => map.nearestRoad(x, z, 60, q => q === road).s
  const lines = (road, a, b, lateral) => { const n = Math.max(2, Math.round(Math.abs(b - a) / 5)), out = [], p = {}; for (let i = 0; i <= n; i++) { map.roadPose(road, a + (b - a) * i / n, lateral, p); out.push([p.x, p.z]) } return out }

  // ---- airfield ----
  const strip = plan.zone('capital-strip', { x: -260, z: -1625, near: 800, far: 5200, shadow: false }), hy = area('capital-runway').y, { runway: rw, helipad: pad, planeSlot } = CAPITAL
  w.at(strip, 0, 0, 0, 0, () => {
    drawArea(w, area('capital-runway'), [], { m: P.asphalt(0x5b5e63), step: 10, vary: .34 })
    for (const id of ['capital-taxiway', 'capital-apron', 'capital-apron-lane', 'capital-helipad', 'capital-helipad-lane', 'capital-tower-apron', 'capital-halls', 'capital-heliport']) drawArea(w, area(id), id === 'capital-taxiway' || id === 'capital-tower-apron' ? [area('capital-runway')] : id.endsWith('lane') ? [area(id.replace('-lane', ''))] : [])
    runway(w, { x: rw.x, z: rw.z, length: rw.length, width: rw.width, y: hy, lights: 46, bars: 3 })
    taxiLine(w, [[-432, -1610], [-432, -1648], [planeSlot.x, -1652], [planeSlot.x, planeSlot.z - 6]], hy, 9)
    helipad(w, pad.x, pad.z, pad.r, area('capital-helipad').y, { square: true })
    for (const { type, x, z } of CAPITAL.aircraft) if (type === 'heli') helipad(w, x, z, 9, area('capital-heliport').y, { square: true }); else taxiLine(w, [[x, -1612], [x, -1643]], hy, 0)
    const blue = []; for (const s of [-1, 1]) for (const z of [-1621, -1629, -1636]) blue.push([-432 + s * 9.5, z]); edgeLights(w, blue, hy)
  })
  for (const hall of CAPITAL.halls) w.at(plan.zone(`capital-hall-${hall.x}`, { x: hall.x, z: hall.z, near: 380, far: 6000 }), hall.x, area('capital-halls').y, hall.z, SOUTH, () => stateHangar(w, hall))
  for (const x of [-113, -68.5, -13.5, 34]) place(x, -1641, SOUTH, () => mast(w, { h: 12, pool: 15 }), .06)
  for (const x of [-105, 40, 76]) w.at(strip, x, area('capital-halls').y, x < 0 ? -1621.5 : -1662, 0, () => flagpole(plan, w, 9))
  { const { x, z, drop } = TOWERS[2]; place(x, z, WEST, () => tower(w, drop), .02) }
  for (const x of [-484, -380]) place(x, -1667, SOUTH, () => mast(w, { h: 10, pool: 16 }), .06)

  // ---- pavements ----
  const slabs = P.paving(0xb9b8b4), stone = P.ashlar(0xcfcdc8)
  const pave = (loop, hole) => {
    w.at(ground, 0, 0, 0, 0, () => {
      w.both(() => polygon(w, slabs, loop, hole ? [hole] : [], Y + UP))
      w.noCast(() => { for (let i = 0; i < loop.length; i++) { const a = loop[i], b = loop[(i + 1) % loop.length]; for (const [p, q] of [[a, b], [b, a]]) w.quad(stone, [p[0], Y - .3, p[1]], [q[0], Y - .3, q[1]], [q[0], Y + UP + .004, q[1]], [p[0], Y + UP + .004, p[1]], { shade: .85 }) } })
      if (hole) w.both(() => polygon(w, SNOW, hole, [], Y + UP))
    })
    plan.ground.polygon(loop, Y + UP)
  }
  const x = { w0: -522, w1: -318, e0: -122, e1: 50 }, A = at => along(avenue, at, -1690), over = 14
  const insideWest = d => [lines(avenue, A(x.w0) - over, A(x.w1) + over, -(avenue.halfWidth + d)), lines(west, 0, west.length, -(west.halfWidth + d))]
  const insideEast = d => [lines(avenue, A(x.e0) - over, A(x.e1) + over, -(avenue.halfWidth + d)), lines(east, east.length, 0, east.halfWidth + d)]
  for (const block of [insideWest, insideEast]) {
    pave(joinLines(block(.3), 3), joinLines(block(W), 1))
    plan.sidewalks.push(joinLines(block(2.5), 2.5).map(([px, pz]) => ({ x: px, z: pz })))
  }
  /** Straight strip of pavement along a road. */
  const ribbon = (road, a, b, side, width = W) => pave([...lines(road, a, b, side * (road.halfWidth + .3)), ...lines(road, b, a, side * (road.halfWidth + .3 + width))])
  ribbon(west, 5.2, west.length - 5.2, 1); ribbon(east, 5.2, east.length - 5.2, -1)
  for (const [a, b] of [[-604, -400.4], [-391.6, -136], [-128, 104]]) ribbon(avenue, A(a), A(b), 1)
  for (const [a, b] of [[-604, x.w0 - 9], [x.w1 + 9, -286.4], [-153.6, x.e0 - 9], [x.e1 + 9, 104]]) ribbon(avenue, A(a), A(b), -1)

  // ---- the square and the government house ----
  const square = area('capital-plaza'), house = CAPITAL.house, main = plan.zone('capital-house', { x: house.x, z: house.z, near: 420, far: 6000 })
  w.at(ground, 0, 0, 0, 0, () => drawArea(w, square, [], { m: P.setts(0xbdb8ae), step: 6, vary: .3 }))
  w.at(main, house.x, Y, house.z + house.hz, SOUTH, () => governmentHouse(plan, w, r))
  plan.sidewalks.push([[-283, -1698.5], [-157, -1698.5], [-157, -1746], [-283, -1746]].map(([px, pz]) => ({ x: px, z: pz })))
  const way = (px, pz) => px < STATE_GARAGE.x + 34 && Math.abs(pz - STATE_GARAGE.z) < 11.5 // Kept open in front of the state garage.
  const on = (px, pz, heading, fn) => { if (!way(px, pz)) w.at(main, px, square.y, pz, heading, fn) }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) on(house.x + s * 40, -1743 + i * 9.6, 0, () => flagpole(plan, w, 9, i % 2 ? [0xc89b3c, 0x1d3a6e] : NATION))
    for (let i = 0; i < 4; i++) { on(house.x + s * 32, -1741 + i * 11.5, 0, () => streetLamp(w, { h: 5.6, pool: 9 })); on(house.x + s * 56, -1744 + i * 12, r() * 6, () => fir(w, r, 7 + r() * 3)) }
    for (let i = 0; i < 3; i++) { on(house.x + s * 47, -1738 + i * 12, s < 0 ? EAST : WEST, () => bench(w)); on(house.x + s * 47, -1732 + i * 12, 0, () => planter(w, r, { s: 1.2, tall: 2.2 })) }
    for (let i = 0; i < 6; i++) on(house.x + s * (13.2 + i * 3.6), -1748.2, 0, () => bollard(w))
    // Sentry boxes beside the steps.
    on(house.x + s * 15.6, -1751.4, SOUTH, () => {
      const navy = P.boards(0x1f3862), white = P.boards(0xf2eee4)
      w.both(() => { w.box(navy, -.75, 0, 0, .75, 2.5, .1); w.box(white, -.75, 0, .1, -.65, 2.5, 1.3); w.box(white, .65, 0, .1, .75, 2.5, 1.3); w.box(navy, -.75, 0, 1.2, .75, 2.5, 1.3); w.lathe(navy, 0, .65, [[1.15, 2.5], [.6, 2.95], [.03, 3.3]], 4) })
      w.solid(-.8, .9, .8, 1.4, 0, 2.6, 'prop'); w.glow(0, 2.35, .5, .8, WARM)
    })
  }
  w.at(ground, 0, 0, 0, 0, () => drawArea(w, area('capital-garage'), [square]))
  garageHall(w, main, STATE_GARAGE, area('capital-garage').y, { wall: STONE, side: STONE, trim: TRIM, band: P.plaster(0x1d3a6e), post: .2 })
  for (const s of [-1, 1]) w.at(main, STATE_GARAGE.x + 6.2, square.y, STATE_GARAGE.z + s * 10.6, 0, () => flagpole(plan, w, 8))
  // The founder's column in the middle of the square, with the motorcade's way left open around it.
  on(CAPITAL.square.x, -1712, 0, () => {
    w.both(() => { w.cyl(GRANITE, 0, 0, .4, 0, 4, 4, 24); w.cyl(GRANITE, 0, .4, .8, 0, 3, 3, 24); w.block(GRANITE, 0, .8, 0, 2.4, 2.4, 2.4); w.lathe(TRIM, 0, 0, [[.95, 3.2], [.75, 3.6], [.62, 13], [1, 13.5]], 14); w.block(TRIM, 0, 13.5, 0, 2, .3, 2) })
    w.noCast(() => { w.lathe(GOLD, 0, 0, [[.7, 13.8], [.3, 14.4], [.2, 15.2], [.75, 15.9], [.3, 16.3], [.02, 17.6]], 10); for (const s of [-1, 1]) for (const q of [-1, 1]) w.in(s * 3.3, .42, q * 3.3, 0, () => w.glow(0, .2, 0, 1.6, WARM)); lightPool(w, 0, 0, 8, WARM, .42) })
    w.solid(-1.3, -1.3, 1.3, 1.3, 0, 13); w.post(0, 0, 4, .5, 'prop')
  })

  // ---- houses ----
  const taken = [], overlaps = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]
  for (const id of ['capital-apron', 'capital-apron-lane', 'capital-helipad', 'capital-helipad-lane', 'capital-plaza', 'capital-garage', 'capital-halls', 'capital-heliport']) { const a = area(id); taken.push([a.x - a.hx - 1.5, a.z - a.hz - .5, a.x + a.hx + 1.5, a.z + a.hz + .5]) }
  taken.push([house.x - 46, house.z - 20, house.x + 46, -1690])
  const styles = ['stone', 'stone', 'town', 'stone', 'modern', 'stone', 'town']
  let count = 0
  function row(px, pz, heading, length, { min = 3, max = 5, shop = .7, gap = 1.6, depth = 12 } = {}) {
    const dx = Math.round(Math.cos(heading)), dz = Math.round(Math.sin(heading)), fx = Math.round(Math.sin(heading)), fz = Math.round(-Math.cos(heading))
    for (let at = 0; at < length - 10;) {
      const width = Math.min(length - at, 12 + r() * 6), c = at + width / 2, cx = px + dx * c, cz = pz + dz * c, d = depth - r() * 1.5
      const mx = cx - fx * d / 2, mz = cz - fz * d / 2, hx = Math.abs(dx) * width / 2 + Math.abs(fx) * d / 2, hz = Math.abs(dz) * width / 2 + Math.abs(fz) * d / 2, box = [mx - hx, mz - hz, mx + hx, mz + hz]
      at += width + (count % 4 === 3 ? 4.6 : gap)
      const style = styles[count++ % styles.length]
      if (taken.some(o => overlaps(o, box))) continue
      taken.push(box)
      place(cx, cz, heading, () => townBuilding(w, r, { width, depth: d, floors: min + Math.floor(r() * (max - min + 1)), style, shop: r() < shop, compact: true, open: [false, false] }))
    }
  }
  const b = 4.4 + W + 1.4, bv = 4.6 + W + 1.4, grand = { min: 4, max: 6, shop: .9 }
  row(x.w1 - b - 1, -1690 - bv, SOUTH, x.w1 - x.w0 - 2 * b - 2, grand); row(x.e1 - b - 1, -1690 - bv, SOUTH, x.e1 - x.e0 - 2 * b - 2, grand)
  row(x.w0 + b + 22, -1792 + b, NORTH, 142); row(x.e0 + b + 22, -1792 + b, NORTH, 110)
  row(x.w1 - b, -1764, EAST, 48); row(x.w0 + b, -1714, WEST, 48); row(x.e0 + b, -1714, WEST, 48); row(x.e1 - b, -1764, EAST, 48)
  row(-340, -1792 - b, SOUTH, 160); row(28, -1792 - b, SOUTH, 128)
  row(x.w0 - b, -1770, EAST, 66, { min: 3, max: 4 }); row(x.w1 + b, -1708, WEST, 62, { min: 3, max: 4 }); row(x.e0 - b, -1770, EAST, 62, { min: 3, max: 4 }); row(x.e1 + b, -1708, WEST, 62, { min: 3, max: 4 })
  row(-582, -1690 + bv, NORTH, 87, { ...grand, depth: 11 }); row(-388, -1690 + bv, NORTH, 98, { ...grand, max: 5 }); row(-124, -1690 + bv, NORTH, 206, { ...grand, max: 5 })
  row(x.w0 - 12, -1690 - bv, SOUTH, 70, grand); row(86, -1690 - bv, SOUTH, 26, grand)
  // Ministries: taller blocks in the courtyards, so the city has a skyline.
  for (const [px, pz, heading, width, floors] of [[-452, -1735, SOUTH, 24, 9], [-388, -1737, SOUTH, 20, 12], [-62, -1735, SOUTH, 20, 11], [-10, -1738, SOUTH, 24, 8]]) place(px, pz, heading, () => townBuilding(w, r, { width, depth: 17, floors, style: 'modern', shop: false, compact: true }))
  // Terminal of the small airfield.
  place(-446, -1682.4, NORTH, () => {
    const wall = P.concrete(0xcfd2d2), a = 21, d = 10
    w.wall(a, 0, -a, 0, len => { storey(w, len, 0, 4.4, wall, spread(len, 9, 3.4).map(q => ({ x: q, w: 3.4, y: .5, h: 3, fill: windowFill({ pic: 'slide', wall, seed: .2, glow: 2 }) })), { ground: true, far: { m: P.farModern(0xcfd2d2), bays: 9 } }) })
    w.wall(-a, d, a, d, len => storey(w, len, 0, 4.4, wall, spread(len, 9, 3.4).map(q => ({ x: q, w: 3.4, y: .1, h: 3.4, fill: windowFill({ pic: 'slide', wall, seed: .2, glow: 2 }) })), { far: { m: P.farModern(0xcfd2d2), bays: 9 } }))
    w.both(() => { w.wall(-a, 0, -a, d, len => w.pane(wall, 0, -.3, len, 4.4)); w.wall(a, d, a, 0, len => w.pane(wall, 0, -.3, len, 4.4)); w.box(P.metal(0x3c464b), -a - 1.4, 4.4, -1.8, a + 1.4, 4.9, d + 1.8, '') })
    w.wall(12, -1.82, -12, -1.82, len => w.in(len / 2, 0, 0, 0, () => townLettering(w, 'WHITECROWN', 5.9, 0, .17))); w.noCast(() => w.box(DARK, -8.6, 4.9, -1.75, 8.6, 6.05, -1.6, 'b'))
    w.solid(-a, 0, a, d, -.5, 4.9, 'building', true)
  })

  // ---- street furniture ----
  const p = {}, free = (px, pz, d) => map.roads.every(q => { const n = map.nearestRoad(px, pz, 30, k => k === q); return !n || n.dist >= n.road.halfWidth + d }) && !taken.some(o => overlaps(o, [px - .6, pz - .6, px + .6, pz + .6]))
  for (const [road, a, z1] of [[avenue, A(-600), A(100)], [west, 8, west.length - 8], [east, 8, east.length - 8]]) for (const s of [-1, 1]) for (let q = a, i = 0; q < z1; q += 11, i++) {
    map.roadPose(road, q, s * (road.halfWidth + 1.1), p)
    if (!free(p.x, p.z, .9) || i % 6 === 1 && [-1.8, 1.8].some(k => { const e = map.roadPose(road, q + k, s * (road.halfWidth + 1.1), {}); return !free(e.x, e.z, .6) })) continue
    const heading = p.heading - s * EAST
    if (i % 2 === 0) place(p.x, p.z, heading, () => streetLamp(w, { arm: .45, pool: 9 }))
    else if (i % 6 === 1) place(p.x, p.z, heading + SOUTH, () => { bench(w); w.in(1.5, 0, 0, 0, () => bin(w)) })
    else if (i % 6 === 3) place(p.x, p.z, 0, () => fir(w, r, 4.6 + r()))
    else place(p.x, p.z, 0, () => drift(w, r, 0, 0, .5 + r() * .5))
  }
  for (const [x0, x1] of [[x.w0, x.w1], [x.e0, x.e1]]) for (let i = 0; i < 16; i++) {
    const px = x0 + 30 + r() * (x1 - x0 - 60), pz = -1766 + r() * 48
    if (free(px, pz, 6)) place(px, pz, r() * 6, () => i % 4 ? fir(w, r, 6 + r() * 4) : parkedCar(w, i))
  }
  // Terrace over the runway, opposite the square: the view down the valley.
  for (let i = 0; i < 9; i++) place(-280 + i * 15, -1676.4, NORTH, () => { if (i % 2) fir(w, r, 5 + r() * 2); else { bench(w); w.in(2, 0, 0, 0, () => bollardLight(w)) } }, 0)
  w.at(ground, 0, 0, 0, 0, () => w.noCast(() => { for (const s of [-1, 1]) line(w, square.x + s * 26, -1749, square.x + s * 26, -1697, .25, square.y + .013, paint(0xf0ede2)) }))
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) plan.parking.push({ x: square.x + s * 22, z: -1743 + i * 7, heading: 0 })
  siloField(plan, w, r)
}
