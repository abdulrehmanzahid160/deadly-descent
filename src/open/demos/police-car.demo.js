// The police car from all sides, next to the hero car for scale, and three of them at dusk. ?glow=0 hides the glow.
import { loadHeroCar } from '../../vehicles.js'
import { loadPoliceModel } from '../cars/model-police.js'

export default async ({ THREE, scene, camera, params, studio }) => {
  const { sun, floor } = studio(), hero = await loadHeroCar(), car = await loadPoliceModel(), more = [car.userData.make(), car.userData.make()], cars = [car, ...more]
  scene.add(car, hero, ...more)
  if (params.get('glow') === '0') for (const c of cars) c.userData.glow.visible = false
  const box = new THREE.Box3(), size = new THREE.Vector3(), lowest = c => c.userData.wheels.map(w => +box.setFromObject(w.spin).min.y.toFixed(4))
  car.updateMatrixWorld(true); box.makeEmpty()
  for (const child of car.children) if (child.name !== 'glow') box.expandByObject(child)
  box.getSize(size)
  console.log(`# size ${size.toArray().map(v => v.toFixed(2))} centre z ${((box.min.z + box.max.z) / 2).toFixed(3)} tyres at ${lowest(car)} wheels ${car.userData.wheels.map(w => (w.front ? 'F' : 'R') + (w.left ? 'L' : 'R')).join(' ')}`)
  let siren = false, clock = 0, frozen = null
  const sky = scene.background.clone()
  function set({ night = 0, on = false, brake = false, at = null, trio = false, scale = false, steer = 0 }) {
    siren = on; frozen = at; hero.visible = scale; more.forEach(c => { c.visible = trio })
    hero.position.set(2.6, 0, 0)
    car.position.set(0, 0, 0); car.rotation.y = 0
    if (trio) { car.position.set(-.6, 0, -1); car.rotation.y = .12; more[0].position.set(3.4, 0, 3.4); more[0].rotation.y = .3; more[1].position.set(-4.6, 0, 4.6); more[1].rotation.y = -.08 }
    scene.background.copy(sky).lerp(new THREE.Color(0x141c30), night); scene.environmentIntensity = .6 - night * .52
    sun.intensity = 3 - night * 2.93; floor.material.color.set(night ? 0x3a3d40 : 0x6c7276)
    for (const c of cars) {
      c.userData.headLights.emissiveIntensity = .3 + night * 5; c.userData.brakeLights.emissiveIntensity = brake ? 5 : .5 + night
      for (const w of c.userData.wheels) { if (w.steer) w.steer.rotation.y = steer; w.spin.rotation.x = .4 }
    }
  }
  const look = (x, y, z, tx = 0, ty = .7, tz = 0, fov = 38) => { camera.fov = fov; camera.updateProjectionMatrix(); camera.position.set(x, y, z); camera.lookAt(tx, ty, tz) }
  return {
    update(dt) { clock += dt; cars.forEach((c, i) => c.userData.setSiren(siren, frozen === null ? clock + i * .37 : frozen + i * .13)) },
    shots: {
      front: () => { set({ steer: .35 }); look(-4.6, 1.7, -6) },
      side: () => { set({}); look(-8.4, 1.15, 0, 0, .75, 0, 36) },
      rear: () => { set({ on: true, brake: true, at: .02 }); look(4.3, 2.2, 6.2) },
      top: () => { set({ on: true, at: .28 }); look(-2.5, 7, 6.5, 0, .5, 0, 40) },
      scale: () => { set({ scale: true }); look(1.3, 2.1, -9, 1.3, .6, 0, 40) },
      close: () => { set({}); look(-3.1, 1.25, -2.6, -.6, .75, -.6, 40) },
      dusk: () => { set({ night: 1, on: true, trio: true, at: .02 }); look(-2.5, 2.1, -10.5, -.4, .9, 0, 42) },
    },
  }
}
