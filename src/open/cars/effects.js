// Skid marks, tyre smoke, dust, sparks and exhaust flames: three pooled meshes, three draw calls, nothing allocated per frame.
import * as THREE from 'three'
import { fbm, clamp, smoothstep } from '../core/noise.js'
import { skidVertex, skidFragment, puffVertex, puffFragment, glowVertex, glowFragment } from './effects-shaders.js'

const MARKS = 1800, PUFFS = 420, GLOWS = 420
const MARK_LIFE = 38 // Seconds until a skid mark is gone.
const DUST = { grass: 0xb0a47f, sand: 0xe0cda2, gravel: 0xc2b598, snow: 0xf1f5fa, water: 0xdcebf2, paving: 0xb9b2a4 }
const { random } = Math

function puffTexture() {
  const size = 64, data = new Uint8Array(size * size)
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = i / (size - 1) * 2 - 1, y = j / (size - 1) * 2 - 1, lumps = fbm(x * 2.1 + 4.3, y * 2.1 - 1.7, 4), r = Math.hypot(x, y) + lumps * .34
    data[j * size + i] = 255 * clamp(smoothstep(.98, .1, r) * (.86 + lumps * .5), 0, 1) * smoothstep(1, .86, Math.hypot(x, y))
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RedFormat)
  texture.magFilter = THREE.LinearFilter; texture.minFilter = THREE.LinearMipmapLinearFilter; texture.generateMipmaps = true; texture.needsUpdate = true
  return texture
}

/** A ring of slots in a few attributes. Only the slots written since the last upload are sent to the GPU. */
function createRing(geometry, count, perSlot, layout, Attribute) {
  let next = 0, low = Infinity, high = -1
  const attributes = Object.entries(layout).map(([name, size]) => {
    const attribute = new Attribute(new Float32Array(count * perSlot * size), size).setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute(name, attribute)
    return { attribute, size: size * perSlot, range: { start: 0, count: 0 } }
  })
  attributes[0].attribute.onUpload(() => { low = Infinity; high = -1 })
  return {
    arrays: attributes.map(item => item.attribute.array),
    take() { const slot = next; next = (next + 1) % count; low = Math.min(low, slot); high = Math.max(high, slot); return slot },
    send() {
      if (high < 0) return
      for (const { attribute, size, range } of attributes) {
        range.start = low * size; range.count = (high - low + 1) * size
        attribute.updateRanges.length = 1; attribute.updateRanges[0] = range; attribute.needsUpdate = true
      }
    },
    clear() { for (const { attribute } of attributes) attribute.array.fill(0); low = 0; high = count - 1; next = 0; this.send() },
  }
}

export function createEffects({ scene, map }) {
  let time = 100 // Starts late enough that the zeros in empty slots count as long dead.
  const clock = { value: time }, light = { value: 1 }, puff = puffTexture(), tint = new THREE.Color(), group = new THREE.Group()
  group.name = 'effects'; scene.add(group)
  const shader = (vertexShader, fragmentShader, uniforms, extra) => {
    const material = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...uniforms }, transparent: true, depthWrite: false, fog: true, ...extra })
    material.uniforms.uTime = clock
    return material
  }
  const show = (geometry, material, order) => {
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5)
    const mesh = new THREE.Mesh(geometry, material)
    mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = order; group.add(mesh)
    return mesh
  }

  // Skid marks: a ring of quads, four corners each.
  const markGeometry = new THREE.BufferGeometry(), marks = createRing(markGeometry, MARKS, 4, { position: 3, aMark: 2 }, THREE.BufferAttribute)
  const sides = new Float32Array(MARKS * 4), index = new Uint16Array(MARKS * 6)
  for (let i = 0; i < MARKS; i++) { sides.set([-1, 1, -1, 1], i * 4); index.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6) }
  markGeometry.setAttribute('aSide', new THREE.BufferAttribute(sides, 1)); markGeometry.setIndex(new THREE.BufferAttribute(index, 1))
  show(markGeometry, shader(skidVertex, skidFragment, { uLife: { value: MARK_LIFE } }, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), 2)
  const [markPlace, markData] = marks.arrays, trails = new Map()

  const quad = () => {
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); geometry.setIndex([0, 1, 2, 0, 2, 3])
    return geometry
  }
  const layout = { aBorn: 4, aMove: 4, aLook: 4, aTint: 3 }
  const puffGeometry = quad(), puffs = createRing(puffGeometry, PUFFS, 1, layout, THREE.InstancedBufferAttribute); puffGeometry.instanceCount = PUFFS
  show(puffGeometry, shader(puffVertex, puffFragment, { uPuff: { value: puff } }), 6).material.uniforms.uLight = light
  const glowGeometry = quad(), glows = createRing(glowGeometry, GLOWS, 1, layout, THREE.InstancedBufferAttribute); glowGeometry.instanceCount = GLOWS
  show(glowGeometry, shader(glowVertex, glowFragment, {}, { blending: THREE.AdditiveBlending }), 7)

  function put(ring, x, y, z, vx, vy, vz, life, a, b, c, d, r, g, bl) {
    const i = ring.take(), [born, move, look, color] = ring.arrays, k = i * 4
    born[k] = x; born[k + 1] = y; born[k + 2] = z; born[k + 3] = time
    move[k] = vx; move[k + 1] = vy; move[k + 2] = vz; move[k + 3] = life
    look[k] = a; look[k + 1] = b; look[k + 2] = c; look[k + 3] = d
    color[i * 3] = r; color[i * 3 + 1] = g; color[i * 3 + 2] = bl
  }
  /** amount is the number of puffs wanted; the part after the comma becomes a chance, so it works at any frame rate. */
  const roll = amount => Math.min(8, Math.floor(amount) + (random() < amount % 1 ? 1 : 0))

  /** Extends the mark called id to x, z. Call it every frame while the tyre slides; a pause starts a new mark. */
  function skid(id, x, z, width = .24, strength = 1) {
    let trail = trails.get(id)
    if (!trail) trails.set(id, trail = { x: 0, z: 0, time: -1, strength: 0, joined: false, corners: new Float32Array(6) })
    const dx = x - trail.x, dz = z - trail.z, length = Math.hypot(dx, dz), fresh = time - trail.time > .12 || length > 6
    if (fresh) { trail.x = x; trail.z = z; trail.time = time; trail.strength = 0; trail.joined = false; return }
    trail.time = time
    if (length < .22) return
    const px = -dz / length * width / 2, pz = dx / length * width / 2, c = trail.corners, i = marks.take(), p = i * 12, m = i * 8, now = clamp(strength, 0, 1) * .82
    if (!trail.joined) { c[0] = trail.x - px; c[2] = trail.z - pz; c[3] = trail.x + px; c[5] = trail.z + pz; c[1] = map.heightAt(c[0], c[2]) + .025; c[4] = map.heightAt(c[3], c[5]) + .025; trail.joined = true }
    markPlace.set(c, p)
    c[0] = x - px; c[2] = z - pz; c[3] = x + px; c[5] = z + pz; c[1] = map.heightAt(c[0], c[2]) + .025; c[4] = map.heightAt(c[3], c[5]) + .025
    markPlace.set(c, p + 6)
    markData[m] = markData[m + 2] = trail.strength; markData[m + 4] = markData[m + 6] = now
    markData[m + 1] = markData[m + 3] = markData[m + 5] = markData[m + 7] = time
    trail.x = x; trail.z = z; trail.strength = now
  }
  /** Tyre or engine smoke. vx, vz: speed it is carried along with. */
  function smoke(x, y, z, amount = 1, color = 0xdadada, vx = 0, vz = 0) {
    tint.set(color)
    for (let n = roll(amount * .75); n > 0; n--) {
      const s = random()
      put(puffs, x + (random() - .5) * .35, y, z + (random() - .5) * .35, vx + (random() - .5) * 2.2, .5 + random() * .9, vz + (random() - .5) * 2.2, 1.2 + random() * 1.5, .8 + s * .4, 3 + s * 2.4, .34 + random() * .22, random(), tint.r, tint.g, tint.b)
    }
  }
  /** Loose ground thrown up. surface: a surface name or a colour. */
  function dust(x, y, z, amount = 1, surface = 'grass', vx = 0, vz = 0) {
    tint.set(DUST[surface] ?? (typeof surface === 'string' && !surface.startsWith('#') ? DUST.grass : surface))
    for (let n = roll(amount * .6); n > 0; n--) {
      const s = random()
      put(puffs, x + (random() - .5) * .5, y, z + (random() - .5) * .5, vx + (random() - .5) * 2.6, .7 + random() * 1.5, vz + (random() - .5) * 2.6, .9 + random() * 1.4, .4 + s * .3, 2.2 + s * 2.6, .2 + random() * .2, random(), tint.r, tint.g, tint.b)
    }
  }
  /** Sparks off a surface with normal nx, nz. strength 0..1. vx, vz: speed of the thing that scrapes, they fly along with it. */
  function sparks(x, y, z, nx = 0, nz = 0, strength = .5, vx = 0, vz = 0) {
    const ground = map.heightAt(x, z) + .02
    for (let n = Math.round(6 + 40 * clamp(strength, 0, 1)); n > 0; n--) {
      const push = (1.5 + random() * 7) * (.5 + strength), hot = random()
      put(glows, x, y + (random() - .5) * .3, z, nx * push + (random() - .5) * 7 + vx * (.2 + random() * .6), .3 + random() * random() * 6.5, nz * push + (random() - .5) * 7 + vz * (.2 + random() * .6),
        .15 + random() * random() * .7, .004 + random() * .007, .003 + random() * .007, 9.8, ground, 5.5, 1.5 + hot * 2, .25 + hot * hot * 1.3)
    }
  }
  /** One frame of exhaust flame at a point, pointing along dx, dz (backwards). vx, vy, vz: speed of the car. */
  function flame(x, y, z, dx, dz, strength = 1, vx = 0, vy = 0, vz = 0) {
    const heading = Math.atan2(dx, -dz), long = (.42 + random() * .3) * strength, thick = (1 + random() * .45) * strength
    const jet = (from, length, width, r, g, b) => put(glows, x + dx * (from + length * .72), y, z + dz * (from + length * .72), vx, vy, vz, .034, width * thick, length, -1, heading, r, g, b)
    jet(-.03, long, .085, 1.5, .5, .1); jet(-.02, long * .6, .055, 2, 1.1, .35); jet(-.01, .1 * strength, .05, .7, 1.1, 2.6)
  }
  /** Everything a car leaves behind in one frame: marks, smoke, dust and boost flames. id: any number unique to the car. */
  function follow(car, dt, id = 0) {
    const fx = Math.sin(car.heading), fz = -Math.cos(car.heading), frames = dt * 60
    if (car.boosting && !car.upsideDown) for (let side = -1; side < 2; side += 2) {
      const a = side * car.hw * .42, back = car.hl * .98
      flame(car.x - fx * back - fz * a, car.y + .34 - Math.sin(car.pitch) * back, car.z - fz * back + fx * a, -fx, -fz, 1, car.vx, car.vy, car.vz)
    }
    for (let i = 0; i < 4; i++) {
      const wheel = car.wheels[i]
      if (!wheel.grounded) continue
      const { surface } = wheel, loose = surface === 'grass' || surface === 'sand' || surface === 'gravel' || surface === 'snow' || surface === 'water', pace = Math.hypot(car.vx, car.vz)
      if (wheel.sliding > .12 && surface !== 'water') skid(id * 4 + i, wheel.wx, wheel.wz, car.tuning.mass > 1900 ? .27 : .23, wheel.sliding * (loose ? .45 : 1))
      if (loose) { if (pace > 4) dust(wheel.wx - fx * .3, wheel.wy + .05, wheel.wz - fz * .3, frames * (.34 + wheel.sliding * .7) * clamp(pace / 18, .2, 1), surface, car.vx * .22, car.vz * .22) }
      else if (wheel.sliding > .42) smoke(wheel.wx - fx * .25, wheel.wy + .05, wheel.wz - fz * .25, frames * (wheel.sliding - .3) * 1.5, 0xe6e7ea, car.vx * .42, car.vz * .42)
    }
  }
  function update(dt) {
    time += dt; clock.value = time
    marks.send(); puffs.send(); glows.send()
  }
  function clear() { marks.clear(); puffs.clear(); glows.clear(); trails.clear() }
  function destroy() {
    scene.remove(group); puff.dispose(); trails.clear()
    for (const mesh of group.children) { mesh.geometry.dispose(); mesh.material.dispose() }
  }
  /** night 0..1 dims smoke and dust to match the scene. */
  const setNight = night => { light.value = 1 - .82 * clamp(night, 0, 1) }

  return { skid, smoke, dust, sparks, flame, follow, setNight, update, clear, destroy }
}
