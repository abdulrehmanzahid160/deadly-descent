import assert from 'node:assert/strict'
import test from 'node:test'
import { HOUSE, PLAY_LIMIT } from '../src/open/core/mapData.js'
import { seeded } from '../src/open/core/noise.js'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createMissions, MISSIONS } from '../src/open/missions.js'

const map = createWorldMap()

function setup(options = {}) {
  const events = [], missions = createMissions({ map, random: () => .5, tell: (kind, detail) => events.push({ kind, ...detail }), ...options })
  const player = { x: 0, y: map.heightAt(0, 0), z: 0, speed: 0, mode: 'foot', onGround: true, wanted: 0 }
  function at(x, z, mode, dt = .25, extra = {}) {
    Object.assign(player, { x, y: map.heightAt(x, z), z, mode, speed: 0, onGround: true, wanted: 0 }, extra)
    missions.update(dt, player)
  }
  function finish(id) {
    const base = MISSIONS.find(mission => mission.id === id).reward, event = events.at(-1)
    assert.equal(missions.state.active, null)
    assert.equal(missions.hud(), null)
    assert.equal(missions.state.done[id], 1)
    assert.equal(event.kind, 'done')
    assert.equal(event.id, id)
    assert.ok(event.text && event.reward >= base && event.reward <= base * 1.5)
    assert.equal(events.filter(event => event.kind === 'aboard').length, 1)
    return event.reward
  }
  return { ...missions, events, player, at, finish }
}

test('the helicopter lands by the climbers, waits six seconds and lands at the hospital', () => {
  const m = setup()
  assert.equal(m.start('climbers'), true)
  assert.equal(m.hud().left, null)
  assert.equal(m.hud().comfort, null)
  assert.deepEqual(m.hud().smoke, { x: -240, y: map.heightAt(-240, -1524), z: -1524 })
  m.at(-240, -1524, 'heli', 1, { onGround: false })
  m.at(-240, -1524, 'foot')
  m.at(-240, -1524, 'heli', 1, { speed: 2 })
  assert.equal(m.state.active.leg, 0)
  m.at(-240, -1524, 'heli')
  m.at(-240, -1524, 'heli', 3)
  assert.equal(m.hud().progress, .5)
  m.at(-280, -1524, 'heli')
  assert.equal(m.hud().progress, 0)
  for (let frame = 0; frame < 59; frame++) m.at(-240, -1524, 'heli', .1)
  assert.equal(m.state.active.aboard, false)
  m.at(-240, -1524, 'heli', .1)
  assert.equal(m.state.active.aboard, true)
  assert.deepEqual(m.hud().target, { x: 634, z: 466 })
  assert.equal(m.hud().smoke, null)
  m.at(634, 466, 'heli', 60, { onGround: false })
  assert.equal(m.state.active.leg, 2)
  m.at(634, 466, 'heli')
  m.finish('climbers')
  assert.deepEqual(m.events.map(event => event.kind), ['started', 'leg', 'aboard', 'leg', 'done'])
})

test('the boat pickup requires ten continuous seconds hovering above the water', () => {
  const m = setup(), { x, y, z } = map.lake
  assert.equal(m.start('boat'), true)
  assert.deepEqual(m.hud().target, { x, z })
  m.at(x, z, 'heli', 10, { y: y + 14, onGround: false })
  m.at(x, z, 'heli', 10, { y: y - .1, onGround: false })
  m.at(x, z, 'heli', 10, { y: y + 5 })
  m.at(x, z, 'plane', 10, { y: y + 5, onGround: false })
  assert.equal(m.hud().progress, 0)
  m.at(x, z, 'heli', 5, { y: y + 13.9, onGround: false })
  assert.equal(m.hud().progress, .5)
  m.at(x, z, 'heli', 1, { y: y + 5, onGround: false, speed: 4 })
  assert.equal(m.hud().progress, 0)
  m.at(x, z, 'heli', 10, { y: y + 5, onGround: false })
  assert.equal(m.state.active.aboard, true)
  const { x: homeX, z: homeZ } = HOUSE.helipad
  assert.deepEqual(m.hud().target, { x: homeX, z: homeZ })
  m.at(homeX, homeZ, 'heli', 40)
  m.finish('boat')
})

test('the pilot gives a rounded compass clue until the smoke comes into range', () => {
  const m = setup()
  m.at(0, 0, 'foot')
  assert.equal(m.start('pilot'), true)
  const { x, z } = m.state.active.spot
  m.at(x + 480, z + 480, 'heli', 4, { onGround: false })
  assert.equal(m.hud().text, 'Pilot: 700 m northwest.')
  assert.equal(m.hud().smoke, null)
  m.at(x - 501, z, 'heli')
  assert.equal(m.hud().text, 'Pilot: 500 m east.')
  assert.equal(m.hud().smoke, null)
  m.at(x - 500, z, 'heli')
  assert.deepEqual(m.hud().smoke, { x, y: map.heightAt(x, z), z })
  m.at(x, z, 'heli', 1, { onGround: false })
  assert.equal(m.state.active.aboard, false)
  m.at(x, z, 'heli')
  assert.equal(m.state.active.aboard, true)
  assert.equal(m.hud().smoke, null)
  m.at(640, 1374, 'heli', 90)
  m.finish('pilot')
})

test('medicine needs three stopped seconds at the gate and pays more for a faster trip', () => {
  function deliver(travel) {
    const m = setup()
    assert.equal(m.start('medicine'), true)
    assert.equal(m.hud().left, 540)
    m.at(-220, -1712, 'car', 20)
    assert.equal(m.state.active.aboard, false)
    m.at(500, 1292, 'car', 3, { speed: 1 })
    assert.equal(m.hud().progress, 0)
    m.at(500, 1292, 'car', 2)
    assert.equal(m.hud().progress, 2 / 3)
    m.at(500, 1292, 'car', 1)
    assert.equal(m.state.active.aboard, true)
    assert.equal(m.hud().left, 514)
    m.at(-220, -1712, 'car', travel)
    return m.finish('medicine')
  }
  assert.ok(deliver(110) > deliver(240))
})

test('the nine-minute clock includes time spent getting to the gate', () => {
  const m = setup()
  m.start('medicine')
  m.at(0, 0, 'car', 536)
  m.at(500, 1292, 'car', 3)
  assert.equal(m.state.active.aboard, true)
  assert.equal(m.hud().left, 1)
  m.at(-220, -1712, 'car', 1)
  assert.equal(m.state.active, null)
  assert.equal(m.events.at(-1).kind, 'failed')
  assert.match(m.events.at(-1).text, /time/i)
  assert.deepEqual(m.save(), { done: {} })
})

test('a smooth, lawful drive keeps the ambassador comfortable', () => {
  const m = setup()
  m.start('ambassador')
  assert.equal(m.hud().comfort, 100)
  m.at(-220, -1712, 'car')
  assert.equal(m.state.active.aboard, true)
  for (const speed of [3.5, 7, 10.5, 14, 10.5, 7, 3.5]) m.at(-500, -500, 'car', .5, { speed })
  assert.equal(m.hud().comfort, 100)
  m.at(-784, 680, 'car', .5)
  m.finish('ambassador')
})

test('speed changes across frames and a wanted level can each end the ambassador’s ride', () => {
  for (const wanted of [0, 1]) {
    const m = setup()
    m.start('ambassador')
    m.at(-220, -1712, 'car')
    m.at(-500, -500, 'car', .5, { speed: wanted ? 0 : 4 })
    assert.equal(m.hud().comfort, 100)
    m.at(-500, -500, 'car', .5, { speed: wanted ? 0 : 8, wanted })
    assert.ok(m.hud().comfort < 100)
    for (let i = 0; i < 12 && m.state.active; i++) m.at(-500, -500, 'car', 1, { speed: wanted ? 0 : i % 2 * 8, wanted })
    assert.equal(m.state.active, null)
    assert.equal(m.events.at(-1).kind, 'failed')
    assert.match(m.events.at(-1).text, /ambassador/i)
    assert.deepEqual(m.save(), { done: {} })
  }
})

test('the family boards a car stopped by the highway for five seconds', () => {
  const m = setup(), entry = m.list(m.player).find(item => item.id === 'family')
  m.start('family')
  const { x, z } = m.hud().target
  assert.equal(entry.far, Math.hypot(x, z))
  assert.ok(map.nearestRoad(x, z).dist < map.roadById.highway.halfWidth + 2)
  m.at(x, z, 'foot', 5)
  m.at(x, z, 'car', 5, { speed: 1 })
  assert.equal(m.hud().progress, 0)
  m.at(x, z, 'car', 4)
  assert.equal(m.hud().progress, .8)
  m.at(x, z, 'car', 1)
  assert.equal(m.state.active.aboard, true)
  m.at(500, 250, 'car', 90)
  m.finish('family')
})

test('the random pickup spots are varied, dry, flat and inside the play limit', () => {
  const m = setup({ random: seeded(11) })
  for (const id of ['pilot', 'family']) {
    const seen = new Set()
    for (let i = 0; i < 30; i++) {
      assert.equal(m.start(id), true)
      const { x, z } = m.state.active.spot, ground = map.groundAt(x, z)
      const slope = Math.acos(map.normalAt(x, z).y) * 180 / Math.PI
      assert.ok(slope < 12, `${id} slope: ${slope}`)
      assert.ok(Math.max(Math.abs(x), Math.abs(z)) < PLAY_LIMIT)
      assert.notEqual(ground.surface, 'water')
      if (id === 'pilot') {
        assert.equal(ground.road, null)
        assert.ok(x >= 700 && x <= 1450 && z >= -1500 && z <= -950)
      } else assert.ok(map.nearestRoad(x, z).dist < map.roadById.highway.halfWidth + 2)
      seen.add(`${x},${z}`)
      assert.equal(m.cancel(), true)
    }
    assert.equal(seen.size, 30)
  }
})

test('list shows the jobs and counts, and save keeps counts through repeat runs', () => {
  const m = setup({ saved: { done: { medicine: 2, boat: 1 } } })
  const list = m.list(m.player)
  assert.deepEqual(list.map(item => item.id), ['climbers', 'boat', 'pilot', 'medicine', 'ambassador', 'family'])
  assert.deepEqual(list.map(item => item.vehicle), ['Helicopter', 'Helicopter', 'Helicopter', 'Car', 'Car', 'Car'])
  assert.deepEqual(list.map(item => item.done), [0, 1, 0, 2, 0, 0])
  assert.equal(list[0].far, Math.hypot(-240, -1524))
  for (const mission of MISSIONS) {
    assert.ok(mission.reward >= 4000 && mission.reward <= 12000)
    for (const text of [mission.name, mission.text, mission.pickup, ...mission.legs.map(leg => leg.text)]) assert.ok(text.length <= 60)
  }
  assert.equal(m.start('missing'), false)
  assert.equal(m.cancel(), false)
  assert.equal(m.start('medicine'), true)
  assert.equal(m.start('boat'), false)
  assert.equal(m.cancel(), true)
  assert.equal(m.events.at(-1).kind, 'cancelled')
  m.start('medicine')
  m.at(500, 1292, 'car', 3)
  m.at(-220, -1712, 'car', 110)
  m.start('climbers')
  const saved = m.save(), restored = setup({ saved: JSON.parse(JSON.stringify(saved)) })
  assert.deepEqual(restored.state, { active: null, done: { medicine: 3, boat: 1 } })
  saved.done.medicine = 0
  assert.equal(m.state.done.medicine, 3)
  assert.equal(restored.list(restored.player).find(item => item.id === 'medicine').done, 3)
})
