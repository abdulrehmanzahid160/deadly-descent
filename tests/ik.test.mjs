import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createFootIk, createHandIk, solveLimb } from '../src/open/person/ik.js'

const pos = node => new THREE.Vector3().setFromMatrixPosition(node.matrixWorld)
function person() {
  const object = new THREE.Group(), body = new THREE.Group(); object.add(body)
  const add = (to, name, x, y, z) => { const bone = new THREE.Object3D(); bone.name = `Bip01_${name}`; bone.position.set(x, y, z); bone.rotation.set(.3, .2, -.1); to.add(bone); return bone }
  const keep = []
  const chain = (names, points) => { let to = body, last = new THREE.Vector3(); names.forEach((name, i) => { const p = new THREE.Vector3(...points[i]), bone = new THREE.Object3D(); bone.name = `Bip01_${name}`; bone.position.copy(p).sub(last); to.add(bone); last = p; to = bone; keep.push(bone) }) }
  for (const [side, x] of [['L', -.1], ['R', .1]]) { chain([`${side}_Thigh`, `${side}_Calf`, `${side}_Foot`, `${side}_Toe0`], [[x, .92, 0], [x, .5, -.03], [x, .09, .02], [x, .02, -.12]]); chain([`${side}_UpperArm`, `${side}_Forearm`, `${side}_Hand`, `${side}_Finger2`], [[x * 2, .55, 0], [x * 2.6, .3, -.05], [x * 2.2, .25, -.3], [x * 2.2, .25, -.4]]) }
  const first = keep.map(bone => bone.quaternion.clone())
  return { avatar: { object, body }, add, reset() { body.position.y = 0; keep.forEach((bone, i) => bone.quaternion.copy(first[i])) }, bone: name => object.getObjectByName(`Bip01_${name}`) }
}
test('a limb reaches its goal without changing length, and stops short of one that is too far away', () => {
  const { avatar, bone } = person(); avatar.object.updateWorldMatrix(true, true)
  const [a, b, c] = ['L_Thigh', 'L_Calf', 'L_Foot'].map(bone), one = pos(a).distanceTo(pos(b)), two = pos(b).distanceTo(pos(c))
  for (const goal of [[-.1, .3, -.2], [-.3, .2, .3], [.2, .5, -.3]]) { const g = new THREE.Vector3(...goal); assert.equal(solveLimb(a, b, c, g), 0); assert.ok(pos(c).distanceTo(g) < 1e-4, `off by ${pos(c).distanceTo(g)}`); assert.ok(Math.abs(pos(a).distanceTo(pos(b)) - one) < 1e-5 && Math.abs(pos(b).distanceTo(pos(c)) - two) < 1e-5) }
  const far = new THREE.Vector3(-.1, -3, 0); assert.ok(solveLimb(a, b, c, far) > 2); assert.ok(pos(c).y > -.2 && Number.isFinite(pos(c).y))
  const inside = pos(a); assert.equal(solveLimb(a, b, c, inside), 0); assert.ok(Number.isFinite(pos(c).x))
})
test('feet stand on the steps under them, and level ground changes nothing', () => {
  const { avatar, bone, reset } = person(), level = createFootIk(avatar, () => 0)
  for (let i = 0; i < 60; i++) { reset(); level.update(1 / 60) }
  assert.equal(level.state.working, false); assert.equal(avatar.body.position.y, 0)
  const step = x => x < 0 ? -.2 : .05, feet = createFootIk(avatar, step)
  for (let i = 0; i < 240; i++) { reset(); feet.update(1 / 60) }
  avatar.object.updateWorldMatrix(true, true)
  assert.ok(Math.abs(pos(bone('L_Foot')).y - (.09 - .2)) < .006, `left ${pos(bone('L_Foot')).y}`); assert.ok(Math.abs(pos(bone('R_Foot')).y - (.09 + .05)) < .006, `right ${pos(bone('R_Foot')).y}`); assert.ok(avatar.body.position.y < -.18)
  for (let i = 0; i < 240; i++) { reset(); feet.update(1 / 60, false) } assert.equal(avatar.body.position.y, 0)
})
test('feet lean with a slope', () => {
  const { avatar, bone, reset } = person(), feet = createFootIk(avatar, (x, z) => -z * .3)
  for (let i = 0; i < 240; i++) { reset(); feet.update(1 / 60) }
  avatar.object.updateWorldMatrix(true, true); const heel = pos(bone('L_Foot')), toe = pos(bone('L_Toe0')), before = Math.atan2(.02 - .09, .14), now = Math.atan2(toe.y - heel.y, heel.z - toe.z)
  assert.ok(Math.abs(now - before - Math.atan(.3)) < .03, `${now - before}`)
})
test('hands hold the rim and go round with it', () => {
  const { avatar, bone } = person(), model = new THREE.Group(), column = new THREE.Group(), wheel = new THREE.Mesh(new THREE.TorusGeometry(.18, .015, 6, 24)); column.position.set(0, .35, -.38); column.rotation.x = -.3; column.add(wheel); model.add(column); model.userData.steeringWheel = wheel
  const hands = createHandIk(avatar), middle = () => pos(wheel)
  assert.equal(hands.update({ userData: {} }), false); assert.equal(hands.update(model), true)
  for (const side of ['L', 'R']) { const d = pos(bone(`${side}_Hand`)).distanceTo(middle()); assert.ok(d > .15 && d < .27, `${side} ${d}`) }
  const before = pos(bone('L_Hand')).y; wheel.rotation.z = .6; hands.update(model); assert.ok(pos(bone('L_Hand')).y < before - .05); assert.ok(pos(bone('R_Hand')).y > before)
})
