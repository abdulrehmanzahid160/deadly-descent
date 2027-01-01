import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createFire } from '../src/open/fire.js'
import { seeded } from '../src/open/core/noise.js'

const camera = new THREE.PerspectiveCamera(50, 1.6, .2, 14000); camera.position.set(0, 2, 40)
function setup() {
  const scene = new THREE.Scene(), fire = createFire({ scene, random: seeded(3) }), meshes = fire.group.children.filter(child => child.isMesh)
  /** Runs for some seconds. each() is called before every frame. */
  const run = (seconds, each, dt = 1 / 60) => { for (let t = 0; t < seconds - 1e-9; t += dt) { each?.(); fire.update(dt, camera, { night: .5, wind: 3 }) } }
  return { scene, fire, meshes, run, shown: () => meshes.filter(mesh => mesh.visible) }
}
/** Every number that is sent to the graphics card. */
function numbers({ fire, meshes }) {
  const list = [fire.light.intensity, ...fire.light.position.toArray()]
  for (const mesh of meshes) { list.push(...mesh.matrix.elements); for (const { value } of Object.values(mesh.material.uniforms)) if (typeof value === 'number') list.push(value); else if (value.isVector3) list.push(...value.toArray()) }
  return list
}

test('an explosion swells, cools, lives 2 to 7 seconds depending on its size, and leaves nothing behind', () => {
  let before = 0
  for (const size of [3, 12, 40]) {
    const { fire, run, shown } = setup(); fire.explode(5, 1, -4, size); run(1 / 60); assert.equal(shown().length, 1); assert.equal(fire.stats.blasts, 1)
    const { uniforms } = shown()[0].material, heat = uniforms.uHeat.value, radius = uniforms.uRadius.value; run(.5); assert.ok(uniforms.uRadius.value > radius * 2); assert.ok(uniforms.uHeat.value < heat)
    let life = .5; for (; fire.stats.active && life < 20; life += 1 / 60) run(1 / 60)
    assert.ok(life > before && life > 2 && life < 7, `size ${size} lived ${life}`); before = life; assert.equal(shown().length, 0); run(1); assert.equal(fire.light.intensity, 0)
  }
})
test('the pool never grows; a full one gives up what is smallest and oldest', () => {
  const { fire, scene, meshes, run, shown } = setup(), children = scene.children.length
  fire.explode(0, 0, 0, 40); run(.1); for (let i = 0; i < 30; i++) { fire.explode(i * 9, 0, 0, 3); run(1 / 60) }
  assert.equal(shown().length, meshes.length); assert.equal(scene.children.length, children); assert.ok(fire.stats.reused >= 20); assert.ok(shown().some(mesh => mesh.scale.x === 40), 'the jet is still burning')
  for (let i = 0; i < 40; i++) { fire.muzzle(0, 2, 0, 0, 0, -1, 2); run(1 / 60) } assert.ok(fire.stats.jets <= 3, 'a machine gun leaves room for the rest')
  run(8); assert.equal(fire.stats.active, 0)
})
test('a wreck burns as long as it is asked for and dies down within about 0.6 s', () => {
  const { fire, run, shown } = setup(), burn = () => fire.burn('wreck', 3, 1, 2, 1.8)
  run(3, burn); assert.equal(fire.stats.burns, 1); assert.equal(shown().length, 1); assert.ok(fire.light.intensity > 10)
  run(.3); assert.equal(fire.stats.burns, 1); run(.35); assert.equal(fire.stats.burns, 0); run(.6); assert.equal(fire.light.intensity, 0)
  run(.2, burn); assert.equal(fire.stats.burns, 1, 'it can be lit again')
})
test('more wrecks than places: the same ones keep burning instead of taking turns', () => {
  const { fire, meshes, run } = setup(), all = () => { for (let i = 0; i < 14; i++) fire.burn(i, i * 5, 0, 0, 1.6) }
  run(.5, all); const { reused } = fire.stats; run(2, all); assert.equal(fire.stats.reused, reused); assert.equal(fire.stats.burns, meshes.length)
  fire.explode(0, 0, 0, 12); run(.1, all); assert.equal(fire.stats.blasts, 1, 'an explosion always finds room')
})
test('one lamp, always in the scene, goes to the strongest fire', () => {
  const { scene, fire, run } = setup(), lamps = () => { const list = []; scene.traverse(object => { if (object.isLight) list.push(object) }); return list }
  assert.equal(lamps().length, 1); assert.equal(fire.light.visible, true); assert.equal(fire.light.castShadow, false); assert.equal(fire.light.intensity, 0)
  run(.5, () => fire.burn('a', -30, 0, 0, 1.6)); assert.ok(fire.light.position.x < -28); fire.explode(30, 0, 0, 12); run(.2, () => fire.burn('a', -30, 0, 0, 1.6)); assert.ok(fire.light.position.x > 25); assert.ok(fire.light.intensity > 500)
  run(8, () => fire.burn('a', -30, 0, 0, 1.6)); assert.ok(fire.light.position.x < -28, 'back to the wreck'); assert.equal(lamps().length, 1); fire.clear(); assert.equal(fire.light.intensity, 0); assert.equal(fire.stats.active, 0)
})
test('no broken numbers, whatever the frame time, direction or camera', () => {
  const all = setup(), { fire, run } = all
  for (const dt of [0, 1 / 240, 1 / 60, .25, 2]) {
    fire.explode(0, 0, 0, 3); fire.explode(0, 90, 0, 40, { ground: false }); fire.muzzle(1, 2, 3, 0, -1, 0); fire.muzzle(1, 2, 3, 0, 0, 0); fire.burn('b', 0, 0, 0)
    fire.update(dt); assert.ok(numbers(all).every(Number.isFinite), `dt ${dt}`); run(dt * 3 || .1, null, dt || .05); assert.ok(numbers(all).every(Number.isFinite), `after dt ${dt}`)
  }
  for (const quality of ['low', 'medium', 'high']) fire.setQuality(quality)
  fire.destroy(); assert.equal(all.scene.children.length, 0)
})
