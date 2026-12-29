// Captures sky and landscape into a small cube: used for car paint and glass (scene.environment) and for the lake.
import * as THREE from 'three'
import { LAKE } from '../core/mapData.js'
import { CAPTURE_LAYER } from './shared.js'

const CHANGE = .32 // How far the light has to move (see sky.setHours) before the capture is worth repeating.

export function createReflections({ scene, renderer, shared, beforeCapture, afterCapture }) {
  const target = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
  const camera = new THREE.CubeCamera(1, 9000, target)
  camera.layers.set(CAPTURE_LAYER)
  camera.children.forEach(child => { child.layers.mask = camera.layers.mask })
  camera.position.set(LAKE.x + 40, LAKE.y + 9, LAKE.z)
  // Stands in for the ground everywhere else, so cars reflect land rather than the lake bed.
  const floor = new THREE.Mesh(new THREE.CircleGeometry(700, 40).rotateX(-Math.PI / 2), shared.patch(new THREE.MeshLambertMaterial({ color: 0x5d6150 }), 'capture-floor'))
  floor.position.set(LAKE.x, LAKE.y + 2.5, LAKE.z); floor.layers.set(CAPTURE_LAYER)
  scene.add(camera, floor)
  const pmrem = new THREE.PMREMGenerator(renderer)
  let environment = null, last = null, count = 0

  function capture() {
    const eye = shared.uniforms.uEye.value.clone()
    shared.uniforms.uEye.value.copy(camera.position)
    beforeCapture(camera.position)
    camera.updateMatrixWorld(); camera.update(renderer, scene)
    afterCapture()
    shared.uniforms.uEye.value.copy(eye)
    const next = pmrem.fromCubemap(target.texture)
    scene.environment = next.texture
    environment?.dispose(); environment = next
    count++
  }
  return {
    cube: target.texture,
    get captures() { return count },
    /** light: the description returned by sky.setHours. Repeats the capture only when it differs visibly from the last one. */
    refresh(light) {
      const moved = last ? Math.hypot(...light.map((v, i) => v - last[i])) : Infinity
      if (moved < CHANGE) return
      // The first capture has no sky light on the ground yet; a second one adds it.
      if (!last) capture()
      last = light; capture()
    },
    destroy() { scene.remove(camera, floor); floor.geometry.dispose(); floor.material.dispose(); target.dispose(); environment?.dispose(); pmrem.dispose(); scene.environment = null },
  }
}
