import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createColliders } from '../src/open/core/colliders.js'
import { bodyOverlap } from '../src/open/core/dynamics.js'
import { createNetwork } from '../src/open/traffic/network.js'
import { createTraffic } from '../src/open/traffic/traffic.js'

const map = createWorldMap(), DT = 1 / 60
const size = (length, width, height, wheelbase) => ({ length, width, height, wheelbase, track: 1.6, wheelRadius: .34 })
const models = [['sedan', size(4.7, 1.85, 1.45, 2.8)], ['hatch', size(4.1, 1.8, 1.5, 2.55)], ['van', size(5.4, 2.05, 2.3, 3.2)], ['lorry', size(7.6, 2.45, 3.1, 4.4)]].map(([id, dims]) => ({ id, dims, make: () => new THREE.Group() }))

function world(count = 22) {
  const events = [], traffic = createTraffic({ scene: new THREE.Scene(), map, colliders: createColliders(), models, count, emit: (type, data) => events.push({ type, ...data }) })
  const body = { kind: 'car', x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, yawRate: 0, hl: 2.3, hw: 1, height: 1.25, mass: 1500 }
  const player = { mode: 'car', body, x: 0, y: 0, z: 0, vx: 0, vz: 0, speed: 0, parked: [] }
  const put = (road, s, t, v = 0, turn = 0) => {
    const p = map.roadPose(road, s, t), h = p.heading + turn
    Object.assign(body, { x: p.x, y: p.y, z: p.z, heading: h, vx: Math.sin(h) * v, vz: -Math.cos(h) * v, yawRate: 0 })
    sync()
  }
  const sync = () => Object.assign(player, { x: body.x, y: body.y, z: body.z, vx: body.vx, vz: body.vz, speed: Math.hypot(body.vx, body.vz) })
  return { events, traffic, body, player, put, sync }
}
/** Runs a player for some minutes and returns the worst things that happened. */
function watch(seconds, move) {
  const w = world(), { traffic, player, body } = w, overlap = new Map(), still = new Map(), wrong = new Map()
  const worst = { overlap: 0, still: 0, wrong: 0, bad: 0, pop: Infinity, ms: 0, cars: 0 }
  const more = (table, key, on) => { const v = on ? (table.get(key) || 0) + .1 : 0; table.set(key, v); return v }
  for (let i = 0; i < seconds * 60; i++) {
    move(w, i * DT)
    const old = i > 5 ? new Set(traffic.cars) : null, start = performance.now()
    traffic.update(DT, player, i % 2)
    worst.ms += performance.now() - start
    if (old) for (const c of traffic.cars) if (!old.has(c)) worst.pop = Math.min(worst.pop, Math.hypot(c.x - player.x, c.z - player.z))
    if (i % 6) continue
    worst.cars += traffic.cars.length / (seconds * 10)
    traffic.cars.forEach((c, a) => {
      for (const k of ['x', 'y', 'z', 'heading', 'pitch', 'roll', 'vx', 'vy', 'vz', 'yawRate', 'v', 'steer', 'spin']) if (!Number.isFinite(c[k])) worst.bad++
      for (const o of traffic.cars.slice(a + 1)) if (Math.abs(c.x - o.x) < 9 && Math.abs(c.z - o.z) < 9) worst.overlap = Math.max(worst.overlap, more(overlap, `${c.id}-${o.id}`, c.mode !== 'crash' && o.mode !== 'crash' && bodyOverlap(c, o)))
      worst.still = Math.max(worst.still, more(still, c.id, c.mode !== 'crash' && c.v < .3))
      worst.wrong = Math.max(worst.wrong, more(wrong, c.id, c.mode === 'lane' && c.v > 1 && c.t < c.hw * .3))
    })
  }
  worst.ms /= seconds * 60
  const kinds = {}; for (const e of w.events) kinds[e.type] = (kinds[e.type] || 0) + 1
  console.log(`# ${Object.entries(worst).map(([k, v]) => `${k} ${Number.isFinite(v) ? v.toFixed(3) : v}`).join(', ')} ${JSON.stringify(kinds)}`)
  assert.equal(worst.bad, 0, 'every number stays finite')
  assert.ok(worst.overlap < 1, `cars inside each other for ${worst.overlap} s`)
  assert.ok(worst.still < 40, `stuck for ${worst.still} s`)
  assert.ok(worst.wrong < 12, `wrong side for ${worst.wrong} s`)
  assert.ok(worst.pop > 110, `appeared ${worst.pop} m away`)
  assert.ok(worst.cars > 14, `only ${worst.cars} cars`)
  return { ...w, body, kinds, worst }
}
/** Drives along a road like a careful person: slows down behind others. */
function driver(road, start, lane, dir, speed) {
  const state = { s: start, v: speed }
  return ({ traffic, put }) => {
    const p = map.roadPose(road, state.s), fx = Math.sin(p.heading) * dir, fz = -Math.cos(p.heading) * dir
    const near = traffic.cars.some(c => { const dx = c.x - p.x, dz = c.z - p.z, on = dx * fx + dz * fz; return on > 0 && on < 7 + state.v * 1.4 && Math.abs(dx * fz - dz * fx) < 4 })
    state.v = Math.max(0, Math.min(speed, state.v + (near ? -8 : 4) * DT)); state.s += state.v * dir * DT
    put(road, state.s, map.laneOffset(road, lane, 1), state.v, dir < 0 ? Math.PI : 0)
  }
}

test('network: every junction has ways through, turns can be driven, routes reach everywhere', () => {
  const net = createNetwork(map)
  for (const node of net.nodes) for (const m of node.moves) {
    assert.ok(m.tightest < 1 / 3.4, `${m.kind} ${m.road.id} to ${m.to.road.id} is too tight`)
    const p = map.roadPose(m.to.road, m.to.s, map.laneOffset(m.to.road, m.to.lane, m.to.dir))
    assert.ok(Math.hypot(p.x - m.xs[m.n], p.z - m.zs[m.n]) < .5)
  }
  for (const a of map.roads) for (const b of map.roads) {
    const way = net.route(a, a.length * .4, b, b.length * .6)
    assert.ok(way.length < 14000 && way.legs.length, `${a.id} to ${b.id}`)
    for (let i = 1; i < way.legs.length; i++) { const p = map.roadPose(way.legs[i - 1].road, way.legs[i - 1].to), q = map.roadPose(way.legs[i].road, way.legs[i].from); assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 16, 'legs join up') }
  }
})
test('player parked in a highway lane for 5 minutes: traffic goes round', () => {
  const { kinds } = watch(310, ({ put }) => put('highway', 1500, map.laneOffset('highway', 1, 1)))
  assert.ok(!kinds.impact, 'nobody drives into a parked car')
})
test('player parked on the town street for 5 minutes', () => { watch(310, ({ put }) => put('avenue', 900, map.laneOffset('avenue', 0, 1))) })
test('player in the wrong lane of the highway for 5 minutes: drivers get out of the way', () => {
  const s = { at: 500 }
  const seen = new Map(); let crashes = 0, read = 0 // A car that is pushed along reports many impacts, but that is one crash.
  watch(310, ({ put, events }, time) => {
    for (; read < events.length; read++) { const e = events[read]; if (e.type !== 'impact') continue; if (!(time - seen.get(e.other) < 2)) crashes++; seen.set(e.other, time) }
    s.at += 30 * DT; put('highway', s.at, map.laneOffset('highway', 0, -1), 30)
  })
  assert.ok(crashes < 4, `${crashes} head-on crashes`)
})
test('player drives through town for 5 minutes', () => { watch(310, driver('ring', 60, 0, 1, 13)) })
test('player drives the pass', () => { watch(280, driver('pass', 60, 0, 1, 14)) })

test('a hit car slides, warns with its lights, and later finds its lane again', () => {
  const { traffic, player, body, put, sync, events } = world(1)
  const car = traffic.place('highway', 1, 1, 1500, 20)
  put('highway', 1523, map.laneOffset('highway', 1, 1), 30, Math.PI) // Too close for anybody to dodge.
  let hit = false, worst = 0
  for (let i = 0; i < 60 * 60; i++) {
    traffic.update(DT, player, 0)
    if (car.mode === 'crash') { hit = true; worst = Math.max(worst, car.hurt) }
    if (hit) { body.vx *= .97; body.vz *= .97; body.yawRate *= .97 }
    body.x += body.vx * DT; body.z += body.vz * DT; body.y = map.heightAt(body.x, body.z); sync()
    if (hit && car.mode === 'crash' && i === 240) assert.ok(car.hazard)
    if (hit && car.mode === 'lane') break
  }
  assert.ok(hit && worst > 8, `hit at ${worst} m/s`)
  assert.ok(events.some(e => e.type === 'impact' && e.body === body && e.other === car && e.speed > 8))
  assert.equal(car.mode, 'lane', 'is driving again within a minute')
})
test('fast close passes count once per car, more when head-on', () => {
  const { traffic, player, put, events } = world(1)
  traffic.place('highway', -1, 0, 1700, 27)
  for (let i = 0, s = 1500; i < 60 * 8; i++) { s += 40 * DT; put('highway', s, -.1, 40); traffic.update(DT, player, 0) }
  const near = events.filter(e => e.type === 'nearMiss')
  assert.equal(near.length, 1); assert.ok(near[0].headOn && near[0].speed > 55)
})
test('drivers pull over for a siren and brake for people on foot', () => {
  const { traffic, player, put } = world(1), siren = { kind: 'police', mode: 'free', siren: true, x: 0, y: 0, z: 0, heading: 0, vx: 0, vz: 0, yawRate: 0, hl: 2.4, hw: .95, height: 1.5, mass: 1700 }
  const car = traffic.place('highway', 1, 1, 1500, 26)
  put('highway', 1500, 60); traffic.units.push(siren)
  let edge = 0
  for (let i = 0, s = 1430; i < 60 * 5; i++) {
    s += 38 * DT; const p = map.roadPose('highway', s, 2.4); Object.assign(siren, { x: p.x, y: p.y, z: p.z, heading: p.heading, vx: Math.sin(p.heading) * 38, vz: -Math.cos(p.heading) * 38 })
    traffic.update(DT, player, 0); edge = Math.max(edge, car.t)
  }
  assert.ok(edge > 7.4, `moved over to ${edge}`)
  const other = world(1), walker = map.roadPose('avenue', 900, map.laneOffset('avenue', 0, 1)), c = other.traffic.place('avenue', 1, 0, 850, 13)
  Object.assign(other.player, { mode: 'foot', body: null, x: walker.x, y: walker.y, z: walker.z, vx: 0, vz: 0, speed: 0 })
  for (let i = 0; i < 60 * 6; i++) { other.traffic.update(DT, other.player, 0); assert.ok(Math.hypot(c.x - walker.x, c.z - walker.z) > c.hl + .3, 'nobody is run over') }
})
test('parked vehicles of the player are obstacles', () => {
  const { traffic, player, put, events } = world(1), p = map.roadPose('valley-road', 1200, map.laneOffset('valley-road', 0, 1))
  put('valley-road', 1200, 70)
  player.parked = [{ kind: 'car', x: p.x, y: p.y, z: p.z, heading: p.heading, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, yawRate: 0, hl: 2.3, hw: 1, height: 1.3, mass: 1500 }]
  const car = traffic.place('valley-road', 1, 0, 1120, 18)
  for (let i = 0; i < 60 * 40 && car.s < 1240; i++) traffic.update(DT, player, 0)
  assert.ok(car.s >= 1240, `got past (s ${car.s})`); assert.ok(!events.some(e => e.type === 'impact'))
})
test('quality sets the number of cars, reset and destroy clean up', () => {
  const { traffic, player, put } = world(14), scene = new THREE.Scene()
  put('highway', 1500, 30)
  for (let i = 0; i < 60; i++) traffic.update(DT, player, 0)
  assert.ok(traffic.cars.length >= 12 && traffic.cars.length <= 14)
  traffic.setQuality('high'); for (let i = 0; i < 60 * 60; i++) traffic.update(DT, player, 0)
  assert.ok(traffic.cars.length > 22, `${traffic.cars.length} cars on high`)
  const other = createTraffic({ scene, map, colliders: createColliders(), models, count: 5 }); other.update(DT, player, 0); other.destroy()
  assert.equal(scene.children.length, 0)
})
