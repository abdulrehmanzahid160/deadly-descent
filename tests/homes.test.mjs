import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createColliders } from '../src/open/core/colliders.js'
import { STATE_ONE } from '../src/open/core/mapData.js'
import { planBuildings } from '../src/open/buildings/layout.js'
import { planArrival } from '../src/open/aircraft/shuttle.js'
import { extendGround } from '../src/open/buildings/ground.js'

const map = createWorldMap(), colliders = createColliders(), plan = planBuildings({ map, colliders })
extendGround(map, plan.ground.surfaceAt)

test('one can stand in front of every front door', () => {
  assert.ok(plan.doors.length > 250, `${plan.doors.length} doors`)
  const bad = plan.doors.filter(door => {
    const at = { x: door.x, y: map.heightAt(door.x, door.z), z: door.z }, moved = colliders.pushCircle(at, .34) && Math.hypot(at.x - door.x, at.z - door.z) > 1.1
    return Math.abs(at.y - door.y) > 1 || moved
  })
  assert.equal(bad.length, 0, `${bad.length} doors out of reach, first ${JSON.stringify(bad[0])}`)
})
test("the president's planes have a clear way in to every stand, and solid ground under them", () => {
  const p = {}, box = { hl: 15.5, hw: 13.6, height: 9 }
  for (const stop of STATE_ONE.stops) for (const stand of [stop, stop.own].filter(Boolean)) {
    const way = planArrival(stop.runway, stand); let last = null
    for (let d = 0; d <= way.total; d += 3) {
      way.at(d, p); const y = map.heightAt(p.x, p.z), name = `${stop.id} ${Math.round(p.x)},${Math.round(p.z)}`
      if (p.up > 0) { assert.ok(map.heightAt(stand.x, stand.z) + p.up - y > 2 || p.up < 6, `${name} flies too low: ${(map.heightAt(stand.x, stand.z) + p.up - y).toFixed(1)}`) }
      else { assert.equal(colliders.bodyContact({ ...box, x: p.x, y: y + .1, z: p.z, heading: p.heading }), null, name); assert.ok(['asphalt', 'concrete', 'road'].includes(map.groundAt(p.x, p.z, {}).surface), `${name} ${map.groundAt(p.x, p.z, {}).surface}`) }
      if (last) { assert.ok(Math.hypot(p.x - last.x, p.z - last.z) < 3.05, name); assert.ok(Math.abs(p.up - last.up) < .5, name) }
      last = { ...p }
    }
    assert.ok(Math.hypot(last.x - stand.x, last.z - stand.z) < 3.1, stop.id)
  }
})
