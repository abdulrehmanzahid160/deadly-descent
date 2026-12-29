// The player's garage. Sources, authors and licences: public/credits-cars.txt.
import * as THREE from 'three'
import { assemble, disposeShared, glassMaterial, lampMaterial, lensMaterial, loadParts, own, paintMaterial, paletteMaterial } from './model-shared.js'

// Loaded on demand, so the garage works on its own.
const others = import.meta.glob('./model-{police,traffic}.js')
const other = async name => { const load = others[`./model-${name}.js`]; if (!load) throw new Error(`model-${name}.js is missing`); return load() }
export const loadPoliceModel = async () => (await other('police')).loadPoliceModel()
export const loadTrafficModels = async () => (await other('traffic')).loadTrafficModels()

export const CAR_MODELS = [
  {
    id: 'ferrari', name: 'Ferrari 458 Spider', tagline: 'Mid-engined V8, roof down', tuning: 'super',
    finishes: [{ name: 'Rosso', color: '#a90f1a' }, { name: 'Glacier', color: '#c3d2d5' }, { name: 'Obsidian', color: '#12181b' }, { name: 'Saffron', color: '#d39a1e' }],
    dims: { length: 4.53, width: 1.94, height: 1.24, wheelbase: 2.65, track: 1.65, wheelRadius: .358 },
  },
  {
    id: 'eclass', name: 'Mercedes E-Class', tagline: 'Executive sedan, leather and wood', tuning: 'sedan',
    finishes: [{ name: 'Iridium', color: '#a9afb4' }, { name: 'Obsidian', color: '#101316' }, { name: 'Diamond white', color: '#e3e6e6' }, { name: 'Midnight blue', color: '#122038' }],
    dims: { length: 4.87, width: 1.86, height: 1.45, wheelbase: 2.866, track: 1.604, wheelRadius: .33 },
  },
  {
    id: 'defender', name: 'Land Rover Defender 110', tagline: 'Goes where the road does not', tuning: 'suv',
    finishes: [{ name: 'Keswick green', color: '#2b4a35' }, { name: 'Alpine white', color: '#d9dcd6' }, { name: 'Desert sand', color: '#a8906a' }, { name: 'Tamar blue', color: '#1d3c5c' }],
    dims: { length: 4.82, width: 1.98, height: 2.44, wheelbase: 2.957, track: 1.694, wheelRadius: .41 },
  },
  {
    id: 'challenger', name: 'Dodge Challenger R/T 1970', tagline: 'Big-block American muscle', tuning: 'muscle',
    finishes: [{ name: 'Rallye red', color: '#8c0d10' }, { name: 'Plum crazy', color: '#3f1a63' }, { name: 'Go mango', color: '#c9480f' }, { name: 'Triple black', color: '#0d0e10' }],
    dims: { length: 4.83, width: 1.94, height: 1.24, wheelbase: 2.815, track: 1.567, wheelRadius: .33 },
  },
]

/** The state's cars: made from a car above (base), black, with flags on the wings. stretch: metres added behind the front doors. */
export const STATE_CARS = [
  {
    id: 'limo', base: 'eclass', stretch: .95, name: 'State Limousine', tagline: 'Long, armoured and yours alone', tuning: 'limo', official: true,
    finishes: [{ name: 'State black', color: '#07080a' }], dims: { length: 5.82, width: 1.86, height: 1.45, wheelbase: 3.816, track: 1.604, wheelRadius: .33 }, flag: [.8, .84, -1.72],
  },
  {
    id: 'state-suv', base: 'defender', name: 'State Defender', tagline: 'For the snow and the mountains', tuning: 'suv', official: true,
    finishes: [{ name: 'State black', color: '#0a0b0d' }], dims: { length: 4.82, width: 1.98, height: 2.44, wheelbase: 2.957, track: 1.694, wheelRadius: .41 }, flag: [.86, 1.2, -1.75],
  },
]
/** Everything between z0 and z1 is drawn out by length, and the car is centred again. */
const longer = new Map()
function stretched(mesh, length, z0 = .32, z1 = .78) {
  if (!mesh) return mesh
  const key = `${mesh.uuid}:${length}`
  if (!longer.has(key)) {
    const geometry = own(mesh.geometry.clone()), p = geometry.attributes.position
    for (let i = 0; i < p.count; i++) { const z = p.getZ(i); p.setZ(i, z + length * (Math.min(1, Math.max(0, (z - z0) / (z1 - z0))) - .5)) }
    geometry.computeBoundingBox(); geometry.computeBoundingSphere()
    const copy = new THREE.Mesh(geometry, mesh.material); copy.name = mesh.name; longer.set(key, copy)
  }
  return longer.get(key)
}
let cloth = null
/** Two small flags in the national colours that flutter as the car drives. */
function addFlags(car, [x, y, z]) {
  if (!cloth) {
    const canvas = document.createElement('canvas'); canvas.width = 96; canvas.height = 64
    const g = canvas.getContext('2d'); for (const [i, c] of ['#1d3a6e', '#f4f1e8', '#c89b3c'].entries()) { g.fillStyle = c; g.fillRect(i * 32, 0, 32, 64) }
    g.fillStyle = '#c89b3c'; g.beginPath(); g.arc(48, 32, 9, 0, 7); g.fill()
    const map = own(new THREE.CanvasTexture(canvas)); map.colorSpace = THREE.SRGBColorSpace
    const wave = { value: 0 }, material = own(new THREE.MeshStandardMaterial({ map, roughness: .8, side: THREE.DoubleSide }))
    material.onBeforeCompile = shader => {
      shader.uniforms.uWave = wave
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWave;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x += sin(position.z * 26. - uWave) * .16 * position.z;')
    }
    const flag = own(new THREE.PlaneGeometry(.3, .2, 10, 1)); flag.translate(.15, 0, 0); flag.rotateY(-Math.PI / 2) // Flies backwards from its pole.
    cloth = { wave, material, flag, pole: own(new THREE.CylinderGeometry(.007, .01, .42, 6)), chrome: own(new THREE.MeshStandardMaterial({ color: 0xd8dde0, metalness: 1, roughness: .2 })) }
  }
  for (const side of [-1, 1]) {
    const pole = new THREE.Mesh(cloth.pole, cloth.chrome), flag = new THREE.Mesh(cloth.flag, cloth.material)
    pole.position.set(side * x, y + .21, z); flag.position.set(side * x, y + .31, z); car.add(pole, flag)
    flag.onBeforeRender = () => { cloth.wave.value = performance.now() * .014 }
  }
}

// What each car needs beyond its meshes. Swatches are [colour, roughness, metalness].
const FITTINGS = {
  ferrari: { wheelZ: [-1.155, 1.496], steering: { at: [-.346, .799, -.386], tilt: -.32 }, seat: [-.35, 1.02, .02], door: [-1.5, -.15], swatches: { seat: ['#1b1817', .7, 0], stitch: ['#6e1519', .7, 0], gauge: ['#e3b60a', .4, 0] } },
  eclass: { wheelZ: [-1.436, 1.429], steering: { at: [-.3586, .8626, -.3679], tilt: -.2463 }, seat: [-.36, 1.17, .06], door: [-1.5, -.2] },
  defender: { wheelZ: [-1.504, 1.453], steering: { at: [-.555, 1.213, -.536], tilt: -.525 }, trimShadow: true, seat: [-.47, 1.68, .02], door: [-1.55, -.35], swatches: { seat: ['#1d1a18', .75, 0], spare: ['#4a4f52', .5, .4] } },
  challenger: { wheelZ: [-1.48, 1.335], steering: { at: [-.36, .745, -.2], tilt: -.4 }, trimShadow: true, seat: [-.36, 1.07, .2], door: [-1.5, 0] },
}

export async function loadCarModel(id) {
  const item = [...CAR_MODELS, ...STATE_CARS].find(car => car.id === id)
  if (!item) throw new Error(`Unknown car "${id}"`)
  const base = item.base || id, fit = FITTINGS[base], loaded = await loadParts(`${base}.glb`), long = item.stretch || 0, back = long / 2
  const parts = long ? Object.fromEntries(Object.entries(loaded).map(([name, mesh]) => [name, /^(wheel|caliper|steering)/.test(name) ? mesh : stretched(mesh, long)])) : loaded
  const paint = paintMaterial(item.finishes[0].color), palette = paletteMaterial(fit.swatches)
  const lights = { brake: lampMaterial('brake'), head: lampMaterial('head'), reverse: lampMaterial('reverse') }
  const clear = lensMaterial(), red = glassMaterial({ color: 0x8c0610, opacity: .55 })
  const looks = { paint, trim: palette, glass: glassMaterial(), lens: clear, clear, redglass: red, ...lights }
  // Panels that are single sheets seen from both sides.
  if (base !== 'eclass') { paint.side = THREE.DoubleSide; palette.side = THREE.DoubleSide }
  // Dials and plates: their own light keeps them readable in a dark cabin.
  if (parts.print) Object.assign(parts.print.material, { roughness: .4, metalness: 0, emissive: new THREE.Color(0xffffff), emissiveMap: parts.print.material.map, emissiveIntensity: .12 })
  if (parts.gauges) Object.assign(parts.gauges.material, { roughness: .35, metalness: .1, emissive: new THREE.Color(0xffffff), emissiveMap: parts.gauges.material.map, emissiveIntensity: .1 })
  const body = Object.entries(parts).filter(([name]) => !/^(wheel|caliper|steering)/.test(name)).map(([name, mesh]) => [mesh, looks[name] || mesh.material, name === 'paint' || (name === 'trim' && fit.trimShadow)])
  const car = assemble({
    dims: item.dims, body, paint, lights, wheel: parts.wheel, wheelMaterial: palette, wheelZ: [fit.wheelZ[0] - back, fit.wheelZ[1] + back], caliper: parts.caliper,
    steering: parts.steering && { mesh: parts.steering, material: parts.cabin?.material || palette, ...fit.steering, at: [fit.steering.at[0], fit.steering.at[1], fit.steering.at[2] - back] },
    seat: { x: fit.seat[0], y: fit.seat[1], z: fit.seat[2] - back }, door: { x: fit.door[0], z: fit.door[1] - back },
  })
  if (parts.steering2) car.userData.steeringWheel.add(new THREE.Mesh(parts.steering2.geometry, parts.gauges.material))
  // The lit bulbs also light up the red glass in front of them.
  red.emissive.set(0xff0a10)
  car.traverse(o => { if (o.material === red) o.onBeforeRender = () => { red.emissiveIntensity = lights.brake.emissiveIntensity * .3 } })
  if (item.flag) addFlags(car, [item.flag[0], item.flag[1], item.flag[2] - back])
  car.name = id
  return car
}

export function disposeCarModels() { disposeShared(); longer.clear(); cloth = null }
