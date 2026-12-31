import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createColliders } from '../src/open/core/colliders.js'
import { planBuildings } from '../src/open/buildings/layout.js'
import { extendGround } from '../src/open/buildings/ground.js'
import { createWalker } from '../src/open/walker.js'

const map = createWorldMap(), colliders = createColliders(), plan = planBuildings({ map, colliders })
extendGround(map, plan.ground.surfaceAt)
const Y = map.pads.house.y, F = .45, L2 = 4.75, R2 = 8.2, walker = createWalker({ map, colliders })
/** Walks straight from one point to the next (mansion frame: x east, z south of the middle of the house). */
function walk(route, run = false) {
  for (const [name, x, z, y] of route) {
    let t = 0
    while (Math.hypot(walker.x + 750 - x, walker.z - 714 - z) > .25 && t < 25) { const yaw = Math.atan2(x - 750 - walker.x, -(z + 714 - walker.z)); walker.update(1 / 60, { forward: 1, right: 0, run, jump: false }, yaw); t += 1 / 60 }
    assert.ok(t < 25, `stuck on the way to ${name}: at ${(walker.x + 750).toFixed(1)}, ${(walker.z - 714).toFixed(1)}, height ${(walker.y - Y).toFixed(2)}`)
    if (y !== undefined) assert.ok(Math.abs(walker.y - Y - y) < .12, `${name}: height ${(walker.y - Y).toFixed(2)}, not ${y}`)
  }
}
const start = (x, z, y) => walker.place(x - 750, z + 714, 0, y === undefined ? null : Y + y + .1)
const ground = [
  ['front steps', -14, -18], ['front door', -14, -9.6, F], ['hall', -14, -7.6, F], ['beside the table', -16, -4, F], ['library door', -21, -4, F], ['library', -23.2, -4, F], ['back in the hall', -21, -4, F], ['front of the bridge', -17, -1, F], ['foot of the stairs', -21.1, 0, F],
  ['hall', -17, -1, F], ['under the landing', -8.7, -1, F], ['dining room', -8.7, 4.6, F], ['study door', -19, 6, F], ['study', -23.4, 6, F], ['terrace', -26, 10.4, F], ['study', -26, 7.4, F], ['study door', -23, 6, F], ['dining room', -19, 6, F], ['by the window', -19, 9.8, F], ['back door', -14, 10, F], ['terrace', -14, 13, F], ['back door', -14, 10, F], ['by the window', -8.6, 9.6, F], ['lounge door', -7.6, 6, F], ['lounge', -4, 6, F], ['along the glass', 6.8, 7.8, F], ['terrace', 6.8, 10.4, F], ['along the glass', 6.8, 7.8, F], ['by the billiard table', 14, 6.6, F], ['between door', 14.3, 1.1, F], ['living room', 14.3, -2.2, F], ['front terrace', 13.6, -9.4, F], ['living room', 14.3, -2.2, F],
  ['stairs hall', 18.2, -2.2, F], ['kitchen', 20, -2.2, F], ['spa', 27, -2.2, F], ['pool side', 31, 1.1, F], ['pool terrace', 34, 1.1, F], ['pool side', 31, 1.1, F], ['spa, south', 27, 6.8, F], ['cinema', 25.2, 6.2, F], ['cinema row', 25.2, 5.8, F], ['cinema door', 20.2, 5.8, F], ['stairs', 18.2, 5, F],
]
test('one can walk through every room of the ground floor', () => { start(-14, -22); walk(ground) })
test('the big stairs lead over the bridge to the bedroom, and through all rooms upstairs', () => {
  start(-14, -7.4); walk([['hall', -17, -1], ['foot', -21.2, 0], ['foot', -21.1, 1.5, F], ['stairs', -16, 1.5], ['landing', -10.4, 1.5, L2], ['bridge', -10.4, -1.05, L2], ['over the hall', -16, -1.05, L2], ['bedroom', -23.2, -1.05, L2], ['dressing room', -23.3, 3, L2], ['bedroom', -23.3, -.9, L2], ['bridge', -16, -1.05, L2], ['landing', -8, -1, L2], ['first bedroom', -4.6, .25, L2], ['landing', -8, .3, L2], ['landing', -8, 2.1, L2], ['south bedroom', -4.6, 2.1, L2], ['at the windows', -4, 7.9, L2], ['along', 1.6, 7.9, L2], ['sitting room', 5, 7, L2], ['balcony', 7.35, 9.7, L2], ['sitting room', 7.35, 7.6, L2], ['next', 14.6, 6.8, L2], ['stairs hall', 18.2, 5, L2], ['guest room', 20.2, 5, L2], ['stairs hall', 18.2, 5, L2]])
})
test('the back stairs go from the living room to the roof and into the bar', () => {
  start(18.2, 5); walk([['up', 18.2, -2.2, L2], ['guest room', 20.1, -2.2, L2], ['stairs hall', 18.2, -2.2, L2], ['north room', 16.2, -2.2, L2], ['north room', 15.6, 0, L2], ['stairs hall', 16.2, -2.2, L2], ['north room', 15.4, -5.9, L2], ['sitting room', 11.8, -6, L2], ['balcony', 7.35, -8.8, L2], ['sitting room', 7.35, -7.2, L2], ['sitting room', 5, -6, L2], ['first bedroom', 2, -6, L2]])
  start(18.2, 5, L2); walk([['roof', 18.2, -2, R2], ['roof', 18.2, -4, R2], ['bar', 15.6, -4, R2], ['bar', 11.8, -3, R2], ['bar', 11.8, 5.6, R2]])
  start(18.2, -2.2, R2); walk([['down', 18.2, 4.9, L2], ], true)
  start(18.2, -2.2, L2); walk([['all the way down', 18.2, 4.9, F]], true)
})
test('the garage leads into the house', () => { start(-52, -1.4); walk([['car', -52, 1], ['glass door', -48.8, .9], ['gallery', -47, .9, F], ['gallery', -42, -1.6, F], ['library door', -33.6, -1.1, F], ['library', -30.9, -.7, F]]) })
test('walls, rails and furniture hold', () => {
  const push = (x, z, tx, tz, y) => { start(x, z, y); for (let i = 0; i < 240; i++) walker.update(1 / 60, { forward: 1, right: 0, run: true, jump: false }, Math.atan2(tx - x, -(tz - z))); return [walker.x + 750, walker.z - 714, walker.y - Y] }
  assert.ok(push(-14, -1.05, -14, -5, L2)[2] > L2 - .1, 'fell off the bridge'); assert.ok(push(8, -8.8, 8, -14, L2)[2] > L2 - .1, 'fell off the balcony'); assert.ok(push(22, 9, 22, 14, R2)[2] > R2 - .1, 'fell off the roof')
  assert.ok(push(0, -4, 0, 9, F)[1] < 1, 'through the fireplace wall'); assert.ok(push(-11, 13, -11, 7, F)[1] > 11, 'through the glass'); assert.ok(push(18.2, 7, 22, 7, F)[0] < 19.2, 'through the wall of the stairs')
})
