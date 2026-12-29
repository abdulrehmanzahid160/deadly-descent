import { loadHeroCar } from '../../vehicles'
import { loadTrafficModels } from '../cars/model-traffic.js'
import { createFleet } from '../traffic/fleet.js'

const COLORS = ['#7c858b', '#e0a21a', '#8d2020', '#23405e', '#1b1f23', '#d9dcdc', '#4b5966', '#2d6170']
export default async ({ THREE, scene, camera, studio }) => {
  const { sun } = studio(), models = await loadTrafficModels(), hero = await loadHeroCar(), row = new THREE.Group(), moving = []
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24 }); sun.shadow.camera.updateProjectionMatrix()
  let x = 0
  models.forEach((model, i) => {
    const car = model.make(COLORS[i % COLORS.length]); x += model.dims.width / 2 + .55; car.position.x = x; x += model.dims.width / 2 + .55
    row.add(car)
    const box = new THREE.Box3().setFromObject(car), size = box.getSize(new THREE.Vector3()); let triangles = 0, calls = 0
    car.traverse(o => { if (o.isMesh) { calls++; triangles += o.geometry.index.count / 3 } })
    console.log(`# ${model.id} ${size.toArray().map(v => v.toFixed(2)).join(' x ')} lowest ${box.min.y.toFixed(3)} ${triangles} triangles ${calls} meshes`)
  })
  row.children.forEach(car => { car.position.x -= x / 2 })
  hero.position.x = -x / 2 - 1.2; row.add(hero); scene.add(row) // For scale.

  const fleet = createFleet({ scene, models }), cars = []
  let night = 0
  const show = (which, dark = 0) => {
    night = dark; row.visible = which === 'row'; moving.length = 0
    cars.length = 0; if (which === 'fleet') for (let i = 0; i < 25; i++) {
      const model = (i * 3) % models.length, { dims } = models[model], lane = i % 4
      cars.push({ x: [-5.4, -1.8, 1.8, 5.4][lane], y: 0, z: -Math.floor(i / 4) * 13 - lane * 2.5, heading: lane < 2 ? Math.PI : 0, pitch: 0, roll: 0, speed: 14, v: 14, yawRate: 0, pull: 0, mode: 'lane', lean: 0, dive: 0, spin: i, steer: 0,
        model, dims, hl: dims.length / 2, hw: dims.width / 2, heavy: dims.length > 5.6, color: COLORS[(i * 5) % 8], braking: i % 3 === 0, blink: 0, hazard: false, reversing: false })
    }
    scene.environmentIntensity = dark ? .05 : .6; sun.intensity = dark ? .08 : 3; scene.background.set(dark ? 0x05070b : 0x9fb0ba)
  }
  const look = (from, to) => { camera.position.set(...from); camera.lookAt(...to) }
  const near = (i, dx, dz, y = 1.15, h = .75) => { const c = row.children[i].position; look([c.x + dx, y, c.z + dz], [c.x, h, c.z]) }
  return {
    update(dt) { fleet.update(dt, cars, camera.position, night); for (const { spin } of moving) spin.rotation.x -= dt * 9 },
    shots: {
      frontA: () => { show('row'); look([-9.5, 2.4, -11.5], [-7, .5, 0]) },
      frontB: () => { show('row'); look([4.5, 2.6, -13], [6.2, .7, 0]) },
      rearA: () => { show('row'); look([-9, 2.4, 11.5], [-6.5, .5, 0]) },
      rearB: () => { show('row'); look([3.5, 2.6, 14], [6, .7, 0]) },
      bus: () => { show('row'); near(7, -2.2, -11, 1.4, 1.2) },
      driver: () => { show('row'); near(0, -2.6, -5.2) },
      driverRear: () => { show('row'); near(4, 3.2, 6.2) },
      wheels: () => { show('row'); for (const w of row.children[0].userData.wheels) { w.spin.rotation.x = -.7; if (w.steer) w.steer.rotation.y = .5; moving.push(w) } near(0, -2.4, -2.6, .8, .5) },
      fleet: () => { show('fleet'); look([1.8, 1.5, 9], [0, .9, -30]) },
      night: () => { show('fleet', 1); look([1.8, 1.5, 9], [0, .9, -30]) },
    },
  }
}
