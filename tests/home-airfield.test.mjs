import assert from 'node:assert/strict'
import test from 'node:test'
import { buildHomeAirfield } from '../src/open/airports/home-airfield.js'
import { planAirports } from '../src/open/airports/plan.js'
import homeAirfieldDemo from '../src/open/demos/home-airfield.demo.js'
import { createColliders } from '../src/open/core/colliders.js'
import { HOME_AIRFIELD } from '../src/open/core/mapData.js'
import { createWorldMap } from '../src/open/core/worldMap.js'

const map = createWorldMap(), colliders = createColliders()
const started = performance.now()
const plan = planAirports({ map, colliders, home: buildHomeAirfield, only: 'home' })
const buildMs = performance.now() - started
const { hangar, planeSlot, runway } = HOME_AIRFIELD
const apron = map.areas.find(a => a.id === 'home-apron')
const zone = plan.zones.get('home-airfield')

function bounds(shape) {
  const hx = shape.r ?? Math.abs(shape.cos) * shape.hx + Math.abs(shape.sin) * shape.hz
  const hz = shape.r ?? Math.abs(shape.sin) * shape.hx + Math.abs(shape.cos) * shape.hz
  return { west: shape.x - hx, east: shape.x + hx, north: shape.z - hz, south: shape.z + hz }
}

function intersects(a, b) {
  return a.west < b.east && a.east > b.west && a.north < b.south && a.south > b.north
}

test('fixtures clear paved areas, the estate lane, and the parked plane', () => {
  const reserved = [
    { west: -833, east: -823, north: 685, south: apron.z + apron.hz },
    bounds({ ...planeSlot, r: 8 }),
    ...map.areas.map(a => bounds({ ...a, sin: 0, cos: 1 })),
  ]
  for (const shape of plan.owned) {
    const footprint = bounds(shape)
    for (const area of reserved) {
      assert.ok(!intersects(footprint, area), `${shape.tag} at ${shape.x}, ${shape.z} overlaps ${JSON.stringify(area)}`)
    }
  }
})

test('runway ends have a 60 m clear radius above 1 m', () => {
  for (const sign of [-1, 1]) {
    const x = runway.x + Math.sin(runway.heading) * runway.length / 2 * sign
    const z = runway.z - Math.cos(runway.heading) * runway.length / 2 * sign
    for (const shape of plan.owned) {
      const { west, east, north, south } = bounds(shape)
      if (shape.maxY <= map.heightAt(shape.x, shape.z) + 1) continue
      assert.ok(Math.hypot(Math.max(west - x, x - east, 0), Math.max(north - z, z - south, 0)) >= 60)
    }
  }
})

test('a 13 m wide, 5 m tall vehicle can reach the runway and enter the hangar', () => {
  const body = { x: -790, y: apron.y, z: 784, heading: Math.PI, hl: 6.5, hw: 6.5, height: 5 }
  const taxi = { west: -804, east: -776, north: 784, south: runway.z }
  assert.ok(plan.owned.every(shape => !intersects(bounds(shape), taxi)))
  for (; body.z <= runway.z; body.z += 1) assert.equal(colliders.bodyContact(body), null)

  body.heading = Math.PI / 2
  body.y = plan.ground.surfaceAt(hangar.x, hangar.z).y
  assert.ok(body.y > apron.y)
  for (const dz of [-.5, 0, .5]) {
    body.z = hangar.z + dz
    for (body.x = hangar.x - hangar.hx - 15; body.x <= hangar.x + 7; body.x += 1) {
      assert.equal(colliders.bodyContact(body), null, `entry obstructed at ${body.x}, ${body.z}`)
    }
  }
})

test('the flat roof is landable and representative fixtures are solid', () => {
  const roof = plan.owned.filter(shape => shape.landable)
  assert.equal(roof.length, 1)
  assert.equal(colliders.roofAt(hangar.x, hangar.z, apron.y + 15), roof[0].maxY)
  assert.equal(colliders.roofAt(hangar.x, hangar.z, apron.y), null)
  assert.ok(roof[0].minY >= apron.y + 5)
  const occupied = [
    [hangar.x + 16.8, hangar.z, .8], [hangar.x, hangar.z - 14.85, 2.3],
    [hangar.x, hangar.z + 14.85, 1.2], [hangar.x - 10.6, hangar.z - 11.5, .45],
    [hangar.x + 11, hangar.z + 13.7, .75], [-778, 752, 3.7], [-742, 755.8, 1.2],
    [-761, 752.4, 1.6], [-764.2, 755.18, .44], [-768.7, 755, .4],
    [-761, 749.75, .64], [-805, 757.45, .25],
  ]
  for (const [x, z, height] of occupied) {
    assert.ok(colliders.bodyContact({ x, z, y: map.heightAt(x, z) + height, heading: 0, hl: .06, hw: .06, height: .08 }), `missing collision at ${x}, ${z}`)
  }
  assert.equal(colliders.count, plan.owned.length)
})

test('the demo imports and the airfield fits its geometry budget', t => {
  assert.equal(typeof homeAirfieldDemo, 'function')
  assert.equal(plan.flags.length, 1)
  const near = Object.entries(zone.sets).filter(([set, g]) => set !== 'far' && g?.v)
  // Transparent double-sided glass takes two passes. The cloth has ten eight-sided rings of quads.
  const calls = near.length + Number(zone.glows.length > 0) + Number(zone.shadow && zone.sets.solid.cast.length > 0) + 2
  const nearTriangles = near.reduce((sum, [, g]) => sum + g.triangles, 0) + zone.sets.glass.triangles + 160
  const triangles = nearTriangles + zone.sets.solid.cast.length / 3
  t.diagnostic(`${calls} draw calls, ${triangles} triangles including a shadow pass (${nearTriangles} visible), ${zone.sets.far.triangles} far triangles, ${colliders.count} colliders, ${buildMs.toFixed(1)} ms plan build`)
  assert.ok(calls < 12)
  assert.ok(triangles < 30_000)
})
