import assert from 'node:assert/strict'
import test from 'node:test'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createColliders } from '../src/open/core/colliders.js'
import { planBuildings } from '../src/open/buildings/layout.js'

const map = createWorldMap()
const colliders = createColliders()
const started = performance.now()
const plan = planBuildings({ map, colliders, only: ['town'] })
const elapsed = performance.now() - started
const townRoads = map.roads.filter(road => ['ring', 'avenue', 'valley-road'].includes(road.id))

function clearance(x, z) {
  let gap = Infinity
  for (const road of townRoads) {
    const hit = map.nearestRoad(x, z, 16, candidate => candidate === road)
    if (hit) gap = Math.min(gap, hit.dist - road.halfWidth)
  }
  return gap
}

test('Marlow has buildings in every inner block and around the ring', t => {
  const buildings = plan.owned.filter(shape => shape.tag === 'building')
  const zones = [...plan.zones.values()]
  let triangles = 0, cast = 0, meshes = 0
  for (const zone of zones) for (const [set, geo] of Object.entries(zone.sets)) if (geo?.v) {
    triangles += geo.triangles
    if (set !== 'far') meshes++
    if (set === 'solid' && zone.shadow && geo.cast.length) {
      cast += geo.cast.length / 3
      meshes++
    }
  }
  t.diagnostic(`${buildings.length} buildings, ${colliders.count} colliders, ${zones.length} zones, ${Math.round(elapsed)} ms planning`)
  t.diagnostic(`${triangles} stored triangles, ${cast} shadow triangles, ${meshes + 2} upper-bound draw calls with all near meshes`)
  assert.ok(buildings.length >= 80)
  for (const x of [410, 590]) for (const z of [160, 340]) {
    assert.ok(buildings.filter(b => Math.abs(b.x - x) < 90 && Math.abs(b.z - z) < 90).length >= 10)
  }
  assert.ok(buildings.filter(b => b.x < 315 || b.x > 685 || b.z < 65 || b.z > 435).length >= 25)
  assert.equal(plan.fountains.length, 1)
  assert.equal(plan.parking.length, 24)
  assert.equal(plan.owned.length, colliders.count)
})

test('Rendered town props and building overhangs stay off the asphalt', () => {
  const conflicts = []
  for (const zone of plan.zones.values()) for (const set of ['solid', 'atlas', 'glass', 'marks', 'far']) {
    const geo = zone.sets[set]
    if (!geo) continue
    for (let i = 0; i < geo.v * 3; i += 3) {
      const x = geo.pos[i] + zone.x, z = geo.pos[i + 2] + zone.z
      const road = map.quickRoad(x, z)
      if (road && road.dist < road.road.halfWidth - .025) conflicts.push([zone.id, set, x.toFixed(2), z.toFixed(2), (road.dist - road.road.halfWidth).toFixed(2)])
    }
  }
  assert.equal(conflicts.length, 0, JSON.stringify(conflicts.slice(0, 15)))
})

test('Building and street furniture footprints stay off the roads', () => {
  const conflicts = []
  for (const shape of plan.owned) {
    assert.ok(Number.isFinite(shape.minY) && Number.isFinite(shape.maxY) && shape.maxY > shape.minY)
    let gap = clearance(shape.x, shape.z)
    if (shape.kind === 'circle') {
      for (let i = 0; i < 24; i++) {
        const a = i * Math.PI / 12
        gap = Math.min(gap, clearance(shape.x + shape.r * Math.cos(a), shape.z + shape.r * Math.sin(a)))
      }
    } else {
      assert.ok(Number.isFinite(shape.heading))
      const sample = (x, z) => clearance(shape.x + x * shape.cos - z * shape.sin, shape.z + x * shape.sin + z * shape.cos)
      for (let i = 0; i <= 12; i++) {
        const k = i / 6 - 1
        for (const side of [-1, 1]) gap = Math.min(gap, sample(k * shape.hx, side * shape.hz), sample(side * shape.hx, k * shape.hz))
      }
    }
    if (gap < (shape.tag === 'building' ? 2.5 : .01)) conflicts.push([shape.tag, shape.x, shape.z, gap].map(v => typeof v === 'number' ? v.toFixed(2) : v).join(' '))
  }
  assert.deepEqual(conflicts, [])
})

test('All eight sidewalk loops stay on raised ground clear of the roads', () => {
  assert.equal(plan.sidewalks.length, 8)
  const conflicts = []
  for (const loop of plan.sidewalks) {
    assert.ok(loop.length > 10)
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i], b = loop[(i + 1) % loop.length]
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z))
      assert.ok(steps > 0)
      for (let j = 0; j < steps; j++) {
        const x = a.x + (b.x - a.x) * j / steps, z = a.z + (b.z - a.z) * j / steps
        const gap = clearance(x, z)
        const ground = plan.ground.surfaceAt(x, z)
        if (gap < 1.5 || !ground || ground.y <= map.pads.town.y) conflicts.push([x.toFixed(2), z.toFixed(2), gap.toFixed(2), !!ground])
      }
    }
  }
  assert.equal(conflicts.length, 0, JSON.stringify(conflicts.slice(0, 12)))
})
