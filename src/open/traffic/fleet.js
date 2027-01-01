// Draws all traffic with a handful of instanced batches. A model's Group is taken apart once: its body becomes one
// mesh per material, its wheels one mesh per side, and paint and lamps get their colour per car.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clamp } from '../core/noise.js'
import { WET } from '../wet.js'

const MAX = 40, DRAWN = 720, SHADOW = 110 // Cars per model, and how far (m) cars and their shadows are drawn.
const car = new THREE.Matrix4(), shell = new THREE.Matrix4(), part = new THREE.Matrix4(), step = new THREE.Matrix4(), turn = new THREE.Matrix4()
const euler = new THREE.Euler(0, 0, 0, 'YXZ'), at = new THREE.Vector3(), color = new THREE.Color()

function collect(item, materials, meshes) {
  if (!item) return
  if (Array.isArray(item)) item.forEach(one => collect(one, materials, meshes))
  else if (item.isMaterial) materials.add(item)
  else if (item.isObject3D) item.traverse(one => { if (one.isMesh) meshes.add(one) })
}
/** Joins geometries that share a material. Attributes they do not all have are dropped. */
function join(list) {
  if (list.length === 1) return list[0]
  const names = Object.keys(list[0].attributes).filter(name => list.every(g => g.attributes[name]))
  const mixed = list.some(g => !g.index) && list.some(g => g.index)
  const ready = list.map(g => { const out = mixed && g.index ? g.toNonIndexed() : g; for (const name of Object.keys(out.attributes)) if (!names.includes(name)) out.deleteAttribute(name); out.morphAttributes = {}; return out })
  return mergeGeometries(ready, false)
}
/** Lamp material whose glow, instead of its colour, is set per car. */
function lampMaterial(source, glow) {
  const m = source.isMeshStandardMaterial ? source.clone() : new THREE.MeshStandardMaterial({ color: source.color || glow, roughness: .3 })
  m.emissive = new THREE.Color(glow); m.emissiveIntensity = 1
  m.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', '').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb;')
  }
  m.customProgramCacheKey = () => 'traffic-lamp'
  return m
}

function buildBatch(scene, model) {
  const root = model.make('#ffffff'), data = root.userData || {}, batch = { model, count: 0, meshes: [], groups: [], owned: [] }
  root.updateMatrixWorld(true)
  const inverse = root.matrixWorld.clone().invert(), lamps = { brake: [new Set(), new Set()], head: [new Set(), new Set()], reverse: [new Set(), new Set()] }, paints = new Set()
  collect(data.paint, paints, new Set())
  collect(data.brakeLights ?? data.rearLights, ...lamps.brake); collect(data.headLights, ...lamps.head); collect(data.reverseLights, ...lamps.reverse)
  const wheels = (data.wheels || []).map(wheel => {
    const spin = wheel.spin || wheel, steer = wheel.steer || spin, p = new THREE.Vector3().setFromMatrixPosition(part.multiplyMatrices(inverse, spin.matrixWorld))
    return { spin, steer, front: wheel.front ?? p.z < 0, radius: wheel.radius || data.dims?.wheelRadius || data.radius || .34, p, parts: [] }
  })
  const under = (mesh, node) => { for (let o = mesh; o; o = o.parent) if (o === node) return true; return false }
  const body = new Map()
  root.traverse(mesh => {
    if (!mesh.isMesh || !mesh.visible) return
    const local = new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld), wheel = wheels.find(w => under(mesh, w.spin) || under(mesh, w.steer))
    if (wheel) { local.premultiply(part.makeTranslation(-wheel.p.x, -wheel.p.y, -wheel.p.z)); wheel.parts.push({ mesh, local }); return }
    const role = Object.keys(lamps).find(name => lamps[name][0].has(mesh.material) || lamps[name][1].has(mesh)) || (paints.has(mesh.material) ? 'paint' : 'body')
    const key = role + mesh.material.uuid
    if (!body.has(key)) body.set(key, { role, material: mesh.material, list: [] })
    body.get(key).list.push(mesh.geometry.clone().applyMatrix4(local))
  })
  const matrices = size => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * size * 16), 16); a.setUsage(THREE.DynamicDrawUsage); return a }
  const add = (geometry, material, matrix, tint) => {
    const mesh = new THREE.InstancedMesh(geometry, material, 0)
    mesh.instanceMatrix = matrix; if (tint) mesh.instanceColor = tint
    mesh.count = 0; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.name = `traffic-${model.id}`
    batch.meshes.push(mesh); batch.owned.push(geometry); scene?.add(mesh)
    return mesh
  }
  const tint = () => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); a.setUsage(THREE.DynamicDrawUsage); return a }
  batch.body = matrices(1); batch.tints = { paint: tint(), brake: tint(), head: tint(), reverse: tint() }
  for (const { role, material, list } of body.values()) {
    let own = material
    if (role === 'paint') { own = material.clone(); own.color.set('#ffffff') } else if (role !== 'body') own = lampMaterial(material, { brake: 0xff1408, head: 0xfff0d8, reverse: 0xffffff }[role])
    if (own !== material) batch.owned.push(own)
    add(join(list), own, batch.body, batch.tints[role])
  }
  // Wheels made from the same parts share a batch: usually one for each side.
  const kinds = new Map()
  for (const wheel of wheels) {
    const key = wheel.parts.map(({ mesh, local }) => mesh.geometry.uuid + mesh.material.uuid + local.elements.map(v => Math.round(v * 200)).join()).sort().join('|')
    if (!wheel.parts.length) continue
    if (!kinds.has(key)) kinds.set(key, { wheels: [], parts: wheel.parts })
    kinds.get(key).wheels.push(wheel)
  }
  for (const kind of kinds.values()) {
    const group = { wheels: kind.wheels, matrix: matrices(kind.wheels.length), meshes: [] }, byMaterial = new Map()
    for (const { mesh, local } of kind.parts) { if (!byMaterial.has(mesh.material)) byMaterial.set(mesh.material, []); byMaterial.get(mesh.material).push(mesh.geometry.clone().applyMatrix4(local)) }
    for (const [material, list] of byMaterial) group.meshes.push(add(join(list), material, group.matrix))
    batch.groups.push(group)
  }
  return batch
}

/** Side view of a car, 1 long and 1 high, pulled 1 wide: the only thing that throws a shadow. */
function silhouette(boxy) {
  const line = boxy ? [[-.5, .12], [-.5, .5], [-.36, .97], [.5, .98], [.5, .12]] : [[-.5, .16], [-.49, .5], [-.22, .64], [-.06, .96], [.22, .97], [.4, .68], [.5, .62], [.5, .16]]
  const n = line.length, p = [], index = []
  for (const x of [-.5, .5]) for (const [z, y] of line) p.push(x * (y > .7 && !boxy ? .8 : 1), y, z)
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; index.push(i, j, i + n, j, j + n, i + n) }
  for (let i = 1; i < n - 1; i++) index.push(0, i + 1, i, n, n + i, n + i + 1)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(index)
  return g
}
/** Soft texture made in code. shade(u, v) in 0..1, u across, v from the car outwards. */
function softTexture(size, shade) {
  const data = new Uint8Array(size * size * 4)
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const v = clamp(shade((i + .5) / size, (j + .5) / size), 0, 1) * 255, k = (j * size + i) * 4; data[k] = data[k + 1] = data[k + 2] = v; data[k + 3] = v }
  const t = new THREE.DataTexture(data, size, size)
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true
  return t
}

const FLARE_VERTEX = `
attribute vec3 spot; attribute vec3 facing; attribute vec4 light;
varying vec3 vLight; varying vec2 vAt;
void main() {
  vec3 toEye = cameraPosition - spot; float far = length(toEye);
  float seen = smoothstep(.02, .75, dot(facing, toEye / far));
  vLight = light.rgb * seen * exp(-far * .0011); vAt = position.xy;
  vec4 view = viewMatrix * vec4(spot, 1.);
  view.xyz *= 1. - min(.35, far * .5) / far;
  view.xy += position.xy * light.a * (1. + far * .006) * (.55 + .45 * seen);
  gl_Position = seen * max(light.r, light.b) > .004 ? projectionMatrix * view : vec4(0., 0., -9., 1.);
}`
const FLARE_FRAGMENT = `
varying vec3 vLight; varying vec2 vAt;
void main() {
  float r = length(vAt); if (r > 1.) discard;
  float glow = pow(1. - r, 2.6) * .55 + smoothstep(.2, .0, r) * 1.4;
  gl_FragColor = vec4(vLight * glow, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

export function createFleet({ scene, models }) {
  const batches = models.map(() => null), owned = [], shared = []
  const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const sheet = (geometry, material, max, order) => {
    const mesh = new THREE.InstancedMesh(geometry, material, max)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.setColorAt(0, color.set(0)); mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = order
    owned.push(geometry, material); shared.push(mesh); scene?.add(mesh)
    return mesh
  }
  const flat = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }
  // Dark under the car, light in front of it.
  const dark = softTexture(32, (u, v) => (1 - Math.max(0, Math.abs(u - .5) * 2 - .45) / .55) * (1 - Math.max(0, Math.abs(v - .5) * 2 - .62) / .38) * .82)
  const beam = softTexture(64, (u, v) => { const x = (u - .5) * 2, wide = .22 + .7 * v, side = Math.max(0, 1 - (x / wide) ** 2); return side * side * Math.min(1, v * 9) * (1 - v) ** 1.5 * 1.25 })
  owned.push(dark, beam)
  const contact = sheet(plane, new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: dark, ...flat }), 96, 1)
  const pools = sheet(plane.clone(), new THREE.MeshBasicMaterial({ map: beam, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...flat }), 96, 2)
  const shade = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
  const casters = [sheet(silhouette(false), shade, 96, 0), sheet(silhouette(true), shade, 96, 0)]
  for (const mesh of casters) mesh.castShadow = true

  const FLARES = MAX * 6, spot = new THREE.InstancedBufferAttribute(new Float32Array(FLARES * 3), 3), facing = new THREE.InstancedBufferAttribute(new Float32Array(FLARES * 3), 3), light = new THREE.InstancedBufferAttribute(new Float32Array(FLARES * 4), 4)
  const quad = new THREE.InstancedBufferGeometry()
  quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3])
  for (const [name, a] of [['spot', spot], ['facing', facing], ['light', light]]) { a.setUsage(THREE.DynamicDrawUsage); quad.setAttribute(name, a) }
  const flares = new THREE.Mesh(quad, new THREE.ShaderMaterial({ vertexShader: FLARE_VERTEX, fragmentShader: FLARE_FRAGMENT, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }))
  flares.frustumCulled = false; flares.renderOrder = 5; quad.instanceCount = 0
  owned.push(quad, flares.material); shared.push(flares); scene?.add(flares)
  let flareCount = 0, time = 0
  /** A lamp at x (right), y, z (back) of the car whose matrix is in shell, shining forwards (face -1) or backwards (1). */
  function flare(x, y, z, face, r, g, b, size) {
    if (flareCount >= FLARES || r + g + b < .02) return
    at.set(x, y, z).applyMatrix4(shell); spot.setXYZ(flareCount, at.x, at.y, at.z)
    facing.setXYZ(flareCount, shell.elements[8] * face, shell.elements[9] * face, shell.elements[10] * face)
    light.setXYZW(flareCount++, r, g, b, size)
  }

  function update(dt, cars, view, night = 0) {
    time += dt; flareCount = 0
    for (const batch of batches) if (batch) batch.count = 0
    const low = [0, 0], blink = time % .8 < .42, dusk = clamp(night * 2.2, 0, 1)
    let floor = 0, lit = 0
    for (const c of cars) {
      const d = Math.hypot(c.x - view.x, c.z - view.z)
      c.spin = (c.spin + (c.mode === 'crash' ? 0 : c.speed) * dt / (c.dims.wheelRadius || .34)) % 6.2832
      // The body leans in bends and dives under braking; the wheels stay on the ground.
      const rolling = c.mode === 'lane' || c.mode === 'turn', soft = Math.min(1, dt * 5)
      c.lean += ((rolling ? clamp(c.v * c.yawRate * .0045, -.035, .035) : 0) - c.lean) * soft
      c.dive += ((rolling ? clamp(c.pull * .0042, -.03, .012) : 0) - c.dive) * soft
      if (d > DRAWN) continue
      const batch = batches[c.model] ||= buildBatch(scene, models[c.model]), i = batch.count
      if (i >= MAX) continue
      batch.count++
      car.makeRotationFromEuler(euler.set(c.pitch, -c.heading, -c.roll)).setPosition(c.x, c.y, c.z)
      shell.multiplyMatrices(car, turn.makeRotationFromEuler(euler.set(c.dive, 0, c.lean)))
      shell.toArray(batch.body.array, i * 16)
      for (const { wheels, matrix } of batch.groups) for (let k = 0; k < wheels.length; k++) {
        const wheel = wheels[k]
        step.makeRotationFromEuler(euler.set(-c.spin, wheel.front ? -c.steer : 0, 0)).setPosition(wheel.p)
        part.multiplyMatrices(car, step).toArray(matrix.array, (i * wheels.length + k) * 16)
      }
      const flash = blink && (c.hazard || c.blink), left = flash && (c.hazard || c.blink < 0), right = flash && (c.hazard || c.blink > 0), stop = c.braking
      const { tints } = batch, tail = stop ? 2.6 : .12 + dusk * .75, head = .55 + dusk * 3.2
      color.set(c.color); tints.paint.setXYZ(i, color.r, color.g, color.b)
      tints.brake.setXYZ(i, tail, tail, tail); tints.head.setXYZ(i, head, head, head); const back = c.reversing ? 2 : .05; tints.reverse.setXYZ(i, back, back, back)

      const { hl, hw } = c, lamp = c.heavy ? .85 : .68, wide = hw * .74
      if (d < 420) for (const side of [-1, 1]) {
        flare(wide * side, lamp, -hl + .06, -1, dusk * 1.5, dusk * 1.35, dusk * 1.05, .55)
        const red = (stop ? .75 : 0) + dusk * .3
        flare(wide * side, lamp + .12, hl - .04, 1, red, red * .06, red * .03, stop ? .42 : .3)
        if (side < 0 ? left : right) { flare(hw * .88 * side, lamp + .04, -hl + .12, -1, 1.1, .42, .02, .34); flare(hw * .88 * side, lamp + .12, hl - .05, 1, 1.1, .42, .02, .34) }
      }
      if (d < 260) { part.copy(car).multiply(step.makeScale(hw * 2 + .9, 1, hl * 2 + .8).setPosition(0, .035, 0)); contact.setMatrixAt(floor++, part) }
      if (dusk > .03 && d < 330) { part.copy(car).multiply(step.makeScale(hw * 2 + 7.5, 1, -17).setPosition(0, .07, -hl - 8.3)); pools.setMatrixAt(lit, part); const g = dusk * .3 * (1 - .6 * WET.uWet.value); pools.setColorAt(lit++, color.setRGB(g, g * .92, g * .76)) }
      if (d < SHADOW) { const boxy = c.dims.height > 1.95 ? 1 : 0; part.copy(shell).multiply(step.makeScale(hw * 1.9, c.dims.height * .97, hl * 1.95)); casters[boxy].setMatrixAt(low[boxy]++, part) }
    }
    for (const batch of batches) if (batch) {
      for (const mesh of batch.meshes) mesh.count = batch.count
      for (const group of batch.groups) { for (const mesh of group.meshes) mesh.count = batch.count * group.wheels.length; group.matrix.needsUpdate = true }
      batch.body.needsUpdate = true
      for (const name in batch.tints) batch.tints[name].needsUpdate = true
      for (const mesh of batch.meshes) mesh.visible = batch.count > 0
    }
    contact.count = floor; contact.visible = floor > 0; contact.instanceMatrix.needsUpdate = true
    pools.count = lit; pools.visible = lit > 0; pools.instanceMatrix.needsUpdate = true; pools.instanceColor.needsUpdate = true
    casters.forEach((mesh, i) => { mesh.count = low[i]; mesh.visible = low[i] > 0; mesh.instanceMatrix.needsUpdate = true })
    quad.instanceCount = flareCount; flares.visible = flareCount > 0; spot.needsUpdate = facing.needsUpdate = light.needsUpdate = true
  }
  return {
    /** Picks a model: saloons and hatchbacks often, vans now and then, lorries rarely. */
    pick(r) {
      const weights = models.map(m => m.dims.length > 6 ? .35 : m.dims.length > 5.2 ? .6 : 1), total = weights.reduce((a, b) => a + b, 0)
      let left = r * total
      return Math.max(0, weights.findIndex(w => (left -= w) < 0))
    },
    add(c) { c.lean = 0; c.dive = 0 },
    update,
    destroy() {
      for (const batch of batches) if (batch) { for (const mesh of batch.meshes) { scene?.remove(mesh); mesh.dispose() } for (const item of batch.owned) item.dispose() }
      for (const mesh of shared) { scene?.remove(mesh); mesh.dispose?.() }
      for (const item of owned) item.dispose()
    },
  }
}
