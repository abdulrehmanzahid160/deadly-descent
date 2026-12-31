import test from 'node:test'
import assert from 'node:assert/strict'
import { BEACH_GARAGES, VILLA } from '../src/open/core/mapData.js'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createColliders } from '../src/open/core/colliders.js'
import { planBuildings } from '../src/open/buildings/layout.js'
import { extendGround } from '../src/open/buildings/ground.js'
import { createWalker, RADIUS } from '../src/open/walker.js'

const map = createWorldMap(), colliders = createColliders(), plan = planBuildings({ map, colliders })
extendGround(map, plan.ground.surfaceAt)
const Y = map.pads.villa.y, F = .36, U = 3.76, { x: X, z: Z } = VILLA
const walker = createWalker({ map, colliders })
const start = (x, z, y, heading = 0) => walker.place(X + x, Z + z, heading, y === undefined ? null : Y + y)
const forward = { forward: 1, right: 0, run: false, jump: false }

function walk(route) {
  for (const [name, x, z, y] of route) {
    const dx = () => X + x - walker.x, dz = () => Z + z - walker.z
    let frames = 0
    while (Math.hypot(dx(), dz()) > .22 && frames++ < 2400) walker.update(1 / 60, forward, Math.atan2(dx(), -dz()))
    const at = `at ${(walker.x - X).toFixed(2)}, ${(walker.z - Z).toFixed(2)}, height ${(walker.y - Y).toFixed(2)}`
    assert.ok(frames < 2400, `stuck on the way to ${name}, ${at}`)
    if (y !== undefined) assert.ok(Math.abs(walker.y - Y - y) < .12, `${name} should be at height ${y}, ${at}`)
  }
}

test('the villa connects its helipad, garden, entrance, study, powder room, kitchen and living area', () => {
  start(-48, -56)
  walk([
    ['garden path', -48.3, -43.1], ['forecourt', -29.6, -43.1], ['garden', -26.1, -21.8],
    ['entry walk', 0, -21.6, F], ['foyer', 0, -7.25, F], ['living area', 0, -1.8, F],
    ['study approach', -13.93, -2.4, F], ['study doorway', -13.93, -4.55, F], ['study desk', -12.1, -6.5, F],
    ['study doorway', -13.93, -4.55, F], ['study approach', -13.93, -2.4, F],
    ['powder room approach', -7.15, -2.25, F], ['powder room', -7.15, -6.9, F], ['powder room exit', -7.15, -2.4, F],
    ['entry hall', 0, -3.2, F], ['kitchen door', 6.7, -3.2, F], ['kitchen counter', 8, -6.6, F],
    ['beside the island', 7.05, 2.15, F], ['kitchen south exit', 7.05, 5.55, F],
    ['dining room', 0, 5.55, F], ['sea doors', 2.8, 6.8, F], ['terrace', 2.8, 11.8, F],
    ['west of the pool', -9.15, 15.8, F], ['pool deck', -9.15, 28.7, F],
    ['beach path', 0, 34, F], ['sand', 0, 1557 - Z],
  ])
  assert.equal(walker.surface, 'sand')
})

test('the villa stairs lead to all three bedrooms, the bathroom, the sitting area and the sea balcony', () => {
  start(3.5, 6, undefined, 0)
  walk([
    ['foot of the stairs', 3.5, 4.6, F], ['upper landing', 3.5, -3, U],
    ['guest room approach', -9.66, -3, U], ['first guest room', -9.66, -6.2, U], ['hall', -9.66, -3, U],
    ['bathroom approach', .14, -3, U], ['bathroom', .14, -6.2, U], ['hall', .14, -3, U],
    ['second guest room approach', 9.84, -3, U], ['second guest room', 10.45, -5.55, U], ['hall', 9.84, -3, U],
    ['sitting area', 7.6, 2.65, U], ['sitting area sea door', 12.35, 3.8, U], ['balcony', 12.35, 6.75, U],
    ['balcony west end', -7.05, 6.75, U], ['main bedroom sea door', -7.05, 3.85, U], ['main bedroom', -9.15, .3, U],
    ['main bedroom hall door', -7.85, -.7, U], ['hall', -7.85, -3.05, U],
    ['return to stairs', 3.5, -3.05, U], ['foot of the stairs', 3.5, 5.35, F],
  ])
})

test('the villa glass, balcony railing, pool rim and partition walls hold', () => {
  const push = (x, z, tx, tz, y) => {
    const heading = Math.atan2(tx - x, -(tz - z))
    start(x, z, y, heading)
    for (let i = 0; i < 245; i++) walker.update(1 / 60, forward, heading)
  }
  push(0, 7, 0, 9, F)
  assert.ok(walker.z < Z + 8, 'walked through the sea-facing glass')
  push(-2, 9.5, -2, 12, U)
  assert.ok(walker.z < Z + 10.7 && walker.y > Y + U - .1, 'walked off the balcony')
  push(0, 16, 0, 21, F)
  assert.ok(walker.z < Z + 19, 'walked into the pool')
  push(-2.8, -6, -7, -6, F)
  assert.ok(walker.x > X - 5, 'walked through the powder-room partition')
})

test('the villa carport bays are open and its helipad is clear', () => {
  const garage = BEACH_GARAGES.find(g => g.id === 'villa')
  start(34, -26)
  walk(garage.bays.flatMap((bay, i) => [
    [`aisle ${i + 1}`, bay.x - X, -25, .06],
    [`bay ${i + 1}`, bay.x - X, bay.z - Z, .06],
    [`out of bay ${i + 1}`, bay.x - X, -25, .06],
  ]))
  const { x, z, r } = VILLA.helipad, ground = map.groundAt(x, z)
  assert.equal(ground.surface, 'concrete')
  colliders.query(x, z, r, shape => {
    assert.ok(shape.maxY <= ground.y || !colliders.circleHit(shape, x, z, r - RADIUS, {}), 'obstacle on the helipad')
  })
})
