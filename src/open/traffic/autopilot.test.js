import test from 'node:test'
import assert from 'node:assert/strict'
import { createCar } from '../cars/drive.js'
import { createColliders } from '../core/colliders.js'
import { bodyOverlap } from '../core/dynamics.js'
import { createWorldMap } from '../core/worldMap.js'
import { createAutopilot } from './autopilot.js'
import { createNetwork } from './network.js'

const map = createWorldMap(), network = createNetwork(map), dt = 1 / 60

test('chauffeur plans each place and drives from the garage to town, the commercial airport, and home', { timeout: 24000 }, () => {
  const colliders = createColliders(), autopilot = createAutopilot({ map, network, colliders })
  let impact = 0
  const car = createCar({ map, colliders, emit(type, event) { if (type === 'impact') impact = Math.max(impact, event.speed) } })
  car.place(-808, 715.6, 0)
  for (const place of autopilot.places) {
    assert.ok(autopilot.start(car, place.id), place.name)
    assert.ok(autopilot.route.every(p => Number.isFinite(p.speed + p.escortSpeed + p.x + p.z)))
  }
  for (const destination of ['town', 'airport', 'home']) {
    assert.ok(autopilot.start(car, destination), destination)
    const end = autopilot.route.at(-1)
    let elapsed = 0, peak = 0
    for (; elapsed < 310 && autopilot.state.on; elapsed += dt) {
      car.update(dt, autopilot.controls(dt, car, [], { escorted: true }))
      peak = Math.max(peak, car.speed)
    }
    console.log(destination, { elapsed, peak, impact })
    assert.ok(autopilot.state.arrived, destination)
    assert.ok(Math.hypot(car.x - end.x, car.z - end.z) < 3.5)
    assert.ok(Math.abs(car.speed) < .45)
    assert.ok(impact < 3)
  }
})


test('chauffeur passes a stopped car when the opposite lane is clear', { timeout: 24000 }, () => {
  const colliders = createColliders(), pilot = createAutopilot({ map, network, colliders })
  const car = createCar({ map, colliders }), road = map.roadById['valley-road'], s = road.length * .54
  const lane = map.laneOffset(road, 0, 1), a = map.roadPose(road, s, lane)
  const obstacle = { ...map.roadPose(road, s + 42, lane), kind: 'traffic', vx: 0, vz: 0, hl: 2.35, hw: 1, height: 1.55 }
  car.place(a.x, a.z, a.heading, 12)
  assert.ok(pilot.start(car, map.roadPose(road, s + 125)))
  let passed = false
  for (let i = 0; i < 40 * 60 && pilot.state.on; i++) {
    car.update(dt, pilot.controls(dt, car, [car, obstacle]))
    assert.ok(!bodyOverlap(car, obstacle), 'the chauffeur keeps clear of the obstacle')
    const near = map.nearestRoad(car.x, car.z, 12, r => r === road)
    if (near && near.s > s + 48) passed = true
  }
  assert.ok(passed)
  assert.ok(pilot.state.arrived)
})

test('escorted chauffeur holds its highway lane at 40 m/s', { timeout: 24000 }, () => {
  const colliders = createColliders(), pilot = createAutopilot({ map, network, colliders })
  const car = createCar({ map, colliders }), road = map.roadById.highway
  let s = 0, longest = 0
  for (let i = 0; i < road.length; i += 30) {
    let score = Infinity
    for (let j = 0; j < 360; j += 12) score = Math.min(score, Math.sqrt(3.3 / Math.max(.0001, Math.abs(map.roadPose(road, i + j).curvature))))
    if (score > longest) { longest = score; s = i }
  }
  const lateral = map.laneOffset(road, 0, 1), a = map.roadPose(road, s, lateral)
  car.place(a.x, a.z, a.heading, 39)
  assert.ok(pilot.start(car, map.roadPose(road, s + 500)))
  let count = 0, error = 0, peak = 0
  for (let i = 0; i < 30 * 60 && pilot.state.on; i++) {
    car.update(dt, pilot.controls(dt, car, [], { escorted: true }))
    peak = Math.max(peak, car.speed)
    if (car.speed < 38) continue
    const nearest = map.nearestRoad(car.x, car.z, 15, r => r === road)
    count++
    const inner = Math.abs(nearest.lateral - lateral), outer = Math.abs(nearest.lateral - map.laneOffset(road, 1, 1))
    if (pilot.state.left > 110) error = Math.max(error, Math.min(inner, outer))
  }
  console.log('highway chauffeur', { peak, fastSeconds: count / 60, laneError: error })
  assert.ok(peak >= 40 && count > 180)
  assert.ok(error < .9)
  assert.ok(pilot.state.arrived)
})


