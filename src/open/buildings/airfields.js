// Slabs, paint and edge lights of both airfields. The buildings and aircraft on them live in src/open/airports.
import { AIRPORT, HOME_AIRFIELD } from '../core/mapData.js'
import { P, paint } from './kit.js'
import { stateHangar } from '../airports/state-hangar.js'
import { drawArea, runway, taxiLine, edgeLights, helipad, line } from './slabs.js'

export function buildAirfields(plan, w) {
  const { map } = plan, area = id => map.areas.find(a => a.id === id)
  const draw = (zone, ids) => w.at(zone, 0, 0, 0, 0, () => ids.forEach((id, i) => drawArea(w, area(id), ids.slice(0, i).map(area), id.includes('runway') ? { m: P.asphalt(0x55575b), step: 10, vary: .3 } : {})))
  const every = (a, b, step, f) => { for (let x = a; x <= b; x += step) f(x) }

  // ---- Valley International ----
  const y = area('runway').y, r = AIRPORT.runway
  const main = plan.zone('airport-runway', { x: r.x, z: 1500, near: 900, far: 4000, shadow: false })
  draw(main, ['runway', 'taxiway', 'taxi-west', 'taxi-east', 'taxi-stand'])
  const apron = plan.zone('airport-apron', { x: 540, z: 1370, near: 700, far: 4000, shadow: false })
  w.at(apron, 0, 0, 0, 0, () => ['apron', 'airport-gate', 'taxi-mid', 'stand-taxiway'].forEach((id, i, all) => drawArea(w, area(id), [...all.slice(0, i), 'taxiway'].map(area))))
  w.at(main, 0, 0, 0, 0, () => {
    runway(w, { x: r.x, z: r.z, length: r.length, width: r.width, y })
    taxiLine(w, [[240, 1496], [240, 1452], [960, 1452], [960, 1496]], y, 20)
    const blue = []; every(238, 980, 40, x => { if (Math.abs(x - 560) > 14 && x > 256) blue.push([x, 1442.4]); if (x > 256 && x < 945) blue.push([x, 1461.6]) }); for (const x of [240, 960]) for (const s of [-1, 1]) for (const z of [1468, 1486]) blue.push([x + s * 10.6, z])
    edgeLights(w, blue, y)
    // Stop bars where the taxiways meet the runway.
    for (const x of [240, 960]) for (const [dz, dash] of [[0, 0], [1, 0], [2.2, 1], [3.2, 1]]) if (dash) every(x - 9, x + 7.4, 2.6, a => line(w, a, 1490 + dz, a + 1.4, 1490 + dz, .3, y + .013, paint(0xe5b526))); else line(w, x - 9.4, 1490 + dz, x + 9.4, 1490 + dz, .3, y + .013, paint(0xe5b526))
  })
  w.at(apron, 0, 0, 0, 0, () => {
    const yellow = paint(0xe5b526), white = paint(), red = paint(0xb93a30)
    taxiLine(w, [[560, 1452], [560, 1398], [346, 1398]], y, 18); taxiLine(w, [[560, 1420], [560, 1398], [738, 1398]], y, 18)
    for (const h of AIRPORT.hangars) taxiLine(w, [[326, h.z], [364, h.z], [386, 1398]], y, 10)
    // Drive lane for cars from the gate.
    for (const x of [484, 516]) every(1332, 1384, 4, z => line(w, x, z, x, z + 2.4, .2, y + .013, white))
    line(w, 332, 1408.4, 549, 1408.4, .35, y + .013, red); line(w, 571, 1408.4, 748, 1408.4, .35, y + .013, red)
    const p = AIRPORT.planeSlot; taxiLine(w, [[p.x, p.z - 6], [p.x, 1390], [p.x + 14, 1398]], y, 8); line(w, p.x - 4, p.z - 6, p.x + 4, p.z - 6, .28, y + .013, yellow)
    const h = AIRPORT.helicopterSlot; helipad(w, h.x, h.z, 9, y)
    // Car park bays by the gate.
    for (const s of [-1, 1]) every(1294, 1318, 2.8, z => { line(w, 500 + s * 27, z, 500 + s * 22, z, .12, y + .013, white); if (z < 1316) plan.parking.push({ x: 500 + s * 24.5, z: z + 1.4, heading: s * Math.PI / 2 }) })
  })

  // ---- Home airfield ----
  const hy = area('home-runway').y, hr = HOME_AIRFIELD.runway, slot = HOME_AIRFIELD.planeSlot, hangar = HOME_AIRFIELD.hangar
  const strip = plan.zone('home-strip', { x: hr.x, z: 850, near: 800, far: 4000, shadow: false })
  draw(strip, ['home-runway', 'home-apron', 'home-taxiway', 'home-tower-apron', 'home-hall', 'home-hall-taxiway', 'home-stand-taxiway'])
  const { hall } = HOME_AIRFIELD; w.at(plan.zone('home-hall', { x: hall.x, z: hall.z, near: 380, far: 5000 }), hall.x, hy, hall.z, Math.PI, () => stateHangar(w, hall))
  w.at(strip, 0, 0, 0, 0, () => {
    runway(w, { x: hr.x, z: hr.z, length: hr.length, width: hr.width, y: hy, lights: 46, bars: 3 })
    taxiLine(w, [[-790, 868], [-790, 802], [slot.x, 796], [slot.x, slot.z]], hy, 10); taxiLine(w, [[hall.x, 868], [hall.x, hall.z + hall.deep]], hy, 10); taxiLine(w, [[-822, 868], [-822, 788]], hy, 10); taxiLine(w, [[-790, 812], [-790, 796], [-752, hangar.z], [-731, hangar.z]], hy, 9)
    line(w, slot.x - 3.5, slot.z, slot.x + 3.5, slot.z, .28, hy + .013, paint(0xe5b526))
    const blue = []; for (const s of [-1, 1]) for (const z of [820, 832, 844, 855]) blue.push([-790 + s * 8.6, z]); every(-846, -734, 16, x => { if (Math.abs(x + 790) > 12) blue.push([x, 814.6]) }); edgeLights(w, blue, hy)
  })
}
