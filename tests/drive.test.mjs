import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createColliders } from '../src/open/core/colliders.js'
import { seeded } from '../src/open/core/noise.js'
import { createCar, TUNINGS } from '../src/open/cars/drive.js'
import { createEffects } from '../src/open/cars/effects.js'

const map = createWorldMap(), KMH = 3.6, FRAME = 1 / 60, DEG = 180 / Math.PI
const press = (keys = {}) => ({ throttle: 0, brake: 0, steer: 0, handbrake: false, boost: false, ...keys })
/** Endless plane, or any height function. */
const field = (surface = 'asphalt', height = () => 0) => ({
  groundAt(x, z, out = {}) { out.y = height(x, z); out.surface = surface; out.road = null; return out },
  normalAt(x, z, out = {}) {
    const a = height(x - .8, z) - height(x + .8, z), c = height(x, z - .8) - height(x, z + .8), l = Math.hypot(a, 1.6, c)
    out.x = a / l; out.y = 1.6 / l; out.z = c / l; return out
  },
})
const flat = field()
const make = (id, ground = flat, extra = {}) => createCar({ map: ground, tuning: TUNINGS[id], ...extra })
/** The flat test plane is kept endless by moving the car back before it reaches the map edge guard. */
const wrap = car => { if (Math.abs(car.x) > 900) car.x -= Math.sign(car.x) * 1200; if (Math.abs(car.z) > 900) car.z -= Math.sign(car.z) * 1200 }
const slideAngle = car => Math.atan2(car.vx * Math.cos(car.heading) + car.vz * Math.sin(car.heading), Math.abs(car.speed)) * DEG
function reach(car, speed) { car.place(0, 0, 0); for (let i = 0; i < 6000 && car.speed < speed; i++) { car.update(FRAME, press({ throttle: 1 })); wrap(car) } }
const finite = car => {
  for (const [key, value] of Object.entries(car)) if (typeof value === 'number') assert.ok(Number.isFinite(value), `${key} = ${value}`)
  for (const wheel of car.wheels) for (const [key, value] of Object.entries(wheel)) if (typeof value === 'number') assert.ok(Number.isFinite(value), `wheel ${key} = ${value}`)
}

test('speed, acceleration and brakes per tuning', () => {
  const want = { super: [3.6, 270], muscle: [5.2, 225], suv: [6.3, 180], classic: [6.2, 200], sedan: [5.4, 208], limo: [4.7, 222], pickup: [7.6, 180] }
  for (const id of Object.keys(TUNINGS)) {
    let car = make(id), hundred = 0, time = 0
    car.place(0, 0, 0)
    for (; time < 75; time += FRAME) { car.update(FRAME, press({ throttle: 1 })); wrap(car); if (!hundred && car.speed * KMH >= 100) hundred = time }
    const top = car.speed * KMH
    car = make(id); reach(car, 100 / KMH)
    for (let i = 0; i < 40; i++) car.update(FRAME, press({ throttle: .2 }))
    while (car.speed * KMH > 100) car.update(FRAME, press())
    const from = car.z; let dive = 0, angle = 0
    for (let i = 0; i < 600 && car.speed > .05; i++) { car.update(FRAME, press({ brake: 1 })); dive = Math.min(dive, car.bodyPitch); angle = Math.max(angle, Math.abs(car.heading)) }
    const distance = Math.abs(car.z - from)
    console.log(`# ${id}: 0-100 ${hundred.toFixed(2)} s, top ${top.toFixed(0)} km/h, 100-0 in ${distance.toFixed(1)} m, dive ${(-dive * DEG).toFixed(1)} deg`)
    assert.ok(Math.abs(hundred - want[id][0]) < .45, `${id} 0-100 ${hundred}`)
    assert.ok(Math.abs(top - want[id][1]) < 7, `${id} top ${top}`)
    assert.ok(distance > 31 && distance < 42.5, `${id} braking ${distance}`)
    assert.ok(dive < -.01 && angle < .02)
    // Keeping the brake pressed becomes reverse.
    for (let i = 0; i < 150; i++) car.update(FRAME, press({ brake: 1 }))
    assert.equal(car.gear, 'R'); assert.ok(car.speed < -5, `${id} reverse ${car.speed}`)
  }
})

test('the tunings differ the way their names promise', () => {
  assert.deepEqual(Object.keys(TUNINGS).sort(), ['classic', 'limo', 'muscle', 'pickup', 'sedan', 'super', 'suv'])
  const cornering = (id, surface) => {
    const car = make(id, field(surface)); car.place(0, 0, 0, 20); let turn = 0, lean = 0
    for (let i = 0; i < 90; i++) {
      const vx = car.vx, vz = car.vz
      car.update(FRAME, press({ steer: 1, throttle: Math.max(0, Math.min(1, (20 - car.speed) * .5)) }))
      // Sideways acceleration of the path itself, so a slide does not count as cornering.
      if (i >= 50) { turn += (vx * car.vz - vz * car.vx) / Math.hypot(vx, vz) / FRAME / 9.81 / 40; lean += Math.abs(car.bodyRoll) * DEG / 40 }
    }
    return { turn, lean }
  }
  const dry = {}, grass = {}
  for (const id of Object.keys(TUNINGS)) { dry[id] = cornering(id, 'asphalt'); grass[id] = cornering(id, 'grass'); console.log(`# ${id}: corners at ${dry[id].turn.toFixed(2)} g on asphalt and ${grass[id].turn.toFixed(2)} g on grass, leans ${dry[id].lean.toFixed(1)} deg`) }
  assert.ok(dry.super.turn > dry.sedan.turn && dry.sedan.turn > dry.pickup.turn && dry.sedan.lean > dry.super.lean)
  assert.ok(grass.pickup.turn / dry.pickup.turn > grass.sedan.turn / dry.sedan.turn && grass.suv.turn > grass.super.turn)
})

test('stable at top speed: key taps never start a slide', () => {
  for (const id of Object.keys(TUNINGS)) {
    const car = make(id), rng = seeded(5); reach(car, TUNINGS[id].top / KMH * .98)
    let worst = 0, key = 0
    for (let i = 0; i < 60 * 25; i++) {
      if (i % 12 === 0) key = rng() < .4 ? 0 : rng() < .5 ? -1 : 1
      car.update(FRAME, press({ throttle: 1, steer: i % 12 < 8 ? key : 0 })); wrap(car); worst = Math.max(worst, Math.abs(slideAngle(car)))
    }
    for (let i = 0; i < 90; i++) { car.update(FRAME, press({ throttle: 1 })); wrap(car) }
    console.log(`# ${id}: ${(car.speed * KMH).toFixed(0)} km/h after 25 s of random taps, largest slide angle ${worst.toFixed(1)} deg, turn rate left ${car.yawRate.toFixed(3)}`)
    assert.ok(worst < 6 && Math.abs(car.yawRate) < .01 && !car.upsideDown)
  }
})

/** Drives a road in its right-hand lane. keyboard: steer is only -1, 0 or 1 and is decided ten times a second, like a person.
 *  middle: 1 keeps to the lane, 0 drives on the centre line. */
function follow(car, road, { limit, keyboard = false, dir = 1, margin = .8, accel = 6.5, middle = 1 }) {
  const lane = map.laneOffset(road, road.lanes > 1 ? 1 : 0, dir) * middle, pose = {}, half = road.halfWidth
  const start = road.closed ? 0 : dir > 0 ? 3 : road.length - 3, distance = road.closed ? road.length : road.length - 10
  let s = start, travelled = 0, steer = 0, wait = 0, worst = 0, time = 0, sum = 0, lift = 0
  map.roadPose(road, s, lane, pose); car.place(pose.x, pose.z, pose.heading + (dir < 0 ? Math.PI : 0))
  const cruise = (limit ?? 999) / KMH, grip = TUNINGS[car.tuning.name].grip[0]
  while (travelled < distance && time < 1500) {
    map.roadPose(road, s, 0, pose)
    const fx = Math.sin(pose.heading) * dir, fz = -Math.cos(pose.heading) * dir, ds = (car.x - pose.x) * fx + (car.z - pose.z) * fz
    s += ds * dir; travelled += ds; if (road.closed) s = map.wrapS(road, s)
    const lateral = (car.x - pose.x) * Math.cos(pose.heading) + (car.z - pose.z) * Math.sin(pose.heading)
    if (travelled > 25) worst = Math.max(worst, Math.abs(lateral))
    // Slow down for the bends ahead.
    let speed = cruise
    for (let d = -8; d < 20 + car.speed ** 2 / accel; d += 4) { // Also the bend it is still in.
      const a = map.roadPose(road, s + (d - 5) * dir, 0, {}).heading, b = map.roadPose(road, s + (d + 5) * dir, 0, {}).heading
      const bend = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) / 10
      speed = Math.min(speed, Math.sqrt(Math.min(1e4, margin * grip * 9.81 / Math.max(1e-4, bend)) + 2 * accel * Math.max(0, d - 6)))
    }
    const ahead = keyboard ? 4 + car.speed * .55 : 4 + car.speed * .4
    map.roadPose(road, s + ahead * dir, lane, pose)
    const dx = pose.x - car.x, dz = pose.z - car.z, side = dx * Math.cos(car.heading) + dz * Math.sin(car.heading), front = dx * Math.sin(car.heading) - dz * Math.cos(car.heading)
    const curve = 2 * side / (side * side + front * front), sharpest = Math.min(grip * 9.81 / Math.max(1, car.speed ** 2), Math.tan(car.tuning.lock) / car.dims.wheelbase)
    const wish = curve / sharpest
    if (!keyboard) steer = Math.max(-1, Math.min(1, wish))
    else if ((wait -= FRAME) <= 0) { wait = .1; const now = wish - car.steer * .75; steer = now > .16 ? 1 : now < -.16 ? -1 : 0 }
    const gap = speed - car.speed
    const pedals = keyboard ? { throttle: gap > .3 ? 1 : 0, brake: gap < -1.2 ? 1 : 0 } : { throttle: Math.max(0, Math.min(1, gap * .4 + .15)), brake: gap < -.5 ? Math.min(1, -gap * .3) : 0 }
    car.update(FRAME, press({ steer, ...pedals })); time += FRAME; sum += car.speed; if (car.airborne) lift += FRAME
    if (Math.abs(lateral) > half + 3) return { left: true, at: s, worst, speed: car.speed * KMH }
  }
  return { left: worst > half - car.hw, // The whole car stays on the tarmac.
    worst, half, time, average: sum / time * FRAME * KMH, lift, travelled, distance }
}
const report = (label, r) => console.log(`# ${label}: ${r.left ? `LEFT THE ROAD at ${r.at?.toFixed(0)}` : 'ok'}, furthest from centre ${r.worst.toFixed(2)} of ${r.half?.toFixed(2)} m, average ${r.average?.toFixed(0)} km/h, ${r.time?.toFixed(0)} s, airborne ${r.lift?.toFixed(1)} s`)

test('autopilot follows every road, both ways', () => {
  for (const road of map.roads) for (const dir of [1, -1]) {
    const car = make(road.type === 'pass' ? 'super' : 'suv', map), r = follow(car, road, { limit: road.limit, dir })
    report(`${road.id} ${dir > 0 ? 'out' : 'back'} (${car.tuning.name})`, r)
    assert.ok(!r.left && r.travelled >= r.distance, `${road.id} ${JSON.stringify(r)}`); assert.equal(car.health, 100)
  }
})
test('keyboard autopilot: highway at 150, pass at 60, every car', () => {
  for (const id of Object.keys(TUNINGS)) for (const [road, limit] of [['highway', 150], ['pass', 60]]) for (const dir of road === 'pass' ? [1, -1] : [1]) {
    const r = follow(make(id, map), map.roadById[road], { limit, keyboard: true, dir })
    report(`keys ${road} ${dir > 0 ? 'out' : 'back'} ${id} at ${limit}`, r)
    assert.ok(!r.left && r.travelled >= r.distance, `${id} ${road} ${JSON.stringify(r)}`)
  }
})

test('keyboard autopilot climbs the private drive and comes down again, every car', () => {
  const road = map.roadById.driveway, rise = road.ys[road.segments] - road.ys[0]
  console.log(`# driveway: ${road.length.toFixed(0)} m long, climbs ${rise.toFixed(0)} m, half width ${road.halfWidth.toFixed(1)} m`)
  for (const id of Object.keys(TUNINGS)) for (const dir of [1, -1]) {
    // A narrow private road without traffic: people drive it near the middle. Strictly in the lane it only has to stay off the grass.
    const strict = follow(make(id, map), road, { limit: road.limit, keyboard: true, dir }), r = follow(make(id, map), road, { limit: road.limit, keyboard: true, dir, middle: .5 })
    console.log(`# keys driveway ${id} strictly in the lane: ${strict.worst.toFixed(2)} m from the centre`)
    assert.ok(strict.worst < road.halfWidth - .7 && strict.travelled >= strict.distance, `${id} ${JSON.stringify(strict)}`)
    report(`keys driveway ${dir > 0 ? 'up' : 'down'} ${id} at ${road.limit}`, r)
    assert.ok(!r.left && r.travelled >= r.distance, `${id} ${JSON.stringify(r)}`)
  }
})
test('keyboard autopilot at four fifths of top speed on the highway', () => {
  for (const id of Object.keys(TUNINGS)) {
    const limit = Math.round(TUNINGS[id].top * .8), r = follow(make(id, map), map.roadById.highway, { limit, keyboard: true })
    report(`keys highway ${id} at ${limit}`, r)
    assert.ok(!r.left && r.travelled >= r.distance, `${id} ${JSON.stringify(r)}`)
  }
})
test('reversing with full lock is calm', () => {
  for (const id of Object.keys(TUNINGS)) {
    const car = make(id); car.place(0, 0, 0); let worst = 0
    for (let i = 0; i < 300; i++) { car.update(FRAME, press({ brake: 1, steer: i > 90 ? 1 : 0 })); worst = Math.max(worst, Math.abs(slideAngle(car))) }
    assert.ok(worst < 12 && car.gear === 'R' && car.speed < -7, `${id} ${worst} ${car.speed}`)
  }
})

test('handbrake drift holds an angle on the throttle and recovers', () => {
  for (const id of Object.keys(TUNINGS)) for (const side of [1, -1]) {
    const car = make(id), held = []; reach(car, 75 / KMH)
    for (let i = 0; i < 33; i++) car.update(FRAME, press({ steer: side, handbrake: true }))
    for (let i = 0; i < 210; i++) { car.update(FRAME, press({ steer: side, throttle: 1 })); wrap(car); if (i > 80) held.push(-side * slideAngle(car)) }
    const low = Math.min(...held), high = Math.max(...held), speed = car.speed * KMH, smoke = car.wheels[2].sliding
    let back = 0
    for (; back < 4 && (Math.abs(slideAngle(car)) > 3 || Math.abs(car.yawRate) > .08); back += FRAME) { car.update(FRAME, press({ throttle: .5 })); wrap(car) }
    let swing = 0
    for (let i = 0; i < 90; i++) { car.update(FRAME, press({ throttle: .5 })); wrap(car); swing = Math.max(swing, Math.abs(slideAngle(car))) }
    if (side > 0) console.log(`# ${id}: drift held at ${low.toFixed(0)}..${high.toFixed(0)} deg for 2 s, ${speed.toFixed(0)} km/h, rear tyres sliding ${smoke.toFixed(2)}, straight again ${back.toFixed(1)} s after letting go, swing back ${swing.toFixed(1)} deg`)
    assert.ok(low > 12 && high < 50 && high - low < 16, `${id} ${low}..${high}`); assert.ok(back < 1.6 && swing < 8, `${id} back ${back} swing ${swing}`); assert.ok(smoke > .5)
  }
})

test('walls: no tunnelling, no sticking, at any speed and angle', () => {
  const line = []
  for (const kmh of [20, 60, 120, 200, 300, 380]) for (const angle of [90, 60, 30, 12, 4]) for (const thin of [.06, .6]) {
    const colliders = createColliders(), hits = [], a = angle / DEG
    colliders.addBox({ x: 0, z: -40, hx: 400, hz: thin, maxY: 1.2, tag: 'rail' })
    const car = make('super', flat, { colliders, emit: (type, data) => { if (type === 'impact') hits.push(data.speed) } })
    car.place(0, -40 + 12 + 4 * Math.sin(a), Math.PI / 2 - a, kmh / KMH)
    let nearest = Infinity
    for (let i = 0; i < 240; i++) { car.update(i % 50 === 0 ? .1 : FRAME, press({ throttle: 1, steer: i % 90 < 45 ? 0 : -1 })); nearest = Math.min(nearest, car.z + 40); if (Math.abs(car.x) > 380) break }
    assert.ok(nearest > thin, `${kmh} km/h ${angle} deg went through: ${nearest}`); assert.ok(hits.length > 0, `${kmh} ${angle} never hit`); finite(car)
    if (thin < .1) line.push(`${kmh}@${angle}: hit ${(Math.max(...hits) * KMH).toFixed(0)}, health ${car.health.toFixed(0)}`)
  }
  for (let i = 0; i < line.length; i += 5) console.log('#', line.slice(i, i + 5).join(' | '))
})
test('hard crashes stay flat at town speed and tumble at highway speed', () => {
  const line = []
  for (const kmh of [60, 100, 190, 300]) {
    const colliders = createColliders(); colliders.addBox({ x: 0, z: -60, hx: 300, hz: .5, maxY: 20 })
    const car = make('sedan', flat, { colliders }); car.place(0, -35, .15, kmh / KMH); let tilt = 0, high = 0
    for (let i = 0; i < 480; i++) { car.update(FRAME, press()); tilt = Math.max(tilt, Math.abs(car.pitch + car.bodyPitch), Math.abs(car.roll + car.bodyRoll)); high = Math.max(high, car.y); assert.ok(car.z > -59.4) }
    finite(car); line.push(`${kmh}: tilt ${(tilt * DEG).toFixed(0)} deg, ${high.toFixed(1)} m up, health ${car.health.toFixed(0)}${car.upsideDown ? ', on its roof' : ''}`)
    assert.ok(kmh <= 100 ? tilt < .6 && !car.upsideDown : tilt > 1 && high > 1); assert.ok(Math.hypot(car.vx, car.vy, car.vz) < .5 && Math.abs(car.y) < .1, `comes to rest: y ${car.y}`)
    car.place(0, 0, 0); assert.ok(!car.upsideDown && Math.abs(car.roll) < .01)
  }
  console.log('#', line.join(' | '))
})
test('a crash can be driven away from, also in a corner and among poles', () => {
  const colliders = createColliders()
  colliders.addBox({ x: 0, z: -30, hx: 60, hz: .2 }); colliders.addBox({ x: 6, z: -10, hx: 22, hz: .2, heading: Math.PI / 2 - .5 }); colliders.addCircle({ x: -3, z: -24, r: .2 }); colliders.addCircle({ x: -1, z: -20, r: .3, tag: 'tree' })
  for (const heading of [-.5, -.2, 0, .1, .3, .6]) {
    const car = make('muscle', flat, { colliders }); car.place(0, 20, heading, 25)
    for (let i = 0; i < 200; i++) car.update(FRAME, press({ throttle: 1 }))
    for (let i = 0; i < 120; i++) car.update(FRAME, press({ brake: car.speed > .3 ? 1 : 0 }))
    const x = car.x, z = car.z; car.repair()
    for (let i = 0; i < 150; i++) car.update(FRAME, press({ brake: 1 }))
    assert.ok(Math.hypot(car.x - x, car.z - z) > 3, `stuck at ${x.toFixed(1)}, ${z.toFixed(1)}`)
  }
})
test('a glancing rail scrapes, it does not stop the car', () => {
  for (const id of Object.keys(TUNINGS)) {
    const colliders = createColliders(), scrapes = []
    colliders.addBox({ x: 0, z: -40, hx: 900, hz: .15, maxY: .9, tag: 'rail' })
    const car = make(id, flat, { colliders, emit: (type, data) => { if (type === 'impact') scrapes.push(data) } }), a = 4 / DEG, v = 110 / KMH
    car.place(-300, -36, Math.PI / 2 - a, v)
    for (let i = 0; i < 180; i++) car.update(FRAME, press({ throttle: .5, steer: i < 60 ? -1 : 0 }))
    console.log(`# ${id}: rail at 4 deg and 110 km/h: ${scrapes.length} scrapes, now ${(car.speed * KMH).toFixed(0)} km/h, health ${car.health.toFixed(0)}, heading off by ${((car.heading - Math.PI / 2) * DEG).toFixed(1)} deg`)
    assert.ok(scrapes.length > 1 && scrapes.length < 40 && car.speed > v * .8 && car.health > 90)
  }
})

test('crest jump: wheels leave the ground, land and settle', () => {
  const ramp = (x, z) => z > -100 ? 0 : z > -140 ? (-100 - z) ** 2 * .0035 : Math.max(0, 5.6 - (-140 - z) * .16)
  for (const id of Object.keys(TUNINGS)) for (const kmh of [90, 150]) {
    const car = make(id, field('asphalt', ramp)); car.place(0, -50, 0, kmh / KMH)
    let air = 0, high = 0, landing = 0, squash = 0, tilt = 0
    for (let i = 0; i < 420; i++) {
      car.update(FRAME, press({ throttle: car.speed * KMH < kmh ? .6 : 0 }))
      if (car.airborne) { air += FRAME; high = Math.max(high, car.y - ramp(car.x, car.z)) }
      landing = Math.max(landing, car.landing); tilt = Math.max(tilt, Math.abs(car.bodyPitch + car.pitch)); for (const w of car.wheels) squash = Math.max(squash, w.compression)
    }
    console.log(`# ${id} at ${kmh}: ${air.toFixed(2)} s in the air, ${high.toFixed(2)} m high, landed at ${landing.toFixed(1)} m/s, suspension in by ${(squash * 100).toFixed(0)} cm, health ${car.health.toFixed(0)}`)
    assert.ok(air > .25 && landing > .5 && squash > .02 && tilt < .6, `${id} ${air} ${landing} ${squash} ${tilt}`)
    assert.ok(!car.airborne && !car.upsideDown && Math.abs(car.bodyPitch) < .05 && Math.abs(car.x) < 3 && car.speed * KMH > kmh * .7)
    for (const w of car.wheels) assert.ok(Math.abs(w.wy - ramp(w.wx, w.wz)) < .03)
  }
})

test('grip by surface, off-road ability, slopes', () => {
  const stop = {}
  for (const surface of ['asphalt', 'gravel', 'grass', 'snow']) {
    stop[surface] = {}
    for (const id of ['super', 'suv']) {
      const car = make(id, field(surface)); car.place(0, 0, 0, 20); const from = car.z
      for (let i = 0; i < 900 && car.speed > .05; i++) car.update(FRAME, press({ brake: 1 }))
      stop[surface][id] = Math.abs(car.z - from)
    }
  }
  console.log('# stopping from 72 km/h:', Object.entries(stop).map(([k, v]) => `${k} super ${v.super.toFixed(0)} suv ${v.suv.toFixed(0)}`).join(', '))
  assert.ok(stop.grass.super > stop.asphalt.super * 1.3 && stop.snow.super > stop.grass.super && stop.grass.suv < stop.grass.super)
  const car = make('classic', field('asphalt', (x, z) => -z * .14 + x * .06)); car.place(0, 0, .4); const x = car.x, z = car.z
  for (let i = 0; i < 300; i++) car.update(FRAME, press())
  assert.ok(Math.hypot(car.x - x, car.z - z) < .1, 'a parked car stays put on a slope'); assert.equal(car.gear, 'N')
})

test('water, map edge, knocks from other vehicles, repair', () => {
  const events = [], car = make('suv', map, { emit: (type, data) => events.push([type, data]) })
  car.place(map.lake.x - map.lake.rx * 1.25, map.lake.z, Math.PI / 2)
  for (let i = 0; i < 1200 && car.engineOn; i++) car.update(FRAME, press({ throttle: 1 }))
  assert.ok(!car.engineOn && car.flooded && events.filter(e => e[0] === 'splash').length === 1, 'the lake stops the engine once')
  for (let i = 0; i < 300; i++) car.update(FRAME, press({ throttle: 1 }))
  finite(car); assert.ok(car.speed < 3 && !car.engineOn)
  car.place(0, -780, 0); assert.ok(car.engineOn)
  for (const heading of [0, 1, 2, 3, 4, 5]) {
    const racer = make('super'); racer.place(0, 0, heading); let worst = 0, hardest = 0, last = 0
    for (let i = 0; i < 60 * 60; i++) { racer.update(FRAME, press({ throttle: 1, boost: true })); worst = Math.max(worst, Math.abs(racer.x), Math.abs(racer.z)); const v = Math.hypot(racer.vx, racer.vz); hardest = Math.max(hardest, (last - v) * 60); last = v }
    assert.ok(worst < 1965 && hardest < 40, `edge ${worst} ${hardest}`)
  }
  const hit = make('classic'); hit.place(0, 0, 0); hit.update(FRAME, press()); hit.vx += 12; hit.yawRate += 2
  hit.update(FRAME, press()); assert.ok(hit.health < 97 && hit.vx > 6 && hit.yawRate > .8, 'pushes from outside are felt')
  hit.damage(200); assert.equal(hit.health, 0); hit.update(FRAME, press({ throttle: 1 })); assert.ok(!hit.engineOn)
  hit.repair(); assert.equal(hit.health, 100); hit.stop(); assert.equal(hit.speed, 0); hit.update(FRAME, press({ throttle: 1 })); assert.ok(hit.engineOn)
})

test('random input for minutes on the real map, with obstacles and time spikes: everything stays finite', () => {
  const colliders = createColliders(), rng = seeded(77)
  for (let i = 0; i < 1500; i++) colliders.addCircle({ x: (rng() - .5) * 3600, z: (rng() - .5) * 3600, r: .3, tag: 'tree' })
  for (const road of map.roads) for (let s = 0; s < road.length; s += 24) { const p = map.roadPose(road, s, road.halfWidth + .6, {}); colliders.addBox({ x: p.x, z: p.z, hx: .1, hz: 12, heading: p.heading, minY: p.y - 1, maxY: p.y + .9, tag: 'rail' }) }
  let minutes = 0, flips = 0, fastest = 0, count = 0, spent = 0
  for (const id of Object.keys(TUNINGS)) {
    const car = make(id, map, { colliders, emit: () => { count++ } })
    for (let run = 0; run < 12; run++) {
      const road = map.roads[run % map.roads.length], p = map.roadPose(road, rng() * road.length, 0, {}); car.repair(); car.place(p.x, p.z, p.heading)
      let keys = press(), over = false
      for (let i = 0; i < 60 * 12; i++) {
        if (rng() < .06) keys = press({ throttle: rng() < .75 ? 1 : 0, brake: rng() < .2 ? 1 : 0, steer: Math.round(rng() * 2 - 1), handbrake: rng() < .12, boost: rng() < .4 })
        const dt = rng() < .03 ? .1 : rng() < .01 ? 5 : FRAME, began = performance.now()
        car.update(dt, keys); spent += performance.now() - began; minutes += Math.min(dt, .1) / 60; over ||= car.upsideDown; fastest = Math.max(fastest, car.speed)
      }
      finite(car); if (over) flips++
      assert.ok(car.y > map.heightAt(car.x, car.z) - 1.2, `${id} is under the ground by ${map.heightAt(car.x, car.z) - car.y}`)
    }
  }
  const bad = make('super', map); bad.place(0, -780, 0)
  bad.update(NaN, press()); bad.update(-1, press()); bad.update(FRAME, { throttle: NaN, brake: Infinity, steer: 'x' }); bad.update(FRAME, press({ throttle: 9, steer: -40 })); bad.vx = NaN; bad.update(FRAME, press()); finite(bad)
  console.log(`# ${minutes.toFixed(1)} simulated minutes, ${count} impacts, ${flips} of 48 runs ended on the roof, fastest ${(fastest * KMH).toFixed(0)} km/h, ${(spent / minutes / 3600 * 1000).toFixed(0)} us per frame`)
})

test('effects: three draw calls, fixed pools, marks follow the slope', () => {
  const added = [], hill = field('asphalt', (x, z) => x * .1 - z * .05), effects = createEffects({ scene: { add: o => added.push(o), remove: () => added.pop() }, map: { ...hill, heightAt: (x, z) => x * .1 - z * .05 } })
  const meshes = added[0].children; assert.ok(meshes.length <= 4); console.log(`# effects: ${meshes.length} draw calls, ${meshes.reduce((n, m) => n + m.geometry.index.count / 3 * (m.geometry.instanceCount && Number.isFinite(m.geometry.instanceCount) ? m.geometry.instanceCount : 1), 0)} triangles`)
  const car = make('muscle', { ...hill, heightAt: hill.groundAt }); car.place(0, 0, 0, 22)
  const before = meshes.map(m => m.geometry.attributes.position.array.length); let spent = performance.now()
  for (let i = 0; i < 1500; i++) { car.update(FRAME, press({ throttle: 1, steer: 1, handbrake: i % 200 < 30, boost: true })); effects.follow(car, FRAME, 1); effects.update(FRAME); if (i % 10 === 0) effects.sparks(car.x, .5, car.z, 1, 0, .5) }
  spent = (performance.now() - spent) / 1.5
  assert.deepEqual(meshes.map(m => m.geometry.attributes.position.array.length), before)
  const p = meshes[0].geometry.attributes.position.array; let used = 0
  for (let i = 0; i < p.length; i += 3) if (p[i] || p[i + 2]) { used++; assert.ok(Math.abs(p[i + 1] - (p[i] * .1 - p[i + 2] * .05) - .025) < .01) }
  console.log(`# ${used / 4} mark pieces, car and effects together ${spent.toFixed(0)} us per frame`); assert.ok(used > 400)
  effects.dust(0, 0, 0, 3, 'snow'); effects.smoke(0, 0, 0, 2, 0x3a3a3a); effects.skid('a1', 0, 0, .24, 1); effects.setNight(1); effects.clear(); effects.destroy(); assert.equal(added.length, 0)
})
