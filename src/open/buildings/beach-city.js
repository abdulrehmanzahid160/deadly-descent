// Port Amara: a warm white city on the bay. Pavements along the real road edges, rows of houses, a square with a fountain,
// the promenade with its cafes, and the sand in front of it. The pier and the marina are in beach-shore.js.
import { seeded } from '../core/noise.js'
import { AMARA, BEACH_GARAGES } from '../core/mapData.js'
import { P, GRANITE, WARM, lit, paint, storey, shopFill } from './kit.js'
import { bench, bin, bollard, bollardLight, cafeSet, hedge, mast, planter, streetLamp, umbrella } from './props.js'
import { drawArea, helipad, line } from './slabs.js'
import { lounger, pergola } from './luxury.js'
import { joinLines, polygon } from './town.js'
import { fountain, parkedCar } from './town-landmarks.js'
import { garageHall, townLettering } from './town-garages.js'
import { beachHouse, hotel, palm, WHITE } from './beach-house.js'
import { buildShore } from './beach-shore.js'

const W = 3.6, UP = .19, EAST = Math.PI / 2, SOUTH = Math.PI, WEST = -Math.PI / 2, NORTH = 0
const PARASOL = [0xf4efe2, 0xe0694a, 0x2f8f9a, 0xf2c14e]

/** Straight-walled bar under a roof of palm leaves. Its counter faces -z. */
function beachBar(w, r, name) {
  const wood = P.boards(0xb98a5c), thatch = P.leaf(0xb59a5e, { scale: 1.1 }), post = P.beam(0x8a6440)
  w.both(() => { w.box(wood, -3, 0, -1.6, 3, 1.05, -1.2); w.box(wood, -3, 0, 1.4, 3, 2.5, 1.6); w.box(wood, -3, 0, -1.6, -2.8, 1.05, 1.6); w.box(wood, 2.8, 0, -1.6, 3, 1.05, 1.6) })
  w.box(P.beam(0x6e4c30), -3.2, 1.05, -1.8, 3.2, 1.13, -1.1, '')
  for (const x of [-3, 2.84]) for (const z of [-1.6, 1.44]) w.box(post, x, 1, z, x + .16, 2.6, z + .16, 'bt')
  w.both(() => w.lathe(thatch, 0, 0, [[4.6, 2.35], [4.5, 2.6], [2.2, 3.7], [.05, 4.6]], 10)); w.noCast(() => w.cap(P.leaf(0x7d683c), w.ring(0, 2.36, 0, 4.55, 4.55, 10), true))
  w.noCast(() => {
    w.box(lit(0xffd9a0, 4), -2.6, 2.3, -.1, 2.6, 2.34, .1, ''); w.glow(0, 2.2, 0, 3.4, WARM)
    for (let i = 0; i < 14; i++) w.cyl(P.flat([0x2f8f9a, 0xe0694a, 0xf2c14e, 0x5b8f76, 0xd9d2c4][i % 5], { glow: .3 }), -2.4 + i * .36, 1.4 + (i % 2) * .5, 1.7 + (i % 2) * .5, 1.3, .05, .03, 6)
    w.box(wood, -2.7, 1.36, 1.2, 2.7, 1.4, 1.4, ''); w.box(wood, -2.7, 1.86, 1.2, 2.7, 1.9, 1.4, '')
    for (let i = 0; i < 5; i++) { const x = -2.4 + i * 1.2; w.cyl(P.metal(0xb9bfc3), x, 0, .7, -2.3, .03, .03, 5, false); w.cyl(P.fabric(PARASOL[i % 4]), x, .7, .78, -2.3, .2, .2, 9) }
    w.box(P.boards(0x2f5f6b), -2, 2.62, -4.35, 2, 3.2, -4.28, ''); w.wall(2, -4.36, -2, -4.36, len => w.in(len / 2, 0, 0, 0, () => townLettering(w, name, 3.12, .02, .08)))
  })
  w.solid(-3.2, -1.8, 3.2, 1.6, 0, 2.6); w.solid(-3.4, -3.4, 3.4, 3.4, 2.5, 4.2, 'roof')
}
/** Watch tower of the lifeguards, looking toward -z. */
function lifeguard(w) {
  const wood = P.boards(0xf6f2e6), red = P.boards(0xd9503a), leg = P.beam(0xe9e2d0)
  for (const x of [-1.3, 1.2]) for (const z of [-1.2, 1.1]) w.both(() => w.box(leg, x, -.5, z, x + .12, 2, z + .12, 'b'))
  w.both(() => { w.box(P.deck(0xc9a77c), -1.7, 1.95, -2.5, 1.7, 2.08, 1.5, ''); w.box(wood, -1.4, 2.08, -.9, 1.4, 3, 1.3, 'b'); w.box(red, -1.4, 3, .9, 1.4, 4.2, 1.3, 'b'); for (const s of [-1, 1]) w.box(red, s < 0 ? -1.4 : 1.3, 3, -.9, s < 0 ? -1.3 : 1.4, 4.2, 1, 'b'); w.box(wood, -1.9, 4.2, -1.7, 1.9, 4.36, 1.7, '') })
  w.noCast(() => { for (const [a, b] of [[[-1.65, 2.95, -2.45], [1.65, 2.95, -2.45]], [[-1.65, 2.95, -2.45], [-1.65, 2.95, -.9]], [[1.65, 2.95, -2.45], [1.65, 2.95, -.9]]]) w.bar(leg, a, b, .04, 5); w.quad(P.deck(0xc9a77c), [-.6, -.3, 5.6], [.6, -.3, 5.6], [.6, 2.02, 1.5], [-.6, 2.02, 1.5]); w.cyl(P.metal(0xd9dcdc), 1.6, 4.3, 6.6, 1.4, .03, .02, 5); w.quad(P.fabric(0xe4483a), [1.6, 6, 1.4], [2.7, 6, 1.5], [2.7, 6.5, 1.5], [1.6, 6.5, 1.4]); w.quad(P.fabric(0xe4483a), [2.7, 6, 1.5], [1.6, 6, 1.4], [1.6, 6.5, 1.4], [2.7, 6.5, 1.5]) })
  w.solid(-1.5, -1.3, 1.5, 1.4, -.5, 4.3, 'prop')
}

export function buildBeachCity(plan, w) {
  const { map } = plan, r = seeded(3391), Y = map.pads.amara.y, area = id => map.areas.find(a => a.id === id), roads = map.roadById
  const ring = roads['amara-ring'], coastRoad = roads['amara-road'], west = roads['amara-west'], mid = roads['amara-mid'], centre = roads['amara-centre'], G = 150
  const zoneAt = (x, z) => { const i = Math.floor((x + 1480) / G), j = z < 1440 ? 0 : 1; return plan.zone(`amara-${i}-${j}`, { x: -1480 + (i + .5) * G, z: j ? 1490 : 1385, near: 95, far: 4200 }) }
  const place = (x, z, heading, fn, y = UP) => w.at(zoneAt(x, z), x, Y + y, z, heading, fn)
  const ground = plan.zone('amara-ground', { x: -1110, z: 1440, near: 620, far: 4200, shadow: false })
  const at = (road, x, z) => map.nearestRoad(x, z, 60, q => q === road).s
  const lines = (road, a, b, lateral) => { const n = Math.max(2, Math.round(Math.abs(b - a) / 5)), out = [], p = {}; for (let i = 0; i <= n; i++) { map.roadPose(road, a + (b - a) * i / n, lateral, p); out.push([p.x, p.z]) } return out }
  /** Part of a road between two points on it, the short way round. */
  const span = (road, a, b) => { const s0 = at(road, ...a); let s1 = at(road, ...b); if (road.closed && Math.abs(s1 - s0) > road.length / 2) s1 += s1 < s0 ? road.length : -road.length; return [s0, s1] }

  // ---- pavements ----
  const slabs = P.paving(0xe4d9c3), stone = P.ashlar(0xe2dccd), court = P.paving(0xd8b896), lawn = P.grass(0x86a45a)
  const kerb = loop => w.noCast(() => { for (let i = 0; i < loop.length; i++) { const a = loop[i], b = loop[(i + 1) % loop.length]; for (const [p, q] of [[a, b], [b, a]]) w.quad(stone, [p[0], Y - .3, p[1]], [q[0], Y - .3, q[1]], [q[0], Y + UP + .004, q[1]], [p[0], Y + UP + .004, p[1]], { shade: .88 }) } })
  const pave = (loop, m = slabs) => { w.at(ground, 0, 0, 0, 0, () => { w.both(() => polygon(w, m, loop, [], Y + UP)); kerb(loop) }); plan.ground.polygon(loop, Y + UP) }
  const X = { a: -1420, b: -1270, c: -1120, d: -970, e: -820 }, Z = { n: 1350, m: 1440, s: 1530 }
  const blocks = [
    { mid: [-1345, 1395], green: true, sides: [[ring, [X.a, Z.m], [X.b, Z.n]], [west, [X.b, Z.n], [X.b, Z.m]], [mid, [X.b, Z.m], [X.a, Z.m]]] },
    { mid: [-1195, 1395], sides: [[ring, [X.b, Z.n], [X.c, Z.n]], [centre, [X.c, Z.n], [X.c, Z.m]], [mid, [X.c, Z.m], [X.b, Z.m]], [west, [X.b, Z.m], [X.b, Z.n]]] },
    { mid: [-1045, 1395], sides: [[ring, [X.c, Z.n], [X.d, Z.n]], [coastRoad, [X.d, Z.n], [X.d, Z.m]], [mid, [X.d, Z.m], [X.c, Z.m]], [centre, [X.c, Z.m], [X.c, Z.n]]] },
    { mid: [-895, 1395], green: true, sides: [[ring, [X.d, Z.n], [X.e, Z.m]], [mid, [X.e, Z.m], [X.d, Z.m]], [coastRoad, [X.d, Z.m], [X.d, Z.n]]] },
    { mid: [-1345, 1485], green: true, sides: [[mid, [X.a, Z.m], [X.b, Z.m]], [west, [X.b, Z.m], [X.b, Z.s]], [ring, [X.b, Z.s], [X.a, Z.m]]] },
    { mid: [-1120, 1485], sides: [[mid, [X.b, Z.m], [X.d, Z.m]], [coastRoad, [X.d, Z.m], [X.d, Z.s]], [ring, [X.d, Z.s], [X.b, Z.s]], [west, [X.b, Z.s], [X.b, Z.m]]] },
    { mid: [-895, 1485], sides: [[mid, [X.d, Z.m], [X.e, Z.m]], [ring, [X.e, Z.m], [X.d, Z.s]], [coastRoad, [X.d, Z.s], [X.d, Z.m]]] },
  ]
  for (const { mid: [cx, cz], sides, green } of blocks) {
    const edge = d => sides.map(([road, a, b]) => {
      const [s0, s1] = span(road, a, b), k = Math.sign(s1 - s0) * 14, p = map.roadPose(road, (s0 + s1) / 2), inward = Math.sign((cx - p.x) * Math.cos(p.heading) + (cz - p.z) * Math.sin(p.heading))
      return lines(road, s0 - k, s1 + k, inward * (road.halfWidth + d))
    })
    const outer = joinLines(edge(.3), 3), inner = joinLines(edge(W), 1.5)
    w.at(ground, 0, 0, 0, 0, () => { w.both(() => { polygon(w, slabs, outer, [inner], Y + UP); polygon(w, green ? lawn : court, inner, [], Y + UP) }); kerb(outer) })
    plan.ground.polygon(outer, Y + UP, [inner]); plan.ground.polygon(inner, Y + UP, [], green ? 'grass' : 'paving')
    plan.sidewalks.push(joinLines(edge(2.3), 2.5).map(([x, z]) => ({ x, z })))
  }
  const ribbon = (road, a, b) => { const [s0, s1] = span(road, a, b), p = map.roadPose(road, (s0 + s1) / 2), out = -Math.sign((-1120 - p.x) * Math.cos(p.heading) + (1440 - p.z) * Math.sin(p.heading)); pave([...lines(road, s0, s1, out * (road.halfWidth + .3)), ...lines(road, s1, s0, out * (road.halfWidth + .3 + W))]) }
  ribbon(ring, [X.a, 1468], [X.a, 1419.6]); ribbon(ring, [X.a, 1364.4], [X.d - 9, Z.n]); ribbon(ring, [X.d + 9, Z.n], [X.e, 1492])
  // The promenade: pale stone with dark waves, a low wall with gaps, and steps of sand.
  const pr = AMARA.promenade, [p0, p1] = [at(ring, X.e, 1509), at(ring, X.a, 1509)], front = lines(ring, p0, p1, Math.sign(p1 - p0) * -(ring.halfWidth + .3))
  pave([...front, [pr.x0, 1509], [pr.x0, pr.z1], [pr.x1, pr.z1], [pr.x1, 1509]], P.paving(0xeee4cf))
  plan.sidewalks.push([[-1396, 1538], [-846, 1538], [-846, 1547.4], [-1396, 1547.4]].map(([x, z]) => ({ x, z })))
  w.at(ground, 0, Y + UP + .013, 0, 0, () => w.noCast(() => {
    const wave = paint(0x4d7f8a), zAt = (x, k) => 1542.4 + k + Math.sin(x * .42) * .62
    for (const k of [-1.5, 0, 1.5]) for (let x = -1398; x < -842; x += 1.5) w.quad(wave, [x, 0, zAt(x, k) + .24], [x + 1.5, 0, zAt(x + 1.5, k) + .24], [x + 1.5, 0, zAt(x + 1.5, k) - .24], [x, 0, zAt(x, k) - .24], { n: [0, 1, 0] })
  }))

  // ---- houses ----
  const taken = [], overlaps = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3], quarter = h => [Math.round(Math.sin(h)), Math.round(-Math.cos(h))]
  function claim(x, z, heading, width, depth, gap = .4) {
    const [fx, fz] = quarter(heading), cx = x - fx * depth / 2, cz = z - fz * depth / 2, hx = (fz ? width : depth) / 2 + gap, hz = (fz ? depth : width) / 2 + gap, box = [cx - hx, cz - hz, cx + hx, cz + hz]
    if (taken.some(o => overlaps(o, box))) return false
    taken.push(box); return true
  }
  /** A row that starts at x, z and runs along its own right-hand side. */
  function row(x, z, heading, count, length, { min = 2, max = 4, shop = .3 } = {}) {
    const dx = Math.round(Math.cos(heading)), dz = Math.round(Math.sin(heading)), pitch = length / count
    for (let i = 0; i < count; i++) {
      const width = pitch - 2.2 - r() * 2.6, depth = 11 + r() * 2.5, c = (i + .5) * pitch, px = x + dx * c, pz = z + dz * c
      if (claim(px, pz, heading, width, depth)) place(px, pz, heading, () => beachHouse(w, r, { width, depth, floors: min + Math.floor(r() * (max - min + 1)), shop: r() < shop }))
    }
  }
  const f = 4.4 + W + 1.1, N = Z.n + f, M0 = Z.m - f, M1 = Z.m + f, S = Z.s - f, busy = { min: 3, max: 5, shop: .85 }
  const sq = AMARA.square; taken.push([sq.x - sq.hx, sq.z - sq.hz, sq.x + sq.hx, sq.z + sq.hz])
  for (const [x, z, heading, name, floors, accent] of [[-1378, 1500, SOUTH, 'AMARA PALACE', 11, 0x2f8f9a], [-1318, 1470, SOUTH, 'HOTEL AZUL', 10, 0xe0694a], [-1360, 1388, SOUTH, 'GRAND BAY', 9, 0xd9a441]]) { claim(x, z, heading, 36, 15, 4); place(x, z, heading, () => hotel(w, r, { width: 36, depth: 15, floors, name, accent })) }
  row(X.b + f, N, NORTH, 6, 134 - 6, { min: 2, max: 4 }); row(X.c - f, M0, SOUTH, 6, 128, busy)
  row(X.c + f, N, NORTH, 6, 128, { min: 2, max: 4 }); row(X.d - f, M0, SOUTH, 6, 128, busy)
  row(X.d + f, N, NORTH, 5, 112); row(X.e - f - 4, M0, SOUTH, 5, 122, { min: 2, max: 3 })
  row(X.b - f, M0, SOUTH, 3, 70, { min: 3, max: 4, shop: .5 })
  row(X.b + f, M1, NORTH, 5, 106, busy); row(sq.x + sq.hx + 3, M1, NORTH, 5, 106, busy)
  row(sq.x - sq.hx - 3, S, SOUTH, 5, 106, { ...busy, shop: 1 }); row(X.d - f, S, SOUTH, 5, 106, { ...busy, shop: 1 })
  row(X.d + f, M1, NORTH, 5, 122, { min: 2, max: 3 }); row(X.e - f - 14, S, SOUTH, 5, 108, { min: 2, max: 4, shop: .8 })
  // Villas with gardens on the north side of the ring.
  for (const x of [-1250, -1214, -1178, -1142, -1106, -1070, -1034, -930, -894, -858]) if (claim(x, 1334.5, SOUTH, 15, 11)) place(x, 1334.5, SOUTH, () => { beachHouse(w, r, { width: 14, depth: 10.5, floors: 2 }); hedge(w, -17.4, -.6, -9, 0, .9); hedge(w, 9, -.6, 17.4, 0, .9) }, .02)

  // ---- hotel gardens with pools ----
  const pool = (x, z, hx, hz) => {
    taken.push([x - hx - 3, z - hz - 3, x + hx + 3, z + hz + 3])
    place(x, z, 0, () => { w.both(() => { w.box(P.paving(0xf0e6d2), -hx - 2.4, -.2, -hz - 2.4, hx + 2.4, .05, hz + 2.4, 'b'); w.box(WHITE, -hx - .3, 0, -hz - .3, hx + .3, .3, hz + .3, 'b'); w.flat(P.water(0x5fd0d6, { glow: .5 }), -hx, -hz, hx, hz, .312) }); w.solid(-hx - .3, -hz - .3, hx + .3, hz + .3, -.2, .9, 'water'); for (const s of [-1, 1]) { w.glow(s * hx * .5, .5, 0, 5, 0x7fe9ee); for (let i = 0; i < Math.floor(hx / 1.9); i++) { const px = -hx + 1.6 + i * 3.6; if (px < hx) w.in(px, .05, s * (hz + 1.5), 0, () => lounger(w, 0, 0, s > 0 ? 0 : SOUTH, PARASOL[i % 4])) } } })
  }
  pool(-1345, 1510, 9, 4.5); pool(-1310, 1402, 7, 4)

  // ---- the square ----
  place(sq.x, sq.z + 4, 0, () => fountain(plan, w)); taken.push([sq.x - 6, sq.z - 2, sq.x + 6, sq.z + 10])
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) { place(sq.x + s * 27, sq.z - 26 + i * 11, 0, () => palm(w, r, 7.5 + r() * 1.6)); if (i < 5) place(sq.x + s * 21.5, sq.z - 20.5 + i * 11, s < 0 ? EAST : WEST, () => { bench(w); w.in(1.5, 0, 0, 0, () => bin(w)) }) }
    for (let i = 0; i < 4; i++) { place(sq.x + s * 14, sq.z - 22 + i * 14, 0, () => streetLamp(w, { h: 4.8, pool: 8 })); place(sq.x + s * 9.5, sq.z - 24 + i * 15, 0, () => planter(w, r, { s: 1.3, ball: false, flowers: PARASOL[(i + 1) % 4] })) }
    for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) if (i !== 2) place(sq.x + s * (8 + j * 5) + (i % 2), sq.z - 16 + i * 9.4 + (i > 1 ? 4 : 0), r() * 6, () => cafeSet(w, r, { parasol: PARASOL[(i + j) % 4] }))
  }
  place(sq.x, sq.z - 31, SOUTH, () => { pergola(w, -8, -2.4, 8, 2.4, 2.9, P.beam(0xf1ead9)); w.noCast(() => { for (let i = 0; i < 9; i++) w.blob(P.flowers(0xd8347a), -7 + i * 1.75, 3.35, (i % 2) * 2 - 1, [1, .3, .8], { seg: 7, rows: 4, jitter: .4, random: r }) }); for (const x of [-4, 0, 4]) w.in(x, 0, 0, 0, () => bench(w)) })

  // ---- the garage ----
  const yard = area('beach-garage'), G0 = BEACH_GARAGES[0], main = plan.zone('amara-garage', { x: yard.x, z: yard.z, near: 110, far: 4200 })
  w.at(main, 0, 0, 0, 0, () => { drawArea(w, yard, [], { m: P.concrete(0xc9c4b8), kerb: GRANITE }); helipad(w, G0.helipad.x, G0.helipad.z, G0.helipad.r, yard.y, { square: true }) })
  garageHall(w, main, G0, yard.y, { wall: P.boards(0xc79a69), side: WHITE, trim: P.metal(0x2f5f6b), band: P.plaster(0x2f8f9a), post: .14 })

  // ---- streets: lamps, palms, benches ----
  const p = {}, free = (x, z, d) => map.roads.every(q => { const n = map.nearestRoad(x, z, 30, k => k === q); return !n || n.dist >= n.road.halfWidth + d }) && !map.areas.some(o => Math.abs(o.x - x) < o.hx + .6 && Math.abs(o.z - z) < o.hz + .6) && !taken.some(o => overlaps(o, [x - .5, z - .5, x + .5, z + .5]))
  for (const [road, a, b] of [[ring, 0, ring.length], [coastRoad, at(coastRoad, X.d, 1322), coastRoad.length - 8], [west, 8, west.length - 8], [mid, 8, mid.length - 8], [centre, 8, centre.length - 8]]) for (const s of [-1, 1]) for (let q = a, i = 0; q < b; q += 11, i++) {
    map.roadPose(road, q, s * (road.halfWidth + 1), p)
    if (p.z > 1532 || !free(p.x, p.z, .85)) continue
    const heading = p.heading - s * EAST
    if (i % 2 === 0) place(p.x, p.z, heading, () => streetLamp(w, { arm: .45, pool: 8.5 }))
    else if (i % 6 === 5 && [-1.9, 1.9].every(k => { const e = map.roadPose(road, q + k, s * (road.halfWidth + 1), {}); return free(e.x, e.z, .7) })) place(p.x, p.z, heading + SOUTH, () => { bench(w); w.in(1.5, 0, 0, 0, () => bin(w)) })
    else place(p.x, p.z, 0, () => palm(w, r, 6 + r() * 2.2, { fronds: 9 }))
  }
  for (let i = 0; i < 34; i++) { const x = X.a + 14 + r() * 135, z = (i % 2 ? 1358 : 1450) + r() * 70; if (free(x, z, 5)) { taken.push([x - 2, z - 2, x + 2, z + 2]); place(x, z, 0, () => palm(w, r, 6.5 + r() * 2.5)) } }
  for (const [cx, cz] of [[-1195, 1395], [-1045, 1395], [-895, 1395], [-1207, 1485], [-1033, 1485], [-895, 1485]]) for (let i = 0; i < 7; i++) { const x = cx - 48 + i * 16, z = cz - 4 + r() * 8; if (free(x, z, 4) && !taken.some(o => overlaps(o, [x - 2.4, z - 2.6, x + 2.4, z + 2.6]))) place(x, z, 0, () => i % 2 ? palm(w, r, 6 + r() * 2) : parkedCar(w, i)) }

  // ---- promenade ----
  const gap = x => Math.abs(x - AMARA.pier.x) < 9
  for (let x = pr.x0 + 6, i = 0; x < pr.x1 - 4; x += 11.5, i++) {
    if (gap(x)) continue
    place(x, 1549.9, 0, () => palm(w, r, 7 + r() * 2))
    if (i % 2) place(x + 5.7, 1549.9, SOUTH, () => { if (!gap(x + 5.7)) streetLamp(w, { h: 4.8, pool: 9 }) }); else if (!gap(x + 5.7)) place(x + 5.7, 1549.4, SOUTH, () => bench(w))
    if (x > -1396 && x < -846) place(x + 2, 1536, 0, () => i % 3 ? palm(w, r, 6.4 + r() * 1.6, { fronds: 9 }) : planter(w, r, { s: 1.2, ball: false, flowers: PARASOL[i % 4] }))
  }
  // Low white wall towards the sand, open every 24 m.
  for (let x = pr.x0; x < pr.x1 - 1; x += 24) { const a = x + 1.6, b = Math.min(pr.x1, x + 22.4); for (const [c, d] of gap(a) || gap(b) || (a < AMARA.pier.x && b > AMARA.pier.x) ? [[a, Math.min(b, AMARA.pier.x - 6)], [Math.max(a, AMARA.pier.x + 6), b]] : [[a, b]]) if (d - c > 1) place((c + d) / 2, pr.z1 - .25, 0, () => { const l = (d - c) / 2; w.both(() => w.box(WHITE, -l, -1.4, -.16, l, .5, .16, 'b')); w.noCast(() => w.box(P.plaster(0xeadfca), -l - .05, .5, -.22, l + .05, .58, .22, '')); w.solid(-l, -.2, l, .2, -1.4, .58, 'prop') }) }
  for (const [x, name] of [[-1330, 'COCO BAR'], [-1190, 'SOLE'], [-1010, 'MAR E SOL'], [-900, 'LA OLA']]) {
    place(x, 1543.6, NORTH, () => beachBar(w, r, name))
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) place(x + s * (7 + i * 3.6), 1543.4 + (i % 2) * 2.4 - 1, r() * 6, () => cafeSet(w, r, { parasol: PARASOL[(i + (s > 0 ? 1 : 0)) % 4] }))
  }

  // ---- the sand ----
  const sand = (x, z, heading, fn, sink = 0) => { const i = Math.floor((x + 1480) / G); w.at(plan.zone(`amara-sand-${i}`, { x: -1480 + (i + .5) * G, z: 1578, near: 85, far: 1500 }), x, map.terrainAt(x, z) - sink, z, heading, fn) }
  const clear = x => Math.abs(x - AMARA.pier.x) < 13 || x > AMARA.marina.x0 - 22 || [-1300, -960].some(q => Math.abs(q - x) < 9) || Math.abs(x + 1225) < 13
  for (let x = -1430, i = 0; x < -800; x += 9.2, i++) for (const z of [1572, 1583]) {
    if (clear(x) || (i * 7 + z) % 5 === 0) continue
    const colour = PARASOL[Math.floor(i / 6) % 4]
    sand(x, z + (i % 2), 0, () => { umbrella(w, colour, 1.5, 2.5); w.farOnly(() => w.lathe(P.fabric(colour), 0, 0, [[1.5, 1.95], [.05, 2.5]], 6)); w.post(0, 0, .06, 2, 'prop'); for (const s of [-1, 1]) lounger(w, s * 1.15, .3, NORTH, i % 3 ? colour : 0xf4efe2) }, .06)
  }
  for (const x of [-1300, -960]) sand(x, 1590, SOUTH, () => lifeguard(w))
  // Beach volleyball.
  sand(-1225, 1577, 0, () => {
    const net = P.fabric(0xf4f1e6, { set: 'wire', scale: .5 }), pole = P.metal(0x2f8f9a)
    for (const s of [-1, 1]) { w.cyl(pole, 0, -.5, 2.5, s * 4.6, .06, .06, 7); w.post(0, s * 4.6, .1, 2.5) }
    w.noCast(() => { w.box(P.fabric(0xf2c14e), -.02, 2.32, -4.6, .02, 2.42, 4.6, ''); w.box(P.fabric(0xf2c14e), -.02, 1.45, -4.6, .02, 1.5, 4.6, ''); w.wall(0, -4.6, 0, 4.6, len => w.pane(net, 0, 1.5, len, 2.32)); w.wall(0, 4.6, 0, -4.6, len => w.pane(net, 0, 1.5, len, 2.32)); w.blob(P.flat(0xf6f2e6), 2.4, .3, 1.6, [.12, .12, .12], { seg: 8, rows: 6 }) })
  })
  // Surfboards in a rack by the wall.
  for (const x of [-1262, -1068, -868]) sand(x, 1555.6, 0, () => w.noCast(() => { for (let i = 0; i < 6; i++) { const m = P.flat([0xf6f2e6, 0xe0694a, 0x2f8f9a, 0xf2c14e, 0xd9567a, 0x9fd0d6][i], { rough: .4 }); w.in(i * .75 - 1.9, .1, 0, 0, () => w.loft(m, [[0, .02], [.3, .17], [1, .27], [1.7, .25], [2.1, .12], [2.3, .01]].map(([y, k]) => [[-k, y, 0], [0, y, .05], [k, y, 0], [0, y, -.05]])), -.12) } w.bar(P.beam(0xb98a5c), [-2.4, 1.2, .2], [2.4, 1.2, .2], .05, 5); for (const q of [-2.3, 2.3]) w.bar(P.beam(0xb98a5c), [q, -.3, .2], [q, 1.3, .2], .06, 5) }))
  buildShore(plan, w, r)

  // ---- marina yard ----
  const my = area('marina-yard')
  w.at(ground, 0, 0, 0, 0, () => { drawArea(w, my, [], { m: P.paving(0xd9cdb6), kerb: GRANITE }); for (let i = 0; i < 9; i++) line(w, my.x - 14 + i * 3.4, my.z - 24, my.x - 14 + i * 3.4, my.z - 18.6, .12, my.y + .013); for (let i = 0; i < 8; i++) plan.parking.push({ x: my.x - 12.3 + i * 3.4, z: my.z - 21.3, heading: 0 }) })
  const inYard = (x, z, heading, fn) => w.at(zoneAt(x, z), x, my.y, z, heading, fn)
  inYard(-730, 1534, SOUTH, () => {
    // Yacht club: one low white storey with a terrace on the roof.
    const wall = P.plaster(0xfbf7ef), a = 13, d = 9, h = 4.2
    w.wall(a, 0, -a, 0, len => storey(w, len, 0, h, wall, [{ x: 1, w: 7, y: .05, h: 3, fill: shopFill({ interior: 'bakery', frame: P.flat(0x2f5f6b), awning: 0x2f5f8f, seed: .3 }) }, { x: 9.5, w: 7, y: .05, h: 3, fill: shopFill({ interior: 'books', frame: P.flat(0x2f5f6b), awning: 0x2f5f8f, seed: .6 }) }, { x: 18, w: 7, y: .05, h: 3, fill: shopFill({ interior: 'bakery', frame: P.flat(0x2f5f6b), awning: 0x2f5f8f, seed: .8 }) }], { ground: true, far: { m: P.farModern(0xfbf7ef), bays: 7 } }))
    w.both(() => { w.wall(-a, 0, -a, d, len => w.pane(wall, 0, -.3, len, h)); w.wall(a, d, a, 0, len => w.pane(wall, 0, -.3, len, h)); w.wall(-a, d, a, d, len => w.pane(wall, 0, -.3, len, h)); w.box(WHITE, -a - .8, h, -1.6, a + .8, h + .35, d + .4, '') })
    w.wall(a, -1.62, -a, -1.62, len => w.in(len / 2, 0, 0, 0, () => townLettering(w, 'AMARA MARINA', h + 1.2, .02, .13))); w.noCast(() => w.box(P.flat(0x2f5f6b), -7, h + .3, -1.58, 7, h + 1.4, -1.45, ''))
    w.solid(-a, 0, a, d, -.3, h + .35, 'building', true)
  })
  for (const x of [-770, -752, -716]) inYard(x, 1538, SOUTH, () => mast(w, { h: 7, pool: 11 }))
  for (const x of [-762, -744]) inYard(x, 1539.5, 0, () => palm(w, r, 7))
  for (let i = 0; i < 6; i++) inYard(-774 + i * 3, 1541.4, 0, () => i % 2 ? bollard(w) : bollardLight(w))
}
