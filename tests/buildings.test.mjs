import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createColliders } from '../src/open/core/colliders.js'
import { HOUSE, HOME_AIRFIELD, AIRPORT, AREAS } from '../src/open/core/mapData.js'
import { planBuildings } from '../src/open/buildings/layout.js'
import { extendGround } from '../src/open/buildings/ground.js'

const map = createWorldMap(), colliders = createColliders(), plan = planBuildings({ map, colliders })
const hit = { nx: 0, nz: 0, depth: 0 }
/** The first solid thing between y and y + height that touches a circle, or null. */
function solidAt(x, z, r, y, height = 2.5) {
  let found = null
  colliders.query(x, z, r, shape => { if (shape.minY < y + height && shape.maxY > y + .05 && colliders.circleHit(shape, x, z, r, hit)) { found = shape; return true } })
  return found
}
const say = (what, x, z, s) => `${what} at ${x.toFixed(1)}, ${z.toFixed(1)} is blocked by ${s?.tag} at ${s?.x.toFixed(1)}, ${s?.z.toFixed(1)}`
function clearLine(what, points, r, height = 5) {
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.5)
    for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n, s = solidAt(x, z, r, map.heightAt(x, z), height); assert.equal(s, null, say(what, x, z, s)) }
  }
}

test('no solid thing stands on a road', () => {
  const p = {}
  for (const road of map.roads) for (let s = 0; s < road.length; s += 2) for (let l = -road.halfWidth; l <= road.halfWidth; l += 1) {
    map.roadPose(road, s, l, p); const block = solidAt(p.x, p.z, .35, p.y, 4.4); assert.equal(block, null, say(road.id, p.x, p.z, block))
  }
})
test('spawn, garage bays and the way out are free', () => {
  const y = map.pads.house.y + .06, s = HOUSE.spawn
  assert.equal(solidAt(s.x, s.z, .6, y), null)
  for (const slot of HOUSE.carSlots) {
    const body = { x: slot.x, y, z: slot.z, heading: slot.heading, hl: 2.5, hw: 1.05, height: 2 }
    assert.equal(colliders.bodyContact(body), null, `bay ${slot.x}`)
    clearLine('bay exit', [[slot.x, slot.z], [slot.x, 696]], 1.1, 2.6)
  }
  clearLine('garage to gate', [[-808, 696], [-784, 672], [-784, 661]], 2.4)
  // A full circle around the fountain, at least 7 m wide.
  for (const r of [7.5, 13]) clearLine('fountain lane', Array.from({ length: 33 }, (_, i) => [-764 + Math.cos(i * Math.PI / 16) * r, 681 + Math.sin(i * Math.PI / 16) * r]), 1.2)
})
test('aircraft routes and runways are free', () => {
  const plane = 6, slot = HOME_AIRFIELD.planeSlot, far = AIRPORT.planeSlot, heli = AIRPORT.helicopterSlot
  clearLine('estate lane', [[-828, 690], [-828, 758], [-820, 780]], 2.6)
  clearLine('home taxi route', [[slot.x, slot.z], [-790, 800], [-790, 868]], plane); clearLine('home hangar route', [[HOME_AIRFIELD.hangar.x - 22, 784], [-752, 784], [-790, 804]], plane)
  clearLine('airport taxi route', [[far.x, far.z], [454, 1398], [560, 1398], [560, 1452], [240, 1452], [240, 1500]], plane); clearLine('gate lane', [[500, 1294], [500, 1390]], 8)
  for (const pad of [HOUSE.helipad, { ...heli, r: 9 }]) clearLine('helipad', [[pad.x, pad.z], [pad.x, pad.z]], pad.r)
  for (const id of ['runway', 'home-runway', 'taxiway']) { const a = AREAS.find(q => q.id === id); for (let z = a.z - a.hz + 2; z <= a.z + a.hz - 2; z += 4) clearLine(id, [[a.x - a.hx, z], [a.x + a.hx, z]], 2) }
  // Low ends: nothing over a metre within 60 m of the home runway.
  for (const s of [-1, 1]) for (let d = 0; d <= 60; d += 3) for (let z = -13; z <= 13; z += 3) { const x = HOME_AIRFIELD.runway.x + s * (345 + d), b = solidAt(x, HOME_AIRFIELD.runway.z + z, 1.5, map.heightAt(x, HOME_AIRFIELD.runway.z + z) + 1, 40); assert.equal(b, null, say('runway end', x, HOME_AIRFIELD.runway.z + z, b)) }
})
test('sidewalks are closed loops beside the roads', () => {
  for (const loop of plan.sidewalks) loop.forEach((p, i) => {
    const q = loop[(i + 1) % loop.length]
    for (let k = 0; k < 1; k += .25) { const x = p.x + (q.x - p.x) * k, z = p.z + (q.z - p.z) * k, n = map.nearestRoad(x, z, 60); assert.ok(!n || n.dist > n.road.halfWidth + .6, `sidewalk on ${n?.road.id} at ${x.toFixed(1)}, ${z.toFixed(1)}`) }
  })
})
test('terraces carry people once the ground is extended, and roads keep their height', () => {
  const own = createWorldMap(), y = own.pads.house.y; extendGround(own, plan.ground.surfaceAt)
  assert.ok(Math.abs(own.heightAt(-750, 735) - y - .45) < 1e-6); assert.ok(Math.abs(own.heightAt(-708, 712) - y - .45) < 1e-6)
  assert.equal(own.heightAt(-808, 705), map.heightAt(-808, 705))
  for (const road of map.roads) for (let s = 0; s < road.length; s += 40) { const p = map.roadPose(road, s); assert.equal(own.heightAt(p.x, p.z), map.heightAt(p.x, p.z)) }
  // The steps up to the front door are low enough to walk.
  let last = own.heightAt(-764, 697); for (let z = 697; z < 704; z += .1) { const h = own.heightAt(-764, z); assert.ok(h - last < .2, `step at ${z}`); last = h }
})
test('every part writes valid geometry', () => {
  for (const zone of plan.zones.values()) for (const [set, g] of Object.entries(zone.sets)) if (g) { for (let i = 0; i < g.v * 3; i++) if (!Number.isFinite(g.pos[i])) assert.fail(`${zone.id} ${set}`); assert.ok(Math.max(...g.cast.slice(-9), ...g.rest.slice(-9)) < g.v) }
})
