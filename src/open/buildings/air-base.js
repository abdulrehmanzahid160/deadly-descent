// Slabs, paint, lights and the big hangars of the air base. Everything else there lives in src/open/airports/air-base.js.
import { AIR_BASE } from '../core/mapData.js'
import { P, paint } from './kit.js'
import { stateHangar } from '../airports/state-hangar.js'
import { drawArea, edgeLights, helipad, line, runway, taxiLine } from './slabs.js'

const WEST = -Math.PI / 2, IDS = ['runway', 'taxiway', 'taxi-north', 'taxi-state', 'taxi-south', 'apron', 'halls', 'factory', 'dock', 'walk']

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
  hangars.forEach((hall, i) => w.at(plan.zone(`base-hangar-${i}`, { x: hall.x, z: hall.z, near: 380, far: 5000 }), hall.x, y, hall.z, WEST, () => stateHangar(w, hall)))
}
