import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createColliders } from '../src/open/core/colliders.js'
import { seeded } from '../src/open/core/noise.js'
import { BOATS, HOUSE, LAKE, PLACES } from '../src/open/core/mapData.js'
import { createCar, TUNINGS } from '../src/open/cars/drive.js'
import { createHeliSim } from '../src/open/aircraft/heli-sim.js'
import { createBoatSim } from '../src/open/boats/boat-sim.js'
import { createNetwork } from '../src/open/traffic/network.js'
import { RIDES, createPickup } from '../src/open/pickup.js'

const map = createWorldMap(), network = createNetwork(map), DT = 1 / 30
const DIMS = { length: 4.7, width: 1.9, height: 1.8, wheelbase: 2.8, track: 1.6 }
function setup() {
  const scene = new THREE.Scene(), colliders = createColliders(), said = [], vehicles = [], sent = [], boarded = []
  const add = (id, kind, body, slot, item = null) => { body.place(slot.x, slot.z, slot.heading || 0); vehicles.push({ id, name: id, kind, body, item, model: new THREE.Group(), slot, seat: { x: -.4, y: 1.2, z: 0 } }) }
  const car = tuning => createCar({ map, colliders, emit() {}, dims: DIMS, tuning: TUNINGS[tuning] })
  add('defender', 'car', car('suv'), HOUSE.carSlots[1], { id: 'defender' }); add('ferrari', 'car', car('super'), HOUSE.carSlots[0], { id: 'ferrari' })
  add('heli-home', 'heli', createHeliSim({ map, colliders, emit() {} }), HOUSE.helipad)
  for (const slot of BOATS) add(slot.id, 'boat', createBoatSim({ map, colliders }).body, slot)
  let current = null
  const pickup = createPickup({
    scene, map, colliders, vehicles: () => vehicles, current: () => current, traffic: { network, bodies: [], hidden: () => true }, tell: text => said.push(text),
    pose: v => v.model.position.set(v.body.x, v.body.y, v.body.z), park: v => { v.body.place(v.slot.x, v.slot.z, v.slot.heading || 0); v.parked = true }, sendHome: v => { v.away = 14; sent.push(v) }, onBoat: v => boarded.push(v),
  })
  /** Runs until it stands beside the player, or the time is up. Returns the seconds. */
  const run = (at, limit = 70) => { let t = 0; for (; t < limit && !['there', 'hover', 'none'].includes(pickup.state.phase); t += DT) { pickup.step(pickup.state.vehicle, DT, at); pickup.update(DT, at) } return t }
  return { pickup, vehicles, said, sent, boarded, run, colliders, get(id) { return vehicles.find(v => v.id === id) }, drive(v) { current = v } }
}
const on = (x, z, heading = 0) => ({ x, y: map.heightAt(x, z), z, heading, vx: 0, vz: 0 })
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

test('something reaches the player wherever they come down', () => {
  const random = seeded(77), count = {}; let slowest = 0, farthest = 0
  for (let n = 0; n < 26; n++) {
    let at; do at = on((random() - .5) * 3400, (random() - .5) * 3400, random() * 6); while (map.groundAt(at.x, at.z).surface === 'water')
    const { pickup, run } = setup(); assert.ok(pickup.call(null, at), 'nobody came'); const { kind } = pickup.state, t = run(at), { phase, vehicle } = pickup.state, d = gap(vehicle.body, at)
    count[`${kind} ${phase}`] = (count[`${kind} ${phase}`] || 0) + 1; slowest = Math.max(slowest, t); farthest = Math.max(farthest, d)
    assert.ok(phase === 'there' || phase === 'hover', `${kind} at ${at.x.toFixed()}, ${at.z.toFixed()} is still ${phase} after ${t.toFixed()} s, ${d.toFixed()} m away`)
    assert.ok(vehicle.body.health > (kind === 'car' ? 90 : .9), 'it arrived damaged')
  }
  console.log(`# ${JSON.stringify(count)}, slowest ${slowest.toFixed(0)} s, farthest ${farthest.toFixed(0)} m`)
  assert.ok(slowest < 55 && farthest < 95)
})
test('beside a road the car comes with its own wheels on the ground, and waits', () => {
  const { pickup, run, said, get } = setup(), road = map.roadById.highway, p = map.roadPose(road, 900, 22), at = on(p.x, p.z)
  assert.ok(pickup.call(null, at)); assert.equal(pickup.state.kind, 'car'); assert.ok(gap(get('defender').body, at) > 60)
  const t = run(at), { body } = get('defender'); console.log(`# the car took ${t.toFixed(0)} s and stands ${gap(body, at).toFixed(0)} m away`)
  assert.equal(pickup.state.phase, 'there'); assert.ok(gap(body, at) < 40 && Math.abs(body.speed) < .6 && t < 30); assert.match(said.at(-1), /Press F/)
})
test('a helicopter lands upright and keeps its rotor turning, and flies off when nobody gets in', () => {
  const { pickup, run, get, sent } = setup(), at = on(PLACES[0].x + 30, -1200)
  assert.ok(pickup.call('heli', at)); run(at); const { body } = get('heli-home'); assert.ok(['there', 'hover'].includes(pickup.state.phase)); assert.equal(body.engine, 1); assert.ok(Math.abs(body.pitch) < .2 && Math.abs(body.roll) < .2)
  const far = { ...at, x: at.x + 400 }; pickup.step(get('heli-home'), DT, far); assert.equal(pickup.state.phase, 'none'); assert.deepEqual(sent, [get('heli-home')])
})
test('on a roof there is only the rope ladder', () => {
  const { pickup, run, get } = setup(), at = on(300, 300); at.y += 12
  assert.equal(pickup.openGround(at, 6), null); assert.ok(pickup.call('heli', at)); run(at); assert.equal(pickup.state.phase, 'hover')
  assert.equal(pickup.hatch(at), get('heli-home')); assert.ok(get('heli-home').body.y > at.y + 5); pickup.step(get('heli-home'), DT, at)
  get('heli-home').body.onGround = false; assert.equal(pickup.hatch({ ...at, x: at.x + 20 }), null)
})
test('the 4x4 comes down on its parachute and can be driven', () => {
  const { pickup, run, get, drive } = setup(), road = map.roadById.highway, p = map.roadPose(road, 900, 40), at = on(p.x, p.z); assert.ok(pickup.call('drop', at)); assert.ok(get('defender').body.y > at.y + 60)
  const t = run(at), car = get('defender'); console.log(`# down after ${t.toFixed(0)} s`); assert.equal(pickup.state.phase, 'there'); assert.ok(t > 6 && t < 25 && gap(car.body, at) < 50)
  for (let i = 0; i < 60; i++) pickup.step(car, DT, at); assert.ok(Math.abs(car.body.y - map.heightAt(car.body.x, car.body.z)) < .6)
  drive(car); pickup.update(DT, at); assert.equal(pickup.state.phase, 'none'); assert.equal(pickup.has(car), false)
})
test('a speedboat comes to somebody in the lake, and not to somebody on land', () => {
  const { pickup, run, boarded } = setup(), at = { ...on(LAKE.x, LAKE.z), y: LAKE.y - 1.3 }
  assert.ok(pickup.callBoat(at)); const t = run(at, 25); assert.equal(boarded.length, 1); console.log(`# on board after ${t.toFixed(0)} s, ${gap(boarded[0].body, at).toFixed(1)} m away`); assert.ok(gap(boarded[0].body, at) < 7)
  // The sea and the lake, from the beach out to where the map ends.
  const random = seeded(5); let wet = 0, met = 0
  while (wet < 40) {
    const x = (random() - .5) * 3600, z = wet % 4 ? 1500 + random() * 420 : LAKE.z + (random() - .5) * 2 * LAKE.rz, px = wet % 4 ? x : LAKE.x + (random() - .5) * 2 * LAKE.rx, level = map.waterAt(px, z); if (level === null || level - map.heightAt(px, z) < 1) continue
    wet++; const s = setup(), here = { x: px, y: level - 1.3, z, heading: random() * 6, vx: 0, vz: 0 }; if (!s.pickup.callBoat(here)) continue
    s.run(here, 25); if (s.boarded.length && gap(s.boarded[0].body, here) < 7) met++
  }
  console.log(`# ${met} of ${wet} swimmers were picked up`); assert.ok(met >= 38)
  assert.equal(pickup.callBoat(on(HOUSE.spawn.x, HOUSE.spawn.z)), false)
})
test('nothing is sent when an own car stands right there', () => {
  const { pickup, get } = setup(), { body } = get('ferrari'); assert.equal(pickup.stranded(on(body.x + 5, body.z)), false); assert.equal(pickup.stranded(on(900, -900)), true); assert.ok(RIDES.length >= 4)
})
