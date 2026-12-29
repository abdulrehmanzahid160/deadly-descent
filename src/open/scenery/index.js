// Everything outdoors that is not a building: ground, roads, plants, water, sky and light.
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

export function createScenery({ scene, renderer, map, colliders, quality = 'medium' }) {
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  const loads = []
  const photo = url => {
    const texture = new THREE.Texture()
    loads.push(new THREE.TextureLoader().loadAsync(url).then(({ image }) => { texture.image = image; texture.needsUpdate = true }, error => console.warn(`Could not load ${url}`, error)))
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = anisotropy
    return texture
  }
  const ground = photo('/textures/mountain-ground-hd.png'), asphalt = photo('/textures/asphalt-hd.png')
  const shared = createShared({ noise: makeNoise(), ...makeDetail(anisotropy), ground })
  const rules = createRules(map), forest = forestGrid(map, rules)
  const terrain = createTerrain({ map, rules, shared, forest })
  const outer = createOuterLand({ map, shared })
  const roads = createRoads({ map, rules, shared, asphalt }), roadside = createRoadside({ map, rules, shared, colliders })
  const sky = createSky({ scene, renderer, shared })
  const root = new THREE.Group(); root.name = 'scenery'
  root.add(terrain.mesh, outer.group, roads.group, roadside.group); scene.add(root)
  for (const object of [terrain.mesh, ...outer.group.children]) object.layers.enable(CAPTURE_LAYER)

  const frustum = new THREE.Frustum(), matrix = new THREE.Matrix4(), eye = new THREE.Vector3()
  const look = camera => { camera.updateMatrixWorld(); eye.setFromMatrixPosition(camera.matrixWorld); frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth) }
  const reflections = createReflections({
    scene, renderer, shared,
    beforeCapture: from => { terrain.select(from, null); sky.surround(from, 8000) },
    afterCapture: () => {},
  })
  let light = null
  function setQuality(q) { terrain.setQuality(q); sky.setQuality(q) }
  function setTimeOfDay(hours) { light = sky.setHours(hours) }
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
    },
    setQuality, setTimeOfDay,
    get night() { return sky.night },
    sunDirection: sky.direction,
    destroy() { scene.remove(root); terrain.destroy(); outer.destroy(); roads.destroy(); roadside.destroy(); asphalt.dispose(); sky.destroy(); reflections.destroy(); for (const name of ['uNoise', 'uDetail', 'uRelief', 'uGround']) shared.uniforms[name].value.dispose() },
  }
}
