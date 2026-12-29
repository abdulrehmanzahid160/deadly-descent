import assert from 'node:assert/strict'
import test from 'node:test'
import { AIRPORT } from '../src/open/core/mapData.js'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createColliders } from '../src/open/core/colliders.js'
import { createPedestrians } from '../src/open/person/pedestrians.js'
import { onRoad } from '../src/open/person/sidewalks.js'

const map = createWorldMap(), { town } = map.pads, DT = 1 / 60
// Four blocks, one in each quarter of the town, 2 m from the kerbs of the two avenues.
const blocks = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k]) => [[7, 7], [90, 7], [90, 90], [7, 90]].map(([x, z]) => ({ x: town.x + i * x, z: town.z + k * z })))

function setup({ quality = 'high', sidewalks = blocks, seed = 7, x = town.x + 9, z = town.z + 9, mode = 'foot' } = {}) {
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647, log = { made: 0, disposed: 0, playing: 0, updates: 0 }
  const library = { createCivilian: () => { log.made++; return { object: { visible: true, position: { set() {} }, rotation: { set() {} }, traverse() {}, removeFromParent() {} }, setMotion() {}, play() { log.playing++ }, stop() {}, update() { log.updates++ }, dispose() { log.disposed++ } } } }
  const colliders = createColliders(), player = { mode, body: null, x, y: map.heightAt(x, z), z, vx: 0, vz: 0, speed: 0 }
  // The camera stands at the player and looks north unless turned.
  const camera = { matrixWorld: { elements: new Float64Array(16) }, fov: 55, aspect: 1.6 }
  const look = heading => { const e = camera.matrixWorld.elements; e[8] = -Math.sin(heading); e[10] = Math.cos(heading); e[12] = player.x; e[14] = player.z }
  look(0)
  const crowd = createPedestrians({ scene: { add() {} }, map, colliders, emit() {}, library, sidewalks, quality, random })
  const run = (seconds, each, vehicles = []) => { for (let k = 0; k < seconds * 60; k++) { crowd.update(DT, player, camera, vehicles); each?.(k) } }
  return { ...crowd, colliders, player, look, camera, run, log, inTown: () => crowd.people.filter(p => p.zone.id === 'town') }
}
const car = (x, z, heading, speed, extra) => ({ kind: 'car', x, y: map.heightAt(x, z), z, heading, vx: Math.sin(heading) * speed, vz: -Math.cos(heading) * speed, yawRate: 0, hl: 2.3, hw: .95, height: 1.4, mass: 1500, ...extra })
const drive = b => { b.heading += b.yawRate * DT; const v = Math.hypot(b.vx, b.vz); b.vx = Math.sin(b.heading) * v; b.vz = -Math.cos(b.heading) * v; b.x += b.vx * DT; b.z += b.vz * DT }
/** Depth of a person's circle inside the car's box. */
const overlap = (b, p) => { const dx = p.x - b.x, dz = p.z - b.z, s = Math.sin(b.heading), c = Math.cos(b.heading), a = Math.max(0, Math.abs(dx * c + dz * s) - b.hw), l = Math.max(0, Math.abs(dx * s - dz * c) - b.hl); return .34 - Math.hypot(a, l) }

test('the right number of people for the quality, and nobody far from town', () => {
  for (const [quality, n] of [['low', 6], ['medium', 10], ['high', 14]]) {
    const t = setup({ quality }); t.run(8)
    assert.equal(t.inTown().length, n, quality)
  }
  const away = setup({ x: -800, z: -200 }); away.run(4)
  assert.equal(away.people.length, 0)
  const ring = setup({ sidewalks: [], x: town.x, z: town.z - 225 }); ring.run(20)
  assert.ok(ring.inTown().length >= 8, `the stand-in loop round the ring works too: ${ring.inTown().length}`)
})

test('one or two people at the airport terminal and at the viewpoint', () => {
  const { terminal } = AIRPORT, t = setup({ x: terminal.x, z: terminal.z - 70 }); t.look(0); t.run(15)
  assert.equal(t.people.length, 2); assert.ok(t.people.every(p => p.zone.id === 'terminal'))
  const top = t.zones.find(zone => zone.id === 'summit'), v = setup({ x: top.x + 40, z: top.z }); v.look(Math.PI / 2); v.run(15)
  assert.equal(v.people.length, 2); assert.ok(v.people.every(p => p.zone.id === 'summit' && Math.abs(p.y - map.heightAt(p.x, p.z)) < .3))
})

test('people appear out of view, leave when far away and are hidden beyond 140 m', () => {
  const t = setup(), known = new Set()
  let turned = 0
  t.run(40, k => {
    if (k % 600 === 599) turned++
    for (const p of t.people) if (!known.has(p)) {
      known.add(p)
      const e = t.camera.matrixWorld.elements, dx = p.x - e[12], dz = p.z - e[14], d = Math.hypot(dx, dz)
      assert.ok(d > 115 || (dx * -e[8] + dz * -e[10]) / d < Math.cos(.6), `popped up in view at ${d.toFixed(0)} m`)
      assert.ok(d > 28)
    }
    if (k % 600 === 599) t.look(turned * 1.5)
  })
  assert.ok(known.size >= 14)
  // Camera pulled far back: nobody is drawn. Player gone: nobody is kept.
  t.camera.matrixWorld.elements[12] += 260; t.run(.1)
  assert.ok(t.people.filter(p => Math.hypot(p.x - t.camera.matrixWorld.elements[12], p.z - t.camera.matrixWorld.elements[14]) > 140).every(p => !p.body.avatar.object.visible))
  t.player.x -= 900; t.run(.5)
  assert.equal(t.people.length, 0)
})

test('ten minutes of town life: both directions, varied pace, pauses, chats, crossings; no overlaps, no walls, no wandering on the road', () => {
  const t = setup({ seed: 11 }), seen = {}, dirs = new Set(), paces = new Set(), g = {}, spot = {}
  // Walls along the inner edge of the pavement, and a few poles on it.
  for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    t.colliders.addBox({ x: town.x + i * 48.5, z: town.z + k * 48.5, hx: 39, hz: 39 })
    for (const d of [25, 45, 65]) t.colliders.addCircle({ x: town.x + i * 7.6, z: town.z + k * d, r: .12 })
  }
  let strays = 0, samples = 0
  t.run(600, k => {
    if (k % 10) return
    for (const p of t.people) {
      seen[p.state] = (seen[p.state] || 0) + 1; samples++
      if (p.state === 'walk') { dirs.add(p.dir); paces.add(p.pace.toFixed(1)) }
      assert.ok(Number.isFinite(p.x + p.y + p.z + p.heading + p.speed) && Math.abs(p.y - map.groundAt(p.x, p.z, g).y) < .5 && p.speed < 6.6)
      if (p.state !== 'cross' && p.state !== 'flee' && onRoad(map, p.x, p.z, -.2)) strays++
      Object.assign(spot, { x: p.x, y: p.y, z: p.z })
      assert.ok(!t.colliders.pushCircle(spot, .28), `in a wall, ${p.state}`)
      assert.ok(Math.hypot(p.x - t.player.x, p.z - t.player.z) > .6, 'walked into the player')
      if (p.mate) assert.notEqual(p.mate.body.who, p.body.who, 'talking to their double')
      for (const q of t.people) if (q !== p) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > .5, `${p.state} and ${q.state} overlap`)
    }
  })
  for (const state of ['walk', 'stand', 'talk', 'wait', 'cross']) assert.ok(seen[state] > 20, `${state}: ${JSON.stringify(seen)}`)
  assert.ok(seen.walk > samples * .45, JSON.stringify(seen))
  assert.equal(dirs.size, 2); assert.ok(paces.size >= 4)
  assert.ok(strays < samples * .004, `${strays} of ${samples} on the road without crossing`)
  assert.ok(!seen.flee && !seen.stumble)
})

test('they wait at the kerb while cars keep coming, and cross when the road is clear', () => {
  const t = setup({ seed: 3 }), stream = [0, 1, 2, 3, 4, 5].map(i => car(town.x + 2.2, town.z + 90 - i * 30, 0, 12)), busy = { wait: 0, cross: 0 }
  // An endless line of cars on the north-south avenue.
  t.run(120, () => {
    for (const b of stream) { b.z += b.vz * DT; if (b.z < town.z - 90) b.z += 180 }
    for (const p of t.people) if (p.crossing && Math.abs(p.crossing.ux) > .9 && Math.abs(p.z - town.z) < 60) { if (p.state === 'wait') busy.wait++; if (p.state === 'cross') busy.cross++ }
  }, stream)
  assert.ok(busy.wait > 30, `waited ${busy.wait}`); assert.equal(busy.cross, 0)
  let crossed = 0
  t.run(150, () => { for (const p of t.people) if (p.state === 'cross') crossed++ })
  assert.ok(crossed > 100)
})

test('they get out of the way of a car on the pavement, in good time', () => {
  let tried = 0, touched = 0, startled = 0
  for (const speed of [8, 14, 22, 32]) for (const bearing of [0, .8, 2.2, 3.6, 5]) for (const bend of [0, .25]) {
    const t = setup({ seed: tried + 5 }); t.run(6)
    const p = t.inTown().filter(q => ['walk', 'stand', 'talk'].includes(q.state)).sort((a, b) => Math.hypot(a.x - t.player.x, a.z - t.player.z) - Math.hypot(b.x - t.player.x, b.z - t.player.z))[0]
    // Aimed at where they will be 3.5 s from now, so the car comes straight for them.
    const b = car(p.x + p.vx * 3.5 - Math.sin(bearing) * speed * 3.5, p.z + p.vz * 3.5 + Math.cos(bearing) * speed * 3.5, bearing, speed, { yawRate: bend })
    if (bend) { b.x = p.x - (Math.cos(bearing - bend * 3.5) - Math.cos(bearing)) * speed / bend; b.z = p.z - (Math.sin(bearing - bend * 3.5) - Math.sin(bearing)) * speed / bend; b.heading = bearing - bend * 3.5; b.vx = Math.sin(b.heading) * speed; b.vz = -Math.cos(b.heading) * speed }
    tried++
    let hit = false, fled = false
    t.run(6, () => { drive(b); if (overlap(b, p) > .02) hit = true; if (p.state === 'flee') fled = true; assert.notEqual(Number.isFinite(p.x), false) }, [b])
    if (hit) touched++
    if (fled) startled++
  }
  assert.ok(startled > tried * .6, `${startled} of ${tried} reacted`)
  assert.ok(touched <= tried * .05, `${touched} of ${tried} were touched`)
})

test('ordinary traffic in its lane does not scare people on the pavement', () => {
  const t = setup(), stream = [0, 1, 2].flatMap(i => [car(town.x + 2.2, town.z + 90 - i * 60, 0, 13), car(town.x - 2.2, town.z - 90 + i * 60, Math.PI, 13)])
  let scared = 0
  t.run(60, () => { for (const b of stream) { b.z += b.vz * DT; if (Math.abs(b.z - town.z) > 95) b.z -= Math.sign(b.vz) * 185 } for (const p of t.people) if (p.state === 'flee' || p.state === 'stumble') scared++ }, stream)
  assert.equal(scared, 0)
})

test('a car that still reaches somebody pushes them clear; they stumble, recover and hurry off', () => {
  for (const speed of [4, 12, 30]) {
    const t = setup({ seed: speed }); t.run(6)
    const p = t.inTown().find(q => q.state === 'walk'), b = car(p.x + .3, p.z + 2.5, 0, speed), states = new Set()
    let deepest = 0
    t.run(9, k => { deepest = Math.max(deepest, overlap(b, p)); states.add(p.state); if (k < 120) drive(b); else b.vx = b.vz = 0 }, [b])
    for (const state of ['stumble', 'hurry', 'walk']) assert.ok(states.has(state), `${state} at ${speed} m/s: ${[...states]}`)
    assert.ok(deepest < .1, `${deepest.toFixed(2)} m inside the car at ${speed} m/s`)
    assert.ok(t.people.includes(p) && p.lean === 0)
  }
})

test('pinned between a car and a wall they slip out', () => {
  const t = setup(); t.run(6)
  const p = t.inTown().find(q => q.state === 'walk'); t.colliders.addBox({ x: p.x, z: p.z - 5.4, hx: 12, hz: 5 })
  const b = car(p.x, p.z + 3.4, 0, 2.5)
  t.run(4, () => { if (b.z > p.z + 2.2) b.z -= 2.5 * DT; else b.vz = 0 }, [b])
  assert.ok(overlap(b, p) < .05); assert.ok(!t.colliders.pushCircle({ x: p.x, y: p.y, z: p.z }, .28))
})

test('quality, reset, destroy and cost', () => {
  const t = setup(); t.run(10)
  const cars = Array.from({ length: 14 }, (_, i) => car(town.x + 2.2, town.z + 90 - i * 14, 0, 10)), start = performance.now()
  t.run(30, null, cars)
  const ms = (performance.now() - start) / 1800
  assert.ok(ms < .5, `${ms.toFixed(3)} ms`)
  t.setQuality('low'); assert.equal(t.inTown().length, 6)
  t.setQuality('medium'); t.run(6); assert.equal(t.inTown().length, 10)
  t.reset(); assert.equal(t.people.length, 0)
  t.run(6); assert.ok(t.log.made <= 20, 'bodies are reused')
  t.destroy(); assert.equal(t.people.length, 0); assert.equal(t.log.disposed, t.log.made)
})
