import { createJet } from '../aircraft/jets.js'
import { createColliders } from '../core/colliders.js'

const map = {
  groundAt: (x, z, out) => Object.assign(out, { y: 0, surface: 'concrete', area: true }),
  normalAt: (x, z, out) => Object.assign(out, { x: 0, y: 1, z: 0 }),
  heightAt: () => 0,
}

export default async function jetsDemo({ scene, camera, studio }) {
  const { floor, sun } = studio()
  floor.material.color.set(0x50545a)
  Object.assign(sun.shadow.camera, { left: -23, right: 23, top: 23, bottom: -23, far: 65 })
  sun.shadow.camera.updateProjectionMatrix()
  const ctx = { map, colliders: createColliders() }
  const jets = {
    fighter: await createJet('fighter', ctx),
    turboprop: await createJet('turboprop', ctx),
  }
  for (const jet of Object.values(jets)) scene.add(jet.model)
  let flying
  const parked = { x: 0, y: 0, z: 0, pitch: 0, roll: 0, heading: 0, vx: 0, vy: 0, vz: 0, onGround: true, gearDown: 1 }
  const flight = { ...parked, y: 4.4, pitch: .14, roll: -.30, vz: -82, onGround: false, gearDown: 0 }
  function pose(jet, state, dt) {
    Object.assign(jet, state)
    jet.update(dt, state.onGround ? null : {})
    Object.assign(jet, state)
    jet.applyToModel()
  }
  const show = (type, view) => {
    const active = jets[type], inFlight = view === 'flight'
    flying = inFlight ? active : null
    for (const jet of Object.values(jets)) jet.model.visible = jet === active
    active.place(0, 0)
    active.engine = active.throttle = inFlight ? 1 : 0
    for (let i = 0; i < 60; i++) pose(active, inFlight ? flight : parked, 1 / 30)
    const fighter = type === 'fighter'
    if (view === 'cockpit') {
      const { x, y, z } = active.seat
      camera.position.set(x, y, z)
      camera.lookAt(x, y - .25, z - 7)
    } else if (inFlight) {
      camera.position.set(fighter ? 14 : 12, 7.4, fighter ? 17 : 14)
      camera.lookAt(0, 5.7, -1)
    } else {
      camera.position.set(fighter ? -14 : -13, 5.2, fighter ? -19 : -15)
      camera.lookAt(0, 1.55, fighter ? -2.9 : .15)
    }
  }
  return {
    shots: {
      fighter: () => show('fighter', 'parked'),
      'fighter-flight': () => show('fighter', 'flight'),
      'fighter-cockpit': () => show('fighter', 'cockpit'),
      turboprop: () => show('turboprop', 'parked'),
      'turboprop-flight': () => show('turboprop', 'flight'),
      'turboprop-cockpit': () => show('turboprop', 'cockpit'),
    },
    update(dt) {
      if (flying) pose(flying, flight, dt)
    },
  }
}
