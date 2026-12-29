import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { PLACES, HOUSE } from '../src/open/core/mapData.js'
import { project, unproject, worldTransform, zoomAt, keepInside, clampToCircle, simplify, buildShapes, reliefPixels, createRouter, groupMarkers, placeBox, around } from '../src/open/ui/mapView.js'
import { createInput } from '../src/open/input.js'
import { BUTTONS, STICKS, TOUCH_NAMES } from '../src/open/ui/controls.js'
import { formatCash, formatDistance, formatClock, parseClock, formatClimb, dayPart, percent, nextCombo, describeEvent, linkify, carType } from '../src/open/ui/format.js'

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`)
const map = createWorldMap()

test('projection: heading points up, right is right, and it can be undone', () => {
  for (const turn of [0, .7, Math.PI / 2, -2.4]) {
    const view = { x: 120, z: -40, px: 100, py: 130, scale: .5, turn }
    const ahead = project(view, 120 + Math.sin(turn) * 50, -40 - Math.cos(turn) * 50)
    near(ahead.x, 100); near(ahead.y, 105)
    const right = project(view, 120 + Math.cos(turn) * 50, -40 + Math.sin(turn) * 50)
    near(right.x, 125); near(right.y, 130)
    const back = unproject(view, right.x, right.y)
    near(back.x, 120 + Math.cos(turn) * 50); near(back.z, -40 + Math.sin(turn) * 50)
    const [a, b, c, d, e, f] = worldTransform(view, 2), p = project(view, 300, 77)
    near(a * 300 + c * 77 + e, p.x * 2); near(b * 300 + d * 77 + f, p.y * 2)
  }
})
test('zoom keeps the point under the pointer and respects its limits', () => {
  const view = { x: 0, z: 0, px: 400, py: 300, scale: .2, turn: 0 }, before = unproject(view, 610, 90)
  zoomAt(view, 610, 90, 1.7, .1, 3)
  const after = unproject(view, 610, 90)
  near(after.x, before.x, 1e-4); near(after.z, before.z, 1e-4); near(view.scale, .34)
  zoomAt(view, 0, 0, 100, .1, 3); near(view.scale, 3)
  keepInside(Object.assign(view, { x: 9000, z: -9000 }), 2048); assert.deepEqual([view.x, view.z], [2048, -2048])
  const point = { x: 200, y: 100 }
  assert.ok(clampToCircle(point, 100, 100, 50)); near(point.x, 150); assert.ok(!clampToCircle(point, 100, 100, 51))
})
test('map shapes stay close to the roads with few points', () => {
  assert.deepEqual(simplify([0, 0, 1, 0, 2, .01, 3, 0], .1), [0, 0, 3, 0])
  const shapes = buildShapes(map)
  const total = shapes.roads.reduce((n, r) => n + r.points.length / 2, 0)
  console.log(`# ${shapes.roads.length} roads, ${total} points, shore ${shapes.shore.length / 2}`)
  assert.ok(total < 1500); assert.equal(shapes.roads.at(-1).id, 'highway')
  for (let i = 0; i < shapes.shore.length; i += 2) assert.ok(Math.hypot(shapes.shore[i] - map.lake.x, shapes.shore[i + 1] - map.lake.z) > 90)
  const t = performance.now(), pixels = reliefPixels(map, 256)
  console.log(`# relief 256: ${(performance.now() - t).toFixed(0)} ms`)
  assert.equal(pixels.length, 256 * 256 * 4)
  let sum = 0
  for (let i = 0; i < pixels.length; i += 4) sum += pixels[i + 1]
  assert.ok(sum / 65536 > 20 && sum / 65536 < 80, `mean ${sum / 65536}`)
})
test('markers group and labels never overlap', () => {
  const groups = groupMarkers([{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 8, y: 0 }, { x: 60, y: 0 }], 20)
  assert.deepEqual(groups.map(g => g.items.length), [3, 1]); near(groups[0].x, 4)
  // Home and its airfield at three zoom levels: badges first, then both names.
  for (const scale of [.2, .4, 1]) {
    const view = { x: -760, z: 770, px: 500, py: 400, scale, turn: 0 }, taken = [], [a, b] = ['home', 'home-airfield'].map(id => PLACES.find(p => p.id === id)).map(p => project(view, p.x, p.z))
    assert.ok(placeBox(taken, [{ ...a, w: 26, h: 26 }], 0) && placeBox(taken, [{ ...b, w: 26, h: 26 }], 0), 'badges')
    const one = placeBox(taken, around(a.x, a.y, 17, 60, 21)), two = placeBox(taken, around(b.x, b.y, 17, 150, 21))
    assert.ok(one && two, `both names fit at ${scale}`)
    for (const p of taken) for (const q of taken) assert.ok(p === q || Math.abs(p.x - q.x) >= (p.w + q.w) / 2 || Math.abs(p.y - q.y) >= (p.h + q.h) / 2)
  }
  assert.equal(placeBox([{ x: 0, y: 0, w: 500, h: 500 }], around(0, 0, 10, 50, 20)), null)
})
test('routes follow roads between all places', () => {
  const route = createRouter(map)
  for (const place of PLACES.filter(p => p.id !== 'lake')) {
    const way = route(HOUSE.spawn, place)
    assert.ok(way, place.id)
    const direct = Math.hypot(place.x - HOUSE.spawn.x, place.z - HOUSE.spawn.z)
    console.log(`# home to ${place.id}: ${(way.length / 1000).toFixed(2)} km by road, ${(direct / 1000).toFixed(2)} km direct`)
    assert.ok(way.length >= direct - 1 && way.length < direct * 4 + 400)
    for (let i = 2; i < way.points.length - 2; i += 2) assert.ok(map.nearestRoad(way.points[i], way.points[i + 1], 12), `${place.id} leaves the road`)
  }
  assert.equal(route(HOUSE.spawn, { x: -1900, z: 1900 }), null)
})
test('formatting', () => {
  assert.equal(formatCash(12450.4), '$12,450'); assert.equal(formatCash(-200), '\u2212$200'); assert.equal(formatCash(undefined), '$0')
  assert.equal(formatDistance(324), '320 m'); assert.equal(formatDistance(994), '990 m'); assert.equal(formatDistance(999), '1.0 km'); assert.equal(formatDistance(12400), '12 km'); assert.equal(formatDistance(NaN), '')
  assert.equal(formatClock(18.6667), '18:40'); assert.equal(formatClock(24), '00:00'); assert.equal(formatClock(-1), '23:00'); assert.equal(formatClock(23.9999), '00:00')
  near(parseClock('18:30'), 18.5); assert.equal(parseClock('25:00'), null); assert.equal(parseClock(''), null)
  assert.equal(formatClimb(3.21), '+3.2'); assert.equal(formatClimb(-.01), '0.0'); assert.equal(formatClimb(-4), '\u22124.0')
  assert.equal(dayPart(23), 'Night'); assert.equal(dayPart(12), 'Midday'); assert.equal(percent(.25), 25); assert.equal(percent(140, 100), 100); assert.equal(percent(NaN), 0)
})
test('car types come from the tagline', () => {
  const types = ['Sports car, 4.5 litre V8', 'Fast sedan with room for four', 'SUV that goes anywhere', 'Muscle car', 'Sports sedan', 'Pickup truck', 'Stand-in'].map(tagline => carType({ tagline, name: 'X' }))
  assert.deepEqual(types, ['Sports', 'Sedan', 'SUV', 'Muscle', 'Sedan', 'Pickup', '']); assert.equal(carType({ name: 'Family Sedan' }), 'Sedan')
})
test('every touch control reaches the game', () => {
  globalThis.addEventListener ??= () => {}
  const input = createInput({ addEventListener() {} }, { onPress() {}, isPlaying: () => true }), idle = mode => JSON.stringify(input[mode]())
  for (const mode of ['foot', 'car', 'heli', 'plane']) {
    const { up, down, left = 'left', right = 'right' } = STICKS[mode] || {}, names = [up, down, left, right, ...BUTTONS[mode].map(([name]) => name)].filter(Boolean), still = idle(mode)
    for (const name of names) { input.setControl(name, 1); assert.notEqual(idle(mode), still, `${mode}: ${name} does nothing`); input.setControl(name, 0); assert.equal(idle(mode), still); assert.ok(TOUCH_NAMES.includes(name)) }
  }
  input.setControl(STICKS.plane.down, 1); assert.equal(input.plane().pitch, 1, 'pulling back climbs')
})
test('events become messages', () => {
  const one = nextCombo(null, 1000), two = nextCombo(one, 3000)
  assert.equal(two.count, 2); assert.equal(nextCombo(two, 9000).count, 1)
  assert.deepEqual(describeEvent({ type: 'nearMiss', cash: 25 }, two), { slot: 'pop', tone: 'good', title: 'Near miss', count: 2, detail: '+$25' })
  assert.equal(describeEvent({ type: 'busted', fine: 500 }).detail, '$500 fine')
  assert.equal(describeEvent({ type: 'escaped', reward: 300 }).detail, '+$300')
  assert.equal(describeEvent({ type: 'wanted', level: 3 }), null); assert.equal(describeEvent({ type: 'impact' }), null)
  assert.deepEqual(linkify('See https://www.a.org/b/ now'), [{ text: 'See ' }, { href: 'https://www.a.org/b/', text: 'a.org/b' }, { text: ' now' }])
})
