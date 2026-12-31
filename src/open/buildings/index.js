import * as THREE from 'three'
import { clamp } from '../core/noise.js'
import { createMaterials, createPolishedFloor } from './materials.js'
import { planBuildings } from './layout.js'
import { createSpray, createCloth } from './moving.js'
export { extendGround } from './ground.js'

const REACH = { low: .55, medium: 1, high: 1.7 } // Scales the distance at which full detail starts.

function geometryOf(g) {
  const geometry = new THREE.BufferGeometry(), cut = (array, n) => array.slice(0, g.v * n)
  geometry.setAttribute('position', new THREE.BufferAttribute(cut(g.pos, 3), 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(cut(g.nor, 4), 4, true))
  geometry.setAttribute('tuv', new THREE.BufferAttribute(cut(g.uv, 2), 2))
  geometry.setAttribute('tint', new THREE.BufferAttribute(cut(g.tint, 4), 4, true))
  geometry.setAttribute('aux', new THREE.BufferAttribute(cut(g.aux, 4), 4))
  const index = new Uint32Array(g.cast.length + g.rest.length)
  index.set(g.cast); index.set(g.rest, g.cast.length)
  geometry.setIndex(new THREE.BufferAttribute(g.v < 65536 ? new Uint16Array(index) : index, 1))
  geometry.computeBoundingSphere()
  return geometry
}

/** See CONTRACTS.md. Also returns: surfaceAt(x, z) (raised pavements and terraces, for extendGround), parking (free marked
 *  bays { x, z, heading }) and stats. `only` limits what is built (demos). */
export function createBuildings({ scene, map, colliders, quality = 'medium', only }) {
  const plan = planBuildings({ map, colliders, only }), materials = createMaterials(quality), root = new THREE.Group()
  root.name = 'buildings'; scene.add(root)
  const zones = [], extra = [], geometries = []
  let reach = REACH[quality] || 1, nightLevel = -1

  const floor = plan.polished && createPolishedFloor(materials, plan.polished)
  if (floor) extra.push(floor)
  // Only the big shapes throw shadows: the index lists them first, and the shadow pass draws just that part.
  const before = function () { this.geometry.setDrawRange(0, this.userData.cast) }, after = function () { this.geometry.setDrawRange(0, Infinity) }
  for (const zone of plan.zones.values()) {
    const near = new THREE.Group(), night = new THREE.Group(), glass = new THREE.Group(), entry = { near, night, glass, far: null, x: zone.x, y: zone.y, z: zone.z, r: 0, nearAt: zone.near, farAt: zone.far }
    near.position.set(zone.x, zone.y, zone.z)
    for (const [set, g] of Object.entries(zone.sets)) {
      if (!g || !g.v) continue
      const geometry = geometryOf(g), mesh = new THREE.Mesh(geometry, set === 'far' ? materials.solid : set === 'solid' && zone.polished ? floor : materials[set]); geometries.push(geometry)
      mesh.matrixAutoUpdate = false
      entry.r = Math.max(entry.r, geometry.boundingSphere.center.length() + geometry.boundingSphere.radius)
      if (set === 'far') { mesh.position.copy(near.position); mesh.updateMatrix(); root.add(mesh); entry.far = mesh; continue }
      mesh.receiveShadow = set === 'solid' || set === 'marks' || set === 'atlas'
      if (set === 'solid' && zone.shadow && g.cast.length) { mesh.castShadow = true; mesh.userData.cast = g.cast.length; mesh.onBeforeShadow = before; mesh.onAfterShadow = after }
      if (set === 'pool') { mesh.renderOrder = 2; night.add(mesh) } else if (set === 'glass' || set === 'wire') { mesh.renderOrder = 3; glass.add(mesh) } else near.add(mesh)
    }
    near.add(night, glass); root.add(near); zones.push(entry)
  }

  // Lamps of one region share a draw call. They show from much further away than the lamps themselves.
  const regions = new Map()
  for (const zone of plan.zones.values()) if (zone.glows.length) { if (!regions.has(zone.region)) regions.set(zone.region, []); regions.get(zone.region).push(...zone.glows) }
  const glows = []
  for (const list of regions.values()) {
    const geometry = new THREE.BufferGeometry(), set = (name, n, fill) => { const a = new Float32Array(list.length * n); list.forEach((g, i) => a.set(fill(g), i * n)); geometry.setAttribute(name, new THREE.BufferAttribute(a, n)) }
    set('position', 3, g => [g.x, g.y, g.z]); set('tint', 3, g => [g.r ** 2.2, g.g ** 2.2, g.b ** 2.2]); set('look', 3, g => [g.size, g.blink, g.always ? .55 : 0])
    const points = new THREE.Points(geometry, materials.glow); points.renderOrder = 4; geometry.computeBoundingSphere(); geometries.push(geometry)
    root.add(points); glows.push({ points, always: list.some(g => g.always) })
  }
  const moving = [plan.fountains.length && createSpray(plan.fountains, materials), plan.flags.length && createCloth(plan.flags, materials)].filter(Boolean)
  for (const item of moving) root.add(item.object)

  const view = new THREE.Vector3(), size = new THREE.Vector2()
  let elapsed = 0
  function update(dt, focus, camera) {
    elapsed += dt; materials.time.value = elapsed % 3600
    camera.getWorldPosition(view)
    // Point size in pixels: half the drawing height over tan(half the field of view).
    if (camera.isPerspectiveCamera) materials.glow.uniforms.uScale.value = size.y / (2 * Math.tan(camera.fov * Math.PI / 360))
    for (const zone of zones) {
      const d = Math.hypot(view.x - zone.x, view.y - zone.y, view.z - zone.z) - zone.r, near = d < zone.nearAt * reach
      zone.near.visible = near
      if (near) { zone.night.visible = nightLevel > .02; zone.glass.visible = d < Math.max(60, zone.nearAt * reach * .75) }
      if (zone.far) zone.far.visible = !near && d < zone.farAt
    }
    for (const item of moving) item.update(elapsed, view)
  }
  // The point-size scale needs the drawing height; read it when something is really drawn.
  if (glows.length) glows[0].points.onBeforeRender = renderer => renderer.getDrawingBufferSize(size)
  size.set(1280, 720)
  function setNight(value) {
    value = clamp(value, 0, 1)
    if (Math.abs(value - nightLevel) < .001) return
    nightLevel = materials.night.value = value
    for (const { points, always } of glows) points.visible = always || value > .01
  }
  setNight(0)
  const stats = { zones: zones.length, triangles: 0, glows: glows.reduce((n, g) => n + g.points.geometry.attributes.position.count, 0) }
  for (const zone of plan.zones.values()) for (const g of Object.values(zone.sets)) if (g) stats.triangles += g.triangles
  plan.zones.clear() // The buffers now live in the geometries.
  return {
    update, setNight, sidewalks: plan.sidewalks, doors: plan.doors, parking: plan.parking, surfaceAt: plan.ground.surfaceAt, stats,
    setQuality(q) { reach = REACH[q] || 1 },
    destroy() {
      root.removeFromParent(); geometries.forEach(g => g.dispose()); moving.forEach(item => item.dispose()); extra.forEach(m => m.dispose()); materials.dispose()
      for (const shape of plan.owned) colliders.remove(shape)
    },
  }
}
