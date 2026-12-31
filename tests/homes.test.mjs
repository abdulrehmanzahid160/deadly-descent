import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createColliders } from '../src/open/core/colliders.js'
import { STATE_ONE } from '../src/open/core/mapData.js'
import { planBuildings } from '../src/open/buildings/layout.js'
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
test('State One has room at every stop', () => {
  for (const { id, x, z, heading } of STATE_ONE.stops) {
    if (id === 'capital') continue // It stands in its own hall there.
    assert.equal(colliders.bodyContact({ x, y: map.heightAt(x, z) + .1, z, heading, hl: 16, hw: 14, height: 9 }), null, id)
  }
})
