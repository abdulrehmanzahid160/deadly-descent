// While the game is being assembled, any part that is missing or broken is replaced by a simple stand-in,
// so the rest can already be played. Removed once every part exists.
import * as THREE from 'three'
import { loadHeroCar, createTraffic as oldTraffic } from '../vehicles.js'

const nothing = () => {}
const adapt = (group, dims) => {
  const old = group.userData
  group.userData = { ...old, dims, wheels: (old.wheels || []).map((spin, i) => ({ spin, steer: null, front: spin.position.z < 0, left: spin.position.x < 0, radius: old.radius || .35, i })), brakeLights: old.rearLights, headLights: null, reverseLights: null, seat: { x: -.36, y: 1.05, z: .2 }, door: { x: -1.5, z: 0 }, setSiren: nothing }
  return group
}
const dims = { length: 4.5, width: 1.94, height: 1.21, wheelbase: 2.65, track: 1.64, wheelRadius: .34 }
const colors = ['#a91621', '#c3d2d5', '#182529', '#c79638']
function plainWorld({ scene, map }) {
  const geo = new THREE.PlaneGeometry(map.size, map.size, map.n, map.n).rotateX(-Math.PI / 2), pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) pos.setY(i, map.heights[i])
  geo.computeVertexNormals()
  scene.background = new THREE.Color(0x9fb8c8)
  const sun = new THREE.DirectionalLight(0xffffff, 2.5); sun.position.set(-1, .8, -.6)
  scene.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x7a8a5c, roughness: 1 })), new THREE.HemisphereLight(0xffffff, 0x667755, 1.2), sun)
  for (const road of map.roads) {
    const p = [], idx = []
    for (let i = 0; i <= road.segments; i++) for (const k of [-1, 1]) { const q = map.roadPose(road, i * road.step - (road.closed && i === road.segments ? .001 : 0), k * road.halfWidth); p.push(q.x, q.y + .01, q.z) }
    for (let i = 0; i < road.segments; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals()
    scene.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x3a3e42, side: THREE.DoubleSide })))
  }
  return { night: 0, update: nothing, setQuality: nothing, setTimeOfDay: nothing, destroy: nothing }
}
const craft = kind => async ({ map }) => {
  const model = new THREE.Group(); model.add(new THREE.Mesh(new THREE.BoxGeometry(2, 1.6, 8).translate(0, .9, 0), new THREE.MeshStandardMaterial({ color: 0xdddddd })))
  const body = { kind, x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, yawRate: 0, hl: 4, hw: 1, height: 1.7, mass: 1500, model, engine: 0, airspeed: 0, altitude: 0, verticalSpeed: 0, onGround: true, canExit: true, health: 100, seat: { x: 0, y: 1.6, z: -2 }, door: { x: -1.8, z: 0 }, update: nothing, setNight: nothing, repair: nothing }
  body.place = (x, z, heading) => Object.assign(body, { x, z, heading, y: map.heightAt(x, z) })
  body.applyToModel = () => { model.position.set(body.x, body.y, body.z); model.rotation.y = -body.heading }
  return body
}
const quiet = { night: 0, update: nothing, setNight: nothing, setQuality: nothing, destroy: nothing, sidewalks: [] }
const stand = {
  scenery: { createScenery: plainWorld }, buildings: { createBuildings: () => ({ ...quiet }) }, airports: { createAirports: () => ({ ...quiet }) },
  models: {
    CAR_MODELS: ['Ferrari', 'Sedan', 'SUV', 'Pickup'].map((name, i) => ({ id: name.toLowerCase(), name, tagline: 'Stand-in', finishes: colors.map(color => ({ name: color, color })), dims, tuning: ['super', 'sedan', 'suv', 'pickup'][i] })),
    loadCarModel: async id => { const car = adapt(await loadHeroCar(), dims); car.userData.paint.color.set(colors[['ferrari', 'sedan', 'suv', 'pickup'].indexOf(id)] || colors[0]); return car },
    loadPoliceModel: async () => { const make = () => { const g = adapt(oldTraffic('sedan', '#f2f4f5'), dims); g.userData.make = make; return g }; return make() },
    loadTrafficModels: async () => ['sedan', 'pickup', 'truck'].map(type => ({ id: type, dims, make: color => adapt(oldTraffic(type, color), dims) })), disposeCarModels: nothing,
  },
  effects: { createEffects: () => ({ skid: nothing, smoke: nothing, sparks: nothing, dust: nothing, flame: nothing, follow: nothing, setNight: nothing, update: nothing, clear: nothing, destroy: nothing }) },
  traffic: { createTraffic: () => ({ cars: [], update: nothing, setQuality: nothing, reset: nothing, destroy: nothing }) },
  police: { createPolice: () => ({ units: [], state: { level: 0, status: 'clear', evade: 0, busted: 0 }, update: nothing, reset: nothing, destroy: nothing }) },
  aircraft: { createHelicopter: craft('heli'), createPlane: craft('plane') },
  audio: { createAudio: () => ({ unlock: nothing, setMuted: nothing, setVolume: nothing, update: nothing, play: nothing, destroy: nothing }) },
}
const paths = { scenery: 'scenery/index', buildings: 'buildings/index', airports: 'airports/index', models: 'cars/models', effects: 'cars/effects', traffic: 'traffic/traffic', police: 'traffic/police', aircraft: 'aircraft/index', audio: 'audio/index' }
export async function loadParts() {
  const parts = {}, missing = []
  await Promise.all(Object.entries(paths).map(async ([name, path]) => {
    try { parts[name] = await import(/* @vite-ignore */ `/src/open/${path}.js`) } catch (error) { missing.push(name); parts[name] = {}; if (!/fetch dynamically|Failed to load/.test(error.message)) console.warn(name, error.message) }
    parts[name] = { ...stand[name], ...parts[name] }
  }))
  // A model file that is not there yet must not stop the game.
  for (const name of ['loadCarModel', 'loadPoliceModel', 'loadTrafficModels']) {
    const real = parts.models[name], spare = stand.models[name]
    if (real !== spare) parts.models[name] = async (...args) => { try { return await real(...args) } catch (error) { console.log(`# stand-in for ${name} ${args.join()}: ${error.message}`); return spare(...args) } }
  }
  console.log(`# stand-ins: ${missing.join(', ') || 'none'}`)
  return parts
}
