import test from 'node:test'
import assert from 'node:assert/strict'
import { bodyOverlap } from '../src/open/core/dynamics.js'
import { createColliders } from '../src/open/core/colliders.js'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createNetwork } from '../src/open/traffic/network.js'
import { createBot } from '../src/open/traffic/police-bot.js'
import { createPolice } from '../src/open/traffic/police.js'

const map = createWorldMap(), network = createNetwork(map), DT = 1 / 60, KMH = 3.6
const axes = () => ({ x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z } })
const makeModel = () => ({ visible: true, position: axes(), rotation: axes(), userData: { siren: false, setSiren(on) { this.siren = on } } })
const scene = { add(...items) { for (const item of items) item.parent = scene }, remove() {} }

/** Police with a scripted player and a stand-in for the traffic. */
function setup(start = {}, { colliders = createColliders() } = {}) {
  const events = [], traffic = { cars: [], units: [], hits: [], network, knock(c, speed) { c.knocked = speed } }
  const police = createPolice({ scene, map, colliders, emit: (type, data) => events.push({ type, ...data }), traffic, makeModel })
  const bot = createBot(map, network, start)
  const run = (seconds, each) => { for (let t = 0; t < seconds; t += DT) { bot.update(DT); police.update(DT, bot.player, 0); bot.publish(); if (each?.(t) === false) return t } return seconds }
  return { police, bot, run, events, traffic, colliders, count: type => events.filter(e => e.type === type).length, last: type => events.findLast(e => e.type === type) }
}
const finite = police => { for (const u of police.units) for (const [k, v] of Object.entries(u)) if (typeof v === 'number') assert.ok(!Number.isNaN(v), `${u.role} ${k} = ${v}`) }
const chasing = police => police.units.filter(u => u.role === 'chase')

test('a chase starts only for speeding in view of a patrol', () => {
  const run = ({ speed, distance = 100 }) => {
    const w = setup({ s: 1500, speed: speed / KMH, lane: 1 }); w.bot.want = speed / KMH
    // Only this patrol exists; the regular ones come later.
    w.police.place('highway', 1500 + distance, { lateral: 9.4, role: 'post' })
    w.run(.35)
    return w.police.state.status
  }
  assert.equal(run({ speed: 110 }), 'clear')
  assert.equal(run({ speed: 160 }), 'pursuit')
  assert.equal(run({ speed: 160, distance: -400 }), 'clear')
  // Behind a building nobody sees it.
  const colliders = createColliders(), w = setup({ s: 1500, speed: 45, lane: 1 }, { colliders })
  const between = map.roadPose('highway', 1560, 0)
  colliders.addBox({ x: between.x, z: between.z, hx: 60, hz: 2, heading: between.heading, minY: between.y - 9, maxY: between.y + 40 })
  w.police.place('highway', 1620, { lateral: 9.4, role: 'post' }); w.bot.want = 45
  w.run(.6); assert.equal(w.police.state.status, 'clear')
  // Not on foot, and not off the road.
  const foot = setup({ s: 1500 }); foot.police.place('highway', 1540, { lateral: 9.4, role: 'post' })
  for (let i = 0; i < 60; i++) foot.police.update(DT, { ...foot.bot.player, mode: 'foot', body: null, vx: 60, speed: 60 })
  assert.equal(foot.police.state.status, 'clear')
  const field = map.roadPose('highway', 1500, 60), player = { mode: 'car', body: null, x: field.x, y: map.heightAt(field.x, field.z), z: field.z, vx: 50, vz: 0, speed: 50 }
  assert.equal(map.speedLimitAt(player.x, player.z), null)
  for (let i = 0; i < 60; i++) foot.police.update(DT, player)
  assert.equal(foot.police.state.status, 'clear')
})

test('hitting a police car, or traffic in front of one, starts a chase', () => {
  const a = setup({ s: 1500, speed: 15, lane: 1 }); a.bot.want = 15
  a.police.place('highway', 1522, { lateral: 6.2, role: 'post' })
  a.run(2); assert.equal(a.police.state.status, 'pursuit'); assert.ok(a.count('impact') > 0)
  const b = setup({ s: 1500, speed: 15, lane: 1 }); b.bot.want = 15
  b.police.place('highway', 1560, { lateral: 9.6, role: 'post' }); b.run(.5); assert.equal(b.police.state.status, 'clear')
  b.traffic.hits.push({ speed: 9 }); b.run(.05); assert.equal(b.police.state.status, 'pursuit')
})

test('the chase escalates with time and speed, and units keep up at 180 km/h', () => {
  const w = setup({ s: 500, speed: 50, lane: 0 }); w.bot.want = 50
  w.police.place('highway', 470, { lateral: 5.4, v: 40, role: 'chase' }); w.police.provoke(1)
  let most = 0, near = 0, samples = 0
  w.run(100, t => { const n = chasing(w.police).length; most = Math.max(most, w.police.units.length); if (t > 25) { samples++; if (w.police.units.some(u => u.away < 45)) near++ } if (Math.round(t * 60) % 60 === 0) finite(w.police); return n >= 0 })
  const levels = w.events.filter(e => e.type === 'wanted').map(e => e.level)
  console.log(`# levels ${levels}, most units ${most}, a unit within 45 m for ${(near / samples * 100).toFixed(0)}% of the time, travelled ${w.bot.travelled.toFixed(0)} m, status ${w.police.state.status}`)
  assert.deepEqual(levels, [...levels].sort()); assert.ok(levels.at(-1) >= 3); assert.ok(most >= 4 && most <= 8); assert.ok(near / samples > .7)
})

test('units take the hairpins of the pass', () => {
  const w = setup({ id: 'pass', s: 260, speed: 12 }); w.bot.want = 17
  w.police.place('pass', 225, { lateral: 1.7, v: 12 }); w.police.place('pass', 205, { lateral: 1.7, v: 12 }); w.police.provoke(2)
  let near = 0, samples = 0, off = 0
  w.run(75, () => { samples++; if (w.police.units.some(u => u.away < 40)) near++; for (const u of chasing(w.police)) if (!u.onRoad || Math.abs(u.lat) > u.road.halfWidth + 1) off++; return w.bot.s < 1900 })
  console.log(`# pass: at ${w.bot.s.toFixed(0)} m, within 40 m ${(near / samples * 100).toFixed(0)}%, off the road ${(off / samples * 100).toFixed(1)}% of unit time`)
  assert.ok(near / samples > .85); assert.ok(off / samples < .1)
})

test('a player who stops is boxed in and busted once, then reset clears everything', () => {
  const w = setup({ s: 1500, speed: 30, lane: 1 })
  for (let i = 0; i < 4; i++) w.police.place('highway', 1470 - i * 14, { lateral: i % 2 ? 2.4 : 6, v: 28 })
  w.police.provoke(3); w.bot.want = 0
  const at = w.run(20, () => !w.count('busted'))
  console.log(`# busted after ${at.toFixed(1)} s, fine ${w.last('busted')?.fine}, ${w.police.units.filter(u => u.away < 9).length} units within 9 m`)
  assert.ok(at > 3 && at < 14); assert.ok(w.last('busted').fine > 0)
  w.run(3); assert.equal(w.count('busted'), 1)
  w.police.reset()
  assert.equal(w.police.units.length, 0); assert.deepEqual([w.police.state.status, w.police.state.level, w.police.state.busted], ['clear', 0, 0]); assert.equal(w.last('wanted').level, 0)
  w.run(1); assert.equal(w.police.state.status, 'clear')
})

test('leaving the car does not end the chase', () => {
  const w = setup({ s: 1500, lane: 1 }); w.police.place('highway', 1380, { lateral: 6, v: 20 }); w.police.provoke(1)
  const p = map.roadPose('highway', 1500, 13), player = { mode: 'foot', body: null, x: p.x, y: map.heightAt(p.x, p.z), z: p.z, vx: 0, vz: 0, speed: 0, parked: [w.bot.body] }
  let t = 0
  for (; t < 25 && !w.count('busted'); t += DT) w.police.update(DT, player)
  assert.ok(w.count('busted') === 1, 'busted on foot'); assert.ok(t > 3, `after ${t}`)
  finite(w.police)
})

test('out of sight means a search, then an escape; flying away works too', () => {
  for (const flying of [false, true]) {
    const w = setup({ s: 1500, speed: 20, lane: 1 }); w.police.place('highway', 1440, { lateral: 6, v: 20 }); w.police.provoke(2); w.bot.want = 20
    w.run(2); assert.equal(w.police.state.status, 'pursuit')
    const far = map.roadPose('highway', 5200, 6), y = far.y + (flying ? 120 : 0), player = { mode: flying ? 'heli' : 'car', body: null, x: far.x, y, z: far.z, vx: 0, vz: 0, speed: 0, heading: 0 }
    let searching = false, t = 0, before = 0
    for (; t < 40 && !w.count('escaped'); t += DT) { w.police.update(DT, player); searching ||= w.police.state.status === 'searching'; assert.ok(w.count('escaped') || w.police.state.evade >= before - .02); before = w.police.state.evade }
    console.log(`# ${flying ? 'flying' : 'driving'}: escaped after ${t.toFixed(1)} s, reward ${w.last('escaped')?.reward}`)
    assert.ok(searching); assert.ok(t > 12 && t < 26); assert.equal(w.police.state.status, 'clear'); assert.equal(w.police.state.level, 0); assert.ok(w.last('escaped').reward > 0)
    assert.ok(w.police.units.every(u => !u.siren))
  }
})

test('six units neither overlap nor stay stuck, and stay cheap', () => {
  const w = setup({ s: 900, speed: 30, lane: 0 }); w.bot.want = 30
  for (let i = 0; i < 6; i++) w.police.place('highway', 860 - i * 15, { lateral: i % 2 ? 2.4 : 6, v: 28 })
  w.police.provoke(5)
  for (let i = 0; i < 8; i++) { const p = map.roadPose('highway', 1200 + i * 90, map.laneOffset('highway', i % 2, 1)); w.traffic.cars.push({ kind: 'traffic', id: i, x: p.x, y: p.y, z: p.z, heading: p.heading, hl: 2.3, hw: .95, height: 1.5, mass: 1500, vx: 0, vz: 0, yawRate: 0, speed: 0 }) }
  let deep = 0, worst = 0, cost = 0, frames = 0
  const still = new Map(), phases = [[30, 14], [8, 10], [30, 10]]
  for (const [speed, seconds] of phases) {
    w.bot.want = speed
    for (let t = 0; t < seconds; t += DT) {
      w.bot.update(DT)
      const begin = performance.now(); w.police.update(DT, w.bot.player, .5); if (frames++ > 120) cost += performance.now() - begin
      w.bot.publish()
      const { units } = w.police
      for (const u of units) { const n = u.role === 'chase' && u.want > 3 && Math.abs(u.speed) < .4 ? (still.get(u) || 0) + DT : 0; still.set(u, n); worst = Math.max(worst, n) }
      for (let i = 0; i < units.length; i++) for (let j = 0; j < i; j++) { const hit = bodyOverlap(units[i], units[j]); if (hit) deep = Math.max(deep, hit.depth) }
      if (w.count('busted')) break
    }
  }
  finite(w.police)
  console.log(`# overlap at most ${deep.toFixed(2)} m, longest standstill ${worst.toFixed(1)} s, ${(cost / (frames - 120)).toFixed(3)} ms per update with ${w.police.units.length} units`)
  assert.ok(deep < .35); assert.ok(worst < 3); assert.ok(cost / (frames - 120) < .7)
})

test('a road block leaves a gap and stands out of sight', () => {
  const w = setup({ s: 5600, speed: 45, lane: 0 }); w.police.provoke(5); w.run(.2)
  assert.ok(w.police.placeBlock())
  const block = w.police.units.filter(u => u.role === 'block')
  assert.ok(block.length >= 2)
  for (const u of block) assert.ok(Math.hypot(u.x - w.bot.body.x, u.z - w.bot.body.z) > 300)
  // A car in the fast lane fits through.
  const { road, s, dir } = block[0].block
  for (let d = -8; d <= 8; d += 1) {
    const p = map.roadPose(road, s + d * dir, map.laneOffset(road, 0, dir)), car = { ...w.bot.body, x: p.x, y: p.y, z: p.z, heading: p.heading }
    for (const u of block) assert.equal(bodyOverlap(car, u), null, `blocked at ${d}`)
  }
})
