import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { createTraffic as oldCar } from '../../vehicles.js'
import { createWorldMap } from '../core/worldMap.js'
import { createColliders } from '../core/colliders.js'
import { createTraffic } from '../traffic/traffic.js'

/** Stand-ins with the shape of loadTrafficModels(), used until cars/models.js is there. */
const standIns = () => [['sedan', 4.4, 1.94, 1.45], ['pickup', 4.4, 1.94, 1.74], ['truck', 4.7, 2.12, 2.25]].map(([id, length, width, height]) => {
  const dims = { length, width, height, wheelbase: 2.76, track: 1.9, wheelRadius: .37 }
  return { id, dims, make: color => { const g = oldCar(id, color); g.userData.dims = dims; g.userData.brakeLights = g.userData.rearLights; return g } }
})

export default async ({ THREE, scene, camera, renderer, params }) => {
  const map = createWorldMap(), colliders = createColliders()
  const path = '/src/open/cars/models.js', real = params.get('old') ? null : await import(/* @vite-ignore */ path).catch(() => null)
  const models = real?.loadTrafficModels ? await real.loadTrafficModels() : standIns()
  console.log(`# models: ${models.map(m => m.id).join(' ')}`)

  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture
  const geo = new THREE.PlaneGeometry(map.size, map.size, map.n, map.n).rotateX(-Math.PI / 2), pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) pos.setY(i, map.heights[i])
  geo.computeVertexNormals()
  const land = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x66744a, roughness: 1 })); land.receiveShadow = true
  const sky = new THREE.HemisphereLight(0xcfe2ff, 0x5c6248, 1), sun = new THREE.DirectionalLight(0xfff0d8, 3)
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = .04; Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 300 })
  scene.add(land, sky, sun, sun.target); scene.fog = new THREE.Fog(0, 200, 1500)
  const strip = (road, from, to, lift, material, dash = 0) => {
    const p = [], index = []
    for (let i = 0; i < road.segments * 2; i++) {
      if (dash && i % dash) continue
      for (const [s, t] of [[i, from], [i, to], [i + 1, from], [i + 1, to]]) { const q = map.roadPose(road, Math.min(road.length - .001, s * road.step / 2), t); p.push(q.x, q.y + lift, q.z) }
      const k = p.length / 3 - 4; index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(index); g.computeVertexNormals()
    const mesh = new THREE.Mesh(g, material); mesh.receiveShadow = true; scene.add(mesh)
  }
  const tar = new THREE.MeshStandardMaterial({ color: 0x3b3d40, roughness: .92, side: THREE.DoubleSide }), white = new THREE.MeshStandardMaterial({ color: 0xd8d8d0, roughness: .8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })
  for (const road of map.roads) {
    strip(road, -road.halfWidth, road.halfWidth, .0 + map.roads.indexOf(road) * .002, tar)
    const edge = road.halfWidth - road.shoulder
    strip(road, edge, edge + .15, .025, white); strip(road, -edge - .15, -edge, .025, white)
    if (road.lanes > 1) { strip(road, -.3, -.15, .025, white); strip(road, .15, .3, .025, white); for (const k of [-1, 1]) strip(road, k * (road.median / 2 + road.laneWidth) - .07, k * (road.median / 2 + road.laneWidth) + .07, .025, white, 4) } else strip(road, -.07, .07, .025, white, 3)
  }

  const count = Number(params.get('count')) || 22, events = {}
  const traffic = createTraffic({ scene, map, colliders, emit: type => { events[type] = (events[type] || 0) + 1 }, models, count })
  const ram = oldCar('sedan', '#c41e2a'); ram.visible = false; scene.add(ram)
  const body = { kind: 'car', x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, yawRate: 0, hl: 2.2, hw: .97, height: 1.4, mass: 1500 }
  const player = { mode: 'car', body, x: 0, y: 0, z: 0, vx: 0, vz: 0, speed: 0, parked: [] }
  let night = 0
  function light(value) {
    night = value
    const day = new THREE.Color(0xa9c3d6), dusk = new THREE.Color(0x1b2436), tone = day.lerp(dusk, value)
    scene.background = tone; scene.fog.color.copy(tone); sky.intensity = 1.1 - value * .9; sun.intensity = 3 - value * 2.75; scene.environmentIntensity = .55 - value * .47
  }
  function sit(x, z, heading, v = 0) {
    Object.assign(body, { x, z, y: map.heightAt(x, z), heading, vx: Math.sin(heading) * v, vz: -Math.cos(heading) * v, yawRate: 0 })
    show()
  }
  function show() {
    Object.assign(player, { x: body.x, y: body.y, z: body.z, vx: body.vx, vz: body.vz, speed: Math.hypot(body.vx, body.vz) })
    ram.position.set(body.x, body.y, body.z); ram.rotation.y = -body.heading
    sun.target.position.set(body.x, body.y, body.z); sun.position.set(body.x - 90, body.y + 110, body.z - 50)
  }
  function run(seconds, move) { for (let i = 0; i < seconds * 60; i++) { move?.(1 / 60); show(); traffic.update(1 / 60, player, night) } }
  /** Lets time pass until a stretch of highway is busy. */
  function until(from, to, wanted) { for (let i = 0; i < 900 && traffic.cars.filter(c => c.mode === 'lane' && c.road.id === 'highway' && c.s > from && c.s < to).length < wanted; i++) run(.1) }
  function gather(x, z, r, wanted) { for (let i = 0; i < 2400 && traffic.cars.filter(c => Math.hypot(c.x - x, c.z - z) < r).length < wanted; i++) run(.1) }
  /** What the traffic alone costs, shadow pass included. */
  function cost() {
    let calls = 0, triangles = 0
    scene.traverse(o => { const n = o.isInstancedMesh ? o.count : o.geometry?.instanceCount; if (n > 0 && n < 1e4 && o.visible) { const passes = o.castShadow ? 2 : 1; calls += passes; triangles += passes * n * (o.geometry.index || o.geometry.attributes.position).count / 3 } })
    console.log(`# traffic alone: ${calls} calls, ${Math.round(triangles)} triangles, ${traffic.cars.length} cars`)
  }
  function look(from, to) { camera.position.set(from.x, from.y, from.z); camera.lookAt(to.x, to.y, to.z) }
  const spot = (road, s, t, up = 0) => { const p = map.roadPose(road, s, t); return { x: p.x, y: p.y + up, z: p.z, heading: p.heading } }
  function scenario(road, s, t, value) { light(value); traffic.reset(); ram.visible = false; const p = spot(road, s, t); sit(p.x, p.z, p.heading) }
  return {
    shots: {
      flow() { scenario('highway', 1500, 40, 0); run(20); until(1495, 1600, 5); look(spot('highway', 1484, 12.5, 4.2), spot('highway', 1560, 0, 0)) },
      near() {
        scenario('highway', 1500, 40, 0); run(20); until(1480, 1540, 2)
        const c = traffic.cars.filter(o => o.road.id === 'highway' && o.dir > 0).sort((p, q) => Math.abs(p.s - 1500) - Math.abs(q.s - 1500))[0]
        look(spot('highway', c.s + 7, 10, 1.5), { x: c.x, y: c.y + .7, z: c.z })
      },
      town() { scenario('avenue', 1015, 45, 0); run(20); gather(500, 250, 24, 3); look(spot('avenue', 986, 15, 12), spot('avenue', 1018, 0, 0)) },
      pass() { scenario('pass', 640, 30, 0); run(20); const p = spot('pass', 760, 0); gather(p.x, p.z, 45, 1); look(spot('pass', 700, 26, 26), spot('pass', 900, 0, 0)) },
      dusk() { scenario('highway', 1500, 40, .92); run(20); until(1495, 1590, 5); look(spot('highway', 1484, 9, 2.6), spot('highway', 1560, -1, .5)); cost() },
      siren() {
        scenario('highway', 1500, 40, .75); run(20); until(1500, 1600, 3)
        const unit = traffic.newUnit(), at = { s: 1420 }
        traffic.units.push(unit)
        run(3.6, dt => { at.s += 34 * dt; const p = spot('highway', at.s, 2.4); Object.assign(unit, p, { vx: Math.sin(p.heading) * 34, vz: -Math.cos(p.heading) * 34 }) })
        look(spot('highway', at.s - 22, 3, 7), spot('highway', at.s + 30, 4, 0)); traffic.units.length = 0
      },
      crash() {
        // The player's car slides broadside into the lane, too late for anyone to stop.
        scenario('highway', 1500, 40, 0); ram.visible = true
        traffic.place('highway', 1, 1, 1500, 25); traffic.place('highway', 1, 0, 1488, 27); traffic.place('highway', 1, 1, 1470, 25)
        run(.1); const p = spot('highway', 1522, 5.4); sit(p.x, p.z, p.heading + 1.3)
        run(3.2, dt => { const drag = Math.max(0, 1 - dt * 1.6); body.x += body.vx * dt; body.z += body.vz * dt; body.heading += body.yawRate * dt; body.vx *= drag; body.vz *= drag; body.yawRate *= drag; body.y = map.heightAt(body.x, body.z) })
        look({ x: body.x - 11, y: body.y + 6, z: body.z + 13 }, { x: body.x, y: body.y, z: body.z })
        console.log(`# ${JSON.stringify(events)} ${traffic.cars.slice(0, 3).map(c => c.mode)}`)
      },
    },
    update(dt) { show(); traffic.update(dt, player, night) },
  }
}
