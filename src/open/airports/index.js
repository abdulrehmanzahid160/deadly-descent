// Both airfields: what stands on them (the slabs, runways and paint belong to buildings/airfields.js).
import * as THREE from 'three'
import { clamp } from '../core/noise.js'
import { createMaterials } from '../buildings/materials.js'
import { createCloth } from '../buildings/moving.js'
import { planAirports } from './plan.js'
import { paintPictures } from './pictures.js'
import { buildHomeAirfield } from './home-airfield.js'
import { createFactoryMotion } from './factory-motion.js'
import { createFactoryWorkers } from './factory-workers.js'

const REACH = { low: .55, medium: 1, high: 1.7 } // Scales the distance at which full detail starts.
const RADAR_TURN = 1.3 // rad/s

function geometryOf(g) {
  const geometry = new THREE.BufferGeometry(), cut = (array, n) => array.slice(0, g.v * n), index = new Uint32Array(g.cast.length + g.rest.length)
  geometry.setAttribute('position', new THREE.BufferAttribute(cut(g.pos, 3), 3)); geometry.setAttribute('normal', new THREE.BufferAttribute(cut(g.nor, 4), 4, true))
  geometry.setAttribute('tuv', new THREE.BufferAttribute(cut(g.uv, 2), 2)); geometry.setAttribute('tint', new THREE.BufferAttribute(cut(g.tint, 4), 4, true)); geometry.setAttribute('aux', new THREE.BufferAttribute(cut(g.aux, 4), 4))
  index.set(g.cast); index.set(g.rest, g.cast.length)
  geometry.setIndex(new THREE.BufferAttribute(g.v < 65536 ? new Uint16Array(index) : index, 1)); geometry.computeBoundingSphere()
  return geometry
}

/** The atlas material of the buildings, reading the airport pictures instead. It shares the compiled program. */
function pictureMaterial(materials, quality) {
  const { size, glowSize, count, colour, glow } = paintPictures()
  const texture = (data, n, srgb, anisotropy) => {
    const t = new THREE.DataArrayTexture(data, n, n, count)
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = anisotropy; t.needsUpdate = true
    return t
  }
  const a = texture(colour, size, true, quality === 'low' ? 2 : 4), b = texture(glow, glowSize, true, 2), base = materials.atlas, material = new THREE.MeshStandardMaterial()
  material.onBeforeCompile = shader => { base.onBeforeCompile(shader); shader.uniforms.uColour = { value: a }; shader.uniforms.uSurface = { value: b } }
  material.customProgramCacheKey = () => base.customProgramCacheKey()
  return { material, dispose() { material.dispose(); a.dispose(); b.dispose() } }
}

/** See CONTRACTS.md. Extra options: materials (those of createBuildings, to save a second set of textures), only ('international'
 *  or 'home'). Also returns parking (free marked bays { x, z, heading }), surfaceAt(x, z) (raised floors) and stats. */
export function createAirports({ scene, map, colliders, quality = 'medium', materials: shared, only }) {
  const plan = planAirports({ map, colliders, home: buildHomeAirfield, only }), materials = shared || createMaterials(quality), pics = pictureMaterial(materials, quality)
  const root = new THREE.Group(), zones = [], geometries = [], glows = []
  let reach = REACH[quality] || 1, nightLevel = -1, elapsed = 0
  root.name = 'airports'; scene.add(root)
  const add = g => { const geometry = geometryOf(g); geometries.push(geometry); return geometry }

  // Only the big shapes throw shadows: the index lists them first, and the shadow pass draws just that part.
  const before = function () { this.geometry.setDrawRange(0, this.userData.cast) }, after = function () { this.geometry.setDrawRange(0, Infinity) }
  for (const zone of plan.zones.values()) {
    const near = new THREE.Group(), night = new THREE.Group(), glass = new THREE.Group(), entry = { near, night, glass, far: null, x: zone.x, y: zone.y, z: zone.z, r: 0, nearAt: zone.near, farAt: zone.far }
    near.position.set(zone.x, zone.y, zone.z)
    for (const [set, g] of Object.entries(zone.sets)) {
      if (!g || !g.v) continue
      const mesh = new THREE.Mesh(add(g), set === 'far' ? materials.solid : set === 'pics' ? pics.material : materials[set]), sphere = mesh.geometry.boundingSphere
      mesh.matrixAutoUpdate = false
      entry.r = Math.max(entry.r, sphere.center.length() + sphere.radius)
      if (set === 'far') { mesh.position.copy(near.position); mesh.updateMatrix(); root.add(mesh); entry.far = mesh; continue }
      mesh.receiveShadow = ['solid', 'marks', 'atlas', 'pics'].includes(set)
      if ((set === 'solid' || set === 'pics') && zone.shadow && g.cast.length) { mesh.castShadow = true; mesh.userData.cast = g.cast.length; mesh.onBeforeShadow = before; mesh.onAfterShadow = after }
      if (set === 'pool') { mesh.renderOrder = 2; night.add(mesh) } else if (set === 'glass' || set === 'wire') { mesh.renderOrder = 3; glass.add(mesh) } else near.add(mesh)
    }
    near.add(night, glass); root.add(near); zones.push(entry)
  }

  // Lamps of one airfield share a draw call and show from further away than what they stand on.
  const regions = Map.groupBy([...plan.zones.values()].filter(z => z.glows.length), z => z.region)
  for (const list of regions.values()) {
    const all = list.flatMap(z => z.glows), geometry = new THREE.BufferGeometry(), set = (name, fill) => geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(all.flatMap(fill)), 3))
    set('position', g => [g.x, g.y, g.z]); set('tint', g => [g.r ** 2.2, g.g ** 2.2, g.b ** 2.2]); set('look', g => [g.size, g.blink, g.always ? .55 : 0])
    geometry.computeBoundingSphere(); geometries.push(geometry)
    const points = new THREE.Points(geometry, materials.glow); points.renderOrder = 4; root.add(points); glows.push({ points, always: all.some(g => g.always) })
  }
  // Windsocks: one draw call per airfield, so the far one is culled.
  const cloths = [...Map.groupBy(plan.flags, f => f.x < -1200 ? 'base' : f.x < 0 ? 'home' : 'international').values()].map(flags => {
    const cloth = createCloth(flags, materials); cloth.object.geometry.computeBoundingSphere(); cloth.object.geometry.boundingSphere.radius += 2; root.add(cloth.object)
    return { ...cloth, x: flags[0].x, z: flags[0].z }
  })
  let dish = null
  if (plan.dish) { dish = new THREE.Mesh(add(plan.dish), materials.solid); dish.position.set(plan.radar.x, plan.radar.y, plan.radar.z); root.add(dish) }
  let factoryMotion = null, factoryWorkers = null
  if (plan.factoryCrane) {
    const crane = new THREE.Mesh(add(plan.factoryCrane.geometry), materials.solid)
    crane.receiveShadow = crane.castShadow = true
    root.add(crane); factoryMotion = createFactoryMotion(crane, plan.factoryCrane)
  }

  const view = new THREE.Vector3(), size = new THREE.Vector2(1280, 720)
  if (!shared && glows.length) glows[0].points.onBeforeRender = renderer => renderer.getDrawingBufferSize(size)
  function update(dt, focus, camera) {
    elapsed = (elapsed + dt) % 3600
    camera.getWorldPosition(view)
    // With shared materials the buildings already drive the clock and the size of the glows.
    if (!shared) { materials.time.value = elapsed; if (camera.isPerspectiveCamera) materials.glow.uniforms.uScale.value = size.y / (2 * Math.tan(camera.fov * Math.PI / 360)) }
    for (const zone of zones) {
      const d = Math.hypot(view.x - zone.x, view.y - zone.y, view.z - zone.z) - zone.r, near = d < zone.nearAt * reach
      zone.near.visible = near
      if (near) { zone.night.visible = nightLevel > .02; zone.glass.visible = d < Math.max(60, zone.nearAt * reach * .75) }
      if (zone.far) zone.far.visible = !near && d < zone.farAt
    }
    for (const c of cloths) c.object.visible = Math.hypot(view.x - c.x, view.z - c.z) < 600 * reach
    if (dish) { dish.visible = Math.hypot(view.x - dish.position.x, view.z - dish.position.z) < 900 * reach; dish.rotation.y = -elapsed * RADAR_TURN }
    factoryMotion?.update(dt, view); factoryWorkers?.update(dt, view)
  }
  function setNight(value) {
    value = clamp(value, 0, 1)
    if (Math.abs(value - nightLevel) < .001) return
    nightLevel = materials.night.value = value
    for (const { points, always } of glows) points.visible = always || value > .01
  }
  setNight(0)
  const stats = { zones: zones.length, triangles: geometries.reduce((n, g) => n + (g.index ? g.index.count / 3 : 0), 0) }
  plan.zones.clear() // The buffers now live in the geometries.
  return {
    update, setNight, parking: plan.parking, surfaceAt: plan.ground.surfaceAt, stats,
    staffBase(people) { if (plan.factoryCrane && !factoryWorkers) factoryWorkers = createFactoryWorkers({ scene, map, people }) },
    setQuality(q) { reach = REACH[q] || 1 },
    destroy() {
      root.removeFromParent(); factoryWorkers?.destroy(); geometries.forEach(g => g.dispose()); cloths.forEach(c => c.dispose()); pics.dispose(); if (!shared) materials.dispose()
      for (const shape of plan.owned) colliders.remove(shape)
    },
  }
}
