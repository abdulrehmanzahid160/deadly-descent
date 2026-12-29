// The hero car driven by the real simulation: each shot steers it for a while, then freezes the moment.
import { loadHeroCar } from '../../vehicles.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { createWorldMap } from '../core/worldMap.js'
import { createColliders } from '../core/colliders.js'
import { createCar, TUNINGS } from '../cars/drive.js'
import { createEffects } from '../cars/effects.js'

const JUMP = { x: -393.2, z: -211.48, heading: 6.24 } // A natural crest north of the lake.
const SLOPE = { x: 359.15, z: -1067.57, heading: 4.42 } // Grass falling away 19 degrees to one side.

/** The old model lists plain wheel objects and is not centred between its axles: bring it to the shape of the contract. */
function adapt(group, THREE) {
  const inner = group.children[0], at = new THREE.Vector3()
  group.updateMatrixWorld(true)
  const spots = group.userData.wheels.map(node => ({ node, ...node.getWorldPosition(at) }))
  const fronts = spots.filter(s => /_f/.test(s.node.name)), rears = spots.filter(s => /_r/.test(s.node.name))
  const front = (fronts[0].z + fronts[1].z) / 2, rear = (rears[0].z + rears[1].z) / 2, box = new THREE.Box3().setFromObject(group)
  inner.position.z -= (front + rear) / 2
  Object.assign(group.userData, {
    dims: { length: box.max.z - box.min.z, width: 1.95, height: box.max.y, wheelbase: rear - front, track: Math.abs(fronts[0].x - fronts[1].x), wheelRadius: fronts[0].y },
    wheels: spots.map(({ node, x }) => ({ spin: node, steer: node, front: /_f/.test(node.name), left: x < 0, radius: node.position.y })),
    brakeLights: group.userData.rearLights,
  })
  return group
}

function ribbon(THREE, map, road, from, to, lift, material) {
  const place = [], uv = [], index = []
  for (let i = 0; i <= road.segments; i++) for (const side of [from, to]) {
    const p = map.roadPose(road, i * road.step - (road.closed && i === road.segments ? .001 : 0), side, {})
    place.push(p.x, p.y + lift, p.z); uv.push(side / 8, i * road.step / 8)
  }
  for (let i = 0; i < road.segments; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(place, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geometry.setIndex(index); geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, material); mesh.receiveShadow = true
  return mesh
}

export default async ({ THREE, scene, camera, renderer }) => {
  const map = createWorldMap(), colliders = createColliders()
  const texture = async (url, repeat) => { const t = await new THREE.TextureLoader().loadAsync(url); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t }
  const [asphalt, soil] = await Promise.all([texture('/textures/asphalt-hd.png', 1), texture('/textures/mountain-ground-hd.png', 420)])
  const land = new THREE.PlaneGeometry(map.size, map.size, map.n, map.n).rotateX(-Math.PI / 2), points = land.attributes.position
  for (let i = 0; i < points.count; i++) points.setY(i, map.heights[i])
  // Same diagonal as the height field, so the wheels meet the drawn ground.
  const faces = []
  for (let j = 0; j < map.n; j++) for (let i = 0; i < map.n; i++) { const a = j * map.side + i, b = a + 1, c = a + map.side, d = c + 1; faces.push(a, c, b, b, c, d) }
  land.setIndex(faces); land.computeVertexNormals()
  const ground = new THREE.Mesh(land, new THREE.MeshStandardMaterial({ map: soil, color: 0xb9c79a, roughness: 1 })); ground.receiveShadow = true
  scene.background = new THREE.Color(0xa9bfcd); scene.fog = new THREE.Fog(0xa9bfcd, 250, 2400)
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .45
  const sun = new THREE.DirectionalLight(0xffe9c8, 3.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = .03; sun.shadow.bias = -.0002
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 90 })
  scene.add(ground, sun, sun.target, new THREE.HemisphereLight(0xcfe2f2, 0x6b6a52, .7))
  const tar = new THREE.MeshStandardMaterial({ map: asphalt, roughness: .92 }), paint = new THREE.MeshStandardMaterial({ color: 0xe8e6da, roughness: .8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })
  for (const road of map.roads) {
    scene.add(ribbon(THREE, map, road, -road.halfWidth, road.halfWidth, 0, tar))
    for (const x of [-road.halfWidth + .35, 0, road.halfWidth - .35]) scene.add(ribbon(THREE, map, road, x - .07, x + .07, .006, paint))
  }

  for (const area of map.areas) {
    const slab = new THREE.Mesh(new THREE.PlaneGeometry(area.hx * 2, area.hz * 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xa9aaa6, map: asphalt.clone(), roughness: .9 }))
    slab.material.map.repeat.set(area.hx / 4, area.hz / 4); slab.position.set(area.x, area.y, area.z); slab.receiveShadow = true; scene.add(slab)
  }
  const group = adapt(await loadHeroCar(), THREE), { dims } = group.userData, effects = createEffects({ scene, map }), rail = new THREE.Group()
  scene.add(group, rail); group.userData.paint.color.set('#b3121d')
  let car
  const emit = (type, data) => { if (type === 'impact') effects.sparks(data.x, data.y, data.z, data.nx, data.nz, Math.min(1, data.speed / 14 + (data.scrape || 0) / 60), data.body.vx, data.body.vz) }
  /** Starts somewhere, then drives for some frames. drive(i) returns the input of frame i. */
  function play({ x, z, heading, speed = 0, tuning = 'super', frames, drive }) {
    effects.clear(); car = createCar({ map, colliders, emit, dims, tuning: TUNINGS[tuning] }); car.place(x, z, heading, speed)
    for (let i = 0; i < frames; i++) { car.update(1 / 60, { throttle: 0, brake: 0, steer: 0, handbrake: false, boost: false, ...drive(i, car) }); effects.follow(car, 1 / 60); effects.update(1 / 60) }
    car.applyTo(group)
    let off = 0
    for (const w of car.wheels) if (w.grounded) off = Math.max(off, Math.abs(w.wy - map.heightAt(w.wx, w.wz)))
    console.log(`# ${(car.speed * 3.6).toFixed(0)} km/h, ${car.surface}, slip ${car.slip.toFixed(2)}, lean ${(car.bodyRoll * 57.3).toFixed(1)}/${(car.bodyPitch * 57.3).toFixed(1)} deg, wheels ${car.wheels.map(w => (w.compression * 100).toFixed(0)).join(' ')} cm, furthest wheel off the ground ${(off * 1000).toFixed(0)} mm, health ${car.health.toFixed(0)}`)
  }
  /** Camera at right, up, back of the car, looking at a point given the same way. */
  function film(right, up, back, tr = 0, tu = .6, tb = 0, fov = 40) {
    const c = Math.cos(car.heading), s = Math.sin(car.heading), spot = (r, b) => [car.x + c * r - s * b, car.z + s * r + c * b]
    const [x, z] = spot(right, back), [ax, az] = spot(tr, tb)
    camera.fov = fov; camera.updateProjectionMatrix(); camera.position.set(x, Math.max(car.y + up, map.heightAt(x, z) + .25), z); camera.lookAt(ax, car.y + tu, az)
    sun.position.set(car.x - 26, car.y + 34, car.z - 18); sun.target.position.set(car.x, car.y, car.z)
  }
  const onRoad = (id, s, lateral = 0) => { const { x, z, heading } = map.roadPose(id, s, lateral, {}); return { x, z, heading } }
  function barrier(id, s, lateral, length) {
    const p = map.roadPose(id, s, lateral, {}), steel = new THREE.MeshStandardMaterial({ color: 0xaab2b6, metalness: .8, roughness: .4 })
    colliders.addBox({ x: p.x, z: p.z, hx: .08, hz: length / 2, heading: p.heading, minY: p.y - 1, maxY: p.y + .85, tag: 'rail' })
    const beam = new THREE.Mesh(new THREE.BoxGeometry(.1, .32, length), steel); beam.position.set(p.x, p.y + .58, p.z); beam.rotation.y = -p.heading; beam.castShadow = beam.receiveShadow = true; rail.add(beam)
    for (let d = -length / 2; d <= length / 2; d += 3) { const post = new THREE.Mesh(new THREE.BoxGeometry(.12, .8, .12), steel); post.position.set(p.x - Math.sin(p.heading) * d, p.y + .36, p.z + Math.cos(p.heading) * d); rail.add(post) }
  }
  barrier('highway', 2600, 9.1, 60)
  /** Follows the right-hand lane with the keyboard rules of the game: a share of the grip, not an angle. */
  const lane = (id, dir, gas) => () => {
    const here = map.nearestRoad(car.x, car.z), p = map.roadPose(id, here.s + (4 + car.speed * .4) * dir, map.laneOffset(id, 0, dir), {}), dx = p.x - car.x, dz = p.z - car.z
    const side = dx * Math.cos(car.heading) + dz * Math.sin(car.heading), front = dx * Math.sin(car.heading) - dz * Math.cos(car.heading)
    return { steer: 2 * side / (side * side + front * front) / Math.min(11 / Math.max(1, car.speed ** 2), .26), throttle: gas }
  }
  const apron = { x: 372, z: 1402, heading: 1.45, speed: 24, tuning: 'muscle' }
  const hairpin = 968, slide = { ...onRoad('highway', 3000, -7), speed: 25 }
  const drift = frames => play({ ...slide, frames, drive: i => i < 34 ? { steer: 1, handbrake: true } : { steer: i < 60 ? 1 : .8, throttle: 1 } })
  const shots = {
    still: () => { play({ ...onRoad('highway', 2400, 3), frames: 60, drive: () => ({}) }); film(-3.6, .75, -5.2, 0, .5, 0, 36) },
    corner: () => { play({ ...onRoad('pass', hairpin, map.laneOffset('pass', 0, 1)), speed: 13.2, frames: 128, drive: lane('pass', 1, .35) }); film(-3.6, .8, -5.6, 0, .5, 0, 38) },
    drift: () => { drift(118); film(5.6, 1.5, -5.6, -.6, .6, 1.2, 46) },
    driftrear: () => { drift(118); film(-1.5, 2.6, 9.5, 0, .5, -1, 50) },
    marks: () => { play({ ...apron, frames: 230, drive: i => i < 34 ? { steer: -1, handbrake: true } : { steer: i < 170 ? -1 : 0, throttle: 1 } }); film(9, 8, 20, 6, 0, 4, 50) },
    brake: () => { play({ ...onRoad('highway', 2400, 3), speed: 50, frames: 62, drive: i => ({ brake: i > 20 ? 1 : 0 }) }); film(5.4, .55, -.6, 0, .55, 0, 42) },
    launch: () => { play({ ...onRoad('highway', 2400, 3), tuning: 'muscle', frames: 70, drive: () => ({ throttle: 1, boost: true }) }); film(-3.6, 1.1, 6, 0, .5, .6, 42) },
    jump: () => { play({ ...JUMP, speed: 38, frames: 48, drive: () => ({ throttle: .8 }) }); film(7.5, .2, -2.5, 0, .4, 0, 44) },
    landing: () => { play({ ...JUMP, speed: 38, frames: 93, drive: () => ({ throttle: .8 }) }); film(6, .9, -3.6, 0, .4, 0, 44) },
    scrape: () => { const p = onRoad('highway', 2580, 6.9); play({ ...p, heading: p.heading + .1, speed: 40, frames: 34, drive: () => ({ throttle: .8, steer: .5 }) }); film(-4.4, 1.3, 5.4, .8, .5, -.6, 46) },
    crash: () => { const p = onRoad('highway', 2596, 0); play({ ...p, heading: p.heading + .75, speed: 58, frames: 46, drive: () => ({}) }); film(-6.5, 1.6, 5.5, 0, 1, 0, 50) },
    slope: () => { play({ ...SLOPE, speed: 12, frames: 70, drive: () => ({ throttle: .4 }) }); film(0, 1.1, -7.5, 0, .6, 0, 38) },
    grass: () => { play({ ...SLOPE, speed: 24, frames: 60, drive: i => ({ throttle: 1, steer: i > 20 ? 1 : 0 }) }); film(4.6, 1.4, 7.4, 0, .5, 0, 46) },
  }
  return { shots }
}
