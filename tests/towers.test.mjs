import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createColliders } from '../src/open/core/colliders.js'
import { AREAS } from '../src/open/core/mapData.js'
import { planBuildings } from '../src/open/buildings/layout.js'
import { extendGround } from '../src/open/buildings/ground.js'
import { planAirports } from '../src/open/airports/plan.js'
import { buildHomeAirfield } from '../src/open/airports/home-airfield.js'
import { createRules, forestGrid, plantForest } from '../src/open/scenery/placement.js'
import { BOX_STRIDE, BUILD_TIME, design, PANE_STRIDE, PLANT_STRIDE, PLINTH, PLOTS, stages, STYLES } from '../src/open/towers/grammar.js'
import { createTowers } from '../src/open/towers/index.js'

const styles = Object.keys(STYLES), map = createWorldMap(), world = createColliders(), plan = planBuildings({ map, colliders: world }); planAirports({ map, colliders: world, home: buildHomeAirfield })
const hit = { nx: 0, nz: 0, depth: 0 }
const toWorld = (p, x, z) => { const c = Math.cos(p.heading), s = Math.sin(p.heading); return [p.x + x * c - z * s, p.z + x * s + z * c] }
/** Calls fn for a grid of points over a plot, `more` metres wider than it. */
function over(p, more, step, fn) { for (let x = -p.hx - more; x <= p.hx + more + 1e-6; x += step) for (let z = -p.hz - more; z <= p.hz + more + 1e-6; z += step) fn(...toWorld(p, x, z), x, z) }
function make(options) {
  const colliders = createColliders(), scene = new THREE.Scene(), all = new Set(), add = colliders.addBox, remove = colliders.remove
  // Counts what is there, to see that nothing is left behind.
  const counted = { ...colliders, addBox(box) { const s = add(box); all.add(s); return s }, remove(s) { assert.ok(all.delete(s), 'removed twice'); return remove(s) } }
  return { towers: createTowers({ scene, map, colliders: counted, ...options }), colliders, scene, all }
}
const camera = new THREE.PerspectiveCamera(50, 1.8, .1, 9000), focus = new THREE.Vector3(452, 0, 11); camera.position.set(480, 60, -120); camera.updateMatrixWorld()
function run(towers, seconds, dt = .1) { for (let t = 0; t < seconds - 1e-6; t += dt) towers.update(dt, focus, camera) }

test('the same seed always gives the same building, another seed another one', () => {
  for (const style of styles) {
    assert.deepEqual(design(PLOTS[0], { seed: 77, style }), design(PLOTS[0], { seed: 77, style }))
    assert.notDeepEqual(design(PLOTS[0], { seed: 77, style }).boxes, design(PLOTS[0], { seed: 78, style }).boxes)
  }
  const found = new Set(Array.from({ length: 60 }, (_, seed) => design(PLOTS[1], { seed }).style)); assert.equal(found.size, styles.length, 'without a wish every style turns up')
  assert.equal(design(PLOTS[1], { seed: 5 }).style, design(PLOTS[1], { seed: 5, style: 'castle' }).style)
})
test('200 seeds of every style are sound and stay on their plot', () => {
  for (const style of styles) for (let seed = 0; seed < 200; seed++) {
    const plot = PLOTS[seed % PLOTS.length], d = design(plot, { seed, style }), what = `${style} ${seed}`, { boxes, panes, plants } = d
    assert.ok(d.floors >= 14 && d.floors <= 45, `${what}: ${d.floors} floors`); assert.ok(d.height > 50 && d.height < 260, `${what}: ${d.height} m`); assert.ok(d.cost > 0 && d.cost < 300 && d.name, what)
    for (const list of [boxes, panes, plants]) for (let i = 0; i < list.length; i++) if (!Number.isFinite(list[i])) assert.fail(`${what}: not a number at ${i}`)
    assert.ok(d.count.hull < d.count.outer && d.count.outer < d.count.minor && d.count.minor < d.count.all && d.count.all * BOX_STRIDE === boxes.length, what)
    const q = new THREE.Quaternion(), v = new THREE.Vector3()
    for (let i = 0; i < boxes.length; i += BOX_STRIDE) {
      assert.ok(boxes[i + 4] > 0 && boxes[i + 5] > 0 && boxes[i + 6] > 0, `${what}: box ${i / BOX_STRIDE} has no size`); q.fromArray(boxes, i + 8); assert.ok(Math.abs(q.length() - 1) < 1e-4, `${what}: bad turn`)
      if (boxes[i + 12] === 8) continue // Rides on the core and is counted from there.
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) { v.set(sx * boxes[i + 4], sy * boxes[i + 5], sz * boxes[i + 6]).applyQuaternion(q); const x = boxes[i] + v.x, z = boxes[i + 2] + v.z; assert.ok(Math.abs(x) <= plot.hx + .02 && Math.abs(z) <= plot.hz + .02, `${what}: box ${i / BOX_STRIDE} reaches ${x.toFixed(2)}, ${z.toFixed(2)}`) }
      assert.ok(boxes[i + 3] >= 0 && boxes[i + 3] + Math.abs(boxes[i + 7]) < BUILD_TIME + .5, `${what}: a part comes too late`)
    }
    for (let i = 0; i < panes.length; i += PANE_STRIDE) for (const k of [0, 4, 8, 12]) assert.ok(Math.abs(panes[i + k]) <= plot.hx && Math.abs(panes[i + k + 2]) <= plot.hz && panes[i + k + 1] < d.peak + .5, `${what}: pane outside`)
    for (let i = 0; i < plants.length; i += PLANT_STRIDE) assert.ok(Math.abs(plants[i]) < plot.hx + .6 && Math.abs(plants[i + 2]) < plot.hz + .6, `${what}: bush outside at ${plants[i]}, ${plants[i + 2]}`)
    for (const s of d.solids) assert.ok(s.y1 > s.y0 && s.hx > .5 && s.hz > .5 && Math.hypot(s.x, s.z + d.back) < plot.hx, `${what}: bad solid`)
    // What the graphics card has to draw near by.
    assert.ok(d.count.minor * 12 + panes.length / PANE_STRIDE * 2 + plants.length / PLANT_STRIDE * 26 < 45000, `${what}: too many triangles`)
  }
})
test('the stages of the work only go up, and end with everything finished', () => {
  for (const style of styles) {
    const d = design(PLOTS[0], { seed: 3, style }); let last = stages(d, 0)
    for (let t = 0; t <= BUILD_TIME; t += .05) { const s = stages(d, t); for (const k of ['core', 'skin', 'lit', 'fold', 'slab']) { assert.ok(Number.isFinite(s[k]), k); assert.ok(s[k] >= last[k] - 1e-6, `${style} ${k} falls at ${t.toFixed(2)}`) } if (t > 4 && t < 30) assert.ok(s.mast > s.core + 5 && s.skin <= s.slab + .01, `${style} at ${t.toFixed(1)}`); last = s }
    assert.ok(last.skin >= d.top && last.lit > d.peak && last.mast < .5)
  }
})
test('the plots are free of everything solid, of roads, pavements and marked areas, and level', () => {
  for (const p of PLOTS) {
    let low = 1e9, high = -1e9
    over(p, 0, 1, (x, z) => {
      world.query(x, z, .8, s => { if (world.circleHit(s, x, z, .8, hit)) assert.fail(`${p.id}: ${s.tag} at ${x.toFixed(1)}, ${z.toFixed(1)}`) })
      const n = map.nearestRoad(x, z, 40); assert.ok(!n || n.dist > n.road.halfWidth + 2, `${p.id}: ${n?.road.id} at ${x.toFixed(1)}, ${z.toFixed(1)}`)
      for (const a of AREAS) assert.ok(Math.abs(x - a.x) > a.hx || Math.abs(z - a.z) > a.hz, `${p.id}: on ${a.id}`)
      const y = map.heightAt(x, z); low = Math.min(low, y); high = Math.max(high, y)
    })
    assert.ok(high - low <= .5, `${p.id}: ground differs by ${(high - low).toFixed(2)} m`)
    for (const loop of plan.sidewalks) loop.forEach((a, i) => { const b = loop[(i + 1) % loop.length], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z)); for (let k = 0; k <= n; k++) { const dx = a.x + (b.x - a.x) * k / n - p.x, dz = a.z + (b.z - a.z) * k / n - p.z; assert.ok(Math.abs(dx) > p.hx + .9 || Math.abs(dz) > p.hz + .9, `${p.id}: pavement`) } })
  }
  for (const p of PLOTS) for (const q of PLOTS) assert.ok(p === q || Math.hypot(p.x - q.x, p.z - q.z) > 40)
})
test('no runway approach and no tree of the forest is in the way', () => {
  const rules = createRules(map), { data, count } = plantForest(map, rules, forestGrid(map, rules))
  for (const p of PLOTS) { over(p, 0, 3, (x, z) => assert.ok(!rules.onApproach(x, z), `${p.id} under an approach`)); for (let i = 0; i < count; i++) { const dx = Math.abs(data[i * 8] - p.x), dz = Math.abs(data[i * 8 + 2] - p.z); assert.ok(dx > p.hx + .5 || dz > p.hz + .5, `${p.id}: tree`) } }
})
test('order, growth and the finished tower', () => {
  const events = [], sounds = [], { towers, all, scene } = make({ event: (type, e) => events.push([type, e]), sound: (name, at) => { assert.ok([at.x, at.y, at.z, at.volume, at.rate].every(Number.isFinite), name); sounds.push(name) } }), plot = towers.plots[0]
  assert.equal(towers.plots.length, 6); assert.equal(plot.built, null); assert.equal(towers.order('nowhere'), null); assert.equal(towers.preview('nowhere', 1), null)
  const seen = towers.preview('north-gate', 12, 'deco'); assert.equal(plot.built, null, 'a preview builds nothing'); assert.equal(all.size, 0)
  const made = towers.order('north-gate', { seed: 12, style: 'deco' }); assert.deepEqual(made, seen); assert.deepEqual(Object.keys(made), ['name', 'floors', 'height', 'cost', 'style'])
  assert.deepEqual(plot.built, { seed: 12, style: 'deco', floors: made.floors }); assert.equal(towers.order('north-gate'), null, 'the plot is taken'); assert.ok(all.size > 1)
  const tops = [], tower = [...all].find(s => s.tag === 'tower')
  for (let i = 0; i < 8; i++) { run(towers, 4.5); tops.push(tower.maxY - plot.y); assert.ok(plot.progress > 0 && plot.progress < 1) }
  assert.ok(tops.every((y, i) => !i || y >= tops[i - 1]), 'the solid body grows too'); assert.ok([...all].some(s => s.tag === 'hoarding'))
  run(towers, 5); assert.equal(plot.progress, 1); assert.ok(![...all].some(s => s.tag === 'hoarding')); assert.equal(scene.getObjectByName('crane'), undefined, 'the crane is gone')
  assert.equal(events[0][0], 'start'); assert.equal(events.at(-1)[0], 'done'); assert.equal(events.filter(e => e[0] === 'top').length, 1); assert.ok(events.filter(e => e[0] === 'floor').length >= made.floors); assert.ok(sounds.includes('thump') && sounds.includes('cheer'))
  const { calls, triangles } = towers.stats; assert.ok(calls <= 10, `${calls} draw calls`); assert.ok(triangles < 45000)
})
test('the time it takes is a parameter', () => { const { towers } = make({ time: 10 }); towers.order('avenue-east', { seed: 2 }); run(towers, 9.5); assert.ok(towers.plots[1].progress < 1); run(towers, .7); assert.equal(towers.plots[1].progress, 1) })
test('solid bodies fit the tower and go with it', () => {
  for (const style of styles) {
    const { towers, colliders, all } = make(), p = towers.plots[3], at = (x, z, y, r = .4) => { const [wx, wz] = toWorld(p, x, z); let found = null; colliders.query(wx, wz, r, s => { if (s.minY < p.y + y + 1 && s.maxY > p.y + y && colliders.circleHit(s, wx, wz, r, hit)) { found = s; return true } }); return found }
    const { floors } = towers.order(p.id, { seed: 9, style }); towers.finish(p.id); assert.equal(p.progress, 1)
    const d = design(p, { seed: 9, style }), x = style === 'twin' ? d.solids[1].x : 0
    assert.ok(at(x, d.back, 20), `${style}: solid in the middle`); assert.equal(at(x, d.back, d.peak + 6), null, `${style}: free above`); assert.equal(at(p.hx - .5, -p.hz + .5, 3), null, `${style}: free over the square`); assert.equal(at(4.5, -p.hz + 1.2, 1), null, `${style}: the steps are free`)
    assert.ok([...all].some(s => s.tag === 'plinth' && s.landable && s.step && Math.abs(s.maxY - p.y - PLINTH) < 1e-6)); if (style === 'diagrid') assert.ok([...all].some(s => s.tag === 'tower' && s.landable), 'the helipad can be landed on')
    assert.ok(floors >= 14); assert.equal(towers.tearDown(p.id), true); assert.equal(all.size, 0, `${style}: ${all.size} bodies left`); assert.equal(at(x, d.back, 20), null); assert.equal(p.built, null); assert.equal(p.progress, 0); assert.equal(towers.tearDown(p.id), false)
  }
})
test('save and load', () => {
  const a = make(), b = make(); a.towers.order('orchard-row', { seed: 31, style: 'garden' }); a.towers.finish('orchard-row'); a.towers.order('coast-gate', { seed: 8 }); run(a.towers, 3)
  const text = JSON.stringify(a.towers.save()); assert.ok(text.length < 200, text); b.towers.order('north-gate', { seed: 1 }); b.towers.load(JSON.parse(text))
  assert.deepEqual(b.towers.plots.map(p => p.built), a.towers.plots.map(p => p.built)); assert.deepEqual(b.towers.plots.map(p => p.progress), [0, 0, 1, 0, 0, 1], 'loaded towers stand finished')
  for (const bad of [null, undefined, {}, { towers: 5 }, { towers: [null, ['moon', 1, 'deco'], ['north-gate', 'x']] }]) { b.towers.load(bad); assert.ok(b.towers.plots.every(p => !p.built)); assert.equal(b.all.size, 0) }
  b.towers.load({ towers: [['north-gate', 5, 'castle']] }); assert.ok(styles.includes(b.towers.plots[0].built.style))
  a.towers.destroy(); assert.equal(a.all.size, 0); assert.equal(a.scene.children.length, 0)
})
test('the paving can be walked on once the work is done', () => {
  const own = createWorldMap(), { towers } = make(), p = towers.plots[0]; extendGround(own, towers.surfaceAt); const before = own.heightAt(p.x, p.z - p.hz + 2.5)
  towers.order(p.id, { seed: 6 }); assert.equal(own.heightAt(p.x, p.z - p.hz + 2.5), before); towers.finish(p.id); assert.ok(Math.abs(own.heightAt(p.x, p.z - p.hz + 2.5) - p.y - PLINTH) < 1e-6)
  let last = own.heightAt(p.x, p.z - p.hz - .5); for (let z = p.z - p.hz - .5; z < p.z - p.hz + 3; z += .05) { const y = own.heightAt(p.x, z); assert.ok(y - last < .25, `step of ${(y - last).toFixed(2)} m`); last = y }
  towers.tearDown(p.id); assert.equal(own.heightAt(p.x, p.z - p.hz + 2.5), before)
})
test('settings for night and quality are safe at any time', () => { const { towers } = make({ quality: 'low' }); towers.setNight(.5); towers.setQuality('high'); towers.order('beach-drive', { seed: 4 }); towers.setNight(2); towers.setQuality('low'); towers.update(.016, focus, camera); towers.finish('beach-drive'); towers.update(.016, focus, camera); assert.equal(towers.stats.built, 1); towers.destroy() })
