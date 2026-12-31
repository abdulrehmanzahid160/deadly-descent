// Slabs, paint, lights and the big hangars of the air base. Everything else there lives in src/open/airports/air-base.js.
import { AIR_BASE } from '../core/mapData.js'
import { seeded } from '../core/noise.js'
import { P, WHITE, doorFill, hip, lit, paint, storey, windowFill } from './kit.js'
import { bench, planter } from './props.js'
import { townLettering } from './town-garages.js'
import { stateHangar } from '../airports/state-hangar.js'
import { drawArea, edgeLights, helipad, line, runway, taxiLine } from './slabs.js'

const WEST = -Math.PI / 2, IDS = ['runway', 'taxiway', 'taxi-north', 'taxi-state', 'taxi-south', 'apron', 'halls', 'factory', 'dock', 'walk']

/** Where the soldiers live: two floors, the door in the middle of the side that faces the apron. */
function barracks(w, number, random) {
  const a = 11, b = 6, H = 3.15, top = H * 2 + .4, wall = P.plaster(0xcfc8ae), trim = P.flat(0x4d5d4b), stone = P.concrete(0x9c9a90), far = n => ({ m: P.farModern(0xcfc8ae), bays: n })
  const windows = (len, n, floor) => Array.from({ length: n }, (_, i) => ({ x: (i + .5) * len / n - .62, w: 1.24, y: .95, h: 1.6, fill: windowFill({ pic: 'win31', wall, sill: stone, seed: ((i * 37 + number * 23 + floor * 51 + n) % 97) / 97 }) }))
  const face = (len, n, front) => {
    const low = windows(len, n, 0); if (front) low[(n - 1) / 2] = { x: len / 2 - .7, w: 1.4, y: .04, h: 2.5, fill: doorFill({ pic: 'doorModern', wall, step: false }) }
    storey(w, len, 0, H, wall, low, { ground: true, far: far(n) }); storey(w, len, H, top, wall, windows(len, n, 1), { far: far(n) })
    w.noCast(() => { w.box(trim, 0, H - .1, -.01, len, H + .08, .05, ''); w.box(stone, 0, 0, -.01, len, .45, .05, 'b') })
  }
  w.wall(a, -b, -a, -b, len => { face(len, 7, true); w.in(len / 2, 0, 0, 0, () => townLettering(w, 'BARRACKS', H + .62, .06, .055)) }); w.wall(-a, b, a, b, len => face(len, 7)); w.wall(-a, -b, -a, b, len => face(len, 3)); w.wall(a, b, a, -b, len => face(len, 3))
  hip(w, { a, b, y: top, rise: 2.5, m: P.seam(0x59685a) }); w.solid(-a, -b, a, b, 0, top + .2, 'building')
  w.both(() => w.box(trim, -1.7, 2.78, -b - 1.5, 1.7, 2.92, -b, '')); w.noCast(() => { for (const s of [-1, 1]) w.cyl(trim, s * 1.55, 0, 2.78, -b - 1.35, .06, .06, 7); w.flat(P.paving(0xd2cec2), -1.4, -b - 4, 1.4, -b, .03) })
  for (const s of [-1, 1]) { w.in(s * 4.6, 0, -b - 1.1, Math.PI, () => bench(w)); w.in(s * 2.5, 0, -b - .8, 0, () => planter(w, random)) }
}

/** The long-range radar under its white dome, on a round house of concrete. */
function radarDome(w) {
  const R = 5.4, foot = 3.4, centre = foot + 3.2, low = Math.asin(-3.2 / R), shell = P.flat(0xf3f3ee, { rough: .5 }), seam = P.flat(0xb9bdbb), house = P.concrete(0xb4b2a8)
  const at = (t, k) => { const r = (R + .02) * Math.cos(t); return [Math.sin(k) * r, centre + (R + .02) * Math.sin(t), Math.cos(k) * r] }
  const curve = (t, k, u, q) => { for (let i = 0; i < 4; i++) w.bar(seam, at(t + (u - t) * i / 4, k + (q - k) * i / 4), at(t + (u - t) * (i + 1) / 4, k + (q - k) * (i + 1) / 4), .035, 4) } // Bent to the shell.
  w.both(() => { w.cyl(house, 0, 0, foot, 0, 4.55, 4.55, 24); w.lathe(shell, 0, 0, Array.from({ length: 15 }, (_, i) => { const t = low + (Math.PI / 2 - low) * i / 14; return [R * Math.cos(t), centre + R * Math.sin(t)] }), 28) })
  w.noCast(() => {
    // The panels: rings that are turned half a step each time, joined to triangles.
    const rows = 6, n = 11; for (let i = 0; i < rows; i++) { const t = low + (1.42 - low) * i / (rows - 1), u = low + (1.42 - low) * (i + 1) / (rows - 1); for (let j = 0; j < n; j++) { const k = (j + (i % 2) / 2) / n * 6.2832, step = 3.1416 / n; curve(t, k, t, k + step * 2); if (i < rows - 1) { curve(t, k, u, k + step); curve(t, k, u, k - step) } } }
    w.cyl(P.flat(0x6d7672), 0, foot - .12, foot + .16, 0, 4.7, 4.7, 24); w.box(P.flat(0x3f4a42), -.6, 0, -4.62, .6, 2.2, -4.3, 'b'); w.box(lit(0xffd9a0, 5), -.14, 2.4, -4.66, .14, 2.56, -4.5, ''); w.box(WHITE, 1.5, .2, -4.75, 2.6, 1.5, -4.1, 'b'); w.cyl(P.flat(0xb3241c), 0, centre + R - .05, centre + R + .35, 0, .12, .08, 7)
  })
  w.glow(0, 2.5, -4.8, 1.2, 0xffd9a0); w.glow(0, centre + R + .4, 0, 2.6, 0xff3a26, { blink: 1 }); w.post(0, 0, 4.7, centre + R, 'building')
}

export function buildAirBase(plan, w) {
  const { map } = plan, area = id => map.areas.find(a => a.id === `base-${id}`), { runway: r, hangars, shelters, helipad: pad, parked } = AIR_BASE
  const every = (a, b, step, f) => { for (let v = a; v <= b; v += step) f(v) }, yellow = paint(0xe5b526), white = paint(), red = paint(0xb93a30), y = area('runway').y, up = y + .013
  const strip = plan.zone('base-strip', { x: r.x, z: r.z, near: 800, far: 4000, shadow: false }), apron = plan.zone('base-apron', { x: -1545, z: 24, near: 700, far: 4000, shadow: false })
  for (const [zone, ids] of [[strip, IDS.slice(0, 5)], [apron, IDS.slice(5)]]) w.at(zone, 0, 0, 0, 0, () => ids.forEach(id => drawArea(w, area(id), [], id === 'runway' ? { m: P.asphalt(0x55575b), step: 10, vary: .3 } : id === 'apron' ? { step: 11, vary: .3 } : {})))
  // The runway is painted in a frame of its own whose x axis runs along it, from south to north.
  w.at(strip, r.x, y, r.z, r.heading - Math.PI / 2, () => runway(w, { x: 0, z: 0, length: r.length, width: r.width, y: 0, numbers: ['36', '18'], lights: 46, bars: 3 }))
  w.at(strip, 0, 0, 0, 0, () => {
    const edge = r.x + r.width / 2, taxi = area('taxiway'), gates = ['taxi-north', 'taxi-state', 'taxi-south'].map(area)
    taxiLine(w, [[edge - 2, gates[0].z], [taxi.x, gates[0].z], [taxi.x, gates[2].z], [edge - 2, gates[2].z]], y, 11); line(w, edge - 2, gates[1].z, taxi.x, gates[1].z, .28, up, yellow)
    const blue = []; every(-300, 360, 30, z => { if (gates.every(g => Math.abs(g.z - z) > g.hz + 3)) blue.push([taxi.x - taxi.hx - .5, z]) })
    for (const g of gates) for (const s of [-1, 1]) for (const x of [-1635, -1626, -1618]) blue.push([x, g.z + s * (g.hz + .5)]); edgeLights(w, blue, y)
    // Stop bars where the taxiways meet the runway.
    for (const { z, hz } of gates) for (const [dx, dash] of [[0, 0], [1, 0], [2.2, 1], [3.2, 1]]) { const x = edge + 8 - dx; if (dash) every(z - hz + 1, z + hz - 2.4, 2.6, a => line(w, x, a, x, a + 1.4, .3, up, yellow)); else line(w, x, z - hz + .6, x, z + hz - .6, .3, up, yellow) }
  })
  w.at(apron, 0, 0, 0, 0, () => {
    const taxi = area('taxiway'), lead = (z, x) => line(w, taxi.x + 7, z, x, z, .28, up, yellow)
    for (const { x, z, deep, bays } of hangars) for (const b of bays) lead(z - b, x - deep - .4)
    for (const { x, z, deep } of shelters) lead(z, x - deep)
    for (const { x, z } of parked) if (x < -1520) { lead(z, x + 5); line(w, x + 5, z - 2, x + 5, z + 2, .28, up, yellow); for (const s of [-1, 1]) line(w, x - 9, z + s * 9.5, x + 10, z + s * 9.5, .16, up, red) }
    // The president's stand, as wide as his plane.
    const stand = { x: -1560, z: -90 }; lead(stand.z, stand.x + 14); line(w, stand.x + 14, stand.z - 3, stand.x + 14, stand.z + 3, .28, up, yellow)
    for (const s of [-1, 1]) line(w, stand.x - 24, stand.z + s * 19, stand.x + 22, stand.z + s * 19, .22, up, red)
    helipad(w, pad.x, pad.z, pad.r, y, { square: true })
    // A road for cars along the front of the buildings, from the gate to the hangars.
    every(-248, 296, 4, z => { for (const x of [-1533, -1526]) line(w, x, z, x, z + 2.2, .16, up, white) })
    for (const z of [-234, -210, -186, -108, 60, 140, 164, 194, 236, 264]) every(-1532, -1527.4, 1.1, x => line(w, x, z - 1.6, x, z + 1.6, .5, up, white))
    // The dock: a bay for each of the missile trucks.
    for (const x of [-1510, -1502, -1494, -1486]) line(w, x, 141, x, 158, .16, up, white)
  })
  const random = seeded(31); AIR_BASE.barracks.forEach((p, i) => w.at(plan.zone(`base-barracks-${i}`, { x: p.x, z: p.z, near: 230, far: 4000 }), p.x, y, p.z, WEST, () => barracks(w, i + 1, random)))
  w.at(plan.zone('base-dome', { x: AIR_BASE.dome.x, z: AIR_BASE.dome.z, near: 260, far: 5000 }), AIR_BASE.dome.x, y, AIR_BASE.dome.z, WEST, () => radarDome(w))
  hangars.forEach((hall, i) => w.at(plan.zone(`base-hangar-${i}`, { x: hall.x, z: hall.z, near: 380, far: 5000 }), hall.x, y, hall.z, WEST, () => stateHangar(w, hall)))
}
