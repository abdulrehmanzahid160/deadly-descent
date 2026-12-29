import { loadHeroCar } from '../../vehicles.js'
import { createHelicopter, createPlane } from '../aircraft/index.js'
import { createColliders } from '../core/colliders.js'

export default async ({ THREE, scene, camera, studio }) => {
  const { sun } = studio()
  // A flat, dry world: enough for the simulation, so the shots show real attitudes.
  const flat = { lake: { y: -50 }, groundAt: (x, z, out) => Object.assign(out, { y: 0, surface: 'asphalt', road: null, area: true }), heightAt: () => 0, normalAt: (x, z, out) => Object.assign(out, { x: 0, y: 1, z: 0 }) }
  const world = { map: flat, colliders: createColliders(), emit() {} }
  const [heli, plane, car] = await Promise.all([createHelicopter(world), createPlane(world), loadHeroCar()])
  scene.add(heli.model, plane.model, car)
  const fly = (body, seconds, input) => { for (let i = 0; i < seconds * 60; i++) body.update(1 / 60, input) }
  function stage({ heliAt, planeAt, carAt, night = 0 }, eye, at) {
    for (const [body, spot] of [[heli, heliAt], [plane, planeAt]]) { body.model.visible = !!spot; body.setNight(night); if (spot) { body.place(spot[0], spot[1], spot[2] || 0); body.applyToModel() } }
    car.visible = !!carAt; if (carAt) { car.position.set(carAt[0], 0, carAt[1]); car.rotation.y = -(carAt[2] || 0) }
    sun.intensity = 3 * (1 - night * .97); scene.environmentIntensity = .6 * (1 - night * .92); scene.background.set(night ? 0x0a1018 : 0x9fb0ba)
    camera.position.set(...eye); camera.lookAt(...at)
  }
  /** Flies the aircraft, then moves the result over the studio floor and looks at it. */
  function inAir(body, height, run, eye, at) {
    const spot = [0, 0, 0]
    stage(body === heli ? { heliAt: spot } : { planeAt: spot }, eye, at)
    run(); body.x = body.z = 0; body.y = height; body.heading = 0; body.altitude = height; body.applyToModel()
  }
  const inside = (body, tilt) => { camera.position.copy(body.model.localToWorld(new THREE.Vector3(body.seat.x, body.seat.y, body.seat.z))); camera.quaternion.copy(body.model.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, 0, 0))) }
  const one = [0, 0, 0], H = { heliAt: one }, P = { planeAt: one }
  return {
    shots: {
      scale: () => stage({ heliAt: [-6.5, 0, .5], planeAt: [6, .5, -.35], carAt: [0, -4.5, .3] }, [1.5, 2.6, -16], [0, 1.4, 0]),
      heliFront: () => stage(H, [5, 2, -7.4], [0, 1.6, 0]), heliRear: () => stage(H, [-6.5, 3, 9], [0, 1.7, 1]), heliClose: () => stage(H, [2.6, 1.9, -4.6], [0, 1.4, -1.4]),
      heliPit: () => { stage(H, one, [0, 0, -1]); fly(heli, 5, {}); heli.applyToModel(); inside(heli, -.12) },
      heliHover: () => inAir(heli, 3.2, () => { fly(heli, 7, { lift: 1 }); fly(heli, 4, {}) }, [7, 3.4, -9], [0, 4.6, 0]),
      planeFront: () => stage(P, [5.5, 1.9, -6.4], [0, 1.1, 0]), planeRear: () => stage(P, [-5.5, 2.6, 8], [0, 1, .6]), planeClose: () => stage(P, [-2.6, 2.2, -2.6], [0, 1.2, 0]), planeTop: () => stage(P, [3, 9, -5], [0, .8, .6]),
      planePit: () => { stage(P, one, [0, 0, -1]); fly(plane, 3, {}); plane.applyToModel(); inside(plane, -.2) },
      planeBank: () => inAir(plane, 7, () => { plane.y = 200; plane.vz = -60; plane.throttle = .8; plane.engine = 1; fly(plane, 2, {}); fly(plane, .9, { roll: 1 }) }, [7, 5.5, -9], [0, 7.8, 0]),
      night: () => { stage({ heliAt: [-5, 0, .5], planeAt: [5.5, 1, -.4], night: 1 }, [0, 3, -15], [0, 1.4, 0]); for (const body of [heli, plane]) { fly(body, 4.1, {}); body.applyToModel() } },
    },
  }
}
