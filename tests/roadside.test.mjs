import test from 'node:test'
import assert from 'node:assert/strict'
import { AIRPORT, HOME_AIRFIELD } from '../src/open/core/mapData.js'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createColliders } from '../src/open/core/colliders.js'
import { planBuildings } from '../src/open/buildings/layout.js'
import { createRules, forestGrid, placeRocks, plantForest } from '../src/open/scenery/placement.js'

const map = createWorldMap(), colliders = createColliders()
const started = performance.now()
const plan = planBuildings({ map, colliders, only: ['roadside'] })
const buildMs = performance.now() - started
const ids = ['fuel', 'diner', 'summit', 'jetty', 'farm-1', 'farm-2', 'farm-3', 'farm-4', 'farm-5', 'chapel', 'hut']

function clear(x, z, label, radius = 0) {
  for (const road of map.roads) {
    const nearest = map.nearestRoad(x, z, road.halfWidth + 3 + radius, r => r === road)
    assert.equal(nearest, null, `${label} overlaps the ${road.id} setback at ${x.toFixed(2)}, ${z.toFixed(2)}`)
  }
  for (const p of Object.values(map.pads)) {
    assert.ok(Math.abs(x - p.x) > p.hx + radius || Math.abs(z - p.z) > p.hz + radius, `${label} overlaps ${p.id}`)
  }
  for (const { runway } of [AIRPORT, HOME_AIRFIELD]) {
    assert.ok(Math.abs(z - runway.z) > runway.width / 2 + 75 + radius, `${label} enters runway corridor`)
  }
}

test('all sites fit on dry, separated plots with ready-to-use views', t => {
  assert.deepEqual(plan.roadsideSites.map(site => site.id), ids)
  const settled = plan.roadsideSites.filter(site => site.road)
  for (const [i, a] of settled.entries()) for (const b of settled.slice(i + 1)) {
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > Math.hypot(a.hx, a.hz) + Math.hypot(b.hx, b.hz))
  }
  for (const site of plan.roadsideSites) {
    const { id, x, z, heading, hx, hz, road } = site
    t.diagnostic(`${id} ${x.toFixed(1)}, ${z.toFixed(1)}`)
    assert.ok(Math.hypot(site.eye.x - site.aim.x, site.eye.z - site.aim.z) > 5)
    if (id === 'summit') assert.ok(Math.hypot(x + 180, z + 1520) < 85)
    if (road !== 'highway') continue
    assert.ok(map.junctions.every(j => Math.hypot(x - j.x, z - j.z) > 100))
    let lo = Infinity, hi = -Infinity
    for (let dx = -hx; dx <= hx; dx += .5) for (let dz = -hz; dz <= hz; dz += .5) {
      const y = map.terrainAt(x + Math.cos(heading) * dx - Math.sin(heading) * dz, z + Math.sin(heading) * dx + Math.cos(heading) * dz)
      lo = Math.min(lo, y); hi = Math.max(hi, y)
    }
    assert.ok(hi - lo < 1, `${id} relief ${hi - lo} m`)
    t.diagnostic(`${id} relief ${(hi - lo).toFixed(2)} m`)
  }
})

test('geometry and solid colliders clear roads, pads and approaches', () => {
  for (const zone of plan.zones.values()) for (const geo of Object.values(zone.sets)) {
    if (!geo) continue
    const checked = new Set()
    for (let i = 0; i < geo.v * 3; i += 3) {
      const x = zone.x + geo.pos[i], z = zone.z + geo.pos[i + 2], key = `${x},${z}`
      assert.ok(Number.isFinite(x) && Number.isFinite(z) && Number.isFinite(geo.pos[i + 1]), zone.id)
      if (!checked.has(key)) { clear(x, z, zone.id); checked.add(key) }
    }
  }
  assert.equal(colliders.count, plan.owned.length)
  for (const shape of plan.owned) {
    const { x, z, tag, hx, hz, cos, sin } = shape
    if (shape.kind === 'circle') clear(x, z, tag, shape.r)
    else for (let u = -1; u <= 1; u += .25) for (let v = -1; v <= 1; v += .25) {
      clear(x + cos * hx * u - sin * hz * v, z + sin * hx * u + cos * hz * v, tag)
    }
  }
})

test('door thresholds and jetty entrance meet terrain within 30 cm', () => {
  assert.equal(plan.roadsideEntrances.length, 16)
  for (const { x, y, z, id, heading } of plan.roadsideEntrances) {
    assert.ok(Math.abs(y - map.terrainAt(x, z)) <= .3, id)
    const footing = plan.ground.surfaceAt(x - Math.sin(heading) * .001, z + Math.cos(heading) * .001)
    assert.ok(Math.abs(y - footing?.y) < .002, `${id} has a traversable footing`)
  }
})

test('batch and shadow count fits the roadside budget at any camera position', t => {
  let triangles = 20
  const zones = [...plan.zones.values()].map(zone => {
    const sets = Object.entries(zone.sets).filter(([, geo]) => geo)
    const full = sets.filter(([name]) => name !== 'far').length + Boolean(zone.sets.solid?.cast.length && zone.shadow)
    let radius = 0
    // A sphere with twice the largest coordinate span covers the runtime bounding sphere and its offset.
    for (const [, geo] of sets) for (let i = 0; i < geo.v * 3; i++) radius = Math.max(radius, Math.abs(geo.pos[i]) * 2 * Math.sqrt(3))
    triangles += sets.reduce((n, [, geo]) => n + geo.triangles, 0)
    return { ...zone, full, low: Number(Boolean(zone.sets.far)), radius }
  })
  let bound = 0
  for (let z = -3040; z <= 3040; z += 32) for (let x = -3040; x <= 3040; x += 32) {
    let calls = 2 // Shared glows and cloth.
    for (const zone of zones) {
      const d = Math.hypot(x - zone.x, z - zone.z) - zone.radius - 23
      calls += d < zone.near * 1.7 ? zone.full : d < zone.far ? zone.low : 0
    }
    bound = Math.max(bound, calls)
  }
  assert.ok(bound <= 25, `${bound} calls`)
  t.diagnostic(`${plan.zones.size} zones, ${triangles} triangles including LODs, ${colliders.count} colliders, ${buildMs.toFixed(1)} ms CPU build, at most ${bound} calls including shadows`)
})

test('scenery overlap diagnostic', t => {
  const rules = createRules(map), trees = plantForest(map, rules, forestGrid(map, rules)).trunks, rocks = placeRocks(map, rules)
  for (const site of plan.roadsideSites) {
    const { x, z, heading, hx = 5, hz = 13 } = site
    const c = Math.cos(heading), s = Math.sin(heading)
    const inside = p => Math.abs((p.x - x) * c + (p.z - z) * s) < hx + p.r && Math.abs(-(p.x - x) * s + (p.z - z) * c) < hz + p.r
    t.diagnostic(`${site.id}: ${trees.filter(inside).length} trunks, ${rocks.filter(p => p.r > .7 && inside(p)).length} large rocks, y=${map.terrainAt(x, z).toFixed(2)}`)
  }
})
