// Everything outdoors that is not a building: ground, roads, plants, water, sky and light.
import { PHONE } from '../device.js'
import * as THREE from 'three'
import { createRules, forestGrid } from './placement.js'
import { CAPTURE_LAYER, createShared } from './shared.js'
import { makeDetail, makeNoise } from './textures.js'
import { createTerrain } from './terrain.js'
import { createOuterLand } from './outer.js'
import { createRoads } from './roads.js'
import { createRoadside } from './roadside.js'
import { createSky } from './sky.js'
import { createReflections } from './reflections.js'

// Plants and water are optional, so the rest still works while either file is missing or broken.
const optional = (file, name) => file.then(module => module[name], error => { console.warn(`Scenery runs without ${name}`, error); return null })
const [createForest, createLake, createSea] = await Promise.all([optional(import('./forest.js'), 'createForest'), optional(import('./lake.js'), 'createLake'), optional(import('./sea.js'), 'createSea')])

export function createScenery({ scene, renderer, map, colliders, quality = 'medium' }) {
  const anisotropy = Math.min(PHONE ? 4 : 8, renderer.capabilities.getMaxAnisotropy())
  const loads = []
  const photo = url => {
    const texture = new THREE.Texture()
    loads.push(new THREE.TextureLoader().loadAsync(url).then(({ image }) => { texture.image = image; texture.needsUpdate = true }, error => console.warn(`Could not load ${url}`, error)))
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = anisotropy
    return texture
  }
  const ground = photo(`/textures/mountain-ground-${PHONE ? 'phone' : 'hd'}.webp`), asphalt = photo(`/textures/asphalt-${PHONE ? 'phone' : 'hd'}.webp`)
  const shared = createShared({ noise: makeNoise(), ...makeDetail(anisotropy), ground })
  const rules = createRules(map), forest = forestGrid(map, rules)
  const terrain = createTerrain({ map, rules, shared, forest })
  const outer = createOuterLand({ map, shared })
  const roads = createRoads({ map, rules, shared, asphalt }), roadside = createRoadside({ map, rules, shared, colliders })
  const sky = createSky({ scene, renderer, shared })
  const root = new THREE.Group(); root.name = 'scenery'
  root.add(terrain.mesh, outer.group, roads.group, roadside.group); scene.add(root)
  for (const object of [terrain.mesh, ...outer.group.children]) object.layers.enable(CAPTURE_LAYER)

  const frustum = new THREE.Frustum(), matrix = new THREE.Matrix4(), eye = new THREE.Vector3(), direction = new THREE.Vector3()
  // What plants and water need besides the shared shader pieces.
  Object.assign(shared, { renderer, anisotropy, terrain: terrain.uniforms, shadow: sky.shadowBounds, view: { eye, look: direction, frustum } })
  const extras = [createForest, createLake, createSea].filter(Boolean).map(create => create({ map, rules, shared, colliders, forest, quality }))
  for (const extra of extras) root.add(extra.group)
  const look = camera => { camera.updateMatrixWorld(); camera.getWorldDirection(direction); eye.setFromMatrixPosition(camera.matrixWorld); frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth) }
  const reflections = createReflections({
    scene, renderer, shared,
    beforeCapture: from => { terrain.select(from, null); for (const extra of extras) extra.capture?.(from); sky.surround(from, 8000) },
  })
  shared.uniforms.uAround.value = reflections.cube
  let light = null
  function setQuality(q) { for (const part of [terrain, sky, ...extras]) part.setQuality(q) }
  function setTimeOfDay(hours) {
    light = sky.setHours(hours)
    const u = shared.uniforms
    u.uLight.value.copy(sky.light.color).multiplyScalar(sky.light.intensity); u.uSkyLight.value.copy(sky.uniforms.uZenith.value).lerp(u.uHaze.value, .5)
  }
  setQuality(quality); setTimeOfDay(13)
  return {
    ready: Promise.all(loads),
    update(dt, focus, camera) {
      shared.uniforms.uTime.value += dt
      if (light) { reflections.refresh(light); light = null }
      look(camera)
      shared.uniforms.uEye.value.copy(eye)
      terrain.select(eye, frustum); roadside.update(eye)
      sky.surround(eye, camera.far * .92)
      sky.follow(focus, camera, map.terrainAt(focus.x, focus.z))
      for (const extra of extras) extra.update(dt, focus, camera)
    },
    setQuality, setTimeOfDay, /** soak: how much wetter the roads get now; below zero they dry. */
    setWeather(cover, lightning, soak = 0) { sky.setWeather(cover, lightning); const { uWet } = shared.uniforms; uWet.value = Math.min(1, Math.max(0, uWet.value + soak)) },
    get night() { return sky.night },
    sunDirection: sky.direction,
    destroy() { scene.remove(root); terrain.destroy(); outer.destroy(); roads.destroy(); roadside.destroy(); for (const extra of extras) extra.destroy(); asphalt.dispose(); sky.destroy(); reflections.destroy(); for (const name of ['uNoise', 'uDetail', 'uRelief', 'uGround']) shared.uniforms[name].value.dispose() },
  }
}
