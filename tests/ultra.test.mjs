import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createUltra, LOWEST, SALVO } from '../src/open/government/ultra.js'
import { createDogfights } from '../src/open/aircraft/dogfights.js'
import { createBattle } from '../src/open/aircraft/combat.js'
import { createDefence, THREAT } from '../src/open/government/defence.js'
import { COUNTDOWN } from '../src/open/government/strike.js'
import { createCountry } from '../src/open/government/country.js'
import { BATTERIES } from '../src/open/core/mapData.js'

const seeded = (s = 7) => () => (s = (s * 16807) % 2147483647) / 2147483647
const hills = { heightAt: (x, z) => 40 + 35 * Math.sin(x / 210) * Math.cos(z / 170) }, layer = { add(...n) { assert.ok(n.slice(0, 6).every(Number.isFinite)) } }
const sky = blasts => ({ glow: layer, smoke: layer, blast: (x, y, z) => blasts.push({ x, y, z }) })

test('ultra war: missiles all around, stopped high up even when the player does nothing', () => {
  const blasts = [], ultra = createUltra({ map: hills, sparks: sky(blasts), places: BATTERIES, random: seeded() }), focus = { x: 300, z: -200, heading: 0 }; let most = 0, sides = new Set()
  for (let t = 0; t < 60; t += 1 / 30) {
    ultra.update(1 / 30, true, focus); most = Math.max(most, ultra.state.missiles.length)
    for (const m of ultra.state.missiles) { assert.ok(m.y > hills.heightAt(m.x, m.z) + LOWEST * .6, 'a missile came too low'); sides.add(`${m.x > focus.x} ${m.z > focus.z}`) }
  }
  assert.ok(most >= 6, `${most} at once`); assert.equal(sides.size, 4); assert.ok(blasts.length > 35, `${blasts.length} stopped`); assert.ok(blasts.every(b => b.y > hills.heightAt(b.x, b.z) + LOWEST * .6))
  ultra.update(1 / 30, false, focus); assert.equal(ultra.state.missiles.length, 0); assert.equal(ultra.salvo(focus), 0)
})

test('ultra war: one press fires at six things at once, and each hit counts once', () => {
  const hits = [], ultra = createUltra({ map: hills, sparks: sky([]), places: BATTERIES, random: seeded(11), onHit: target => hits.push(target) }), focus = { x: 0, z: 0, heading: 1 }
  while (ultra.state.missiles.filter(m => !m.taken).length < 4) ultra.update(1 / 30, true, focus)
  const jets = [1, 2, 3, 4].map(i => ({ other: true, alive: true, taken: false, x: i * 200, y: 320, z: 90, vx: 90, vy: 0, vz: 20 }))
  assert.equal(ultra.salvo(focus, jets), SALVO); assert.equal(ultra.salvo(focus, jets), 0, 'reloading')
  for (let t = 0; t < 4.5; t += 1 / 30) ultra.update(1 / 30, true, focus)
  assert.equal(hits.length, SALVO); assert.equal(new Set(hits).size, SALVO); assert.ok(hits.every(target => !target.alive))
})

test('dogfights: ten jets in smooth turns above the hills, and one that is hit falls and is replaced', async () => {
  const model = new THREE.Group(); model.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial())); const scene = new THREE.Scene()
  const fights = createDogfights({ scene, map: hills, sparks: sky([]), random: seeded(3), makeJet: async () => ({ model, applyToModel() { model.position.set(this.x || 0, this.y || 0, this.z || 0) } }) }), focus = { x: 0, z: 0, vx: 0, vz: 0 }, before = new Map()
  let lost = 0; fights.update(1 / 30, true, focus); await new Promise(done => setTimeout(done, 5)); assert.equal(fights.targets().length, 5)
  for (let t = 0; t < 50; t += 1 / 30) {
    fights.update(1 / 30, true, focus)
    for (const jet of fights.state.pairs.flatMap(p => p.jets)) {
      if (!jet.alive) { if (!before.get(jet)?.down) lost++; before.set(jet, { down: true }); continue }
      assert.ok(jet.y > hills.heightAt(jet.x, jet.z) + 45, `too low: ${jet.y}`); const old = before.get(jet); if (old && !old.down) assert.ok(Math.hypot(jet.x - old.x, jet.y - old.y, jet.z - old.z) < 14, 'a jump'); before.set(jet, { x: jet.x, y: jet.y, z: jet.z })
    }
  }
  assert.ok(lost > 1, `${lost} lost`); const red = fights.targets()[0]; red.alive = false; for (let t = 0; t < 22; t += 1 / 30) fights.update(1 / 30, true, focus)
  assert.ok(red.gone); assert.ok(fights.targets().length >= 3 && !fights.targets().includes(red)); fights.update(1 / 30, false, focus); assert.equal(fights.targets().length, 0); assert.ok(scene.children.every(part => !part.visible))
})

test('the fighter fires six missiles with one press, also at jets of the dogfights', () => {
  const body = { x: 0, y: 400, z: 0, vx: 0, vy: 0, vz: -90, heading: 0, pitch: 0 }, others = [{ other: true, alive: true, tricks: 0, x: 120, y: 420, z: -700, vx: 0, vy: 0, vz: -60 }], down = [], battle = createBattle({ map: { heightAt: () => 0 }, random: seeded(5), others: () => others, on: (name, d) => { if (name === 'down') down.push(d.enemy) } })
  battle.begin(body, 4); for (let t = 0; t < 12 && battle.state.lock < 1; t += 1 / 60) battle.update(1 / 60, body)
  assert.ok(battle.fire(body, 6)); let own = 0; for (let t = 0; t < .9; t += 1 / 60) { battle.update(1 / 60, body); own = Math.max(own, battle.state.missiles.filter(m => m.own).length) } assert.equal(own, 6)
  for (let t = 0; t < 8; t += 1 / 60) battle.update(1 / 60, body)
  assert.ok(down.length >= 3, `${down.length} down`); assert.ok(!others[0].alive)
})

test('no long waits: the first launch and the countdown take three seconds, and one press fires at everything', () => {
  assert.ok(COUNTDOWN <= 3); assert.ok(THREAT.ultra > THREAT.war)
  const defence = createDefence({ country: createCountry({}, () => .999), random: seeded(9) }); defence.begin(false, 5); let t = 0; for (; defence.state.phase === 'warning'; t += .1) defence.update(.1, { manual: true }); assert.ok(t <= 3.2, `${t} s`)
  let fired = 0, spent = 0; for (; defence.state.phase === 'attack' && spent < 40; spent += .1) { fired += defence.fireAll(); defence.update(.1, { manual: true }) }
  assert.ok(fired >= 5); assert.ok(spent < 26, `${spent} s`); assert.ok(defence.state.tracks.filter(track => track.status === 'down').length >= 4)
})
