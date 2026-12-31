import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Scene } from 'three'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createColliders } from '../src/open/core/colliders.js'
import { AIRPORT, CAPITAL, CITY_GARAGES, HOME_AIRFIELD, HOUSE, STATE_GARAGE, STATE_ONE, TOWERS } from '../src/open/core/mapData.js'
import { planBuildings } from '../src/open/buildings/layout.js'
import { extendGround } from '../src/open/buildings/ground.js'
import { planAirports } from '../src/open/airports/plan.js'
import { buildHomeAirfield } from '../src/open/airports/home-airfield.js'
import { createGuards } from '../src/open/traffic/guards.js'
import { SITES } from '../src/open/government/security-sites.js'

/** The whole world, and which solids belong to the security. */
const map = createWorldMap(), colliders = createColliders(), plan = planBuildings({ map, colliders }), air = planAirports({ map, colliders, home: buildHomeAirfield })
extendGround(map, plan.ground.surfaceAt); extendGround(map, air.ground.surfaceAt)
const mine = new Set(planBuildings({ map: createWorldMap(), colliders: createColliders(), only: ['security'] }).owned.map(s => `${s.kind} ${s.x.toFixed(2)} ${s.z.toFixed(2)} ${s.tag}`)), own = s => mine.has(`${s.kind} ${s.x.toFixed(2)} ${s.z.toFixed(2)} ${s.tag}`)
const out = {}, touching = (x, z, r, only = own) => { const y = map.heightAt(x, z), found = []; colliders.query(x, z, r, s => { if (only(s) && s.minY < y + 6 && s.maxY > y + .1 && colliders.circleHit(s, x, z, r, out)) found.push(`${s.tag} at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`) }); return found }
const none = (list, name) => assert.deepEqual([...new Set(list)], [], name)

test('every solid of the security stands alone, on level ground', () => {
  const bad = []
  for (const s of plan.owned.filter(own)) {
    const r = s.kind === 'circle' ? s.r : Math.min(s.hx, s.hz), l = s.kind === 'circle' ? 0 : Math.max(s.hx, s.hz) - r, turn = s.kind === 'circle' ? 0 : s.heading + (s.hx > s.hz ? Math.PI / 2 : 0)
    for (let k = -1; k <= 1; k += .25) { const x = s.x + Math.sin(turn) * l * k, z = s.z - Math.cos(turn) * l * k; for (const hit of touching(x, z, r, o => !own(o))) bad.push(`${s.tag} ${s.x.toFixed(1)}, ${s.z.toFixed(1)} in ${hit}`) }
    if (Math.abs(map.heightAt(s.x, s.z) - map.heightAt(s.x + r, s.z)) > .5) bad.push(`steep at ${s.x}, ${s.z}`)
  }
  none(bad)
})
test('roads, pavements, runways, taxiways, pads and stands stay free', () => {
  const bad = [], p = {}
  for (const road of map.roads) for (let s = 0; s < road.length; s += 2) for (const k of [-1, -.5, 0, .5, 1]) { map.roadPose(road, s, k * (road.halfWidth - .9), p); bad.push(...touching(p.x, p.z, 1).map(hit => `${road.id}: ${hit}`)) }
  for (const loop of plan.sidewalks) loop.forEach((a, i) => { const b = loop[(i + 1) % loop.length], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z)); for (let k = 0; k < n; k++) bad.push(...touching(a.x + (b.x - a.x) * k / n, a.z + (b.z - a.z) * k / n, .6).map(hit => `pavement: ${hit}`)) })
  for (const area of map.areas) if (!/^(battery|silo-yard|forecourt|capital-plaza)/.test(area.id)) for (let x = -area.hx; x <= area.hx; x += 2) for (let z = -area.hz; z <= area.hz; z += 2) bad.push(...touching(area.x + x, area.z + z, .5).map(hit => `${area.id}: ${hit}`))
  for (const { x, z, length, width } of [HOME_AIRFIELD.runway, AIRPORT.runway, CAPITAL.runway]) for (let k = -length / 2; k <= length / 2; k += 4) for (const side of [-1, 0, 1]) bad.push(...touching(x + k, z + side * width / 2, 5).map(hit => `runway: ${hit}`))
  const slots = [HOUSE.stateSlot, ...HOUSE.carSlots, ...STATE_GARAGE.bays, ...CITY_GARAGES.flatMap(g => g.bays)].map(s => [s, 4]), pads = [HOUSE.helipad, CAPITAL.helipad, AIRPORT.helicopterSlot, ...CITY_GARAGES.map(g => g.helipad)].map(s => [s, 10])
  const stands = [...STATE_ONE.stops, HOME_AIRFIELD.planeSlot, AIRPORT.planeSlot, ...Object.values(HOME_AIRFIELD.jetSlots), ...CAPITAL.aircraft, ...TOWERS.map(t => t.plane)].map(s => [s, 13])
  for (const [slot, r] of [...slots, ...pads, ...stands]) bad.push(...touching(slot.x, slot.z, r).map(hit => `stand ${slot.x}, ${slot.z}: ${hit}`))
  none(bad)
})
test('doors and parking bays stay free', () => {
  const bad = []
  for (const door of plan.doors) bad.push(...touching(door.x, door.z, 1.2).map(hit => `door: ${hit}`))
  for (const bay of [...plan.parking, ...air.parking]) bad.push(...touching(bay.x, bay.z, 2).map(hit => `bay: ${hit}`))
  none(bad)
})
test('the twelve security cars still find their places at home', () => {
  const people = { createOfficer: () => ({ object: new Group(), update() {}, dispose() {} }) }, car = () => { const g = new Group(); g.userData = { dims: { length: 5.4, width: 2.1, height: 2.4 } }; return g }
  const guards = createGuards({ scene: new Scene(), map, colliders, people, makePolice: car, makeSuv: car }); guards.setCount(12); assert.equal(guards.state.count, 12)
  // Soldiers stand and walk where nothing is in the way, also with those cars there.
  const bad = [], any = () => true
  for (const site of SITES) {
    for (const p of site.posts) bad.push(...touching(p.x, p.z, .35, any).map(hit => `post of ${site.id} ${p.x}, ${p.z}: ${hit}`))
    for (const way of site.patrols) for (let i = 1; i < way.length; i++) { const [a, b] = [way[i - 1], way[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])); for (let k = 0; k <= n; k++) bad.push(...touching(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, .75, any).map(hit => `patrol of ${site.id}: ${hit}`)) }
  }
  guards.destroy(); none(bad)
})
test('geometry is finite and small', () => {
  let total = 0
  for (const zone of plan.zones.values()) if (zone.region === 'security') for (const g of Object.values(zone.sets)) if (g) { total += g.triangles; assert.ok(g.pos.subarray(0, g.v * 3).every(Number.isFinite)) }
  assert.ok(total > 20000 && total < 160000, `${total} triangles`); console.log(`${total} triangles`)
})
