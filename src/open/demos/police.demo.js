// Police chase at dusk on bare land. Shots: patrol (waiting car), chase, boxed (player stopped), block (road block), pass, behind.
// ?night=0..1 sets the darkness.
import { createWorldMap } from '../core/worldMap.js'
import { createColliders } from '../core/colliders.js'
import { createNetwork } from '../traffic/network.js'
import { createPolice } from '../traffic/police.js'
import { createBot } from '../traffic/police-bot.js'
import { flash } from '../traffic/police-glow.js'
import { box, createTraffic as oldCar, loadHeroCar } from '../../vehicles.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

/** White and blue stand-in with a light bar, used until cars/models.js can load a real one. */
function standIn(THREE) {
  const car = oldCar('sedan', '#e8ecef'), blue = new THREE.MeshStandardMaterial({ color: 0x123c86, roughness: .35, metalness: .3 })
  for (const side of [-1, 1]) car.add(box(.03, .3, 2.7, blue, side * .965, .74, .1))
  car.add(box(1.5, .03, .9, blue, 0, .93, -1.4))
  const lamps = [0xff1810, 0x1850ff].map((color, i) => { const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .2 }); car.add(box(.56, .12, .24, m, i ? .32 : -.32, 1.55, .05, .04)); return m })
  car.userData.setSiren = (on, time) => lamps.forEach((m, i) => { m.emissiveIntensity = on ? flash(time, i) * 9 : .1 })
  return car
}

export default async ({ THREE, scene, camera, renderer, params }) => {
  const map = createWorldMap(), colliders = createColliders(), network = createNetwork(map), night = Number(params.get('night') ?? .6)
  const path = '/src/open/cars/models.js', real = await import(/* @vite-ignore */ path).catch(() => null)
  const model = await real?.loadPoliceModel?.().catch(() => null), hero = await loadHeroCar()
  console.log(`# police model: ${model ? 'real' : 'stand-in'}`)
  let used = false
  const makeModel = () => { if (!model) return standIn(THREE); if (!used) { used = true; return model } return model.userData.make?.() || model.clone(true) }

  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .5 - night * .4
  const tone = new THREE.Color(0x9db4c6).lerp(new THREE.Color(0x202a3d), night)
  scene.background = tone; scene.fog = new THREE.Fog(tone, 120, 1300)
  const geo = new THREE.PlaneGeometry(map.size, map.size, map.n, map.n).rotateX(-Math.PI / 2), pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) pos.setY(i, map.heights[i])
  geo.computeVertexNormals()
  const land = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x5c6a45, roughness: 1 })), sun = new THREE.DirectionalLight(0xffc89a, 2.6 - night * 1.8)
  land.receiveShadow = true; sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = .04
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 260 })
  scene.add(land, sun, sun.target, new THREE.HemisphereLight(0xb9cdf0, 0x3f4638, 1 - night * .5), hero)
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
  const tar = new THREE.MeshStandardMaterial({ color: 0x34363a, roughness: .9, side: THREE.DoubleSide }), white = new THREE.MeshStandardMaterial({ color: 0xd8d8d0, roughness: .8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })
  for (const road of map.roads) {
    strip(road, -road.halfWidth, road.halfWidth, map.roads.indexOf(road) * .002, tar)
    const edge = road.halfWidth - road.shoulder, middle = road.median / 2 + road.laneWidth
    strip(road, edge, edge + .15, .025, white); strip(road, -edge - .15, -edge, .025, white)
    if (road.lanes > 1) { for (const k of [-.3, .15]) strip(road, k, k + .15, .025, white); for (const k of [-middle, middle]) strip(road, k - .07, k + .07, .025, white, 4) } else strip(road, -.07, .07, .025, white, 3)
  }

  let police = null, bot = null
  const follow = { back: 11, up: 3.4, side: 0, ahead: 14, x: null, z: null }
  const STEP = 1 / 60
  function step(dt) { bot.update(dt); police.update(dt, bot.player, night); bot.publish() }
  function look() {
    const { body } = bot, s = Math.sin(body.heading), c = Math.cos(body.heading), at = (on, right, up) => [body.x + s * on + c * right, body.y + up, body.z - c * on + s * right]
    hero.position.set(body.x, body.y, body.z); hero.rotation.set(body.pitch, -body.heading, -body.roll, 'YXZ')
    if (follow.x !== null) return
    camera.position.set(...at(-follow.back, follow.side, follow.up)); camera.lookAt(...at(follow.ahead, follow.side * .2, 1))
    sun.position.set(body.x - 90, body.y + 70, body.z - 60); sun.target.position.set(body.x, body.y, body.z)
  }
  function begin(start, view) {
    police?.destroy(); Object.assign(follow, { back: 11, up: 3.4, side: 0, ahead: 14, x: null }, view)
    police = createPolice({ scene, map, colliders, emit() {}, traffic: null, makeModel }); bot = createBot(map, network, start); bot.want = start.speed
  }
  const run = (seconds, until) => { for (let t = 0; t < seconds && !until?.(); t += STEP) step(STEP) ; look() }
  const pack = (n, v, gap = 13) => { for (let i = 0; i < n; i++) police.place(bot.road, bot.s - 16 - i * gap, { lateral: bot.road.lanes > 1 ? (i % 2 ? 6 : 2.4) : 1.75, v }) }
  const aim = (from, to) => { camera.position.set(...from); camera.lookAt(...to); follow.x = 0; sun.position.set(to[0] - 90, to[1] + 70, to[2] - 60); sun.target.position.set(...to) }
  camera.fov = 52; camera.near = .2; camera.updateProjectionMatrix()
  const shots = {
    patrol() { begin({ s: 1400, speed: 20, lane: 1 }); const u = police.place('highway', 1440, { lateral: 9.4, role: 'post' }); run(.2); const p = map.roadPose('highway', 1431, 3); aim([p.x, p.y + 1.7, p.z], [u.x, u.y + .7, u.z]) },
    chase() { begin({ s: 1200, speed: 46, lane: 0 }, { back: -13, up: 2.1, side: 2.6, ahead: -12 }); pack(4, 46); police.provoke(3); run(6) },
    behind() { begin({ s: 2600, speed: 40, lane: 0 }, { back: 24, up: 6.5, ahead: 12 }); pack(5, 40); police.provoke(3); run(7) },
    boxed() { begin({ s: 1500, speed: 32, lane: 1 }, { back: 11, up: 5.5, side: 7, ahead: 0 }); pack(4, 32); police.provoke(3); run(2); bot.want = 0; run(12, () => police.state.busted > .6) },
    block() { begin({ s: 5600, speed: 45, lane: 0 }, { back: 9, up: 3 }); pack(1, 40); police.provoke(5); run(.1); police.placeBlock(); const b = police.units.find(u => u.role === 'block'); run(14, () => b && Math.hypot(b.x - bot.body.x, b.z - bot.body.z) < 48) },
    pass() { begin({ id: 'pass', s: 330, speed: 14 }, { back: -14, up: 3.6, side: -2, ahead: -10 }); bot.want = 20; pack(3, 13); police.provoke(3); run(9) },
  }
  shots.chase()
  return { shots, update(dt) { step(dt); if (follow.x === null) look() } }
}
