import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { AIRPORT, HOME_AIRFIELD, HOUSE, LAKE } from '../src/open/core/mapData.js'
import { createRules, forestGrid, junctionZones, alongDistance, outerHeight, placeRocks, plantForest, planPosts, planRails, planSigns } from '../src/open/scenery/placement.js'
import { buildRoads, planMarkings } from '../src/open/scenery/roadGeometry.js'

const map = createWorldMap(), rules = createRules(map), plan = plantForest(map, rules, forestGrid(map, rules)), rails = planRails(map, rules)
const plants = Array.from({ length: plan.count }, (_, i) => { const [x, y, z, h, , , , kind] = plan.data.subarray(i * 8, i * 8 + 8); return { x, y, z, h, bush: kind >= 3 } })
const onArea = (x, z, gap) => map.areas.some(a => Math.abs(x - a.x) < a.hx + gap && Math.abs(z - a.z) < a.hz + gap)
const onPad = (x, z, gap) => Object.values(map.pads).some(p => Math.abs(x - p.x) < p.hx + gap && Math.abs(z - p.z) < p.hz + gap)
const inside = p => Math.abs(p.x) < 2048 && Math.abs(p.z) < 2048

test('plants and rocks stay off roads, paved areas, pads and water', () => {
  assert.ok(plan.count > 60000, `only ${plan.count} plants`)
  for (const p of [...plants.filter(inside), ...placeRocks(map, rules)]) {
    const r = map.quickRoad(p.x, p.z)
    assert.ok(!r || r.dist > r.road.halfWidth + 2.4, `on ${r?.road.id} at ${p.x}, ${p.z}`)
    assert.ok(!onArea(p.x, p.z, 1) && !onPad(p.x, p.z, 4), `on paving or a pad at ${p.x}, ${p.z}`)
    assert.notEqual(map.groundAt(p.x, p.z).surface, 'water')
  }
})
test('runway approaches are clear', () => {
  for (const [{ runway }, free] of [[AIRPORT, 600], [HOME_AIRFIELD, 120]]) for (const p of [...plants, ...placeRocks(map, rules), ...planSigns(map, rules), ...planPosts(map, rules, rails)]) {
    const past = Math.abs(p.x - runway.x) - runway.length / 2
    assert.ok(past > free || past < -20 || Math.abs(p.z - runway.z) > runway.width / 2 + 25, `in the approach at ${p.x}, ${p.z}`)
  }
})
test('the lake can be seen from the house', () => {
  const eye = { x: HOUSE.building.x, y: map.pads.house.y + 2, z: HOUSE.building.z - HOUSE.building.hz }
  let hidden = 0
  for (const p of plants) {
    const t = (eye.z - p.z) / (eye.z - LAKE.z), x = eye.x + (LAKE.x - eye.x) * t
    if (t > .02 && t < .6 && Math.abs(p.x - x) < 30 && p.y + p.h > eye.y + (LAKE.y - eye.y) * t) hidden++
  }
  assert.equal(hidden, 0)
})
test('rails leave every junction open and never stand on asphalt', () => {
  assert.ok(rails.some(r => r.road.id === 'highway') && rails.some(r => r.road.id === 'pass') && rails.some(r => r.stone))
  for (const { road, points } of rails) {
    const zones = junctionZones(map, road)
    for (const p of points) {
      for (const zone of zones) assert.ok(alongDistance(road, p.s, zone.s) > zone.reach + 6, `${road.id} rail blocks ${zone.other.id} at s=${p.s}`)
      const hit = map.quickRoad(p.x, p.z)
      assert.ok(hit.dist - hit.road.halfWidth > .4, `rail on ${hit.road.id} at ${p.x}, ${p.z}`)
    }
  }
})
test('signs and posts stand beside the road', () => {
  const signs = planSigns(map, rules), names = new Set(signs.flatMap(s => (s.lines || []).map(l => l.name)))
  for (const name of ['Marlow Town', AIRPORT.name, 'Col de la Mort', 'Home']) assert.ok(names.has(name), name)
  for (const label of ['100', '70', '50', '60']) assert.ok(signs.some(s => s.type === 'limit' && s.label === label), label)
  for (const p of [...signs, ...planPosts(map, rules, rails)]) assert.ok(rules.pavedEdge(p.x, p.z) > .4, `${p.type || 'post'} on the road at ${p.x}, ${p.z}`)
})
test('road surfaces match the ground and markings stop at junctions', () => {
  const chunks = buildRoads(map, rules)
  let triangles = 0, off = 0, points = 0
  for (const { position, road, kind, index } of chunks) {
    triangles += index.length / 3
    for (let i = 0; i < position.length / 3; i++) {
      if (Math.abs(road[i * 4]) > kind[i * 4] / 10 + 1.9) continue
      const { area, y } = map.groundAt(position[i * 3], position[i * 3 + 2])
      if (area && position[i * 3 + 1] < y) continue // The road's edge lies hidden under the paving there.
      points++; if (Math.abs(position[i * 3 + 1] - map.heightAt(position[i * 3], position[i * 3 + 2])) > .12) off++
    }
  }
  assert.ok(triangles < 110000, `${triangles} triangles`); assert.ok(off / points < .002, `${off} of ${points} points are off the ground`)
  for (const road of map.roads) { const marks = planMarkings(map, road, rules); for (const gap of marks.gaps.filter(g => g.all)) { const f = marks.at(gap.s); assert.equal(f.centre + f.lanes + f.left + f.right, 0, road.id) } }
})
test('land outside continues the map without a step', () => {
  // Compared at the grid nodes: between them the map is interpolated, the land outside is not.
  const e = map.half
  for (let i = -e; i <= e; i += map.cell) for (const [x, z] of [[e, i], [-e, i], [i, e], [i, -e]]) assert.ok(Math.abs(outerHeight(x, z) - map.terrainAt(x, z)) < .05, `${x}, ${z}`)
})
