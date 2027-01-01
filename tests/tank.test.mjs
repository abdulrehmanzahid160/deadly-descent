import test from 'node:test'
import assert from 'node:assert/strict'
import { createColliders } from '../src/open/core/colliders.js'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createCar } from '../src/open/cars/drive.js'
import { wrapAngle } from '../src/open/core/noise.js'
import { createShells, createTank, createTankBody, FINISHES, GUN, RIG } from '../src/open/tank/index.js'
import { createBelt } from '../src/open/tank/model.js'

const FRAME = 1 / 60, KMH = 3.6, DEG = 180 / Math.PI
const press = (keys = {}) => ({ throttle: 0, brake: 0, steer: 0, handbrake: false, boost: false, ...keys })
/** Endless plane, or any height function. */
const field = (surface = 'asphalt', height = () => 0) => ({
  groundAt(x, z, out = {}) { out.y = height(x, z); out.surface = surface; out.road = null; return out },
  normalAt(x, z, out = {}) {
    const a = height(x - .8, z) - height(x + .8, z), c = height(x, z - .8) - height(x, z + .8), l = Math.hypot(a, 1.6, c)
    out.x = a / l; out.y = 1.6 / l; out.z = c / l; return out
  },
  heightAt: height, waterAt: () => null,
})
const flat = field(), run = (tank, seconds, input = press(), aim, dt = FRAME) => { for (let t = 0; t < seconds - 1e-6; t += dt) tank.update(dt, input, aim) }
const finite = body => {
  for (const [key, value] of Object.entries(body)) if (typeof value === 'number') assert.ok(Number.isFinite(value), `${key} = ${value}`)
  for (const wheel of body.wheels) for (const [key, value] of Object.entries(wheel)) if (typeof value === 'number') assert.ok(Number.isFinite(value), `wheel ${key} = ${value}`)
  for (const v of body.lifts) assert.ok(Number.isFinite(v))
  for (const belt of body.belts) assert.ok(Number.isFinite(belt.travel + belt.speed))
}

test('a tank is a complete car body', () => {
  const car = createCar({ map: flat }), tank = createTankBody({ map: flat })
  for (const key of Object.keys(car)) assert.equal(typeof tank[key], typeof car[key], key)
  assert.equal(tank.kind, 'car'); assert.equal(tank.mass, 55000); assert.ok(tank.camera.distance > 9)
})

test('speeds up to 60-70 km/h on asphalt, stops straight, and then reverses', () => {
  const tank = createTankBody({ map: flat }); tank.place(0, 800, 0)
  let thirty = 0, t = 0, squat = 0, dive = 0
  for (; t < 24; t += FRAME) { tank.update(FRAME, press({ throttle: 1 })); squat = Math.max(squat, tank.bodyPitch); if (!thirty && tank.speed * KMH > 32) thirty = t }
  const top = tank.speed * KMH, from = tank.z
  for (t = 0; t < 9 && tank.speed > .05; t += FRAME) { tank.update(FRAME, press({ brake: 1 })); dive = Math.min(dive, tank.bodyPitch) }
  const distance = Math.abs(tank.z - from)
  console.log(`# 0-32 km/h ${thirty.toFixed(1)} s, top ${top.toFixed(1)} km/h, stops in ${distance.toFixed(1)} m / ${t.toFixed(1)} s, squat ${(squat * DEG).toFixed(1)} deg, dive ${(dive * DEG).toFixed(1)} deg`)
  assert.ok(top > 60 && top < 72, `top ${top}`); assert.ok(distance < 45, `stops in ${distance}`)
  assert.ok(Math.abs(tank.x) < .01 && Math.abs(tank.heading) < .001, 'straight')
  assert.ok(dive < -.02 && squat > .008)
  run(tank, 3, press({ brake: 1 })); assert.equal(tank.gear, 'R'); assert.ok(tank.speed < -4)
  finite(tank)
})

test('turns on the spot through a full circle without drifting away', () => {
  for (const steer of [1, -1]) {
    const tank = createTankBody({ map: flat }); tank.place(5, 7, .4)
    let turned = 0, last = tank.heading, t = 0, far = 0, jerk = 0, before = 0
    for (; t < 20 && Math.abs(turned) < Math.PI * 2; t += FRAME) {
      tank.update(FRAME, press({ steer })); turned += wrapAngle(tank.heading - last); last = tank.heading
      far = Math.max(far, Math.hypot(tank.x - 5, tank.z - 7)); jerk = Math.max(jerk, Math.abs(tank.yawRate - before)); before = tank.yawRate
    }
    console.log(`# circle ${steer > 0 ? 'right' : 'left'} in ${t.toFixed(1)} s, moved ${(far * 100).toFixed(1)} cm, belts ${tank.belts.map(b => b.speed.toFixed(2))} m/s`)
    assert.equal(Math.sign(turned), steer); assert.ok(t < 11 && t > 6, `${t} s`); assert.ok(far < .2, `drifted ${far}`); assert.ok(jerk < .05, `jerk ${jerk}`)
    assert.ok(tank.belts[0].speed * steer > .5 && tank.belts[1].speed * steer < -.5, 'tracks run opposite ways')
    run(tank, 1); assert.ok(Math.abs(tank.yawRate) < .01, 'stops turning')
  }
})

test('steers while driving, the same at any frame rate, and swings its tail in reverse', () => {
  const turned = [1 / 120, FRAME, 1 / 20].map(dt => { const tank = createTankBody({ map: flat }); tank.place(0, 0, 0, 12); run(tank, 2, press({ throttle: .5, steer: 1 }), null, dt); return tank.heading })
  assert.ok(turned.every(h => h > .6 && Math.abs(h - turned[1]) < .12), `${turned}`)
  const tank = createTankBody({ map: flat }); run(tank, 2, press({ brake: 1 })); run(tank, 1.5, press({ brake: 1, steer: 1 }))
  assert.ok(tank.heading < -.3 && tank.speed < -3)
})

test('the turret follows the aim on both sides and across north, and stays put while the hull turns', () => {
  const tank = createTankBody({ map: flat })
  run(tank, 1, press(), { yaw: 1, pitch: .1 })
  assert.ok(Math.abs(tank.turret - GUN.traverse) < .08, `45 deg/s, was ${tank.turret}`)
  run(tank, 2, press(), { yaw: 1, pitch: .1 }); assert.ok(Math.abs(tank.turret - 1) < .01 && Math.abs(tank.gun - .1) < .01)
  run(tank, 4, press(), { yaw: -1, pitch: .1 }); assert.ok(Math.abs(tank.turret + 1) < .01)
  // From just left of north to just right of it, and the same across south: always the short way.
  tank.place(0, 0, 0); run(tank, 3, press(), { yaw: -.3, pitch: 0 }); let most = 0
  for (let i = 0; i < 90; i++) { tank.update(FRAME, press(), { yaw: .3 + Math.PI * 2, pitch: 0 }); most = Math.max(most, Math.abs(tank.turret)) }
  assert.ok(most < .31 && Math.abs(tank.turret - .3) < .02)
  run(tank, 6, press(), { yaw: 3, pitch: 0 })
  for (let i = 0; i < 60; i++) { tank.update(FRAME, press(), { yaw: -3, pitch: 0 }); assert.ok(Math.abs(tank.turret) > 2.95) }
  // Hull heading east: a gun that points north is turned left on it.
  tank.place(0, 0, Math.PI / 2); run(tank, 4, press(), { yaw: 0, pitch: 0 }); assert.ok(Math.abs(tank.turret + Math.PI / 2) < .01)
  let worst = 0
  for (let i = 0; i < 300; i++) { tank.update(FRAME, press({ steer: 1 }), { yaw: 0, pitch: 0 }); const s = tank.heading + tank.turret; worst = Math.max(worst, Math.abs(wrapAngle(s))) }
  assert.ok(worst < .01, `stabilised within ${worst}`)
})

test('elevation limits hold, over the deck too', () => {
  const tank = createTankBody({ map: flat })
  run(tank, 3, press(), { yaw: 0, pitch: 1 }); assert.ok(Math.abs(tank.gun - GUN.high) < 1e-6)
  run(tank, 3, press(), { yaw: 0, pitch: -1 }); assert.ok(Math.abs(tank.gun - GUN.low) < 1e-6)
  run(tank, 6, press(), { yaw: Math.PI, pitch: -1 }); assert.ok(Math.abs(tank.gun) < 1e-6 && Math.abs(tank.turret) > 3)
})

test('reload time, and the kick of a shot', () => {
  const tank = createTankBody({ map: flat }); run(tank, 3, press(), { yaw: .5, pitch: .05 })
  const shot = tank.fire(), m = tank.muzzle()
  assert.equal(shot.speed, 260); assert.ok(Math.abs(Math.hypot(shot.dx, shot.dy, shot.dz) - 1) < 1e-9)
  assert.ok(Math.abs(Math.atan2(shot.dx, -shot.dz) - .5) < .01 && Math.abs(shot.dy - Math.sin(.05)) < .005, 'fires where it points')
  assert.ok(Math.hypot(shot.x - m.x, shot.y - m.y, shot.z - m.z) < .01 && Math.hypot(shot.x, shot.z) > 5 && shot.y > 1.9)
  let nose = 0, back = 0, wait = 0
  while (wait < 3) { wait += FRAME; tank.update(FRAME, press(), { yaw: .5, pitch: .05 }); nose = Math.max(nose, tank.bodyPitch); back = Math.max(back, tank.recoil); if (tank.reload < 1) assert.equal(tank.fire(), null); else break }
  console.log(`# reload ${wait.toFixed(2)} s, nose up ${(nose * DEG).toFixed(1)} deg`)
  assert.ok(Math.abs(wait - 1.6) < .03); assert.ok(nose > .01 && back > .95); assert.ok(tank.fire())
  run(tank, 4); assert.ok(Math.abs(tank.bodyPitch) < .003 && Math.hypot(tank.x, tank.z) < .6, 'calm again')
})

test('a shell hits a wall 300 m away, a pole, a moving body, and the ground', () => {
  const colliders = createColliders(), hits = [], shells = createShells({ map: flat, colliders, onHit: hit => hits.push(hit) })
  const wall = colliders.addBox({ x: 0, z: -300, hx: 20, hz: .15, minY: 0, maxY: 14 })
  const tank = createTankBody({ map: flat, colliders }); run(tank, 1, press(), { yaw: 0, pitch: .01 })
  const fly = (shot, dt, bodies, seconds = 6) => { hits.length = 0; shells.add(shot); for (let t = 0; t < seconds; t += dt) shells.update(dt, bodies); assert.equal(shells.list.length, 0); return hits }
  for (const dt of [FRAME, .1]) {
    run(tank, 2, press(), { yaw: 0, pitch: .01 })
    const [hit, ...more] = fly(tank.fire(), dt)
    assert.equal(more.length, 0); assert.equal(hit.target, wall); assert.ok(Math.abs(hit.z + 299.85) < .01 && hit.nz === 1 && hit.y > 0 && hit.y < 6, JSON.stringify(hit))
  }
  const pole = colliders.addCircle({ x: 60, z: 0, r: .2, minY: 0, maxY: 8 }), level = { x: 0, y: 2, z: 0, dx: 1, dy: 0, dz: 0, speed: 260 }
  assert.equal(fly(level, .1)[0].target, pole); assert.ok(hits[0].nx < -.9)
  const van = { x: 30, y: 0, z: 1, heading: .3, hl: 2.5, hw: 1, height: 2.2 }
  assert.equal(fly(level, .1, [van])[0].target, van)
  const [down] = fly({ ...level, dx: 0, dz: 1 }, FRAME)
  assert.equal(down.target, null); assert.ok(Math.abs(down.y) < .05 && down.ny === 1 && down.z > 200, 'ground')
  const hill = createShells({ map: field('grass', (x, z) => z < -100 ? (-100 - z) * .5 : 0), onHit: hit => hits.push(hit) }); hits.length = 0
  hill.add({ ...level, dx: 0, dz: -1 }); hill.update(.1); hill.update(.1); hill.update(.1); hill.update(.1); hill.update(.1)
  assert.equal(hits.length, 1); assert.ok(hits[0].nz > .3 && Math.abs(hits[0].y - (-100 - hits[0].z) * .5) < .1)
})

test('climbs 25 degrees on grass, and a kerb', () => {
  const tan = Math.tan(25 / DEG), slope = field('grass', (x, z) => z < 0 ? -z * tan : 0), tank = createTankBody({ map: slope })
  tank.place(0, 8, 0); run(tank, 14, press({ throttle: 1 }))
  console.log(`# 25 deg slope: ${(tank.speed * KMH).toFixed(1)} km/h, height ${tank.y.toFixed(1)} m`)
  assert.ok(tank.y > 15 && tank.speed > 1.5); finite(tank)
  const at = { x: tank.x, z: tank.z }; for (let i = 0; i < 300; i++) tank.update(FRAME, press({ brake: tank.speed > .1 ? 1 : 0, handbrake: true }))
  run(tank, 3, press({ handbrake: true })); assert.ok(Math.hypot(tank.x - at.x, tank.z - at.z) < 8, 'holds on the slope')
  const kerb = createTankBody({ map: field('asphalt', (x, z) => z < -10 ? .18 : 0) }); let pop = 0
  kerb.place(0, 0, 0, 5); for (let i = 0; i < 300; i++) { const vy = kerb.vy; kerb.update(FRAME, press({ throttle: .4 })); pop = Math.max(pop, Math.abs(kerb.vy - vy)) }
  assert.ok(kerb.z < -20 && Math.abs(kerb.y - .18) < .03 && !kerb.upsideDown, `kerb ${kerb.z} ${kerb.y}`); assert.ok(pop < 2.2, `pop ${pop}`)
})

test('no NaN with long frames, bad input, walls and real terrain', () => {
  const map = createWorldMap(), colliders = createColliders(), tank = createTankBody({ map, colliders })
  const road = map.roads[0], p = map.roadPose(road, 200, 0, {})
  tank.place(p.x, p.z, p.heading); colliders.addBox({ x: p.x + Math.sin(p.heading) * 60, z: p.z - Math.cos(p.heading) * 60, hx: 9, hz: 1, heading: p.heading })
  for (let i = 0; i < 900; i++) {
    tank.update(.1, { throttle: i % 90 < 60 ? 1 : 0, brake: i % 90 > 70 ? 1 : 0, steer: Math.sin(i * .07), handbrake: i % 200 > 190, boost: true }, { yaw: i * .05, pitch: Math.sin(i * .1) })
    if (i % 17 === 0) tank.fire()
    finite(tank)
  }
  tank.update(NaN, press()); tank.update(FRAME, { throttle: NaN, steer: undefined, brake: 'x' }, { yaw: NaN, pitch: 0 }); finite(tank)
  assert.ok(RIG.hubs.length === 7)
})

test('the model: contract data, budget, sound geometry, and tracks that hang together', () => {
  const tank = createTank({ map: flat }), data = tank.model.userData, count = { near: 0, far: 0, calls: 0 }
  for (const key of ['dims', 'paint', 'headLights', 'brakeLights', 'seat', 'door', 'turret', 'gun', 'muzzle']) assert.ok(data[key], key)
  let links = null
  tank.model.traverse(o => {
    if (!o.isMesh) return
    if (o.name === 'track links') links = o
    const far = /far/.test(o.name), p = o.geometry.attributes.position, n = o.geometry.attributes.normal
    for (let i = 0; i < p.array.length; i++) assert.ok(Number.isFinite(p.array[i]), o.name)
    assert.equal(p.count, n.count)
    count[far ? 'far' : 'near'] += (o.geometry.index?.count ?? p.count) / 3 * (o.isInstancedMesh ? o.count : 1); if (!far) count.calls++
  })
  console.log(`# ${count.near} triangles in ${count.calls} calls near, ${count.far} far`)
  assert.ok(count.near < 105000 && count.calls <= 14 && count.far < 6000, JSON.stringify(count))
  // Drive over rough ground: neighbours in the track stay one pitch apart, and nothing lies below the ground by more than a pad.
  const belt = createBelt(), rough = createTank({ map: field('grass', (x, z) => .07 * Math.sin(z * 1.7) + .04 * Math.sin(x + z * .6)) }); rough.body.place(0, 0, 0)
  rough.model.traverse(o => { if (o.name === 'track links') links = o })
  for (let i = 0; i < 400; i++) rough.update(FRAME, press({ throttle: 1, steer: Math.sin(i * .02) * .6 }), { yaw: 0, pitch: 0 })
  const e = links.instanceMatrix.array, at = i => [e[i * 16 + 13], e[i * 16 + 14]]; let least = 9, most = 0
  for (let row = 0; row < 2; row++) for (let i = 0; i < belt.count; i++) { const a = at(row * belt.count + i), b = at(row * belt.count + (i + 1) % belt.count), d = Math.hypot(a[0] - b[0], a[1] - b[1]); least = Math.min(least, d); most = Math.max(most, d) }
  console.log(`# ${belt.count} links a side, ${(belt.pitch * 1000).toFixed(0)} mm apart, ${(least * 1000).toFixed(0)}-${(most * 1000).toFixed(0)} mm over rough ground`)
  assert.ok(least > belt.pitch * .9 && most < belt.pitch * 1.08, `${least} ${most}`)
  // The barrel of the model is where the shot comes from.
  tank.update(FRAME, press(), { yaw: .6, pitch: .1 }); for (let i = 0; i < 200; i++) tank.update(FRAME, press({ steer: .5 }), { yaw: .6, pitch: .1 })
  tank.model.updateMatrixWorld(true); const m = data.muzzle.matrixWorld.elements, shot = tank.fire()
  assert.ok(Math.hypot(m[12] - shot.x, m[13] - shot.y, m[14] - shot.z) < .01, `${m[12] - shot.x} ${m[13] - shot.y} ${m[14] - shot.z}`)
  assert.ok(Math.abs(-m[8] - shot.dx) < 1e-3 && Math.abs(-m[9] - shot.dy) < 1e-3 && Math.abs(-m[10] - shot.dz) < 1e-3)
  data.paint.color.set(FINISHES[2].color); tank.setNight(1); assert.ok(data.headLights.emissiveIntensity > 3)
  tank.dispose(); rough.dispose()
})
