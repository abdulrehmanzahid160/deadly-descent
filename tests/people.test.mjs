// node --test tests/people.test.mjs
// Runs the real people module on the real models, with just enough of a browser faked for GLTFLoader.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import { GAITS, blendedStride, cadence, gaitWeights, lean, turnInPlace } from '../src/open/person/motion.js'

const root = new URL('../public', import.meta.url)
const realFetch = globalThis.fetch
globalThis.self = globalThis
globalThis.Request = class { constructor(url) { this.url = url } }
globalThis.createImageBitmap = async () => ({ width: 4, height: 4, close() {} })
globalThis.fetch = async request => {
  const url = request.url ?? String(request)
  if (!url.startsWith('/')) return realFetch(url)
  const file = fs.readFileSync(new URL(root.href + url))
  return { status: 200, headers: new Headers(), arrayBuffer: async () => file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) }
}
const { loadPeople, CAR_STANCE, DEFAULT_SEAT } = await import('../src/open/person/index.js')
const people = await loadPeople()
const gaits = { walk: { speed: 1.4, stride: 1.5 }, jog: { speed: 3, stride: 2.3 }, run: { speed: 5.8, stride: 3.5 } }
const run = (avatar, seconds, dt = 1 / 60) => { for (let t = 0; t < seconds - 1e-6; t += dt) avatar.update(dt) }
const at = (avatar, bone) => { avatar.object.updateMatrixWorld(true); return avatar.model.getObjectByName(`Bip01_${bone}`).getWorldPosition(new THREE.Vector3()) }
const total = avatar => Object.values(avatar.actions).reduce((sum, action) => sum + action.getEffectiveWeight(), 0)

test('gait weights are a partition of one and move up through the gaits', () => {
  for (let v = 0; v <= 8; v += .05) {
    const w = gaitWeights(v, gaits), values = Object.values(w)
    assert.ok(values.every(x => x >= 0 && x <= 1)); assert.ok(Math.abs(values.reduce((a, b) => a + b) - 1) < 1e-9)
  }
  assert.equal(gaitWeights(0, gaits).idle, 1); assert.equal(gaitWeights(1.4, gaits).walk, 1); assert.equal(gaitWeights(6, gaits).run, 1)
})

test('cadence times stride equals ground speed, so feet do not slide', () => {
  for (const v of [.3, .8, 1.6, 2.4, 3.5, 5.5]) for (const scale of [.94, 1, 1.05]) {
    const w = gaitWeights(v, gaits); assert.ok(Math.abs(cadence(v, w, gaits, scale) * blendedStride(w, gaits, scale) - v) < 1e-9)
  }
  assert.ok(cadence(-1, gaitWeights(-1, gaits), gaits) < 0); assert.equal(cadence(0, gaitWeights(0, gaits), gaits), 0)
})

test('turning on the spot only happens when standing, and the lean is limited', () => {
  assert.equal(turnInPlace(0, 0, .7).weight, 0); assert.equal(turnInPlace(0, 1.5, .7).weight, 1); assert.equal(turnInPlace(3, 1.5, .7).weight, 0)
  assert.ok(lean(5, 1) > 0 && lean(5, -1) < 0 && Math.abs(lean(50, 9)) <= .15)
})

test('models stay within budget and are credited', () => {
  const kb = name => fs.statSync(new URL(`${root.href}/models/people/${name}.glb`)).size / 1024
  assert.ok(kb('player') < 3072); assert.ok(kb('clips') < 1024); for (let i = 0; i < people.civilianCount; i++) assert.ok(kb(`civ${i}`) < 1024)
  const credits = fs.readFileSync(new URL(`${root.href}/credits-people.txt`), 'utf8')
  for (const word of ['Microsoft Rocketbox', 'MIT License', 'Male_Adult_07', 'Police_Male_03']) assert.ok(credits.includes(word), word)
})

test('everyone stands on the ground, faces -Z and has a human height', () => {
  const cast = [people.createPlayer(), people.createOfficer(), ...Array.from({ length: people.civilianCount + 2 }, (_, i) => people.createCivilian(i))]
  assert.ok(people.civilianCount >= 3)
  for (const a of cast) {
    run(a, .5)
    assert.ok(a.height > 1.6 && a.height < 1.95)
    for (const side of ['L', 'R']) { const toe = at(a, `${side}_Toe0`), heel = at(a, `${side}_Foot`); assert.ok(Math.abs(toe.y) < .015, `toe ${toe.y}`); assert.ok(toe.z < heel.z - .08) }
    assert.ok(at(a, 'L_Foot').x < at(a, 'R_Foot').x); assert.ok(at(a, 'Head').y > 1.45)
    a.object.traverse(node => { if (node.isSkinnedMesh) { assert.ok(node.castShadow); assert.ok(node.boundingSphere.radius > 1) } })
    a.dispose()
  }
})

test('pose weights always add up to one', () => {
  const a = people.createPlayer()
  const step = n => { for (let i = 0; i < n; i++) { a.update(1 / 60); assert.ok(Math.abs(total(a) - 1) < .003, `sum ${total(a)}`) } }
  step(20); a.setMotion(5.5, { turning: 1 }); step(30); a.setMotion(0, { turning: 1.4 }); step(40); a.setMotion(3, { grounded: false }); step(20); a.setMotion(0); step(20)
  a.play('talk'); step(30); a.play('enterCar'); step(230); a.play('drive'); a.setMotion(0, { turning: .6 }); step(60); a.play('exitCar'); step(200); a.play('no such clip'); step(50)
  a.dispose()
})

test('planted feet keep still under the body when walking and running', () => {
  for (const [make, speed, limit] of [[() => people.createPlayer(), 1.6, .15], [() => people.createPlayer(), 5.5, .1], [() => people.createCivilian(1), 1.4, .15]]) {
    const a = make(), last = {}; a.setMotion(speed); run(a, 1.5); let slip = 0, n = 0
    for (let i = 0; i < 240; i++) {
      a.update(1 / 120); a.object.position.z -= speed / 120
      const moved = ['L_Toe0', 'R_Toe0', 'L_Foot', 'R_Foot'].map(k => { const p = at(a, k), before = last[k]; last[k] = p; return before && p.y < (k.endsWith('Foot') ? .112 : .014) ? Math.hypot(p.x - before.x, p.z - before.z) * 120 : Infinity })
      const planted = Math.min(...moved); if (planted < Infinity) { slip += planted; n++ }
    }
    assert.ok(n > 40, `contact frames ${n}`); assert.ok(slip / n < speed * limit, `${speed} m/s: slip ${(slip / n).toFixed(2)}`)
    a.dispose()
  }
})

test('getting in, driving and getting out join up with the car', () => {
  const car = new THREE.Group(); car.position.set(40, 2, -7); car.rotation.y = .8
  const me = people.createPlayer(), log = [], inCar = v => { car.updateMatrixWorld(true); return car.worldToLocal(v) }
  me.placeAtCar(car, 'enterCar')
  assert.ok(Math.abs(inCar(me.object.position.clone()).x - (DEFAULT_SEAT.x - CAR_STANCE)) < 1e-6)
  let before = null
  me.play('enterCar', { onDone: result => { log.push(['in', result.completed]); before = at(me, 'Pelvis'); me.placeAtCar(car, 'drive'); me.play('drive') } })
  run(me, 4)
  assert.deepEqual(log, [['in', true]])
  const hips = inCar(at(me, 'Pelvis')); assert.ok(hips.distanceTo(new THREE.Vector3(DEFAULT_SEAT.x, DEFAULT_SEAT.hip, DEFAULT_SEAT.z)) < .01, hips.toArray().join())
  assert.ok(before.distanceTo(at(me, 'Pelvis')) < .02)
  for (const [side, x] of [['L', -1], ['R', 1]]) { const hand = inCar(at(me, `${side}_Hand`)); assert.ok(Math.sign(hand.x - DEFAULT_SEAT.x) === x && hand.z < DEFAULT_SEAT.z - .15 && hand.y > .6) }
  me.placeAtCar(car, 'exitCar'); me.play('exitCar', { onDone: () => log.push(['out']) }); me.update(1 / 60)
  assert.ok(inCar(at(me, 'Pelvis')).distanceTo(hips) < .04)
  run(me, 3.5); assert.equal(log.length, 2)
  const spot = me.object.position, end = at(me, 'Pelvis'); assert.ok(Math.hypot(end.x - spot.x, end.z - spot.z) < .04)
  me.dispose()
})

test('onDone is always called: finished, interrupted, stopped or unknown', async () => {
  const a = people.createCivilian(0), log = []
  a.play('enterCar', { onDone: r => log.push(`enter ${r.completed}`) }); run(a, .5)
  a.play('talk', { onDone: r => log.push(`talk ${r.completed}`) }); run(a, .5); a.setMotion(1.4); run(a, .5); a.setMotion(0)
  a.play('nonsense', { onDone: r => log.push(`nonsense ${r.completed}`) }); run(a, 1)
  a.play('exitCar', { onDone: r => log.push(`exit ${r.completed}`) }); a.stop()
  a.play('idle', { onDone: () => log.push('idle') }); await null
  assert.deepEqual(log, ['enter false', 'talk false', 'nonsense true', 'exit false', 'idle'])
  a.dispose()
})
