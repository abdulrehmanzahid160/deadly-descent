import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorldMap } from '../core/worldMap.js'
import { HOUSE } from '../core/mapData.js'
import { createWingmen } from './wingmen.js'

const dt = 1 / 60
const flat = { heightAt: () => 0 }
const jetSlots = [[-24, 1, 14], [24, 1, 14], [-44, 4, -8], [44, 4, -8]]
const heliSlots = [[-26, 3, 10], [26, 3, 10]]

function playerAt(mode, x, y, z) {
  return { mode, x, y, z, vx: 0, vz: 0, speed: 0, body: { heading: 0, vy: 0, onGround: false, hw: 2, hl: 14, span: 28, height: 10 } }
}

function fixture(map = flat) {
  const scene = new Set(), aircraft = []
  const make = async () => {
    const body = {
      model: {}, idleTime: 0,
      idle(step) { this.idleTime += step },
      setNight(value) { this.night = value },
      applyToModel() {},
      update() { assert.fail('Flight simulation was called') },
    }
    aircraft.push(body)
    return body
  }
  const wings = createWingmen({ scene: { add: x => scene.add(x), remove: x => scene.delete(x) }, map, makeHeli: make, makeJet: make })
  return { wings, scene, aircraft }
}

function separation(aircraft, player, map) {
  const { heading, hl, hw, span, height } = player.body
  const c = Math.cos(heading), s = Math.sin(heading)
  for (let i = 0; i < aircraft.length; i++) {
    const a = aircraft[i], dx = a.x - player.x, dz = a.z - player.z
    const across = Math.max(0, Math.abs(dx * c + dz * s) - Math.max(hw, span / 2))
    const along = Math.max(0, Math.abs(dx * s - dz * c) - hl)
    const above = Math.max(0, a.y - player.y - height, player.y - a.y)
    assert.ok(a.y >= map.heightAt(a.x, a.z) + 22 - 1e-7, 'terrain clearance')
    assert.ok(Math.hypot(across, along, above) >= 14 - 1e-7, 'player hull clearance')
    for (let j = 0; j < i; j++) {
      const b = aircraft[j]
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) >= 14 - 1e-7, 'wingman separation')
    }
  }
}

function slotError(aircraft, player, slots) {
  const { heading, hw, span } = player.body
  const c = Math.cos(heading), s = Math.sin(heading)
  return Math.max(...aircraft.map((body, i) => {
    const [side, up, ahead] = slots[i], lateral = side + Math.sign(side) * Math.max(hw, span / 2)
    return Math.hypot(body.x - player.x - lateral * c - ahead * s,
      body.y - player.y - up, body.z - player.z - lateral * s + ahead * c)
  }))
}

function advance(player, speed, turn, climb) {
  player.body.heading += turn * dt
  player.body.vy = climb
  player.vx = Math.sin(player.body.heading) * speed
  player.vz = -Math.cos(player.body.heading) * speed
  player.x += player.vx * dt; player.z += player.vz * dt; player.y += climb * dt
  player.speed = speed
}

for (const [kind, slots, speed, turn] of [['plane', jetSlots, 145, .19], ['heli', heliSlots, 53, .24]]) {
  test(`${kind} joins from behind and holds formation through a turn and climb`, async t => {
    const { wings, aircraft } = fixture()
    const player = playerAt(kind, 0, 600, 0)
    advance(player, speed, 0, 0)
    await wings.start(kind, player)
    assert.equal(aircraft.length, slots.length)
    assert.ok(aircraft.every(a => a.z > player.z + 450))
    for (let i = 0; i < 600; i++) {
      advance(player, speed, 0, 0)
      wings.update(dt, player, .8)
      separation(aircraft, player, flat)
    }
    const join = slotError(aircraft, player, slots)
    assert.ok(join < 6, `10 s slot error ${join}`)
    let worst = 0
    for (let i = 0; i < 960; i++) {
      const blend = Math.min(1, i / 120)
      advance(player, speed, turn * blend, 8 * blend)
      wings.update(dt, player, .8)
      separation(aircraft, player, flat)
      worst = Math.max(worst, slotError(aircraft, player, slots))
      assert.ok(aircraft.every(a => Math.abs(a.roll) <= (kind === 'heli' ? 25 : 65) * Math.PI / 180))
    }
    assert.ok(worst < 6, `turn and climb slot error ${worst}`)
    assert.ok(aircraft.every(a => a.idleTime > 25 && a.engine === 1 && a.night === .8))
    t.diagnostic(`10 s slot error ${join.toFixed(2)} m, peak turn and climb error ${worst.toFixed(2)} m`)
  })
}

test('formation rises off its slots over the hills near the house', async t => {
  const map = createWorldMap(), { wings, aircraft } = fixture(map)
  const { x, z } = HOUSE.spawn
  const player = playerAt('plane', x, map.heightAt(x, z) + 25, z)
  advance(player, 85, 0, 0)
  await wings.start('plane', player)
  let min = Infinity, maxRise = 0
  for (let i = 0; i < 1200; i++) {
    advance(player, 85, .36, 0)
    player.y = map.heightAt(player.x, player.z) + 25
    wings.update(dt, player, 0)
    separation(aircraft, player, map)
    for (const a of aircraft) {
      min = Math.min(min, a.altitude)
      if (i > 420) maxRise = Math.max(maxRise, a.y - player.y - 4)
    }
  }
  assert.ok(maxRise > 5, `terrain slot rise ${maxRise}`)
  t.diagnostic(`minimum terrain clearance ${min.toFixed(2)} m`)
})

test('terrain lookahead starts a climb before reaching a ridge', async () => {
  const map = { heightAt: (x, z) => Math.max(0, 110 - Math.abs(z + 1020) * 1.1) }
  const { wings, aircraft } = fixture(map)
  const player = playerAt('plane', 0, 65, 0)
  advance(player, 100, 0, 0)
  await wings.start('plane', player)
  let anticipated = false
  for (let i = 0; i < 720; i++) {
    advance(player, 100, 0, 0)
    wings.update(dt, player, 0)
    separation(aircraft, player, map)
    if (aircraft.some(a => a.z > -920 && a.z < -790 && a.y > 90 && a.vy > 2)) anticipated = true
  }
  assert.ok(anticipated)
})

test('grounded aircraft wait, takeoff draws wingmen in, and leaving starts a staggered exit', async () => {
  for (const kind of ['plane', 'heli']) {
    const { wings, aircraft } = fixture()
    const player = playerAt(kind, 0, 0, 0)
    player.body.onGround = true
    await wings.start(kind, player)
    for (let i = 0; i < 600; i++) wings.update(dt, player, 0)
    for (const a of aircraft) {
      const radius = Math.hypot(a.x, a.z)
      assert.ok(kind === 'plane' ? Math.abs(radius - 700) < 6 : radius > 35 && radius < 48)
      assert.ok(Math.abs(a.y - (kind === 'plane' ? 350 : 45)) < 2)
    }
    player.body.onGround = false; player.y = 180
    const speed = kind === 'plane' ? 85 : 36
    for (let i = 0; i < 600; i++) {
      advance(player, speed, 0, 0)
      wings.update(dt, player, 0)
      separation(aircraft, player, flat)
    }
    const error = slotError(aircraft, player, kind === 'plane' ? jetSlots : heliSlots)
    assert.ok(error < 6, `${kind} takeoff slot error ${error}, ${aircraft.map(a => [Math.round(a.x - player.x), Math.round(a.y - player.y), Math.round(a.z - player.z)].join('/')).join(' ')}`)
    player.mode = 'foot'; player.body = null
    wings.update(dt, player, 0)
    assert.equal(wings.state.on, false)
    assert.equal(wings.state.count, aircraft.length)
    for (let i = 0; i < 2400 && wings.state.count; i++) wings.update(dt, player, 0)
    assert.equal(wings.state.count, 0)
    assert.ok(aircraft.every(a => !a.model.visible && Math.hypot(a.x - player.x, a.z - player.z) > 1500))
  }
})

test('stop during loading keeps a reusable hidden formation and destroy removes it', async () => {
  const { wings, aircraft, scene } = fixture()
  const player = playerAt('heli', 0, 450, 0)
  const pending = wings.start('heli', player)
  wings.stop()
  await pending
  assert.deepEqual(wings.state, { on: false, kind: null, count: 0 })
  assert.ok(aircraft.every(a => !a.model.visible))
  await wings.start('heli', player)
  assert.deepEqual(wings.state, { on: true, kind: 'heli', count: 2 })
  assert.equal(aircraft.length, 2)
  assert.ok(aircraft.every(a => a.model.visible))
  wings.reset()
  assert.ok(aircraft.every(a => !a.model.visible))
  await wings.start('heli', player)
  assert.equal(aircraft.length, 2)
  wings.destroy()
  assert.equal(scene.size, 0)

  const other = fixture()
  const loading = other.wings.start('heli', player)
  other.wings.destroy()
  await loading
  assert.equal(other.scene.size, 0)
})
