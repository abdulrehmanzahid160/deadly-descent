// Somebody always comes for the player: a car with a driver when there is a road close by, a helicopter anywhere else, a speedboat out
// on the water, or a 4x4 that is dropped by parachute. It uses the player's own vehicles that stand out of sight.
import * as THREE from 'three'
import { clamp, wrapAngle } from './core/noise.js'
import { PLAY_LIMIT } from './core/mapData.js'
import { flyHelicopter } from './aircraft/hover.js'
import { createAutopilot } from './traffic/autopilot.js'
import { createCanopy } from './parachute.js'

export const RIDES = [
  { id: 'car', name: 'SUV with a driver', text: 'Comes along the nearest road' },
  { id: 'sport', name: 'Sports car', text: 'Comes along the nearest road' },
  { id: 'heli', name: 'Helicopter', text: 'Lands beside you, anywhere' },
  { id: 'drop', name: '4x4 by parachute', text: 'Falls from the sky' },
]
const CARS = { car: ['state-suv', 'defender', 'eclass'], sport: ['ferrari', 'challenger'], drop: ['defender', 'state-suv'] }
const ROAD = 55, FAR_ROAD = 130 // Metres to the road for a car to come by itself, and when it is asked for.
const AWAY = 180, NEAR_BOAT = 90, WAIT = 170, LOST = 320 // A vehicle nearer than this is not taken, how long it waits, and how far one may walk away from it.
const ROPE = 7.5, HOLD = { throttle: 0, brake: 0, steer: 0, handbrake: true, boost: false }
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

/** vehicles(): all of them. current(): the one the player is in. busy(vehicle): something else moves it now. pose(vehicle): shows it. park(vehicle): back to its place.
 *  sendHome(vehicle): flies a helicopter away. onBoat(vehicle): the boat is beside the player. */
export function createPickup({ scene, map, colliders, traffic, people = null, vehicles, current = () => null, busy = () => false, pose, park, sendHome = park, play = () => {}, tell = () => {}, dust = () => {}, onBoat = () => {} }) {
  const state = { kind: null, phase: 'none', vehicle: null, left: 0 } // none, coming, landing, falling, there, hover.
  const pilot = createAutopilot({ map, network: traffic.network, colliders }), goal = {}, probe = {}, near = [], foot = { kind: 'person', hl: .45, hw: .45, height: 1.8 }, controls = { ...HOLD }
  const ladder = createLadder(); scene.add(ladder); let canopy = null, driver = null, site = null, time = 0, still = 0, folding = 0, seated = null
  const { heightAt } = map

  function free(vehicle, at) { return vehicle !== current() && !(vehicle.away > 0) && !busy(vehicle) && !vehicle.waiting && vehicle.item?.id !== 'limo' && gap(vehicle.body, at) > (vehicle.kind === 'boat' ? NEAR_BOAT : AWAY) }
  function pick(kind, at, ids = null) {
    const rank = v => ids ? ids.indexOf(v.item?.id) : v.id === 'heli-home' ? 0 : 1
    return vehicles().filter(v => v.kind === kind && free(v, at) && (!ids || ids.includes(v.item?.id))).sort((a, b) => rank(a) - rank(b) || gap(b.body, at) - gap(a.body, at))[0] || null
  }
  function take(vehicle) { vehicle.wrecked = 0; vehicle.awake = 2; vehicle.body.repair(); if ('siren' in vehicle.body) vehicle.body.siren = false }
  function begin(kind, vehicle, phase) { Object.assign(state, { kind, vehicle, phase, left: gap(vehicle.body, site || vehicle.body) }); time = still = 0; return true }

  // ---- places
  /** Flat, dry and open ground close by, for something that needs r metres around it, or null. */
  function openGround(at, r, { from = 12, to = 64, steep = .17 } = {}) {
    if (at.y - heightAt(at.x, at.z) > 2.5) return null // On a roof there is no way down.
    let best = null, cost = Infinity
    for (let d = from; d <= to; d += 5) for (let i = 0; i < 16; i++) {
      const a = (at.heading || 0) + (i + (d % 2) / 2) / 16 * Math.PI * 2, x = at.x + Math.sin(a) * d, z = at.z - Math.cos(a) * d
      if (d + 4 > cost) continue
      const ground = map.groundAt(x, z, probe), y = ground.y, road = map.nearestRoad(x, z, 24)
      if (ground.surface === 'water' || Math.abs(y - at.y) > 3 + d * .4) continue
      let low = y, high = y; for (let k = 0; k < 8; k++) { const h = heightAt(x + Math.sin(k * .785) * r * .7, z - Math.cos(k * .785) * r * .7); low = Math.min(low, h); high = Math.max(high, h) }
      const slope = (high - low) / (r * 1.4); if (slope > steep) continue
      Object.assign(goal, { x, y: y + .1, z }); if (colliders.pushCircle(goal, r, 6)) continue
      if (vehicles().some(v => gap(v.body, goal) < r + v.body.hl) || traffic.bodies.some(o => gap(o, goal) < r + o.hl)) continue
      const c = d + slope * 60 + (road && road.dist < road.road.halfWidth + r ? 26 : 0); if (c < cost) { cost = c; best = { x, y, z, slope } }
    }
    return best
  }
  /** Water deep enough for the boat on the whole way in, d metres long, and for some metres beyond. */
  function openWater(x, z, sin, cos, d, beyond) {
    for (let s = -beyond; s <= d; s += 5) for (const t of [-1.6, 1.6]) {
      const px = x - sin * s + cos * t, pz = z + cos * s + sin * t, level = map.waterAt(px, pz); if (level === null || level - heightAt(px, pz) < .75 || Math.max(Math.abs(px), Math.abs(pz)) > PLAY_LIMIT - 4) return false
      Object.assign(probe, { x: px, y: level - .5, z: pz }); if (colliders.pushCircle(probe, 1, 2)) return false
    }
    return true
  }

  // ---- sending
  function sendCar(kind, at, reach) {
    const road = map.nearestRoad(at.x, at.z, reach, item => !item.closed || item.length > 300), car = road && Math.abs(road.y - at.y) < 16 && pick('car', at, CARS[kind]); if (!car) return false
    const { body } = car, old = { x: body.x, z: body.z, heading: body.heading }, starts = []; take(car)
    for (const back of [150, 120, 95, 70]) for (const dir of [1, -1]) {
      const raw = road.s - dir * back; if (!road.road.closed && (raw < 6 || raw > road.road.length - 6)) continue
      const p = map.roadPose(road.road, map.wrapS(road.road, raw), map.laneOffset(road.road, road.road.lanes - 1, dir)); if (traffic.bodies.some(o => gap(o, p) < o.hl + 9)) continue
      starts.push({ x: p.x, z: p.z, heading: p.heading + (dir < 0 ? Math.PI : 0), cost: (traffic.hidden(p.x, p.z, p.y) ? 0 : 200) - back })
    }
    for (const p of starts.sort((a, b) => a.cost - b.cost)) {
      body.place(p.x, p.z, p.heading, 11); if (pilot.start(body, { x: at.x, z: at.z, name: 'you' }) === false) continue
      body.engineOn = true; site = { x: road.x, z: road.z }; sit(car); play('engineStart', { volume: .25 }); return begin(kind, car, 'coming')
    }
    body.place(old.x, old.z, old.heading); pose(car); return false
  }
  function sendHeli(at) {
    const heli = pick('heli', at); if (!heli) return false
    site = openGround(at, 7.2, { to: 47 }) || openGround(at, 6, { to: 60, steep: .24 }) // Nowhere to land: it comes overhead and lets a rope ladder down.
    const a = (at.heading || 0) + Math.PI + .7, x = at.x + Math.sin(a) * 360, z = at.z - Math.cos(a) * 360, { body } = heli
    take(heli); body.place(x, z, a + Math.PI); Object.assign(body, { y: Math.max(heightAt(x, z), at.y) + 62, vx: -Math.sin(a) * 45, vy: 0, vz: Math.cos(a) * 45, engine: 1, onGround: false })
    return begin('heli', heli, 'coming')
  }
  function sendDrop(at) {
    const car = pick('car', at, CARS.drop); if (!car) return false
    site = openGround(at, 4, { from: 11, to: 48, steep: .3 }); if (!site) return false
    canopy ??= createCanopy({ width: 15, chord: 5.4, cells: 21 }); scene.add(canopy.group); canopy.group.visible = true; canopy.group.children[1].visible = true
    take(car); const { body } = car; body.place(site.x, site.z, at.heading || 0); site.heading = body.heading; folding = 0; body.y = site.y + 105; play('flyby', { volume: .6, rate: .8 }); return begin('drop', car, 'falling')
  }
  /** A boat for somebody in deep water. */
  function sendBoat(at) {
    const boat = pick('boat', at), rim = PLAY_LIMIT - 12; if (!boat) return false
    const ax = clamp(at.x, -rim, rim), az = clamp(at.z, -rim, rim) // Not over the edge of the map.
    for (const [d, beyond] of [[80, 40], [58, 40], [38, 30], [58, 5], [38, 5]]) for (let i = 0; i < 16; i++) { // From behind first: it is nicer when it comes into view.
      const a = (at.heading || 0) + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 8, sin = Math.sin(a), cos = Math.cos(a), x = ax + cos * 2.3, z = az + sin * 2.3
      if (!openWater(x, z, sin, cos, d, beyond)) continue
      const { body } = boat; take(boat); body.place(x - sin * d, z + cos * d, a); if (gap(body, { x: x - sin * d, z: z + cos * d }) > 1) continue
      Object.assign(body, { vx: sin * 13, vz: -cos * 13, engine: .8 }); site = { x, z, sin, cos }; return begin('boat', boat, 'coming')
    }
    return false
  }
  const SEND = { car: at => sendCar('car', at, FAR_ROAD), sport: at => sendCar('sport', at, FAR_ROAD), heli: sendHeli, drop: sendDrop }
  const NEWS = { car: 'Your driver is on the way', sport: 'Your sports car is on the way', heli: 'Your helicopter is on the way', drop: 'Look up. Your 4x4 is coming down', boat: 'A speedboat is coming for you' }
  const SORRY = { car: 'There is no road close enough for a car', sport: 'There is no road close enough for a car', heli: 'All your helicopters are out', drop: 'No open ground here to drop a car' }

  /** kind: one of RIDES, or null for whatever fits the place. at: { x, y, z, heading }. */
  function call(kind, at) {
    if (state.phase !== 'none') release()
    const done = kind ? SEND[kind]?.(at) && kind : sendCar('car', at, ROAD) ? 'car' : sendHeli(at) ? 'heli' : sendDrop(at) ? 'drop' : null
    tell(done ? NEWS[done] : SORRY[kind] || 'Nobody can reach you here'); return !!done
  }
  function callBoat(at) { if (state.phase !== 'none') release(); const done = sendBoat(at); if (done) tell(NEWS.boat); return done }
  /** One of the player's own vehicles stands right here already. */
  const stranded = at => !vehicles().some(v => v !== state.vehicle && !v.wrecked && !(v.away > 0) && v.body.onGround !== false && v.kind !== 'boat' && gap(v.body, at) < 45)

  // ---- the driver
  function sit(car) {
    if (!people) return
    driver ??= people.createGuard?.(1) || people.createCivilian(0); if (!driver.object.parent) scene.add(driver.object)
    seated = { car, aside: false }; driver.stop(); driver.passenger = false; driver.object.visible = true; place(); driver.play('drive')
  }
  function place() { const { car, aside } = seated, { x, y, z } = car.seat; driver.placeAtCar(car.model, 'drive', { x: aside ? -x : x, z, hip: Math.max(.2, y - .7) }) }
  function showDriver(dt, escorted) {
    if (!seated) return
    const { car } = seated; if (car === current() && !seated.aside) { seated.aside = true; driver.stop(); driver.passenger = true; place(); driver.play('drive') } // Moves over when the player takes the wheel.
    driver.object.visible = !(escorted && car === current()) && car.model.visible; if (!driver.object.visible) return
    place(); driver.setMotion(0, { turning: seated.aside ? 0 : (car.body.steerAngle || 0) * 2 }); driver.update(dt)
  }
  function dismissDriver() { seated = null; if (driver) driver.object.visible = false }

  // ---- on the way
  const has = vehicle => vehicle === state.vehicle && state.phase !== 'none'
  function there(text) { state.phase = 'there'; time = 0; if (text) tell(text) }
  const STEP = {
    car(dt, { body }, at) {
      if (state.phase === 'there') { body.update(dt, HOLD); return }
      near.length = 0; for (const o of traffic.bodies) near.push(o); near.push(Object.assign(foot, { x: at.x, y: at.y, z: at.z, vx: at.vx || 0, vz: at.vz || 0 }))
      body.update(dt, pilot.controls(dt, body, near)); still = Math.abs(body.speed) < .5 ? still + dt : 0
      if (pilot.state.arrived || still > 1 && gap(body, site) < 16 || still > 6 && gap(body, at) < 45 || time > 60) { pilot.stop('arrived'); play('horn', { volume: .35 }); there('Your car is here. Press F to get in') }
    },
    heli(dt, { body, name }, at) {
      if (state.phase === 'there') { body.engine = 1; body.idle?.(dt); return }
      const over = site || at, height = site ? site.y : at.y
      if (state.phase === 'landing') {
        flyHelicopter(body, dt, { x: site.x, y: site.y - 1, z: site.z, heading: body.heading }, map, { low: true, pull: 5 })
        if (body.y <= site.y + .06) { const { heading } = body; body.place(site.x, site.z, heading); body.engine = 1; play('thump', { volume: .25 }); there(`${name} is waiting. Press F to get in`) }
        body.idle?.(dt); return
      }
      const d = flyHelicopter(body, dt, { x: over.x, z: over.z, y: height + (site ? 9 : ROPE), heading: body.heading }, map, { top: 52, low: gap(body, over) < 60 })
      if (site ? d < 1.6 && Math.hypot(body.vx, body.vz) < 1.6 : false) state.phase = 'landing'
      if (!site && state.phase !== 'hover' && d < 2 && Math.abs(body.y - height - ROPE) < 1) { state.phase = 'hover'; time = 0; tell('No place to land. Press F to climb the rope ladder') }
      body.idle?.(dt)
    },
    drop(dt, { body, model }) {
      if (state.phase === 'there') { body.update(dt, HOLD); return }
      const up = Math.max(0, body.y - site.y), sway = Math.sin(time * 1.1) * Math.min(1, up / 25); body.y -= Math.min(up + .01, (4.2 + Math.min(6, up * .09)) * dt); body.vx = body.vz = 0
      if (up <= .02) {
        body.place(site.x, site.z, site.heading); play('thump', { volume: .9 }); play('crash', { volume: .15 }); folding = 3; for (let i = 0; i < 14; i++) dust(site.x + Math.sin(i * .9) * 1.8, site.y + .1, site.z + Math.cos(i * .9) * 2.2, 1.6, 'grass', Math.sin(i * .9) * 2.5, Math.cos(i * .9) * 2.5)
        canopy.group.children[1].visible = false; there('Your 4x4 is down. Press F to get in'); return
      }
      pose(state.vehicle); model.position.set(site.x + sway * 1.4, body.y, site.z); model.rotation.set(sway * .05, -site.heading + Math.sin(time * .4) * .3 * Math.min(1, up / 40), sway * .07)
      const k = Math.min(1, time / 1.1); canopy.group.position.set(model.position.x, body.y + 1.9, site.z); canopy.group.rotation.set(0, -site.heading, sway * .1); canopy.group.scale.set(.15 + .85 * k, .5 + .5 * k, .25 + .75 * k)
      return true
    },
    boat(dt, vehicle, at) {
      const { body } = vehicle; if (state.phase === 'there') { body.update(dt, { throttle: 0, brake: body.speed > .6 ? 1 : 0, steer: 0 }); return }
      const rim = PLAY_LIMIT - 12, x = clamp(at.x, -rim, rim) + site.cos * 2.3, z = clamp(at.z, -rim, rim) + site.sin * 2.3, sin = Math.sin(body.heading), cos = Math.cos(body.heading), dx = x - body.x, dz = z - body.z, along = dx * sin - dz * cos
      const want = clamp(Math.sqrt(6 * Math.max(0, along - 1)), 0, 14), turn = along > 7 ? wrapAngle(Math.atan2(dx, -dz) - body.heading) : 0
      controls.throttle = clamp((want - body.speed) * .4, 0, 1); controls.brake = body.speed > want + .6 ? clamp((body.speed - want) * .6, 0, 1) : 0; controls.steer = clamp(turn * 3, -1, 1); body.update(dt, controls)
      if (along < 2.6 && Math.abs(body.speed) < 2 || time > 20) { there(''); onBoat(vehicle) }
    },
  }
  STEP.sport = STEP.car
  /** Instead of the vehicle's own update while it is on its way or waits with a running rotor. */
  function step(vehicle, dt, at) {
    time += dt; vehicle.awake = 2; state.left = gap(vehicle.body, at)
    if (!STEP[state.kind](dt, vehicle, at)) pose(vehicle)
    if (state.phase === 'there' || state.phase === 'hover' ? time > WAIT || state.left > LOST : time > 90) release()
  }
  /** It waits no longer: the helicopter flies off, a car stays where it is. */
  function release() {
    const { vehicle, kind, phase } = state; if (!vehicle) return
    Object.assign(state, { kind: null, phase: 'none', vehicle: null }); pilot.stop('done'); ladder.visible = false
    if (vehicle === current()) return
    if (kind === 'heli') sendHome(vehicle)
    else if (phase !== 'there') { if (canopy) canopy.group.visible = false; park(vehicle); if (seated?.car === vehicle) dismissDriver() }
  }
  /** The helicopter that hangs over the player with its ladder down, if it can be reached. */
  const hatch = at => state.phase === 'hover' && gap(state.vehicle.body, at) < 4.5 ? state.vehicle : null

  /** Every step, after the vehicles. escorted: the motorcade brings its own driver. */
  function update(dt, at, { escorted = false } = {}) {
    if (state.vehicle && state.vehicle === current()) { Object.assign(state, { kind: null, phase: 'none', vehicle: null }); pilot.stop('done') }
    ladder.visible = state.phase === 'hover'
    if (ladder.visible) { const { body } = state.vehicle; ladder.position.set(body.x + Math.cos(body.heading) * 1.25, body.y + .4, body.z + Math.sin(body.heading) * 1.25); ladder.rotation.set(Math.sin(time * 1.3) * .03, -body.heading, Math.sin(time * .9) * .05) }
    if (folding > 0 && site) { // The big parachute sinks to the ground behind the car.
      folding -= dt; const k = 1 - Math.max(0, folding - 1) / 2, { group } = canopy; group.visible = folding > 0; group.rotation.x = -k * .3; group.scale.set(1 - .25 * k, Math.max(.04, 1 - k), 1); group.position.x -= Math.sin(site.heading) * dt * 2.6; group.position.z += Math.cos(site.heading) * dt * 2.6; group.position.y = Math.max(site.y + .1, group.position.y - dt * 1.1)
    }
    if (seated && gap(seated.car.body, at) > 500) dismissDriver()
    showDriver(dt, escorted)
  }
  const NAMES = { car: 'Your driver', sport: 'Your sports car', heli: 'Helicopter', drop: '4x4', boat: 'Speedboat' }
  /** One line for the screen, or null. */
  function hud() {
    if (state.phase === 'none') return null
    const metres = Math.round(state.left / 10) * 10, waits = state.phase === 'there' || state.phase === 'hover'; if (waits && state.left < 14) return null
    return `${NAMES[state.kind]} ${waits ? 'is waiting' : 'is coming'}, ${metres} m`
  }
  function clear() {
    Object.assign(state, { kind: null, phase: 'none', vehicle: null }); pilot.stop('done'); ladder.visible = false; folding = 0; site = null; dismissDriver(); if (canopy) canopy.group.visible = false
  }
  return {
    state, call, callBoat, stranded, has, step, update, release, hatch, hud, clear, openGround,
    /** Where it stands or will stand, for the map. */
    get spot() { return state.phase === 'none' ? null : state.phase === 'there' ? state.vehicle.body : site },
    destroy() { clear(); scene.remove(ladder); ladder.traverse(part => { part.geometry?.dispose(); part.material?.dispose() }); canopy?.destroy(); driver?.dispose?.() },
  }
}

function createLadder() {
  const group = new THREE.Group(), points = [], length = ROPE + .3
  for (const x of [-.2, .2]) points.push(x, 0, 0, x, -length, 0)
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3)), rungs = Math.floor(length / .34)
  const steps = new THREE.InstancedMesh(new THREE.BoxGeometry(.42, .035, .05), new THREE.MeshStandardMaterial({ color: 0xd8c9a0, roughness: .8 }), rungs), m = new THREE.Matrix4()
  for (let i = 0; i < rungs; i++) steps.setMatrixAt(i, m.makeTranslation(0, -.3 - i * .34, 0))
  steps.frustumCulled = false; group.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0x2c2a26 })), steps); group.visible = false
  return group
}
