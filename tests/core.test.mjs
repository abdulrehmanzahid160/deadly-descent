import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createColliders } from '../src/open/core/colliders.js'
import { bodyOverlap, resolveContact } from '../src/open/core/dynamics.js'
import { HOUSE, AREAS } from '../src/open/core/mapData.js'

const map = createWorldMap()
test('roads: grades are drivable and terrain never pokes through', () => {
  for (const road of map.roads) {
    let worst = 0, poke = -Infinity
    for (let i = 0; i < road.segments; i++) worst = Math.max(worst, Math.abs(road.ys[i + 1] - road.ys[i]) / road.step)
    for (let s = 0; s < road.length; s += 3) for (const k of [-1, -.5, 0, .5, 1]) {
      const p = map.roadPose(road, s, road.halfWidth * k * .98)
      poke = Math.max(poke, map.terrainAt(p.x, p.z) - map.heightAt(p.x, p.z))
    }
    console.log(`# ${road.id}: ${(road.length / 1000).toFixed(2)} km, max grade ${(worst * 100).toFixed(1)}%, y ${Math.min(...road.ys).toFixed(0)}..${Math.max(...road.ys).toFixed(0)}, terrain clearance ${(-poke).toFixed(2)} m`)
    assert.ok(worst < .17, `${road.id} grade ${worst}`)
    assert.ok(poke < 0, `${road.id} terrain above road by ${poke}`)
  }
})
test('ground is continuous along every road, including junctions', () => {
  for (const road of map.roads) for (let s = 1, last = map.heightAt(...Object.values(map.roadPose(road, 0)).slice(0, 2)); s < road.length; s++) {
    const p = map.roadPose(road, s), y = map.heightAt(p.x, p.z)
    assert.ok(Math.abs(y - last) < .45 || s === 1, `${road.id} s=${s} jump ${y - last}`); last = y
  }
})
test('junctions, lanes, limits, places', () => {
  console.log('#', map.junctions.map(j => `${j.a.road.id}x${j.b.road.id}`).join(' '))
  assert.equal(map.junctions.length, 34)
  assert.ok(map.laneOffset('highway', 0, 1) > 0 && map.laneOffset('highway', 1, -1) < 0)
  const p = map.roadPose('highway', 500); assert.equal(map.speedLimitAt(p.x, p.z), 100)
  assert.equal(map.placeName(HOUSE.spawn.x, HOUSE.spawn.z), 'Home')
  assert.equal(map.groundAt(-400, 30).surface, 'water')
  for (const a of AREAS) assert.ok(Math.abs(map.terrainAt(a.x, a.z) - map.pads[a.pad].y) < .4, a.id)
})
test('colliders and impacts', () => {
  const c = createColliders()
  c.addBox({ x: 0, z: -10, hx: 5, hz: 1, tag: 'building', maxY: 5 })
  const person = { x: 0, y: 0, z: -9.2 }; c.pushCircle(person, .35); assert.ok(person.z > -8.7)
  const car = { x: 0, y: 0, z: -7, heading: 0, hl: 2.3, hw: 1, height: 1.3, vx: 0, vz: -20, yawRate: 0, mass: 1500 }
  const hit = c.bodyContact(car); assert.ok(hit && hit.nz > .9)
  assert.ok(resolveContact(car, null, hit) > 15); assert.ok(car.vz >= 0)
  assert.ok(c.lineBlocked(0, 0, 0, -20, 1)); assert.ok(!c.lineBlocked(20, 0, 20, -20, 1))
  const a = { ...car, x: 0, z: 0, vx: 0, vz: -20 }, b = { ...car, x: .9, z: -4.2, vx: 0, vz: 0 }
  const before = a.vz * a.mass; resolveContact(a, b, bodyOverlap(a, b))
  assert.ok(Math.abs(a.vz * a.mass + b.vz * b.mass - before) < 1); assert.ok(b.vz < -5); assert.ok(Math.abs(b.yawRate) > .05)
})
test('every paved area carries what stands on it, anywhere on the map', () => {
  const world = createWorldMap()
  for (const area of world.areas) for (const i of [-.95, -.4, 0, .4, .95]) for (const j of [-.95, -.4, 0, .4, .95]) {
    const ground = world.groundAt(area.x + area.hx * i, area.z + area.hz * j)
    assert.ok(ground.area && Math.abs(ground.y - ground.area.y) < 1e-6, area.id)
  }
})
