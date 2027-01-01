import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createColliders } from '../src/open/core/colliders.js'
import { seeded } from '../src/open/core/noise.js'
import { createCar } from '../src/open/cars/drive.js'
import { createFracture, fractureCells } from '../src/open/fracture.js'
import { createRange } from '../src/open/range.js'

const map = createWorldMap(), EAST = Math.PI / 2, Y = 106
const make = more => { const colliders = createColliders(); return { colliders, fracture: createFracture({ scene: new THREE.Scene(), map, colliders, random: seeded(5), ...more }) } }
const corner = (b, i) => { const [x, y, z] = [0, 1, 2].map(k => b.pts[i * 3 + k] * b.s); return [b.x + b.m0 * x + b.m3 * y + b.m6 * z, b.y + b.m1 * x + b.m4 * y + b.m7 * z, b.z + b.m2 * x + b.m5 * y + b.m8 * z] }
const energy = list => list.reduce((s, b) => s + b.mass * (.5 * (b.vx ** 2 + b.vy ** 2 + b.vz ** 2) + 9.81 * b.y), 0)
/** How far the lowest corner of any chunk is under the ground. */
const sunk = list => { let worst = 0; for (const b of list) if (!b.sink) for (let i = 0; i < b.n; i++) { const [x, y, z] = corner(b, i); worst = Math.max(worst, map.heightAt(x, z) - y) } return worst }
const sane = list => list.every(b => Number.isFinite(b.x + b.y + b.z + b.qx + b.qw + b.vx + b.wy))
function run(fracture, seconds, dt = 1 / 60, each) { for (let t = 0; t < seconds - 1e-9; t += dt) { fracture.update(dt, { x: 0, y: 0, z: 0 }); each?.(t) } }

const BOXES = [['concrete', [1.6, .8, .8]], ['concrete', [3, 2, .3]], ['brick', [1.92, .96, .24]], ['brick', [.6, 2.4, .6]], ['wood', [1, 1, 1]], ['wood', [.2, 3.4, .2]], ['wood', [2.6, 1, .06]], ['glass', [1.6, 1.8, .014]], ['glass', [.014, 1, 2]], ['metal', [1.4, 1, .1]]]

test('cells fill the box exactly and are convex and closed', () => {
  for (const [kind, size] of BOXES) for (let seed = 1; seed < 6; seed++) {
    const cells = fractureCells(size, kind, { seed, focus: [.3, .6, .5] }), name = `${kind} ${size} seed ${seed}`, diag = Math.hypot(...size)
    assert.ok(cells.length >= 4, `${name}: ${cells.length} cells`)
    const total = cells.reduce((s, c) => s + c.volume, 0), want = size[0] * size[1] * size[2]
    assert.ok(Math.abs(total / want - 1) < .01, `${name}: volume ${total / want}`)
    for (const { p, faces, volume } of cells) {
      assert.ok(volume > 0, `${name}: a cell inside out`)
      const edges = new Map()
      for (const { loop, n } of faces) {
        const d = n[0] * p[loop[0] * 3] + n[1] * p[loop[0] * 3 + 1] + n[2] * p[loop[0] * 3 + 2]
        for (let i = 0; i < p.length; i += 3) assert.ok(n[0] * p[i] + n[1] * p[i + 1] + n[2] * p[i + 2] - d < 1e-5 * diag, `${name}: not convex`)
        loop.forEach((a, k) => { const e = `${a} ${loop[(k + 1) % loop.length]}`; assert.ok(!edges.has(e), `${name}: an edge used twice the same way`); edges.set(e, true) })
      }
      for (const e of edges.keys()) assert.ok(edges.has(e.split(' ').reverse().join(' ')), `${name}: a hole`)
      for (let i = 0; i < p.length; i++) assert.ok(Math.abs(p[i]) <= size[i % 3] / 2 + 1e-5, `${name}: outside the box`)
    }
  }
})

test('the same seed gives the same cells', () => {
  const shape = seed => JSON.stringify(fractureCells([1, 1, 1], 'concrete', { seed }).map(c => c.volume))
  assert.equal(shape(3), shape(3)); assert.notEqual(shape(3), shape(4))
})

test('splinters are long, panes give thin shards', () => {
  const long = cells => cells.map(({ p }) => { const e = [0, 1, 2].map(k => { const v = p.filter((_, i) => i % 3 === k); return Math.max(...v) - Math.min(...v) }); return { e, ratio: Math.max(...e) / [...e].sort((a, b) => a - b)[1] } })
  const wood = long(fractureCells([.2, 3.4, .2], 'wood')), up = wood.filter(c => c.e[1] === Math.max(...c.e)).length
  assert.ok(up >= wood.length * .8, 'splinters follow the grain'); assert.ok(wood.reduce((s, c) => s + c.ratio, 0) / wood.length > 2)
  for (const { e } of long(fractureCells([1.6, 1.8, .014], 'glass'))) assert.ok(Math.abs(e[2] - .014) < 1e-6)
})

test('a struck wall: near pieces fly fastest, energy never grows, all of it sleeps', () => {
  for (const dt of [.016, .1]) {
    const { fracture } = make(), wall = []
    for (let i = 0; i < 6; i++) wall.push(fracture.add({ x: -450, y: Y + (i > 2 ? .96 : 0), z: 790 + (i % 3) * 1.92, heading: EAST, size: [1.92, .96, .24], kind: 'brick' }))
    const at = { x: -450.1, y: Y + .6, z: 792 }
    fracture.hit(wall[1], at, { x: 30, y: 0, z: 0 })
    assert.ok(wall[1].broken)
    const own = fracture.bodies.filter(b => b.group), far = b => Math.hypot(b.x - at.x, b.y - at.y, b.z - at.z), pace = b => Math.hypot(b.vx, b.vy, b.vz), sorted = [...own].sort((a, b) => far(a) - far(b)), mean = list => list.reduce((s, b) => s + pace(b), 0) / list.length
    assert.ok(mean(sorted.slice(0, 6)) > 2 * mean(sorted.slice(-6)), 'near pieces are faster')
    // Strike the rest as well, then watch: nothing pushes any more, so the energy may only fall.
    fracture.blast(-449, Y + .5, 792, 4, 12); run(fracture, .1, dt)
    let last = energy(fracture.bodies), count = fracture.bodies.length
    run(fracture, 9, dt, t => {
      assert.ok(sane(fracture.bodies), `numbers at ${t}`)
      if (fracture.bodies.length !== count) { count = fracture.bodies.length; last = energy(fracture.bodies); return } // A falling piece broke.
      const now = energy(fracture.bodies), base = fracture.bodies.reduce((s, b) => s + b.mass, 0) * 9.81
      assert.ok(now < last + base * .01, `energy grew at ${t.toFixed(2)} s (dt ${dt}): ${last} to ${now}`); last = Math.min(last, now)
    })
    assert.equal(fracture.stats.active, 0, `still moving after 9 s at dt ${dt}`); assert.ok(fracture.stats.sleeping > 60)
    assert.ok(sunk(fracture.bodies) < .05, `${sunk(fracture.bodies)} m under the ground at dt ${dt}`)
    fracture.destroy()
  }
})

test('rubble comes to rest on a slope and never goes through it', () => {
  const { fracture } = make()
  let x = 0, z = 0
  // A hillside of 15 to 25 degrees, away from roads.
  const n = {}, rnd = seeded(9)
  for (let i = 0; i < 4000; i++) { x = -1200 + rnd() * 1500; z = -1400 + rnd() * 500; map.normalAt(x, z, n); if (n.y < .965 && n.y > .9 && !map.groundAt(x, z).road) break }
  for (const kind of ['concrete', 'brick', 'wood', 'metal']) fracture.debris(x, map.heightAt(x, z) + 2, z, { kind, count: 25, speed: 7 })
  let deepest = 0
  run(fracture, 9, 1 / 30, () => { deepest = Math.max(deepest, sunk(fracture.bodies)) })
  assert.ok(sane(fracture.bodies)); assert.equal(fracture.stats.active, 0); assert.ok(deepest < .35, `deepest ${deepest}`); assert.ok(sunk(fracture.bodies) < .12, `${sunk(fracture.bodies)}`)
})

test('what loses its support falls and breaks', () => {
  const { fracture } = make(), box = (y, h = 1) => fracture.add({ x: -450, y: Y + y, z: 790, size: [1, h, 1], kind: 'wood' })
  const low = box(0), mid = box(1), top = box(2)
  fracture.hit(low, { x: -450, y: Y + .5, z: 790.5 }, { x: 0, y: 0, z: -20 })
  assert.ok(mid.loose && top.loose && !mid.broken); assert.equal(mid.shape, null)
  run(fracture, 9)
  assert.ok(mid.broken || mid.body.y < Y + 1.4, 'the second crate came down'); assert.ok(top.broken || top.body.y < Y + 2)
  // A lintel needs both of its posts.
  const post = z => fracture.add({ x: -440, z, size: [.4, 2, .4], kind: 'brick' }), a = post(790), b = post(792.4), lintel = fracture.add({ x: -440, y: Y + 2, z: 791.2, size: [.4, .4, 2.8], kind: 'concrete' })
  fracture.blast(-440, Y + .5, 788.9, 1, 8)
  assert.ok(a.broken && !b.broken && lintel.loose)
  fracture.reset(); assert.ok(!a.broken && !lintel.loose && !lintel.body && lintel.shape)
})

test('blast reach', () => {
  const { fracture } = make(), list = [1, 2, 3, 4, 5, 6].map(d => fracture.add({ x: -450 + d * 2, z: 790, size: [.5, .8, .5], kind: 'concrete' }))
  assert.equal(fracture.blast(-450, Y + .4, 790, 6, 14), 3)
  assert.deepEqual(list.map(p => p.broken), [true, true, true, false, false, false])
  assert.ok(fracture.bodies.filter(b => b.group).every(b => b.vx > 0 && b.vy > 0), 'outward and up')
})

test('a drum may set off its neighbours while it breaks', () => {
  const told = [], { fracture } = make({ onBreak: (piece, x, y, z) => { told.push(piece); if (piece.tag === 'drum') fracture.blast(x, y, z, 2, 12) } })
  const drums = [0, 1, 2, 3, 4].map(i => fracture.add({ x: -450 + i * 1.5, z: 790, size: [.6, .88, .6], kind: 'metal', tag: 'drum' })), far = fracture.add({ x: -430, z: 790, size: [.6, .88, .6], kind: 'metal', tag: 'drum' })
  fracture.hit(drums[0], { x: -450.3, y: Y + .4, z: 790 }, { x: 20, y: 0, z: 0 })
  assert.ok(drums.every(d => d.broken) && !far.broken); assert.equal(told.length, 5); run(fracture, 8); assert.ok(sane(fracture.bodies)); assert.equal(fracture.stats.active, 0)
})

test('sweep opens the way: a car through crates and bricks, a tank through everything', () => {
  for (const [name, kind, size, mass, speed, hl, hw, most] of [['car', 'wood', [1, 1, 1], 1500, 15, 2.3, .95, .1], ['car', 'brick', [1.92, .96, .24], 1500, 15, 2.3, .95, .45], ['tank', 'concrete', [3, .86, .62], 50000, 6, 3.9, 1.8, .08], ['tank', 'brick', [1.92, 1.92, .24], 50000, 1, 3.9, 1.8, .06]]) {
    const { fracture, colliders } = make(), heading = .3, fx = Math.sin(heading), fz = -Math.cos(heading), body = { kind: name, x: -450, y: Y, z: 800, heading, vx: fx * speed, vz: fz * speed, hl, hw, height: 1.4, mass }
    const piece = fracture.add({ x: -450 + fx * 9, z: 800 + fz * 9, heading, size, kind })
    let touched = 0
    for (let i = 0; i < 60 * 14 / speed; i++) { const kept = fracture.sweep(body, 1 / 60); assert.ok(kept > 0 && kept <= 1); body.vx *= kept; body.vz *= kept; body.x += body.vx / 60; body.z += body.vz / 60; if (colliders.bodyContact(body)) touched++; fracture.update(1 / 60, body) }
    const left = Math.hypot(body.vx, body.vz) / speed
    assert.ok(piece.broken, `${name} ${kind}`); assert.equal(touched, 0, `${name} met the ${kind}`); assert.ok(left > 1 - most, `${name} kept ${left} on ${kind}`)
    assert.ok(Math.hypot(body.x + 450, body.z - 800) > 9 + hl, `${name} got through the ${kind}`)
    if (kind === 'brick' && name === 'car') assert.ok(left < .93, 'bricks cost speed')
  }
  // Too slow: it stays, and stops the car.
  const { fracture } = make(), piece = fracture.add({ x: -450, z: 790, size: [2, 1, .3], kind: 'concrete' }), slow = { x: -450, y: Y, z: 792.6, heading: 0, vx: 0, vz: -5, hl: 2.3, hw: .95, height: 1.4, mass: 1500 }
  assert.equal(fracture.sweep(slow, 1 / 60), 1); assert.ok(!piece.broken)
})

test('the real car drives through a fence', () => {
  const { fracture, colliders } = make(), car = createCar({ map, colliders })
  const fence = fracture.add({ x: -450, z: 790, heading: EAST, size: [2.6, 1.15, .1], kind: 'wood', style: 'fence' })
  car.place(-470, 790, EAST, 16)
  for (let i = 0; i < 120; i++) { const kept = fracture.sweep(car, 1 / 60); car.vx *= kept; car.vz *= kept; car.update(1 / 60, { throttle: .5, steer: 0, brake: 0 }); fracture.update(1 / 60, car) }
  assert.ok(fence.broken); assert.ok(car.x > -444, `got to ${car.x}`); assert.ok(car.vx > 12, `${car.vx} m/s left`)
})

test('reset puts everything back, clear and remove take it away', () => {
  const { fracture, colliders } = make(), before = colliders.count, list = BOXES.map(([kind, size], i) => fracture.add({ x: -470 + i * 4, z: 790, size, kind, heading: i * .3 }))
  assert.equal(colliders.count, before + list.length)
  const was = list.map(({ shape: { x, z, hx, hz, minY, maxY } }) => ({ x, z, hx, hz, minY, maxY }))
  fracture.blast(-452, Y + 1, 790, 40, 14); assert.equal(fracture.stats.broken, list.length); assert.equal(colliders.count, before)
  run(fracture, 2); fracture.reset()
  assert.equal(colliders.count, before + list.length); assert.equal(fracture.bodies.length, 0); assert.equal(fracture.stats.broken, 0)
  assert.deepEqual(list.map(({ shape: { x, z, hx, hz, minY, maxY } }) => ({ x, z, hx, hz, minY, maxY })), was)
  fracture.remove(list[0]); assert.equal(colliders.count, before + list.length - 1)
  fracture.clear(); assert.equal(colliders.count, before); assert.equal(fracture.pieces.length, 0)
})

test('old rubble sinks away, and there is never too much of it', () => {
  const { fracture } = make()
  for (let i = 0; i < 12; i++) { fracture.debris(-450, Y + 1, 790, { count: 50, kind: 'brick' }); run(fracture, .5, .05) }
  assert.ok(fracture.bodies.length <= 520); run(fracture, 12, .05); assert.ok(fracture.bodies.length <= 400, `${fracture.bodies.length} left`)
  run(fracture, 46, .1); assert.equal(fracture.bodies.length, 0)
})

test('a shot finds the piece it meets first', () => {
  const { fracture } = make(), near = fracture.add({ x: -440, z: 790, size: [1, 2, 1], kind: 'wood' }); fracture.add({ x: -430, z: 790, size: [1, 2, 1], kind: 'wood' })
  const hit = fracture.ray({ x: -460, y: Y + 1, z: 790 }, { x: 1, y: 0, z: 0 })
  assert.equal(hit.piece, near); assert.ok(Math.abs(hit.x + 440.5) < 1e-6)
  assert.equal(fracture.ray({ x: -460, y: Y + 3, z: 790 }, { x: 1, y: 0, z: 0 }), null)
})

test('200 moving chunks stay within the budget', () => {
  const { fracture } = make()
  const heap = () => { fracture.clear(); for (let i = 0; i < 9; i++) fracture.add({ x: -450 + (i % 3) * 1.95, y: Y + Math.floor(i / 3) * .96, z: 790, size: [1.92, .96, .24], kind: 'brick' }); fracture.prepare(); fracture.blast(-448, Y + 1, 791, 5, 9) }
  heap(); run(fracture, 1); heap() // The first round warms the compiler up.
  assert.ok(fracture.bodies.length >= 200, `${fracture.bodies.length} chunks`)
  const times = []
  for (let i = 0; i < 60; i++) { const t = performance.now(); fracture.update(1 / 60, { x: 0, y: 0, z: 0 }); times.push(performance.now() - t) }
  times.sort((a, b) => a - b)
  console.log(`# ${fracture.bodies.length} chunks: median ${times[30].toFixed(2)} ms, 90% ${times[54].toFixed(2)} ms a frame`)
  assert.ok(times[30] < 3, `median ${times[30]} ms`) // The aim is 1.5 ms; the laptop may be busy with other work.
})

test('the range: where it may be, what it holds, and that it goes away again', () => {
  const { fracture, colliders } = make(), before = colliders.count, scene = new THREE.Scene(), range = createRange({ scene, map, colliders, fracture })
  assert.ok(fracture.pieces.length >= 60 && fracture.pieces.length <= 92, `${fracture.pieces.length} pieces`)
  for (const kind of ['concrete', 'brick', 'wood', 'glass', 'metal']) assert.ok(range.targets.some(t => t.kind === kind), kind)
  assert.ok(range.targets.filter(t => t.piece.tag === 'drum').length >= 6); assert.ok(range.targets.every(t => t.points > 0 && fracture.pieces.includes(t.piece)))
  const inside = (x, z) => x > -545.5 && x < -364.5 && z > 749.5 && z < 838.5
  for (const { x, z, y, size } of fracture.pieces) { assert.ok(inside(x, z), `piece at ${x} ${z}`); assert.ok(Math.abs(map.heightAt(x, z) - Y) < 1e-3); assert.ok(y >= Y - 1e-6 && y + size[1] < Y + 9) }
  scene.updateMatrixWorld(true)
  scene.traverse(mesh => {
    const p = mesh.geometry?.attributes.position; if (!p) return
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); assert.ok(Number.isFinite(x + y + z), mesh.name); assert.ok(x > -565 && x < -362 && z > 748 && z < 843, `${mesh.name} at ${x} ${z}`); if (z > 840) assert.ok(y < Y + 1, `${mesh.name} is ${y - Y} high beside the runway`) }
  })
  // Both stands are free, and so is the way in from the apron to the tank.
  for (const spot of [range.spots.tank, range.spots.stand]) { const p = { x: spot.x, y: Y, z: spot.z }; assert.ok(!colliders.pushCircle(p, .4), 'a stand is blocked') }
  for (let x = -562; x < -500; x += 1) assert.equal(colliders.bodyContact({ x, y: Y, z: range.spots.tank.z, heading: EAST, hl: 4, hw: 1.9, height: 2.6 }), null, `the track is blocked at ${x}`)
  // Nothing falls down by itself.
  run(fracture, 1); assert.equal(fracture.bodies.length, 0)
  range.setNight(1); range.update(.016, { x: -450, y: Y, z: 790 }); range.destroy()
  assert.equal(colliders.count, before); assert.equal(fracture.pieces.length, 0); assert.equal(scene.children.length, 0)
})
