import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createColliders } from '../src/open/core/colliders.js'
import { createCar } from '../src/open/cars/drive.js'
import { createAutopilot } from '../src/open/traffic/autopilot.js'
import { createClearway } from '../src/open/traffic/clearway.js'
import { createEscort } from '../src/open/traffic/escort.js'
import { createOverwatch } from '../src/open/traffic/overwatch.js'
import { createTraffic } from '../src/open/traffic/traffic.js'

const map = createWorldMap(), DT = 1 / 60
const dims = { length: 4.8, width: 1.9, height: 1.55, wheelbase: 2.8, track: 1.6, wheelRadius: .34 }
/** A whole motorcade trip in ordinary traffic. */
function trip(from, goal, { seconds = 260, clear = true } = {}) {
  const real = new THREE.Scene(), objects = list => list.filter(item => item.isObject3D), scene = { add: (...o) => objects(o).forEach(x => real.add(x)), remove: (...o) => objects(o).forEach(x => real.remove(x)) }
  const colliders = createColliders(), hits = { me: 0, hard: 0 }, model = () => ({ position: {}, rotation: {}, userData: { dims } }); let car = null
  const emit = (type, e) => { if (type === 'impact' && e.speed > 1.5) { if (e.body === car || e.other === car) hits.me++; if (e.speed > 9) hits.hard++ } }
  const traffic = createTraffic({ scene: real, map, colliders, emit, count: 22, models: [{ id: 'sedan', dims, make: () => new THREE.Group() }] }); car = createCar({ map, colliders, emit })
  const escort = createEscort({ scene, map, colliders, traffic, emit, makePolice: model, makeSuv: model }), pilot = createAutopilot({ map, network: traffic.network, colliders }), clearway = clear ? createClearway({ scene, map, colliders, traffic, makePolice: model }) : null
  const player = { mode: 'car', body: car, parked: [], escorted: true }, place = pilot.places.find(p => p.id === from), near = map.nearestRoad(place.x, place.z, 200), start = map.roadPose(near.road, near.s, map.laneOffset(near.road, near.road.lanes - 1, 1)); car.place(start.x, start.z, start.heading)
  const sync = () => Object.assign(player, { x: car.x, y: car.y, z: car.z, speed: Math.abs(car.speed), vx: car.vx, vz: car.vz, heading: car.heading }), ahead = body => traffic.bodies.filter(o => { if (o.kind !== 'escort') return true; const c = Math.max(0, body.speed - (o.vx * Math.sin(body.heading) - o.vz * Math.cos(body.heading))); return Math.hypot(o.x - body.x, o.z - body.z) <= body.hl + o.hl + 2 + c * .4 + c * c / 11 })
  sync(); assert.ok(pilot.start(car, goal)); escort.setRoute(pilot.route); escort.start(player)
  const seen = { stood: 0, posts: 0, parked: 0, inTheWay: 0 }; let t = 0
  for (; t < seconds && pilot.state.on; t += DT) {
    car.update(DT, pilot.controls(DT, car, ahead(car), { escorted: true, cleared: clear })); sync()
    clearway?.update(DT, player, { on: true, route: pilot.route, left: pilot.state.left, units: escort.units }); traffic.update(DT, player); escort.update(DT, player, 0, clear)
    if (t > 8 && pilot.state.left > 60 && car.speed < 1) seen.stood += DT
    if (clearway) { seen.posts = Math.max(seen.posts, clearway.posts.length); seen.parked = Math.max(seen.parked, traffic.cars.filter(c => c.parked).length); for (const u of clearway.posts) if (Math.hypot(u.x - car.x, u.z - car.z) < 2.6) seen.inTheWay++ }
  }
  return { t, arrived: pilot.state.arrived, hits, seen, traffic, clearway, player, escort, scene: real }
}

test('the motorcade drives to the airport without having to stop, past cars that wait at the roadside', () => {
  const { t, arrived, hits, seen, traffic, clearway, player } = trip('town', 'airport')
  console.log(`# ${t.toFixed(0)} s, stood ${seen.stood.toFixed(1)} s, ${seen.posts} police posts, up to ${seen.parked} cars at the side, touched ${hits.me}`)
  assert.ok(arrived); assert.ok(seen.stood < 4, 'it had to stop'); assert.ok(seen.posts > 0 && seen.posts <= 8); assert.ok(seen.parked > 0); assert.equal(seen.inTheWay, 0); assert.ok(hits.me <= 2 && hits.hard === 0)
  // Afterwards everybody drives on, and the police leave.
  for (let i = 0; i < 60 * 25; i++) { clearway.update(DT, player, { on: false }); traffic.update(DT, player) }
  assert.equal(clearway.posts.length, 0); assert.equal(traffic.cars.filter(c => c.parked).length, 0); assert.ok(traffic.cars.some(c => c.speed > 5)); clearway.destroy()
})
test('a state car with its siren only clears the road, without police posts', () => {
  const real = new THREE.Scene(), colliders = createColliders(), traffic = createTraffic({ scene: real, map, colliders, count: 22, models: [{ id: 'sedan', dims, make: () => new THREE.Group() }] }), clearway = createClearway({ scene: real, map, colliders, traffic, makePolice: () => new THREE.Group() })
  const road = map.roadById.highway, body = { kind: 'car', hl: 2.4, hw: .95, height: 1.5, mass: 1500, heading: 0, yawRate: 0, y: 0, vx: 0, vz: 0 }, player = { mode: 'car', body, parked: [] }; let parked = 0
  for (let i = 0; i < 60 * 30; i++) { const p = map.roadPose(road, 400 + i / 60 * 14, map.laneOffset(road, 0, 1)); Object.assign(body, { x: p.x, y: p.y, z: p.z, heading: p.heading, vx: Math.sin(p.heading) * 14, vz: -Math.cos(p.heading) * 14 }); Object.assign(player, { x: p.x, y: p.y, z: p.z, heading: p.heading, vx: body.vx, vz: body.vz, speed: 14 }); clearway.update(DT, player, { on: true, full: false }); traffic.update(DT, player); parked = Math.max(parked, traffic.cars.filter(c => c.parked).length) }
  assert.equal(clearway.posts.length, 0); assert.ok(parked > 0); clearway.reset(); assert.equal(clearway.spans.length, 0); clearway.destroy()
})
test('the helicopter joins the motorcade, stays above it and leaves again', async () => {
  const scene = new THREE.Scene(), body = { kind: 'heli', model: new THREE.Group(), applyToModel() { this.model.position.set(this.x, this.y, this.z) } }, sky = createOverwatch({ scene, map, makeHeli: async () => body })
  const road = map.roadById.highway, player = { mode: 'car' }; let low = Infinity, far = 0, steep = 0, s = 300
  const drive = (speed, options) => { s += speed * DT; const p = map.roadPose(road, s); Object.assign(player, { x: p.x, y: p.y, z: p.z, heading: p.heading, vx: Math.sin(p.heading) * speed, vz: -Math.cos(p.heading) * speed, speed }); sky.update(DT, player, options) }
  drive(20, { on: true, night: 1 }); await new Promise(resolve => setTimeout(resolve, 5))
  for (let i = 0; i < 60 * 40; i++) { drive(24, { on: true, night: 1 }); low = Math.min(low, body.y - map.heightAt(body.x, body.z)); if (i > 60 * 18) { const d = Math.hypot(body.x - player.x, body.z - player.z); far = Math.max(far, d); steep = Math.max(steep, (body.y - player.y) / d) } }
  console.log(`# never lower than ${low.toFixed(0)} m, never farther than ${far.toFixed(0)} m, at most ${(Math.atan(steep) * 57.3).toFixed(0)} degrees up`); assert.ok(sky.state.here && low > 12 && far < 200 && steep < .25); assert.ok(sky.light.beam.visible)
  for (let i = 0; i < 60 * 30; i++) drive(0, { on: true, night: 0 }); assert.ok(Math.hypot(body.x - player.x, body.z - player.z) < 90); assert.equal(sky.light.beam.visible, false)
  for (let i = 0; i < 60 * 16; i++) drive(0, { on: false }); assert.equal(sky.state.here, false); assert.equal(body.model.visible, false); sky.destroy()
})
