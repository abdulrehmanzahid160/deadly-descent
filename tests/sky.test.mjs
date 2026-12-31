import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createBattle, steer } from '../src/open/aircraft/combat.js'
import { createParachute } from '../src/open/parachute.js'
import { CAPITAL } from '../src/open/core/mapData.js'

const flat = { heightAt: () => 0, groundAt: (x, z, out) => Object.assign(out, { y: 0, surface: 'grass' }), lake: { x: 5000, z: 5000, y: -9 } }
const jet = () => ({ x: 0, y: 500, z: 0, heading: 0, pitch: 0, vx: 0, vy: 0, vz: -90 })
const fly = (body, dt) => { body.x += body.vx * dt; body.z += body.vz * dt }
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647

test('steer turns towards the goal by no more than asked', () => {
  const d = { x: 0, y: 0, z: -1 }; steer(d, { x: 1, y: 0, z: 0 }, .3)
  assert.ok(Math.abs(Math.atan2(d.x, -d.z) - .3) < 1e-6); steer(d, { x: 1, y: 0, z: 0 }, 9); assert.ok(Math.abs(d.x - 1) < 1e-6)
  const back = { x: 0, y: 0, z: -1 }; for (let i = 0; i < 50; i++) steer(back, { x: 0, y: 0, z: 1 }, .2); assert.ok(back.z > .99)
})

test('a locked jet is shot down, and the battle is won when all are gone', () => {
  for (const seed of [3, 11, 27, 90]) {
    const seen = [], body = jet(), battle = createBattle({ map: flat, random: seeded(seed), on: (name, data) => seen.push([name, data]) })
    battle.begin(body, 2); assert.equal(battle.fire(body), false); let t = 0
    for (; battle.state.on && t < 240; t += 1 / 30) {
      const target = [...battle.state.enemies].filter(e => e.alive).sort((a, b) => a.far - b.far)[0]
      if (target) { const want = Math.atan2(target.x - body.x, -(target.z - body.z)), turn = Math.atan2(Math.sin(want - body.heading), Math.cos(want - body.heading)); body.heading += Math.max(-.4, Math.min(.4, turn * 2)) / 30; body.y += Math.max(-.5, Math.min(.5, target.y - body.y)); body.vx = Math.sin(body.heading) * 95; body.vz = -Math.cos(body.heading) * 95 }
      fly(body, 1 / 30); if (battle.state.lock >= 1 && !battle.state.missiles.some(m => m.own)) battle.fire(body); if (battle.state.danger) battle.flares(body); battle.update(1 / 30, body)
    }
    assert.ok(!battle.state.on, `still fighting after ${t} s with seed ${seed}`); assert.equal(battle.state.down, 2); assert.deepEqual(seen.at(-2)[0] === 'end' || seen.at(-1)[0] === 'end', true)
  }
})

test('the missiles never run out, with a short wait between two shots', () => {
  const body = jet(), battle = createBattle({ map: flat, random: seeded(5) }); battle.begin(body, 1); const [enemy] = battle.state.enemies; let shots = 0, last = -9
  for (let t = 0; t < 60; t += 1 / 30) {
    Object.assign(enemy, { x: 0, z: -600, y: 500, tricks: 99 }); battle.state.missiles.length = 0
    battle.update(1 / 30, body); if (battle.fire(body)) { assert.ok(t - last > .9); last = t; shots++ }
  }
  assert.ok(shots > 45, `${shots} shots`)
})

test('an enemy missile hits a jet that does nothing, and flares save it', () => {
  for (const save of [false, true]) {
    let hurt = 0, fooled = 0; const body = jet(), battle = createBattle({ map: flat, random: seeded(5), on: name => { if (name === 'hurt') hurt++; if (name === 'fooled') fooled++ } })
    battle.begin(body, 1); const [enemy] = battle.state.enemies
    for (let i = 0; i < 30 * 40 && !hurt && !fooled; i++) { fly(body, 1 / 30); Object.assign(enemy, { x: body.x, z: body.z + 600, y: 500, heading: 0, mode: 'hunt' }); if (save && battle.state.danger) battle.flares(body); battle.update(1 / 30, body) }
    assert.equal(hurt, save ? 0 : 1); assert.equal(fooled, save ? 1 : 0)
  }
})

test('the parachute opens by itself and always sets the player down softly', () => {
  for (const height of [60, 140, 700]) {
    let landed = null; const person = new THREE.Object3D(), walker = { heading: 0, place(x, z, h, y) { Object.assign(this, { x, y, z }) } }
    const chute = createParachute({ scene: new THREE.Scene(), map: flat, colliders: { roofAt: () => null, pushCircle() {} }, walker, person, onLand: at => { landed = at } })
    chute.start({ x: 0, y: height, z: 0, vx: 0, vy: 0, vz: -70, heading: 0 }); let t = 0, last = 0
    for (; chute.state.on && t < 200; t += 1 / 30) { last = walker.vy ?? 0; chute.update(1 / 30, { forward: 0, right: 0, jump: false }); chute.show(1 / 30) }
    assert.ok(landed, 'landed'); assert.ok(last > -8, `touched down at ${last} m/s from ${height} m`); chute.destroy()
  }
})

test('every state aircraft stands inside its hall with room to spare', () => {
  const half = { airliner: 14.2, bizjet: 9.7, turboprop: 6.4, plane: 5.6, fighter: 4.6 }
  for (const { type, x } of CAPITAL.aircraft) if (type !== 'heli') { const hall = CAPITAL.halls.find(h => Math.abs(h.x - x) < h.half); assert.ok(hall && Math.abs(hall.x - x) + half[type] < hall.half - 1.2, type) }
  const row = CAPITAL.aircraft.filter(a => a.type !== 'heli'); for (let i = 1; i < row.length; i++) assert.ok(row[i].x - row[i - 1].x > half[row[i].type] + half[row[i - 1].type] + 1, row[i].id)
})
