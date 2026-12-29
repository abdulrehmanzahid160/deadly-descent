// Dev only. dev.html?demo=<name> loads ./<name>.demo.js, which default-exports
//   async ({ THREE, scene, camera, renderer, params, studio }) => ({ shots: { name: () => {} }, update?(dt, t) })
// Each shot function moves the camera / state; scripts/shot.mjs then captures it.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

const params = new URLSearchParams(location.search)
const api = { ready: false, error: null, shots: [], info: null }
window.__demo = api

function makeStudio(scene, renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture
  scene.environmentIntensity = .6
  scene.background = new THREE.Color(0x9fb0ba)
  const sun = new THREE.DirectionalLight(0xfff0d8, 3)
  sun.position.set(6, 10, -5); sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = .03
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: .5, far: 40 })
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6c7276, roughness: .95 }))
  floor.receiveShadow = true
  scene.add(sun, floor)
  return { sun, floor }
}

try {
  const name = params.get('demo')
  if (!/^[\w-]+$/.test(name || '')) throw new Error('Pass ?demo=<name>')
  const canvas = document.getElementById('c')
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight, false)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, .05, 9000)
  camera.position.set(5, 2.4, 6); camera.lookAt(0, .7, 0)
  const demo = await (await import(/* @vite-ignore */ `/src/open/demos/${name}.demo.js`)).default({ THREE, scene, camera, renderer, params, studio: () => makeStudio(scene, renderer) })
  let last = performance.now(), t = 0
  const tick = dt => { t += dt; demo.update?.(dt, t); renderer.render(scene, camera) }
  const loop = now => { tick(Math.min(.05, (now - last) / 1000)); last = now; if (!api.busy) requestAnimationFrame(loop) }
  requestAnimationFrame(loop)
  api.shots = Object.keys(demo.shots || { main: () => {} })
  api.shoot = async shot => {
    api.busy = true
    await demo.shots?.[shot]?.()
    for (let i = 0; i < 3; i++) tick(1 / 60)
    api.info = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries }
    return api.info
  }
  // Average CPU+GPU frame cost with vsync out of the way.
  api.bench = (frames = 60) => {
    const gl = renderer.getContext(), pixel = new Uint8Array(4), start = performance.now()
    for (let i = 0; i < frames; i++) { tick(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel) }
    return +((performance.now() - start) / frames).toFixed(2)
  }
  api.ready = true
} catch (error) { api.error = error.stack || String(error); console.error(error) }
