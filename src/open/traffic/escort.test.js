import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createCar } from '../cars/drive.js'
import { createColliders } from '../core/colliders.js'
import { createWorldMap } from '../core/worldMap.js'
import { createAutopilot } from './autopilot.js'
import { createEscort } from './escort.js'
import { createTraffic } from './traffic.js'

const map = createWorldMap(), dt = 1 / 60
const dims = { length: 4.8, width: 1.9, height: 1.55, wheelbase: 2.8, track: 1.6, wheelRadius: .34 }
const model = () => ({ position: {}, rotation: {}, userData: { dims } })

function world() {
  const scene = new THREE.Scene(), colliders = createColliders()
  // The estate entrance and terminal flank the two real off-road approaches.
  for (const [x0, x1] of [[-824, -790.5], [-779.3, -744]]) {
    colliders.addBox({ x: (x0 + x1) / 2, z: 657.2, hx: (x1 - x0) / 2, hz: .3 })
  }
  for (const x of [-789.9, -779.9]) colliders.addBox({ x, z: 657.2, hx: .6, hz: .6 })
  colliders.addCircle({ x: -764, z: 681, r: 5.9 })
  colliders.addBox({ x: 612, z: 1311, hx: 72, hz: 15 })
  let wall = 0, contact = 0

  const emit = (type, e) => {
    if (type !== 'impact') return
    if (e.kind === 'static') wall = Math.max(wall, e.speed)
    if (e.kind === 'vehicle' && [e.body?.kind, e.other?.kind].includes('escort') && [e.body, e.other].includes(car)) {
      contact = Math.max(contact, e.speed)
    }
  }
  const traffic = createTraffic({ scene, map, colliders, emit, count: 0, models: [{ id: 'sedan', dims, make: () => new THREE.Group() }] })
  const car = createCar({ map, colliders, emit })
  const escort = createEscort({
    scene: { add: (...objects) => objects.filter(o => o.isObject3D).forEach(o => scene.add(o)), remove: (...objects) => objects.filter(o => o.isObject3D).forEach(o => scene.remove(o)) },
    map, colliders, traffic, emit, makePolice: model, makeSuv: model,
  })
  const pilot = createAutopilot({ map, network: traffic.network, colliders }), player = { mode: 'car', body: car }
  let cost = 0, frames = 0
  function sync() {
    Object.assign(player, { x: car.x, y: car.y, z: car.z, speed: Math.abs(car.speed), vx: car.vx, vz: car.vz })
  }
  function frame() {
    sync(); traffic.update(dt, player)
    const start = performance.now()
    escort.update(dt, player, .8)
    cost += performance.now() - start; frames++
  }
  return { traffic, car, escort, pilot, player, sync, frame, get ms() { return cost / frames }, get wall() { return wall }, get contact() { return contact } }
}

test('chauffeur and ten escorts leave home, reach town, then reach the commercial airport', { timeout: 24000 }, () => {
  const w = world(), { car, escort, pilot, player, traffic } = w
  car.place(-808, 715.6, 0); w.sync()
  assert.ok(pilot.start(car, 'town'))
  escort.setRoute(pilot.route)
  assert.ok(escort.start(player))
  assert.equal(escort.state.count, 10)
  assert.equal(escort.state.loud, 7)
  let goodHighway = 0
  for (const goal of ['town', 'airport']) {
    if (goal !== 'town') assert.ok(pilot.start(car, goal))
    escort.setRoute(pilot.route)
    let elapsed = 0
    for (; elapsed < 340 && pilot.state.on; elapsed += dt) {
      car.update(dt, pilot.controls(dt, car, traffic.bodies, { escorted: true }))
      w.frame()
      const road = map.quickRoad(car.x, car.z)
      if (road?.road.id === 'highway' && road.dist < 10 && escort.units.every(u => Math.hypot(u.x - car.x, u.z - car.z) < 200 && (!u.front || u.arc > 0))) goodHighway++
    }
    console.log(goal, { elapsed, wall: w.wall, contact: w.contact, ms: w.ms })
    assert.ok(pilot.state.arrived, goal)
  }
  assert.ok(goodHighway > 0, 'formation holds at the highway crossing')
  assert.ok(w.wall < 3)
  assert.ok(w.contact < 2)
  assert.ok(w.ms < 1.5)
  escort.stop()
  assert.equal(escort.state.count, 0)
  escort.reset()
  assert.equal(traffic.units.length, 0)
  escort.destroy()
})

test('highway formation recovers after the player takes an unannounced turn-off', { timeout: 24000 }, () => {
  const w = world(), { car, escort, pilot, player, traffic } = w
  const road = map.roadById.highway
  const join = traffic.network.stops.get(road).find(stop => stop.node.roads.some(item => item.road.id === 'airport-road'))
  const dir = 1
  const put = s => {
    const p = map.roadPose(road, s, map.laneOffset(road, 1, dir))
    car.place(p.x, p.z, p.heading, 31)
    w.frame()
  }
  for (let s = join.s - 1050; s < join.s - 800; s += 31 * dt) put(s)
  assert.ok(escort.start(player))
  let good = 0
  for (let s = join.s - 800; s < join.s - 110; s += 31 * dt) {
    put(s)
    if (escort.units.every(u => Math.hypot(u.x - car.x, u.z - car.z) < 200 && (!u.front || u.arc > 0))) good++
  }
  assert.ok(good > 180, `highway formation held for ${good} frames`)
  assert.ok(pilot.start(car, 'airport'))
  let healed = false, elapsed = 0, turnTime = 0
  for (; elapsed < 46; elapsed += dt) {
    car.update(dt, pilot.controls(dt, car, traffic.bodies, { escorted: true }))
    w.frame()
    if (!turnTime && map.quickRoad(car.x, car.z)?.road.id !== 'airport-road') continue
    turnTime += dt
    if (turnTime < 1 || turnTime > 25) continue
    if (escort.units.every(u => Math.hypot(u.x - car.x, u.z - car.z) < 200 && (!u.front || u.arc > 3))) { healed = true; break }
  }
  console.log('highway turn-off', { good, turnTime, wall: w.wall, contact: w.contact, ms: w.ms })
  assert.ok(healed, 'the motorcade re-forms within 25 seconds')
  assert.ok(w.wall < 3)
  assert.ok(w.contact < 2)
  assert.ok(w.ms < 1.5)
  escort.destroy()
})





test('escort waits on foot, returns models to its pool, and dismisses on flight', { timeout: 24000 }, () => {
  const w = world(), { car, escort, player, traffic } = w
  car.place(-808, 705, 0); w.sync()
  player.mode = 'foot'; player.body = null; player.heading = 0
  assert.ok(escort.start(player))
  const models = new Set(escort.units.map(u => u.model))
  const positions = escort.units.map(u => [u.x, u.z])
  for (let i = 0; i < 120; i++) w.frame()
  assert.deepEqual(escort.units.map(u => [u.x, u.z]), positions)
  assert.equal(escort.state.loud.toFixed(1), '5.0')
  escort.reset()
  assert.equal(traffic.units.length, 0)
  assert.ok(escort.start(player))
  assert.ok(escort.units.every(u => models.has(u.model)))
  player.mode = 'heli'
  w.frame()
  assert.equal(escort.state.on, false)
  assert.ok(traffic.units.every(u => !u.siren))
  escort.destroy()
  assert.equal(traffic.units.length, 0)
})
