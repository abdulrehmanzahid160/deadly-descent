import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Vector3 } from 'three'
import { CITY_GARAGES } from '../src/open/core/mapData.js'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createColliders } from '../src/open/core/colliders.js'
import { extendGround } from '../src/open/buildings/ground.js'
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
  const parked = plan.owned.filter(shape => shape.tag === 'parking-lot-car')
  assert.equal(plan.parking.length + parked.length, 24)
  assert.equal(parked.length, 12)
  const ringCars = plan.owned.filter(shape => shape.tag === 'parked-car').length
  const gardens = plan.owned.filter(shape => shape.tag === 'garden-shed').length
  t.diagnostic([ringCars + ' ring-street cars', gardens + ' cottage gardens', '24 marked parking bays'].join(', '))
  assert.ok(ringCars >= 12)
  assert.ok(gardens >= 12)
  assert.ok(plan.owned.some(shape => shape.tag === 'bus-stop'))
  assert.equal(plan.owned.length, colliders.count)
})

test('Districts have distinct surfaces and the parking aisle stays drivable', () => {
  const surface = (x, z) => ({ ...plan.ground.surfaceAt(x, z) })
  assert.equal(surface(362, 182).surface, 'grass')
  assert.equal(surface(410, 164).surface, 'gravel')
  assert.equal(surface(575, 201).surface, 'paving')
  assert.equal(surface(600, 329).surface, 'paving')
  assert.equal(surface(552, 317).surface, 'grass')
  const bay = surface(366, 301), lawn = surface(355, 315)
  assert.equal(bay.surface, 'asphalt')
  assert.ok(bay.y - lawn.y >= .04)
  for (let z = 259; z <= 315; z += 2) {
    const ground = surface(414, z)
    assert.equal(ground.surface, 'asphalt')
    assert.equal(colliders.bodyContact({ x: 414, z, y: ground.y, heading: 0, hl: 2.3, hw: 1, height: 1.6 }), null)
  }
  for (const slot of plan.parking) {
    assert.equal(colliders.bodyContact({ ...slot, hl: 2.3, hw: 1, height: 1.6 }), null)
  }
})

test('Town meshes stay within the aerial draw call and triangle budgets', t => {
  const ranges = [...plan.zones.values()].map(zone => {
    const meshes = Object.entries(zone.sets).filter(([, geo]) => geo?.v)
    let radius = 0
    const p = new Vector3()
    for (const [, geo] of meshes) {
      const bounds = new Box3()
      for (let i = 0; i < geo.v; i++) bounds.expandByPoint(p.fromArray(geo.pos, i * 3))
      const centre = bounds.getCenter(new Vector3())
      let squaredRadius = 0
      for (let i = 0; i < geo.v; i++) squaredRadius = Math.max(squaredRadius, centre.distanceToSquared(p.fromArray(geo.pos, i * 3)))
      radius = Math.max(radius, centre.length() + Math.sqrt(squaredRadius))
    }
    return { zone, meshes, radius }
  })
  for (const [x, z, eye] of [[745, 478, 340], [500, 250, 180]]) {
    let calls = 2, triangles = 0 // Shared lamp glows and fountain spray.
    for (const { zone, meshes, radius } of ranges) {
      const distance = Math.hypot(x - zone.x, map.heightAt(x, z) + eye - zone.y, z - zone.z) - radius
      const near = distance < zone.near
      for (const [set, geo] of meshes) {
        if ((set === 'far') === near || (set === 'glass' && distance >= Math.max(60, zone.near * .75))) continue
        calls++
        triangles += geo.triangles
        if (set === 'solid' && zone.shadow && geo.cast.length) {
          calls++
          triangles += geo.cast.length / 3
        }
      }
    }
    t.diagnostic([eye + ' m medium aerial mesh bound', calls + ' draw calls', triangles + ' triangles'].join(', '))
    assert.ok(calls < 65)
    assert.ok(triangles < 220000)
  }
})

test('All nine garage bays have slab-level access, clear openings, walls and landable roofs', () => {
  const ring = map.roadById.ring
  const townMap = { ...map }
  extendGround(townMap, plan.ground.surfaceAt)
  for (const garage of CITY_GARAGES) {
    const { id, x, z, hx, hz, bays, height, opensToward: heading, helipad } = garage
    const tag = 'city-garage-' + id, slab = map.areas.find(area => area.id === tag)
    const fx = Math.sin(heading), fz = -Math.cos(heading)
    const shell = plan.owned.filter(shape => shape.tag === tag)
    assert.equal(bays.length, 3)
    assert.ok(Math.abs(Math.hypot(bays[1].x - bays[0].x, bays[1].z - bays[0].z) - 5.2) < 1e-8)
    const roof = shell.find(shape => shape.landable)
    assert.ok(roof && roof.minY >= slab.y + 3)
    assert.deepEqual([roof.x, roof.z, roof.hx, roof.hz], [x, z, hx, hz])
    assert.equal(colliders.roofAt(x, z, slab.y + height + 1), slab.y + height)
    for (const [lx, lz] of [[-hx + .1, 0], [hx - .1, 0], [0, hz - .1]]) {
      const wx = x - fz * lx - fx * lz, wz = z + fx * lx - fz * lz
      assert.ok(shell.some(shape => !shape.landable && colliders.circleHit(shape, wx, wz, .08, {})), id)
    }
    for (const bay of bays) {
      assert.equal(townMap.heightAt(bay.x, bay.z), slab.y)
      assert.equal(townMap.groundAt(bay.x, bay.z).surface, 'concrete')
      const road = map.nearestRoad(bay.x, bay.z, 60, candidate => candidate === ring)
      for (let d = 0; d <= Math.ceil(road.dist); d++) {
        const body = { x: bay.x + d * fx, z: bay.z + d * fz, y: slab.y, heading, hl: 2.35, hw: 1.21, height: 3 }
        assert.equal(colliders.bodyContact(body), null, [id, 'bay blocked', body.x, body.z].join(' '))
        const extra = plan.ground.surfaceAt(body.x, body.z)
        assert.ok(!extra || extra.y <= slab.y + .015, id + ' has a raised curb across its approach')
      }
    }
    for (const shape of plan.owned) {
      assert.equal(colliders.circleHit(shape, helipad.x, helipad.z, 11, {}), false, id + ' helipad obstructed by ' + shape.tag)
      if (shape.tag === tag) continue
      const ex = shape.r ?? (Math.abs(shape.cos) * shape.hx + Math.abs(shape.sin) * shape.hz)
      const ez = shape.r ?? (Math.abs(shape.sin) * shape.hx + Math.abs(shape.cos) * shape.hz)
      assert.ok(Math.abs(shape.x - slab.x) >= slab.hx + ex || Math.abs(shape.z - slab.z) >= slab.hz + ez,
        id + ' slab obstructed by ' + shape.tag)
    }
    assert.equal(plan.zones.get('town-garages').glows.filter(point => Math.hypot(point.x - helipad.x, point.z - helipad.z) < 11).length, 12)
  }
})

test('Rendered town props and building overhangs stay off the asphalt', () => {
  const conflicts = []
  const slabs = map.areas.filter(area => area.id.startsWith('city-garage-'))
  for (const zone of plan.zones.values()) for (const set of ['solid', 'atlas', 'glass', 'marks', 'far']) {
    const geo = zone.sets[set]
    if (!geo) continue
    for (let i = 0; i < geo.v * 3; i += 3) {
      const x = geo.pos[i] + zone.x, z = geo.pos[i + 2] + zone.z
      const road = map.quickRoad(x, z)
      if (road && road.dist < road.road.halfWidth - .025) conflicts.push([zone.id, set, x.toFixed(2), z.toFixed(2), (road.dist - road.road.halfWidth).toFixed(2)])
      const y = geo.pos[i + 1] + zone.y
      if (zone.id !== 'town-garages' && slabs.some(s => y > s.y + .01 && Math.abs(x - s.x) < s.hx - .015 && Math.abs(z - s.z) < s.hz - .015)) {
        conflicts.push([zone.id, set, x.toFixed(2), z.toFixed(2), 'garage slab'])
      }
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
    if (gap < 2.49) conflicts.push([shape.tag, shape.x, shape.z, gap].map(v => typeof v === 'number' ? v.toFixed(2) : v).join(' '))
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
