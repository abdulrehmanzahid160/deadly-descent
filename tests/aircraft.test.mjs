import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createColliders } from '../src/open/core/colliders.js'
import { AIRPORT, HOME_AIRFIELD, LAKE, PLAY_LIMIT } from '../src/open/core/mapData.js'
import { clamp, seeded, wrapAngle } from '../src/open/core/noise.js'
import { createPlaneSim } from '../src/open/aircraft/plane-sim.js'

const map = createWorldMap(), DT = 1 / 60
function world() {
  const events = [], colliders = createColliders(), plane = createPlaneSim({ map, colliders, emit: (type, data) => events.push({ type, ...data }) })
  return { plane, colliders, events, crashes: () => events.filter(e => e.type === 'crashed').length }
}
/** Runs until done(plane, seconds) is true; returns the time taken, or fails. */
function until(plane, limit, input, done, what) {
  for (let i = 0; i < limit / DT; i++) { plane.update(DT, typeof input === 'function' ? input(plane, i * DT) : input); if (done(plane, i * DT)) return i * DT }
  assert.fail(`${what}: not reached in ${limit} s (x ${plane.x.toFixed(0)} z ${plane.z.toFixed(0)} y ${plane.y.toFixed(1)} V ${plane.airspeed.toFixed(1)}${plane.crashed ? ' crashed' : ''})`)
}
const run = (plane, seconds, input) => { for (let i = 0; i < seconds / DT; i++) plane.update(DT, typeof input === 'function' ? input(plane, i * DT) : input) }
const aim = (plane, x, z) => wrapAngle(Math.atan2(x - plane.x, -(z - plane.z)) - plane.heading)
function taxi(plane, points) {
  for (const [x, z] of points) until(plane, 60, p => {
    const off = aim(p, x, z), want = Math.abs(off) > .5 ? 2.5 : 7
    return { roll: clamp(off * 2, -1, 1), throttle: clamp((want - p.airspeed) * .4 + (.3 - p.throttle), -1, 1), brake: p.airspeed > want + 2 ? .5 : 0 }
  }, p => Math.hypot(x - p.x, z - p.z) < 4, `taxi to ${x},${z}`)
}
/** Lines up, then full power, pulling at 95 km/h as a player would. Returns the length of the take-off roll. */
function takeOff(plane, runway, east) {
  const heading = east ? runway.heading : runway.heading + Math.PI
  until(plane, 40, p => ({ throttle: p.throttle > .28 ? -1 : 1, roll: clamp(wrapAngle(heading - p.heading) * 2.5, -1, 1) }), p => Math.abs(wrapAngle(heading - p.heading)) < .03, 'line up')
  until(plane, 10, { throttle: -1, brake: 1 }, p => p.airspeed < .3, 'hold')
  const x = plane.x, far = runway.x + (east ? 1 : -1) * runway.length / 2
  until(plane, 40, p => ({ throttle: 1, pitch: p.airspeed > 26.4 ? 1 : 0, roll: clamp(aim(p, far, runway.z) * 4, -1, 1) }), p => !p.onGround, 'lift off')
  const roll = Math.abs(plane.x - x), left = Math.abs(far - plane.x)
  assert.ok(Math.abs(plane.z - runway.z) < runway.width / 2, 'stayed on the runway')
  return { roll, left, speed: plane.airspeed * 3.6 }
}
function climbAway(plane, seconds = 15) {
  const y = plane.y
  run(plane, seconds, p => ({ throttle: 1, pitch: p.pitch < .16 ? .4 : 0 }))
  assert.ok(!plane.crashed && plane.y > y + 25, `climbed ${(plane.y - y).toFixed(0)} m`)
}
/** Puts the plane in the air, trimmed. */
function airborne(plane, x, y, z, heading, speed, throttle = .75) {
  plane.place(x, z, heading)
  Object.assign(plane, { y, vx: Math.sin(heading) * speed, vz: -Math.cos(heading) * speed, vy: 0, pitch: 0, engine: 1, throttle, altitude: 100 })
  run(plane, .5, {})
}
/** Flies down a 4 degree path to the near end of a runway, closes the throttle and brakes. Returns the landing roll. */
function land(plane, runway, east) {
  const s = east ? 1 : -1, near = runway.x - s * runway.length / 2, y0 = map.heightAt(near + s * 60, runway.z)
  airborne(plane, near - s * 750, y0 + 54, runway.z + 12, east ? Math.PI / 2 : -Math.PI / 2, 33, .4)
  let worst = 0
  until(plane, 60, p => {
    const togo = (near + s * 50 - p.x) * s, path = y0 + Math.max(0, togo) * .07, over = togo < 40
    worst = Math.min(worst, p.verticalSpeed)
    if (over) return { throttle: -1, roll: clamp(aim(p, runway.x + s * 900, runway.z) * 2, -1, 1) }
    return { throttle: clamp((31.5 - p.airspeed) * .5, -1, 1), pitch: clamp((path - p.y) * .05 - .07 * 2 - p.verticalSpeed * .06, -.6, .6), roll: clamp((aim(p, runway.x + s * 200, runway.z) - p.roll * .3) * 2, -1, 1) }
  }, p => p.onGround, 'touch down')
  const x = plane.x
  until(plane, 40, p => ({ throttle: -1, brake: 1, roll: clamp(aim(p, runway.x + s * 900, runway.z) * 3, -1, 1) }), p => p.canExit, 'stop')
  return { roll: Math.abs(plane.x - x), left: Math.abs(runway.x + s * runway.length / 2 - plane.x), worst }
}

test('airport: taxi from the slot to the runway and take off', () => {
  const { plane, crashes } = world(), { planeSlot, runway } = AIRPORT
  plane.place(planeSlot.x, planeSlot.z, planeSlot.heading)
  assert.ok(plane.canExit && plane.onGround)
  taxi(plane, [[450, 1395], [545, 1400], [560, 1415], [560, 1440], [545, 1452], [260, 1452], [240, 1465], [240, 1500], [255, 1520]])
  const { roll, left, speed } = takeOff(plane, runway, true)
  console.log(`# airport take-off roll ${roll.toFixed(0)} m, lift-off at ${speed.toFixed(0)} km/h`)
  assert.ok(roll > 215 && roll < 300, `roll ${roll}`); assert.ok(speed > 88 && speed < 106); assert.ok(left > 300)
  climbAway(plane); assert.equal(crashes(), 0)
})
test('home airfield: taxi from the slot and take off before the edge of the hill', () => {
  const { plane, crashes } = world(), { planeSlot, runway } = HOME_AIRFIELD
  plane.place(planeSlot.x, planeSlot.z, planeSlot.heading)
  taxi(plane, [[-782, 800], [-790, 815], [-790, 857], [-782, 871]])
  const { roll, left } = takeOff(plane, runway, true)
  console.log(`# home take-off roll ${roll.toFixed(0)} m, ${left.toFixed(0)} m of runway left`)
  assert.ok(roll > 215 && roll < 300, `roll ${roll}`); assert.ok(left > 40, `left ${left}`)
  climbAway(plane); assert.equal(crashes(), 0)
})
test('home airfield: leaving the edge too slowly is survivable, with or without pulling', () => {
  for (const pitch of [0, 1]) for (const start of [240, 190]) {
    const { plane, crashes } = world(), end = HOME_AIRFIELD.runway.x + HOME_AIRFIELD.runway.length / 2
    plane.place(end - start, HOME_AIRFIELD.runway.z, Math.PI / 2)
    until(plane, 40, { throttle: 1 }, p => p.x > end - 8, 'edge')
    const speed = plane.airspeed; run(plane, 20, { throttle: 1, pitch })
    assert.equal(crashes(), 0, `crashed after leaving at ${(speed * 3.6).toFixed(0)} km/h, pitch ${pitch}`); assert.ok(plane.altitude > 5)
  }
})
test('scripted landings at home (both ways) and at the airport', () => {
  for (const [name, runway, east] of [['home westward', HOME_AIRFIELD.runway, false], ['home eastward', HOME_AIRFIELD.runway, true], ['airport', AIRPORT.runway, true]]) {
    const { plane, crashes } = world(), { roll, left, worst } = land(plane, runway, east)
    console.log(`# landing ${name}: roll ${roll.toFixed(0)} m, ${left.toFixed(0)} m left, steepest descent ${worst.toFixed(1)} m/s, health ${plane.health.toFixed(2)}`)
    assert.equal(crashes(), 0); assert.ok(roll < 350, `roll ${roll}`); assert.ok(left > 0); assert.ok(plane.health > .99)
    assert.ok(Math.abs(plane.z - runway.z) < runway.width / 2)
  }
})
test('hands off: level cruise (60 s at half power, 45 s at 75%) at about 230 km/h, top speed about 290', () => {
  const { plane } = world()
  airborne(plane, -1500, 420, -300, Math.PI / 2 + .1, 62)
  const y = plane.y, heading = plane.heading
  run(plane, 40, {}); const cruise = plane.airspeed * 3.6
  run(plane, 5, {})
  assert.ok(Math.abs(plane.y - y) < 12, `height changed ${plane.y - y}`); assert.ok(Math.abs(wrapAngle(plane.heading - heading)) < .03); assert.ok(cruise > 215 && cruise < 250, `cruise ${cruise}`)
  airborne(plane, -1500, 420, 300, Math.PI / 2, 62, 1); run(plane, 38, { throttle: 1 })
  console.log(`# cruise ${cruise.toFixed(0)} km/h at 75% power, top ${(plane.airspeed * 3.6).toFixed(0)} km/h`)
  assert.ok(plane.airspeed * 3.6 > 275 && plane.airspeed * 3.6 < 300)
  airborne(plane, -1500, 420, 0, Math.PI / 2, 45, .5); run(plane, 60, {})
  assert.ok(Math.abs(plane.y - 420) < 15 && Math.abs(plane.roll) < .02, 'slow cruise holds too')
})
test('turns are coordinated, hold height and level out by themselves', () => {
  const { plane } = world()
  airborne(plane, -300, 400, 200, 0, 62)
  const y = plane.y
  run(plane, 5, { roll: 1 })
  assert.ok(plane.roll > .9 && plane.roll < 1.2, `bank ${plane.roll}`); assert.ok(plane.yawRate > .15)
  const drift = wrapAngle(Math.atan2(plane.vx, -plane.vz) - plane.heading); assert.ok(Math.abs(drift) < .12, `slip ${drift}`)
  run(plane, 6, {}); assert.ok(Math.abs(plane.roll) < .05 && Math.abs(plane.y - y) < 30, `roll ${plane.roll}, height ${plane.y - y}`)
  const h = plane.heading; run(plane, 3, { roll: -1 }); assert.ok(wrapAngle(plane.heading - h) < -.3)
})
test('stall: warning, soft nose drop, recovery when the keys are released', () => {
  const { plane, crashes } = world()
  airborne(plane, -300, 500, 200, 0, 50, 0)
  let stall = 0, top = 0, low = 1
  run(plane, 14, p => { stall = Math.max(stall, p.stall); top = Math.max(top, p.pitch); low = Math.min(low, p.pitch); return { throttle: -1, pitch: 1 } })
  assert.ok(stall > .7 && top > .4 && low < -.1, `stall ${stall}, pitch ${low}..${top}`)
  run(plane, 7, { throttle: 1 }); assert.ok(plane.stall < .1 && plane.airspeed > 28 && Math.abs(plane.pitch) < .3 && !crashes())
})
test('crashes: hillside, building, water, hard arrival; repair() makes it whole', () => {
  let { plane, colliders, events, crashes } = world()
  colliders.addBox({ x: 700, z: 250, hx: 12, hz: 12, maxY: 200 })
  airborne(plane, 500, 110, 250, Math.PI / 2, 60); run(plane, 5, {}); assert.equal(crashes(), 1, 'building')
  assert.ok(events.some(e => e.type === 'impact' && e.speed > 11)); run(plane, 15, {}); assert.ok(plane.onGround && plane.canExit)
  plane.repair(); assert.ok(!plane.crashed && plane.health === 1); run(plane, 1, {}); assert.ok(plane.onGround)
  ;({ plane, events, crashes } = world())
  airborne(plane, LAKE.x, LAKE.y + 30, LAKE.z, 0, 40, 0); run(plane, 9, { pitch: -1 }); assert.equal(crashes(), 1, 'water'); assert.ok(events.some(e => e.type === 'splash')); assert.ok(plane.inWater)
  ;({ plane, crashes } = world())
  airborne(plane, 300, 120, 1520, Math.PI / 2, 50); run(plane, 6, { pitch: -1, throttle: -1 }); assert.equal(crashes(), 1, 'dive')
  ;({ plane, crashes } = world())
  airborne(plane, -270, 110, -850, 0, 70, 1); run(plane, 9, p => ({ throttle: 1, pitch: clamp(-p.pitch * 3, -1, -.03) })); assert.equal(crashes(), 1, 'hillside')
  ;({ plane, colliders, crashes } = world())
  colliders.addCircle({ x: 460, z: 1376, r: .4, maxY: 200, tag: 'pole' }); plane.place(440, 1376, Math.PI / 2)
  until(plane, 30, p => ({ throttle: p.throttle > .3 ? -1 : 1, brake: p.airspeed > 5 ? .5 : 0 }), p => p.x > 452, 'reach the pole'); run(plane, 4, { throttle: -1, brake: 1 })
  assert.equal(crashes(), 0, 'a nudge at walking pace is not a crash')
})
test('the edge of the map turns it back', () => {
  for (const [x, z, heading] of [[1300, 300, Math.PI / 2], [-1300, 300, -Math.PI / 2 + .5], [300, 1300, Math.PI], [1300, 1300, 2.4], [0, -1300, 0]]) {
    const { plane, events, crashes } = world()
    airborne(plane, x, 720, z, heading, 75, 1)
    let far = 0; run(plane, 30, p => { far = Math.max(far, Math.abs(p.x), Math.abs(p.z)); return {} })
    assert.ok(far <= PLAY_LIMIT && far > 1500, `far ${far}`); assert.equal(crashes(), 0); assert.ok(events.some(e => e.type === 'toast'))
    assert.ok(Math.abs(plane.x) < PLAY_LIMIT - 100 && Math.abs(plane.z) < PLAY_LIMIT - 100, `ended ${plane.x},${plane.z}`)
  }
})
test('nobody inside: it stays parked, and glides down if left in the air', () => {
  const { plane } = world(), slot = HOME_AIRFIELD.planeSlot
  plane.place(slot.x, slot.z, slot.heading); run(plane, 3, {}); assert.ok(plane.engine === 1)
  run(plane, 6, null); assert.ok(plane.engine === 0 && Math.hypot(plane.x - slot.x, plane.z - slot.z) < .5 && plane.canExit)
  airborne(plane, 100, 80, 1520, Math.PI / 2, 40); run(plane, 60, null); assert.ok(plane.onGround && plane.airspeed < .1)
})
test('any input stays finite', () => {
  const random = seeded(7), odd = [NaN, Infinity, -Infinity, undefined, 5, -5, 0, 1, -1]
  for (let trial = 0; trial < 12; trial++) {
    const { plane, colliders } = world()
    for (let i = 0; i < 40; i++) colliders.addBox({ x: (random() - .5) * 3000, z: (random() - .5) * 3000, hx: 10, hz: 10, maxY: 300, landable: true })
    if (trial % 3) airborne(plane, (random() - .5) * 3600, 60 + random() * 600, (random() - .5) * 3600, random() * 6, random() * 90); else plane.place((random() - .5) * 3000, (random() - .5) * 3000, random() * 6)
    let input = {}
    for (let i = 0; i < 900; i++) {
      const pick = () => random() < .06 ? odd[Math.floor(random() * odd.length)] : random() * 2 - 1
      if (i % 20 === 0) input = random() < .05 ? null : { throttle: pick(), pitch: pick(), roll: pick(), rudder: pick(), brake: pick() }
      plane.update(random() < .02 ? NaN : random() * .12, input)
      for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'heading', 'pitch', 'roll', 'yawRate', 'engine', 'throttle', 'stall', 'airspeed', 'altitude', 'health', 'gear']) assert.ok(Number.isFinite(plane[k]), `${k} = ${plane[k]} (trial ${trial}, step ${i})`)
      assert.ok(Math.abs(plane.x) <= PLAY_LIMIT && Math.abs(plane.z) <= PLAY_LIMIT && plane.y < 1400 && plane.y > -20)
      if (plane.crashed && i % 200 === 0) plane.repair()
    }
  }
})
