import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createColliders } from '../src/open/core/colliders.js'
import { createWalker } from '../src/open/walker.js'
import { HOUSE } from '../src/open/core/mapData.js'
const map = createWorldMap(), still = { forward: 0, right: 0, run: false, jump: false }
const make = () => { const colliders = createColliders(), me = createWalker({ map, colliders }); me.place(HOUSE.spawn.x, HOUSE.spawn.z, 0); return { colliders, me } }
const run = (me, seconds, input, yaw = 0, bodies) => { for (let t = 0; t < seconds; t += 1 / 60) me.update(1 / 60, { ...still, ...input }, yaw, bodies) }
test('walks and runs at the right pace, in the camera direction', () => {
  const { me } = make(), z = me.z; run(me, 3, { forward: 1 }); assert.ok(z - me.z > 4 && z - me.z < 5.3, `${z - me.z}`)
  const { me: b } = make(); run(b, 2, { forward: 1, run: true }, Math.PI / 2); assert.ok(b.x - HOUSE.spawn.x > 8, `${b.x}`)
})
test('stops at walls and vehicles, jumps and lands', () => {
  const { me, colliders } = make(); colliders.addBox({ x: me.x, z: me.z - 4, hx: 4, hz: .5 })
  run(me, 4, { forward: 1, run: true }); assert.ok(me.z > HOUSE.spawn.z - 3.6)
  const car = { x: me.x + 3, y: me.y, z: me.z, heading: 0, hl: 2.3, hw: 1, height: 1.3 }
  run(me, 3, { right: 1 }, 0, [car]); assert.ok(me.x < car.x - 1.2)
  const y = me.y; me.update(1 / 60, { ...still, jump: true }, 0); run(me, .25, {}); assert.ok(me.y > y + .4); run(me, 1, {}); assert.ok(me.grounded && Math.abs(me.y - y) < .1)
})
test('cannot walk into the deep lake, stays finite with long frames', () => {
  const { me } = make(); me.place(-400, 260, 0); for (let i = 0; i < 1500; i++) me.update(.1, { ...still, forward: 1, run: true, jump: i % 9 === 0 }, 0)
  assert.ok(me.y > map.lake.y - 1.2 && Number.isFinite(me.x + me.y + me.z), `${me.y}`)
})
