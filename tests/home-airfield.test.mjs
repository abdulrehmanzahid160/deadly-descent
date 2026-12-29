import assert from 'node:assert/strict'
import test from 'node:test'
import { buildHomeAirfield } from '../src/open/airports/home-airfield.js'
import { planAirports } from '../src/open/airports/plan.js'
import { buildAirfields } from '../src/open/buildings/airfields.js'
import { Writer } from '../src/open/buildings/mesh.js'
import homeAirfieldDemo from '../src/open/demos/home-airfield.demo.js'
import { createColliders } from '../src/open/core/colliders.js'
import { HOME_AIRFIELD } from '../src/open/core/mapData.js'
import { createWorldMap } from '../src/open/core/worldMap.js'

const map = createWorldMap(), colliders = createColliders()
const started = performance.now()
const plan = planAirports({ map, colliders, home: buildHomeAirfield, only: 'home' })
const buildMs = performance.now() - started
const { hangar, planeSlot, runway, jetSlots } = HOME_AIRFIELD
const apron = map.areas.find(a => a.id === 'home-apron')
const eastApron = map.areas.find(a => a.id === 'home-apron-east')
const eastTaxi = map.areas.find(a => a.id === 'home-taxiway-east')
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

test('east apron protects jet stands and 24 m taxi lanes through to the runway', () => {
  const apronEnd = eastApron.z + eastApron.hz, laneHalf = 12, turn = apronEnd - 14
  const slots = Object.entries(jetSlots)
  const taxiLanes = [
    ...slots.map(([, { x, z }]) => ({ west: x - laneHalf, east: x + laneHalf, north: z, south: apronEnd })),
    { west: jetSlots.turboprop.x - laneHalf, east: jetSlots.fighter2.x + laneHalf, north: turn - laneHalf, south: turn + laneHalf },
    { west: eastTaxi.x - laneHalf, east: eastTaxi.x + laneHalf, north: turn, south: runway.z },
  ]
  for (const [name, { x, z, heading }] of slots) {
    assert.equal(heading, Math.PI, `${name} must face south`)
    const radius = name === 'bizjet' ? 13 : 9
    for (const shape of plan.owned) {
      const { west, east, north, south } = bounds(shape)
      const distance = Math.hypot(Math.max(west - x, x - east, 0), Math.max(north - z, z - south, 0))
      assert.ok(distance >= radius, `${shape.tag} is within ${radius} m of ${name}`)
      assert.ok(distance >= 13, `${shape.tag} is inside the 13 m east apron equipment setback at ${name}`)
    }
  }
  for (const shape of plan.owned) {
    const footprint = bounds(shape)
    for (const lane of taxiLanes) {
      assert.ok(!intersects(footprint, lane), `${shape.tag} at ${shape.x}, ${shape.z} blocks a jet taxi lane`)
    }
    if (footprint.south > 812 && footprint.east > eastApron.x - eastApron.hx && footprint.west < eastApron.x + eastApron.hx) {
      assert.ok(shape.maxY <= map.heightAt(shape.x, shape.z) + 1, 'tall fixture south of z 812')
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
  const landable = plan.owned.filter(shape => shape.landable), roof = landable.filter(shape => Math.hypot(shape.x - hangar.x, shape.z - hangar.z) < 5)
  assert.equal(roof.length, 1); assert.equal(landable.length, 2) // The hangar and the control tower.
  assert.equal(colliders.roofAt(hangar.x, hangar.z, apron.y + 15), roof[0].maxY)
  assert.equal(colliders.roofAt(hangar.x, hangar.z, apron.y), null)
  assert.ok(roof[0].minY >= apron.y + 5)
  const occupied = [
    [hangar.x + 16.8, hangar.z, .8], [hangar.x, hangar.z - 14.85, 2.3],
    [hangar.x, hangar.z + 14.85, 1.2], [hangar.x - 10.6, hangar.z - 11.5, .45],
    [hangar.x + 11, hangar.z + 13.7, .75], [-778, 752, 3.7], [-742, 755.8, 1.2],
    [-761, 752.4, 1.6], [-764.2, 755.18, .44], [-768.7, 755, .4],
    [-761, 749.75, .64], [-805, 757.45, .25],
    [-638, 770.7, .65], [-622, 773.25, 6], [-680, 763, 1.6],
  ]
  for (const [x, z, height] of occupied) {
    assert.ok(colliders.bodyContact({ x, z, y: map.heightAt(x, z) + height, heading: 0, hl: .06, hw: .06, height: .08 }), `missing collision at ${x}, ${z}`)
  }
  assert.equal(colliders.count, plan.owned.length)
})

test('the demo imports and the airfield fits its geometry budget', t => {
  assert.equal(typeof homeAirfieldDemo, 'function')
  assert.equal(plan.flags.length, 1)
  buildAirfields(plan, new Writer(plan))
  const strip = plan.zones.get('home-strip')
  const near = Object.entries(zone.sets).filter(([set, g]) => set !== 'far' && g?.v)
  const stripNear = Object.entries(strip.sets).filter(([set, g]) => set !== 'far' && g?.v)
  // Transparent double-sided glass takes two passes. The cloth has ten eight-sided rings of quads.
  const calls = near.length + Number(zone.glows.length > 0) + Number(zone.shadow && zone.sets.solid.cast.length > 0) + 2
  const nearTriangles = near.reduce((sum, [, g]) => sum + g.triangles, 0) + zone.sets.glass.triangles + 160
  const triangles = nearTriangles + zone.sets.solid.cast.length / 3
  const totalCalls = calls + stripNear.length + Number(strip.glows.length > 0)
  const totalTriangles = triangles + stripNear.reduce((sum, [, g]) => sum + g.triangles, 0)
  t.diagnostic(`${totalCalls} draw calls, ${totalTriangles} triangles including one shadow pass, ${colliders.count} colliders, ${buildMs.toFixed(1)} ms private fixtures plan build`)
  assert.ok(calls < 12)
  assert.ok(triangles < 30_000)
  assert.ok(totalCalls < 18)
  assert.ok(totalTriangles < 60_000)
})
