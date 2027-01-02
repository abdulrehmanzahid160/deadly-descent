// Helpers shared by models.js (garage), model-police.js and model-traffic.js.
//
//   const parts = await loadParts('challenger.glb')      // { meshName: Mesh } from public/models/cars/, Draco or not, WebP or not
//   const paint = paintMaterial('#a91621')               // clearcoat paint; recolour with paint.color.set(...)
//   glassMaterial() / lampMaterial('brake'|'head'|'reverse'|'amber') / paletteMaterial({ seat: ['#7a4a2a', .6, 0] })
//   const car = assemble({ dims, body: [[mesh, material, castShadow]], wheel: mesh, ... })   // returns the contract Group
//
// Conventions: metres, faces -Z, tyres at y = 0, left = -X. A 'wheel' mesh is centred on its hub with the outside of the
// LEFT wheel towards -X; assemble() turns it round for the right side, so four corners share one geometry.
// Untextured solid parts should carry UVs from swatch() in model-palette.js: they then merge into one draw call.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader, DRACO_GLTF_CONFIG } from 'three/addons/loaders/DRACOLoader.js'
import { MODELS, PHONE } from '../device.js'
import { PALETTE } from './model-palette.js'

const BASE = `${import.meta.env?.BASE_URL ?? '/'}${MODELS}/cars/`
const files = new Map(), owned = new Set()
let draco = null, busy = 0

/** Remembers a geometry, material or texture so that disposeShared() can free it. */
export const own = item => { owned.add(item); return item }

/** Loads a car file once. Cars that load at the same time share one Draco decoder. */
export function loadParts(file) {
  if (files.has(file)) return files.get(file)
  draco ||= new DRACOLoader().setDecoderPath(DRACO_GLTF_CONFIG).setWorkerLimit(2)
  busy++
  const job = new GLTFLoader().setDRACOLoader(draco).loadAsync(BASE + file).then(({ scene }) => {
    const parts = {}
    scene.traverse(o => {
      if (!o.isMesh) return
      parts[o.name] = o; own(o.geometry)
      for (const m of [o.material].flat()) { own(m); for (const v of Object.values(m)) if (v?.isTexture) { v.anisotropy = 4; own(v) } }
    })
    return parts
  }).finally(() => { if (!--busy) { draco.dispose(); draco = null } })
  job.catch(() => files.delete(file))
  files.set(file, job)
  return job
}

/** Car paint: metallic base under a clear lacquer, so the sky and the skyline slide over the body. */
export const paintMaterial = (color, { flake = .5, rough = .3 } = {}) => own(PHONE
  ? new THREE.MeshStandardMaterial({ name: 'paint', color, metalness: flake, roughness: rough * .75, envMapIntensity: 1.3 }) // One layer instead of two: the lacquer costs a phone too much.
  : new THREE.MeshPhysicalMaterial({ name: 'paint', color, metalness: flake, roughness: rough, clearcoat: 1, clearcoatRoughness: .035, envMapIntensity: 1.15 }))

/** Tinted from outside; single-sided, so the driver looks straight through it. */
export const glassMaterial = ({ color = 0x0d1416, opacity = .5 } = {}) => own(new (PHONE ? THREE.MeshStandardMaterial : THREE.MeshPhysicalMaterial)({
  name: 'glass', color, metalness: 0, roughness: .03, envMapIntensity: PHONE ? 2 : 1.5, ...(PHONE ? null : { specularIntensity: 1, clearcoat: 1, clearcoatRoughness: .02 }),
  transparent: true, opacity, depthWrite: false, side: THREE.FrontSide,
}))
/** Clear covers over headlights: almost only a reflection. */
export const lensMaterial = () => glassMaterial({ color: 0xdfe8ee, opacity: .16 })

const LAMPS = { brake: [0x7c0a12, 0xff0a12, .55], head: [0xf2f6fa, 0xe6f0ff, .5], reverse: [0xd8dcde, 0xffffff, .02], amber: [0xb85a10, 0xff7a10, .06] }
/** Lamp glass. Drive it with emissiveIntensity: about .5 by day, 3 and more when lit. */
export const lampMaterial = kind => own(new THREE.MeshStandardMaterial({
  name: kind, color: LAMPS[kind][0], emissive: LAMPS[kind][1], emissiveIntensity: LAMPS[kind][2], roughness: .16, metalness: .05, envMapIntensity: 1.2,
}))

function strip(colorAt, space) {
  const data = new Uint8Array(PALETTE.length * 4)
  PALETTE.forEach((entry, i) => { const c = colorAt(entry); for (let k = 0; k < 3; k++) data[i * 4 + k] = c[k]; data[i * 4 + 3] = 255 })
  const texture = new THREE.DataTexture(data, PALETTE.length, 1)
  texture.colorSpace = space; texture.magFilter = texture.minFilter = THREE.NearestFilter; texture.needsUpdate = true
  return own(texture)
}
let plain = null
/** The one material behind all swatches. Pass { swatch: [colour, roughness, metalness] } to change some for one car. */
export function paletteMaterial(changes) {
  if (!changes && plain) return plain
  const pick = e => { const c = changes?.[e[0]]; return c ? [e[0], ...c] : e }
  const material = own(new THREE.MeshStandardMaterial({
    name: 'palette', color: 0xffffff, roughness: 1, metalness: 1,
    map: strip(e => hexBytes(pick(e)[1]), THREE.SRGBColorSpace),
  }))
  material.roughnessMap = material.metalnessMap = strip(e => { const [, , r, m] = pick(e); return [0, Math.round(r * 255), Math.round(m * 255)] }, THREE.NoColorSpace)
  if (!changes) plain = material
  return material
}
function hexBytes(hex) { const n = parseInt(hex.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255] }

/**
 * Builds the contract Group.
 * body: [mesh, material, castShadow = true][]     wheel: Mesh or Mesh[] centred on its hub
 * steering: { mesh, material, at: [x, y, z], tilt }     track may be a number or [front, rear]
 */
export function assemble({ dims, body, wheel, wheelMaterial, wheelZ, track = dims.track, rearWheel = wheel, caliper, steering, seat, door, lights = {}, paint = null, detailed = true }) {
  const group = new THREE.Group()
  const put = (parent, source, material, cast = true) => {
    if (!source) return null
    const mesh = new THREE.Mesh(source.geometry, material || source.material)
    mesh.name = source.name; mesh.castShadow = cast; mesh.receiveShadow = !material?.transparent
    if (material?.transparent) mesh.renderOrder = 2
    parent.add(mesh)
    return mesh
  }
  for (const [mesh, material, cast] of body) put(group, mesh, material, cast)
  const [front, rear] = Array.isArray(track) ? track : [track, track], [zf, zr] = wheelZ || [-dims.wheelbase / 2, dims.wheelbase / 2], wheels = []
  for (const isFront of [true, false]) for (const left of [true, false]) {
    const steer = new THREE.Group(), spin = new THREE.Group(), turned = new THREE.Group()
    steer.position.set((left ? -.5 : .5) * (isFront ? front : rear), dims.wheelRadius, isFront ? zf : zr)
    if (!left) turned.rotation.y = Math.PI
    for (const mesh of [isFront ? wheel : rearWheel].flat()) put(turned, mesh, wheelMaterial)
    spin.add(turned); steer.add(spin); group.add(steer)
    // Calipers steer but do not spin. The file holds the front left one.
    if (caliper && isFront) { const grip = put(steer, caliper, wheelMaterial, false); if (!left) grip.rotation.y = Math.PI }
    wheels.push({ spin, steer: isFront ? steer : null, front: isFront, left, radius: dims.wheelRadius })
  }
  let steeringWheel = null
  if (steering?.mesh) {
    const column = new THREE.Group(); column.position.set(...steering.at); column.rotation.x = steering.tilt
    steeringWheel = put(column, steering.mesh, steering.material, false); group.add(column)
  }
  group.userData = { dims, paint, detailed, wheels, steeringWheel, brakeLights: lights.brake || null, headLights: lights.head || null, reverseLights: lights.reverse || null, seat, door }
  return group
}

export function disposeShared() { for (const item of owned) item.dispose(); owned.clear(); files.clear(); plain = null }
