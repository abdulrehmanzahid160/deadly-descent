// A soldier: the officer in camouflage, with a helmet and a rifle carried across the chest. Everything is shared between all of them.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clamp } from '../core/noise.js'

const uniforms = new Map()
let kit = null
/** Camouflage on the cloth, by its place in the texture: jacket and trousers fill the top left quarter. Skin and gear keep their colours. */
function camouflage(material) {
  if (uniforms.has(material)) return uniforms.get(material)
  const own = material.clone()
  own.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      float camoHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
      float camoNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(camoHash(i), camoHash(i + vec2(1., 0.)), f.x), mix(camoHash(i + vec2(0., 1.)), camoHash(i + vec2(1., 1.)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 c = diffuseColor.rgb; vec2 p = vMapUv * vec2(24., 30.); float light = dot(c, vec3(.3, .5, .2)), skin = smoothstep(.02, .07, c.r - c.b) * step(c.g, c.r);
        float a = camoNoise(p) * .65 + camoNoise(p * 2.7 + 9.) * .35, b = camoNoise(p * 1.25 + 31.) * .6 + camoNoise(p * 3.3 + 5.) * .4;
        vec3 camo = vec3(.15, .155, .085); camo = mix(camo, vec3(.06, .088, .036), smoothstep(.47, .5, a)); camo = mix(camo, vec3(.085, .056, .03), smoothstep(.57, .6, b)); camo = mix(camo, vec3(.018, .022, .015), smoothstep(.66, .69, a));
        float fold = light > .12 ? 1. : clamp(light / .022, .62, 1.35), cloth = step(vMapUv.x, .5) * step(vMapUv.y, .5) * (1. - skin);
        diffuseColor.rgb = mix(c, camo * fold, cloth); }`)
  }
  own.customProgramCacheKey = () => 'camouflage'; uniforms.set(material, own)
  return own
}

const paint = (geometry, color) => { const g = geometry.index ? geometry.toNonIndexed() : geometry, n = g.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g }
export const boxes = list => mergeGeometries(list.map(([color, sx, sy, sz, x, y, z, tilt = 0]) => paint(new THREE.BoxGeometry(sx, sy, sz).rotateX(tilt).translate(x, y, z), color)))
function shared() {
  if (kit) return kit
  const shell = paint(new THREE.SphereGeometry(1, 22, 9, 0, Math.PI * 2, 0, Math.PI * .53).scale(.137, .16, .163), 0x4d553c), tint = shell.attributes.color, p = shell.attributes.position
  // Patches on the cover of the helmet.
  for (let i = 0; i < p.count; i += 3) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = Math.sin(x * 38 + 1) + Math.sin(z * 34 + y * 21) + Math.sin(y * 44 - x * 17), c = new THREE.Color(k > .9 ? 0x37402b : k < -1 ? 0x5a4c36 : 0x545c42); for (let j = 0; j < 3; j++) c.toArray(tint.array, (i + j) * 3) }
  const rim = paint(new THREE.TorusGeometry(1, .06, 5, 24).rotateX(Math.PI / 2).scale(.138, .11, .164).translate(0, -.016, 0), 0x3a4030)
  const black = 0x17191a, steel = 0x26292b
  const rifle = boxes([
    [black, .036, .062, .2, 0, .005, -.02], [steel, .03, .03, .22, 0, .046, -.03], [black, .044, .05, .26, 0, .012, -.25], [steel, .016, .016, .2, 0, .014, -.47], [black, .024, .024, .045, 0, .014, -.57],
    [black, .026, .11, .038, 0, -.075, .055, -.28], [steel, .024, .15, .055, 0, -.1, -.075, .16], [black, .026, .034, .12, 0, .006, .13], [black, .034, .11, .1, 0, -.012, .23], [black, .036, .05, .075, 0, .085, -.03], [0x0c1518, .026, .034, .078, 0, .088, -.03], [black, .012, .05, .012, 0, .05, -.36],
  ])
  const vest = boxes([[0x3f4732, .3, .3, .03, 0, .02, -.02], ...[-.1, 0, .1].map(x => [0x4c543a, .086, .13, .045, x, -.09, -.05]), [0x353c2b, .07, .09, .04, -.105, .09, -.045], [0x2a2f24, .3, .02, .036, 0, .15, -.02]])
  return kit = { helmet: mergeGeometries([shell, rim]), rifle, vest, cloth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92 }), metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .45, metalness: .35 }) }
}

// ---- arms: solved once for a person who stands, then kept relative to the shoulders ----
const v = () => new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), turn = new THREE.Quaternion()
const where = bone => bone.getWorldPosition(v())
/** Turns a bone in the world and brings its children along. */
function rotate(bone, by) { bone.parent.getWorldQuaternion(q0).invert(); bone.getWorldQuaternion(q1).premultiply(by); bone.quaternion.copy(q0.multiply(q1)); bone.updateWorldMatrix(false, true) }
/** Puts the wrist at `wrist` with the fingers along `fingers` and the forefinger's side towards `thumb`. elbow: which way it points. curl: per joint. */
function arm(avatar, side, { wrist, fingers, thumb, elbow, curl }) {
  const bone = name => avatar.object.getObjectByName(`Bip01_${side}_${name}`), upper = bone('UpperArm'), fore = bone('Forearm'), hand = bone('Hand'), knuckles = [1, 2, 3, 4].map(i => bone(`Finger${i}`)), all = [upper, fore, hand]
  const s = where(upper), a = where(fore).distanceTo(s), b = where(hand).distanceTo(where(fore)), way = wrist.clone().sub(s), d = clamp(way.length(), Math.abs(a - b) + .01, a + b - .004); way.normalize()
  const along = (a * a - b * b + d * d) / (2 * d), out = elbow.clone().addScaledVector(way, -elbow.dot(way)).normalize(), joint = s.clone().addScaledVector(way, along).addScaledVector(out, Math.sqrt(Math.max(0, a * a - along * along)))
  rotate(upper, turn.setFromUnitVectors(where(fore).sub(s).normalize(), joint.clone().sub(s).normalize()))
  const e = where(fore); rotate(fore, turn.setFromUnitVectors(where(hand).sub(e).normalize(), s.clone().addScaledVector(way, d).sub(e).normalize()))
  const aim = () => where(knuckles[1]).sub(where(hand)).normalize(), f = fingers.clone().normalize()
  rotate(hand, turn.setFromUnitVectors(aim(), f))
  const flat = u => u.addScaledVector(f, -u.dot(f)).normalize(), now = flat(where(knuckles[0]).sub(where(knuckles[3]))), want = flat(thumb.clone())
  rotate(hand, turn.setFromAxisAngle(f, Math.atan2(v().crossVectors(now, want).dot(f), now.dot(want))))
  const palm = v().crossVectors(f, want).multiplyScalar(side === 'R' ? -1 : 1), hinge = v().crossVectors(f, palm).normalize()
  if (curl) for (const i of [1, 2, 3, 4]) for (const end of ['', '1', '2']) { const part = bone(`Finger${i}${end}`); if (part) { rotate(part, turn.setFromAxisAngle(hinge, curl)); all.push(part) } }
  return all.map(part => ({ bone: part, pose: part.quaternion.clone() }))
}

export function createSoldier(people) {
  const avatar = people.createOfficer(); if (!avatar) return null
  const { helmet, rifle, vest, cloth, metal } = shared(), meshes = []
  avatar.model.traverse(node => { if (node.isMesh) { node.material = camouflage(node.material); meshes.push(node) } })
  avatar.object.position.set(0, 0, 0); avatar.object.rotation.set(0, 0, 0); avatar.object.updateMatrixWorld(true)
  const wear = (geometry, material, bone, place) => { const mesh = new THREE.Mesh(geometry, material); place(mesh); avatar.object.add(mesh); mesh.updateMatrixWorld(true); bone.attach(mesh); mesh.castShadow = true; mesh.receiveShadow = true; meshes.push(mesh); return mesh }
  const chest = avatar.object.getObjectByName('Bip01_Spine2'), head = where(avatar.head)
  wear(helmet, cloth, avatar.head, mesh => { mesh.position.set(head.x, head.y + .105, head.z - .022); mesh.rotation.x = -.06 })
  wear(vest, cloth, chest, mesh => { mesh.position.set(0, 1.3, -.135); mesh.rotation.x = .06 })
  // The rifle points down to the left; X is its right side (away from the body), Y its top.
  const d = v().set(-.7, -.66, -.2).normalize(), Y = v().set(-.69, .72, 0).normalize(), X = v().crossVectors(Y, d.clone().negate()).normalize(); Y.crossVectors(d.clone().negate(), X).normalize()
  const middle = v().set(.05, 1.17, -.27), on = (along, side, up) => middle.clone().addScaledVector(d, along).addScaledVector(X, side).addScaledVector(Y, up)
  wear(rifle, metal, chest, mesh => { mesh.position.copy(middle); mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, d.clone().negate())) })
  const save = ['L', 'R'].flatMap(side => { const list = []; avatar.object.getObjectByName(`Bip01_${side}_UpperArm`).traverse(node => { if (node.isBone) list.push([node, node.quaternion.clone()]) }); return list }), restore = () => { for (const [bone, pose] of save) bone.quaternion.copy(pose); avatar.object.updateMatrixWorld(true) }
  const greet = arm(avatar, 'R', { wrist: v().set(head.x + .2, head.y + .02, head.z - .1), fingers: v().set(-.68, .62, -.1), thumb: v().set(.1, .5, -.85), elbow: v().set(1, -.25, -.15), curl: 0 }); restore()
  const right = arm(avatar, 'R', { wrist: on(-.14, .035, -.075), fingers: d, thumb: Y, elbow: v().set(.8, -.7, .55), curl: .8 }), left = arm(avatar, 'L', { wrist: on(.25, -.075, -.05), fingers: X, thumb: d, elbow: v().set(-.9, -.7, .35), curl: .75 })
  const salute = right.map(({ bone, pose }) => ({ bone, pose, up: greet.find(item => item.bone === bone)?.pose || save.find(([b]) => b === bone)[1] })), state = { up: 0, saluting: 0 }
  return {
    avatar, object: avatar.object, state,
    salute(seconds = 2.4) { state.saluting = seconds },
    /** Shadows cost as much as the soldier, so only the close ones throw one. */
    shadow(on) { if (meshes[0].castShadow !== on) for (const mesh of meshes) mesh.castShadow = on },
    update(dt) {
      avatar.update(dt); state.saluting = Math.max(0, state.saluting - dt); state.up = clamp(state.up + (state.saluting > 0 ? dt : -dt) * 3.2, 0, 1)
      const k = state.up * state.up * (3 - 2 * state.up)
      for (const { bone, pose } of left) bone.quaternion.copy(pose)
      for (const { bone, pose, up } of salute) bone.quaternion.slerpQuaternions(pose, up, k)
    },
  }
}
export function disposeSoldiers() { for (const m of uniforms.values()) m.dispose(); uniforms.clear(); if (kit) { for (const item of Object.values(kit)) item.dispose(); kit = null } }
