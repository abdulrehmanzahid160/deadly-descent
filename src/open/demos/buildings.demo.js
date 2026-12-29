// Views of everything built. ?land=1 uses the real landscape and sky, otherwise a plain base. ?only=home,town limits the parts.
import { createWorldMap } from '../core/worldMap.js'
import { createColliders } from '../core/colliders.js'
import { HOUSE } from '../core/mapData.js'
import { createBuildings, extendGround } from '../buildings/index.js'
import { loadHeroCar } from '../../vehicles.js'

function plainLand({ THREE, scene, renderer, map }) {
  const geo = new THREE.PlaneGeometry(map.size, map.size, map.n, map.n).rotateX(-Math.PI / 2), pos = geo.attributes.position
  // PlaneGeometry splits its cells along the other diagonal, so lower the ground a touch.
  for (let i = 0; i < pos.count; i++) pos.setY(i, map.heights[i] - .03)
  geo.computeVertexNormals()
  const land = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x5f7440, roughness: 1 })); land.receiveShadow = true; scene.add(land)
  for (const road of map.roads) {
    const p = [], idx = []
    for (let i = 0; i <= road.segments; i++) for (const k of [-1, 1]) { const q = map.roadPose(road, i * road.step - (road.closed && i === road.segments ? .001 : 0), k * road.halfWidth); p.push(q.x, q.y, q.z) }
    for (let i = 0; i < road.segments; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals()
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x3c3e41, roughness: .9, side: THREE.DoubleSide })); m.receiveShadow = true; scene.add(m)
  }
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1000, 640).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2f6f8f, roughness: .1 })); water.position.set(map.lake.x, map.lake.y, map.lake.z); scene.add(water)
  const sky = new THREE.Scene(), dome = new THREE.Mesh(new THREE.SphereGeometry(100, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { dark: { value: 0 } }, vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 d; uniform float dark; void main() { float h = normalize(d).y; vec3 c = h > 0. ? mix(vec3(.78, .86, .93), vec3(.2, .42, .72), pow(h, .6)) : vec3(.3, .31, .27); gl_FragColor = vec4(mix(c, vec3(.012, .02, .045) * (1.6 - h), dark), 1.); }' })); sky.add(dome)
  const pmrem = new THREE.PMREMGenerator(renderer), env = [0, 1].map(v => { dome.material.uniforms.dark.value = v; return pmrem.fromScene(sky, 0, 1, 200).texture })
  const sun = new THREE.DirectionalLight(0xfff0d8, 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = .06; sun.shadow.bias = -.0004; Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, near: 1, far: 420 }); scene.add(sun, sun.target)
  return { night: 0, setTimeOfDay(h) { this.night = h > 20 || h < 5 ? 1 : 0; scene.environment = env[this.night]; scene.environmentIntensity = this.night ? 1 : .8; scene.background = new THREE.Color(this.night ? 0x070b16 : 0xa9c6dd); sun.intensity = this.night ? .12 : 3 }, update(_, f) { sun.target.position.copy(f); sun.position.set(f.x - 90, f.y + 130, f.z - 110) } }
}

export default async context => {
  const { THREE, scene, camera, renderer, params } = context, map = createWorldMap(), colliders = createColliders()
  const land = params.has('land') ? (await import('../scenery/index.js')).createScenery({ scene, renderer, map, colliders, quality: 'medium' }) : plainLand({ ...context, map })
  await land.ready
  const started = performance.now(), only = params.get('only')?.split(',')
  const buildings = createBuildings({ scene, map, colliders, quality: params.get('q') || 'medium', only })
  extendGround(map, buildings.surfaceAt)
  console.log(`# buildings: ${(performance.now() - started).toFixed(0)} ms, ${JSON.stringify(buildings.stats)}, ${colliders.count} colliders`)
  if (params.has('airports')) { const a = (await import(/* @vite-ignore */ '/src/open/airports/' + 'index.js')).createAirports({ scene, map, colliders, quality: 'medium' }); buildings.airports = a }
  if (!params.has('nocars')) {
    const car = await loadHeroCar()
    for (const slot of HOUSE.carSlots) { const c = car.clone(); c.position.set(slot.x, map.heightAt(slot.x, slot.z), slot.z); c.rotation.y = -slot.heading; scene.add(c) }
  }
  camera.near = .2; camera.far = 9500; camera.fov = 55; camera.updateProjectionMatrix()
  const focus = new THREE.Vector3(), noon = 10.5, dark = 22.5
  /** eye: metres above the ground (or an absolute height when over 60 above it is needed: pass [x, y, z]). */
  const at = (x, z, eye, tx, tz, up, hour = noon) => () => {
    land.setTimeOfDay(hour); buildings.setNight(land.night); buildings.airports?.setNight(land.night)
    camera.position.set(x, map.heightAt(x, z) + eye, z); camera.lookAt(tx, map.heightAt(tx, tz) + up, tz)
    if (eye > 25) focus.set(tx, map.heightAt(tx, tz), tz); else focus.set(x + (tx - x) * .4, map.heightAt(x, z), z + (tz - z) * .4)
  }
  const s = HOUSE.spawn, shots = {
    garage: at(s.x, s.z - 1.5, 1.7, s.x, 716, 1.6), bay: at(-811, 709, 1.6, -803, 720, 1.3), front: at(-784, 662, 1.7, -760, 705, 4.5), facade: at(-746, 676, 1.7, -752, 706, 5), night: at(-786, 663, 1.7, -762, 705, 4.5, dark), garageNight: at(-802, 696, 1.7, -806, 716, 1.8, dark),
    gate: at(-790, 641, 1.8, -780, 672, 2.5), pool: at(-711, 727, 1.7, -690, 700, .2), poolNight: at(-709, 729, 1.7, -716, 700, 2, dark), terrace: at(-752, 727, 1.7, -770, 872, -2), rear: at(-748, 752, 1.7, -756, 720, 5), air: at(-850, 610, 62, -762, 712, 0), airNight: at(-860, 620, 55, -755, 716, 0, dark),
    street: at(494, 176, 1.7, 500, 90, 4), square: at(505, 262, 1.7, 548, 322, 6), ring: at(400, 74, 1.7, 326, 86, 5), junction: at(508, 238, 1.7, 470, 270, 5), park: at(516, 236, 1.7, 580, 180, 5), streetNight: at(494, 176, 1.7, 500, 90, 4, dark), townAir: at(330, 560, 130, 500, 250, 0), townNight: at(640, 480, 90, 500, 250, 0, dark), houses: at(318, 340, 1.7, 270, 300, 3),
    runway: at(28, 1520, 9, 420, 1520, 0), homeRunway: at(-1088, 872, 7, -800, 872, 0), apron: at(500, 1318, 3, 560, 1440, 0), runwayNight: at(0, 1520, 26, 420, 1520, 0, dark),
    fuel: () => {}, summit: () => {}, jetty: () => {}, farm: () => {},
  }
  Object.assign(shots, buildings.views?.(at) || {})
  return { shots, update(dt) { land.update(dt, focus, camera); buildings.update(dt, focus, camera); buildings.airports?.update(dt, focus, camera) } }
}
