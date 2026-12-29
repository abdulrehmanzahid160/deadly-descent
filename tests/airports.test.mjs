import test from 'node:test'
import assert from 'node:assert/strict'
import { access } from 'node:fs/promises'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createColliders } from '../src/open/core/colliders.js'
import { AIRPORT, HOME_AIRFIELD } from '../src/open/core/mapData.js'
import { planAirports } from '../src/open/airports/plan.js'
import { perimeter } from '../src/open/airports/field.js'

const file = new URL('../src/open/airports/home-airfield.js', import.meta.url), home = await access(file).then(() => import(file), () => null)
const map = createWorldMap(), colliders = createColliders(), started = performance.now(), plan = planAirports({ map, colliders, home: home?.buildHomeAirfield }), took = performance.now() - started
const out = { nx: 0, nz: 0, depth: 0 }, HEAD_ROOM = 7
/** Shapes within r of a point that reach below head room. */
function near(x, z, r, y, room = HEAD_ROOM) {
  const found = []
  colliders.query(x, z, r, s => { if (s.minY < y + room && s.maxY > y + .1 && colliders.circleHit(s, x, z, r, out)) found.push(`${s.tag} at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`) })
  return found
}
function clearRoute(points, r, y, room) {
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1], [bx, bz] = points[i], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 3)
    for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; assert.deepEqual(near(x, z, r, y, room), [], `blocked at ${x.toFixed(0)}, ${z.toFixed(0)}`) }
  }
}
const y = map.pads.airport.y, hy = map.pads.strip.y

test('aircraft slots are free', () => {
  assert.deepEqual(near(AIRPORT.planeSlot.x, AIRPORT.planeSlot.z, 14, y), []); assert.deepEqual(near(AIRPORT.helicopterSlot.x, AIRPORT.helicopterSlot.z, 11, y, 20), [])
  assert.deepEqual(near(HOME_AIRFIELD.planeSlot.x, HOME_AIRFIELD.planeSlot.z, 14, hy), [])
})
test('taxi routes keep 14 m of wing room', () => {
  const p = AIRPORT.planeSlot
  clearRoute([[p.x, p.z], [p.x, 1390], [454, 1398], [560, 1398], [560, 1452], [240, 1452], [240, 1520]], 14, y); clearRoute([[560, 1452], [960, 1452], [960, 1520]], 14, y)
  clearRoute([[560, 1398], [346, 1398]], 14, y); clearRoute([[560, 1398], [738, 1398]], 14, y)
  for (const h of AIRPORT.hangars) clearRoute([[330, h.z], [364, h.z], [386, 1398]], 14, y)
  const s = HOME_AIRFIELD.planeSlot; clearRoute([[s.x, s.z], [s.x, 796], [-790, 802], [-790, 872]], 14, hy)
})
test('runways, gate lane, drop-off and roads are clear', () => {
  const r = AIRPORT.runway, h = HOME_AIRFIELD.runway
  clearRoute([[r.x - 560, r.z], [r.x + 560, r.z]], r.width / 2 + 10, y); clearRoute([[h.x - 345, h.z], [h.x + 345, h.z]], h.width / 2 + 5, hy)
  clearRoute([[500, 1250], [500, 1345]], 16, y, 5.5); clearRoute([[530, 1291.6], [696, 1291.6]], 2.6, y); clearRoute([[474, 1322], [408, 1322], [408, 1305], [466, 1305]], 2.6, y); clearRoute([[-828, 690], [-828, 760]], 4.5, hy)
  for (const id of ['airport-road', 'highway', 'driveway']) { const road = map.roadById[id]; for (let i = 0; i <= road.segments; i++) assert.deepEqual(near(road.xs[i], road.zs[i], road.halfWidth + .5, road.ys[i], 5.5), [], id) }
  for (const area of map.areas) if (!['apron', 'home-apron', 'airport-gate'].includes(area.id) && area.z > 750) for (let a = -1; a <= 1; a += .05) for (let b = -1; b <= 1; b += .25) assert.deepEqual(near(area.x + a * area.hx, area.z + b * area.hz, .3, area.y), [], area.id)
})
test('nothing tall under the approaches', () => {
  for (const s of plan.owned) {
    // Long fences are measured piece by piece in the next check.
    if (s.tag === 'rail') continue
    for (const x of [40, 1160]) if (colliders.circleHit(s, x, 1520, 250, out)) assert.ok(s.maxY < y + 1.05, `${s.tag} at ${s.x}, ${s.z}`)
    for (const x of [-1075, -385]) if (colliders.circleHit(s, x, 872, 60, out)) assert.ok(s.maxY < hy + 1.05, `${s.tag} at ${s.x}, ${s.z}`)
  }
  for (const [x0, z0, x1, z1] of perimeter().tall) for (let t = 0; t <= 1; t += .02) for (const x of [40, 1160]) assert.ok(Math.hypot(x0 + (x1 - x0) * t - x, z0 + (z1 - z0) * t - 1520) > 250)
})
test('hangars are open, airliners and walls are solid', () => {
  for (const h of AIRPORT.hangars) clearRoute([[330, h.z], [h.x, h.z]], 6, y)
  const body = { x: 602, y: y + .06, z: 1350, heading: 0, hl: 2.2, hw: 1, height: 1.5 }
  assert.ok(colliders.bodyContact(body), 'no driving through the gear and body of an airliner'); assert.equal(colliders.bodyContact({ ...body, x: 602 + 13.5, z: 1354.5 }), null, 'free under a wing tip')
  assert.ok(near(560, 1301.9, .5, y).length, 'terminal glass'); assert.deepEqual(near(612, 1302, 1, y, 3), [], 'terminal door')
  assert.ok(colliders.roofAt(612, 1312, y + 40) > y + 8, 'terminal roof can be landed on')
})
test('parking bays are free and on level ground', () => {
  assert.ok(plan.parking.length > 40)
  for (const p of plan.parking) { assert.deepEqual(near(p.x, p.z, 1, y), []); assert.ok(Math.abs(map.heightAt(p.x, p.z) - y) < .1) }
})
test('geometry is finite and within budget', () => {
  let total = 0
  for (const zone of plan.zones.values()) if (zone.region === 'international') for (const g of Object.values(zone.sets)) if (g) { total += g.triangles; assert.ok(g.pos.subarray(0, g.v * 3).every(Number.isFinite)) }
  assert.ok(total > 40000 && total < 95000, `${total} triangles`); assert.ok(took < 2500, `${took} ms`)
})
