// What one sees of a mission: the people who wait, their boat or broken car, the smoke signal, and a light over the place to go to.
import * as THREE from 'three'

const SMOKE = [1, .42, .12], NEAR = 420
/** Deck boat with a small cabin, bow towards -z. */
function makeBoat() {
  const group = new THREE.Group(), white = new THREE.MeshStandardMaterial({ color: 0xf1efe8, roughness: .35 }), blue = new THREE.MeshStandardMaterial({ color: 0x1f4b73, roughness: .4 }), wood = new THREE.MeshStandardMaterial({ color: 0x9a6a3f, roughness: .7 }), glass = new THREE.MeshStandardMaterial({ color: 0x16242c, roughness: .1, metalness: .3 })
  const outline = new THREE.Shape([[-1.15, 3], [-1.25, 0], [-1, -2.2], [0, -3.7], [1, -2.2], [1.25, 0], [1.15, 3]].map(([x, z]) => new THREE.Vector2(x, -z)))
  const slab = (shape, depth, y, material, scale = 1) => { const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }), material); mesh.rotation.x = -Math.PI / 2; mesh.position.y = y; mesh.scale.set(scale, scale, 1); mesh.castShadow = true; group.add(mesh) }
  slab(outline, .7, -.35, blue, .94); slab(outline, .22, .35, white); slab(outline, .03, .57, wood, .9)
  const box = (sx, sy, sz, x, y, z, material) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material); mesh.position.set(x, y, z); mesh.castShadow = true; group.add(mesh) }
  box(1.5, .95, 1.5, 0, 1.05, -1, white); box(1.52, .42, 1.2, 0, 1.2, -1, glass); box(1.3, .4, .06, 0, 1.22, -1.76, glass); box(1.7, .07, 1.8, 0, 1.56, -1, white); box(1.7, .34, .5, 0, .76, 2.4, white); box(.4, .75, .35, 0, .75, 3.1, blue)
  return group
}

/** makeCar(): a family car. sparks: the particle layers of the government module. */
export function createRescueScene({ scene, map, people, sparks, makeCar }) {
  const crew = [], state = { id: null }, own = new THREE.Group(); scene.add(own); own.visible = false
  let boat = null, car = null, time = 0, puff = 0
  const column = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.2, 90, 20, 1, true), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uStrength: { value: 1 } },
    vertexShader: 'varying float vUp; void main() { vUp = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform float uStrength; varying float vUp; void main() { gl_FragColor = vec4(vec3(.78, 1., .28) * pow(1. - vUp, 2.2) * .34 * uStrength, 1.); }',
  })); column.geometry.translate(0, 45, 0); column.visible = false; column.frustumCulled = false; scene.add(column)
  function hide() { state.id = null; own.visible = false; column.visible = false; for (const p of crew) p.object.visible = false }
  function person(i) { while (crew.length <= i) { const avatar = people.createCivilian(3 + crew.length * 2); avatar.object.visible = false; scene.add(avatar.object); crew.push(avatar) } return crew[i] }
  /** view: hud() of the missions; active: { id, leg, aboard, spot }; player: where the player is. */
  function update(dt, view, active, player) {
    if (!view || !active) { if (state.id || column.visible) hide(); return }
    time += dt; state.id = active.id
    const { target, smoke } = view, wet = active.id === 'boat' && !active.aboard, ground = wet ? map.lake.y : map.heightAt(target.x, target.z), far = Math.hypot(player.x - target.x, player.z - target.z)
    // The light shows the way until one is there; the crew of a hidden spot is only given away by its smoke.
    column.visible = far > 14 && far < 2600 && !view.hidden; column.position.set(target.x, ground, target.z); const thick = 1 + far * .004; column.scale.set(thick, 1 + far * .0012, thick); column.material.uniforms.uStrength.value = .8 + .2 * Math.sin(time * 2.4)
    const waiting = !active.aboard && active.id !== 'medicine' && far < NEAR; own.visible = waiting
    const count = active.id === 'family' || active.id === 'boat' ? 3 : active.id === 'climbers' ? 2 : 1
    for (let i = 0; i < Math.max(crew.length, waiting ? count : 0); i++) {
      const on = waiting && i < count, avatar = on ? person(i) : crew[i]; if (!avatar) break
      avatar.object.visible = on; if (!on) continue
      const [dx, dz] = wet ? [[-.5, 1.2], [.55, 1.6], [0, .4]][i] : [[1.6, .6], [2.3, -.5], [1.9, -1.6]][i], x = target.x + dx, z = target.z + dz, y = wet ? ground + .6 + Math.sin(time * 1.1) * .06 : map.heightAt(x, z)
      avatar.object.position.set(x, y, z); avatar.object.rotation.y = -Math.atan2(player.x - x, -(player.z - z)); if (avatar.talks !== true) { avatar.play('talk'); avatar.talks = true } avatar.update(dt)
    }
    if (active.id === 'boat' && !boat) { boat = makeBoat(); own.add(boat) } if (boat) { boat.visible = active.id === 'boat'; boat.position.set(target.x, map.lake.y + Math.sin(time * 1.1) * .06, target.z); boat.rotation.set(Math.sin(time * .9) * .02, .6, Math.sin(time * .7) * .04) }
    if (active.id === 'family' && !car) { car = makeCar(); own.add(car) } if (car) { car.visible = active.id === 'family'; car.position.set(target.x, map.heightAt(target.x, target.z), target.z); car.rotation.y = -(active.spot?.heading || 0) }
    if (smoke && far < 1600) for (puff += dt * 7; puff > 1; puff--) sparks.smoke.add(smoke.x, smoke.y + .3, smoke.z, .8 + Math.random() * .5, 2.6 + Math.random(), .3, { life: 9, size: .8, grow: 9, color: SMOKE })
  }
  return { update, hide, destroy() { for (const avatar of crew) avatar.dispose?.(); scene.remove(own, column); column.geometry.dispose(); column.material.dispose(); boat?.traverse(node => { node.geometry?.dispose(); node.material?.dispose() }) } }
}
