// A plain town junction with people on its pavements. Each view first runs the simulation until the wanted moment comes up.
import { loadHeroCar } from '../../vehicles.js'
import { createWorldMap } from '../core/worldMap.js'
import { createColliders } from '../core/colliders.js'
import { loadPeople } from '../person/index.js'
import { createPedestrians } from '../person/pedestrians.js'

const KERB = 5.2, WALL = 9.6, END = 90, QUARTERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]]

export default async ({ THREE, scene, camera, renderer, studio, params }) => {
  const { sun, floor } = studio(), map = createWorldMap(), colliders = createColliders(), { town } = map.pads, y = map.heightAt(town.x + 12, town.z + 12)
  floor.removeFromParent()
  const solid = (color, roughness = .92) => new THREE.MeshStandardMaterial({ color, roughness })
  const slab = (x, z, w, d, h, material, base = y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material); m.position.set(x, base + h / 2, z); m.castShadow = h > 1; m.receiveShadow = true; scene.add(m); return m }
  slab(town.x, town.z, 420, 420, .1, solid(0x3f4246), y - .1)
  const paving = solid(0x9d9a93), glass = new THREE.MeshStandardMaterial({ color: 0x22303a, roughness: .12, metalness: .6 }), line = solid(0xe6e4dc), walls = [0xb5a48c, 0x9c5f4c, 0xc9c3b5, 0x7f8a90].map(c => solid(c))
  for (const [i, k] of QUARTERS) {
    const mid = (KERB + END) / 2, size = END - KERB
    slab(town.x + i * mid, town.z + k * mid, size, size, .14, paving)
    for (let n = 0; n < 5; n++) for (const turn of [0, 1]) {
      if (turn && !n) continue
      const along = WALL + 7.5 + n * 15.4, deep = WALL + 7.5, [x, z] = turn ? [deep, along] : [along, deep], h = 9 + (n * 7 + turn * 5 + i + k * 2 + 9) % 9
      slab(town.x + i * x, town.z + k * z, 15, 15, h, walls[(n + turn * 2 + i + k + 4) % 4], y + .1)
      colliders.addBox({ x: town.x + i * x, z: town.z + k * z, hx: 7.5, hz: 7.5 })
      // Shop fronts and windows towards both streets.
      for (let f = 0; f * 3.3 < h - 3; f++) for (const at of [-4.6, 0, 4.6]) { slab(town.x + i * (x + at), town.z + k * (z - 7.5), 3, .12, f ? 1.7 : 2.5, glass, y + .5 + f * 3.3); slab(town.x + i * (x - 7.5), town.z + k * (z + at), .12, 3, f ? 1.7 : 2.5, glass, y + .5 + f * 3.3) }
    }
  }
  for (let s = 14; s < 90; s += 6) for (const [x, z, w, d] of [[0, s, .14, 2.6], [0, -s, .14, 2.6], [s, 0, 2.6, .14], [-s, 0, 2.6, .14]]) slab(town.x + x, town.z + z, w, d, .012, line)
  // The slabs are 14 cm high: people must stand on them.
  const base = map.groundAt
  map.groundAt = (x, z, out = {}) => { base(x, z, out); const a = Math.abs(x - town.x), b = Math.abs(z - town.z); out.y = a > KERB && b > KERB && a < END && b < END ? y + .14 : y; return out }

  let seed = 21
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const people = await loadPeople(), hero = await loadHeroCar(), cars = []
  const sidewalks = QUARTERS.map(([i, k]) => [[7.1, 7.1], [END - 2, 7.1], [END - 2, END - 2], [7.1, END - 2]].map(([x, z]) => ({ x: town.x + i * x, z: town.z + k * z })))
  const crowd = createPedestrians({ scene, map, colliders, library: people, sidewalks, quality: params.get('q') || 'high', random })
  const player = { mode: 'foot', body: null, x: town.x + 7, y, z: town.z + 40, vx: 0, vz: 0, speed: 0 }
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, far: 160 }); sun.shadow.camera.updateProjectionMatrix()
  camera.near = .1

  const look = (x, h, z, tx, th, tz, fov = 45) => { camera.fov = fov; camera.updateProjectionMatrix(); camera.position.set(x, y + h, z); camera.lookAt(tx, y + th, tz); camera.updateMatrixWorld(); sun.position.set(tx - 26, y + 60, tz + 34); sun.target.position.set(tx, y, tz); sun.target.updateMatrixWorld() }
  const addCar = (x, z, heading, speed) => {
    const b = { kind: 'car', x, y, z, heading, vx: Math.sin(heading) * speed, vz: -Math.cos(heading) * speed, yawRate: 0, hl: 2.3, hw: .98, height: 1.3, mass: 1500, model: hero.clone() }
    scene.add(b.model); cars.push(b); return b
  }
  const clear = () => { for (const b of cars) b.model.removeFromParent(); cars.length = 0 }
  const tick = dt => { for (const b of cars) { b.x += b.vx * dt; b.z += b.vz * dt; b.model.position.set(b.x, b.y, b.z); b.model.rotation.y = -b.heading } crowd.update(dt, player, camera, cars) }
  /** Steps until test() is true (or the time is up) and says whether it was. */
  const until = (seconds, test = () => false) => { for (let t = 0; t < seconds; t += 1 / 60) { tick(1 / 60); const hit = test(); if (hit) return hit } return null }
  const start = () => { clear(); if (!crowd.people.length) { look(player.x, 1.7, player.z, player.x, 1.6, player.z + 20); until(12) } }
  const report = (name, found) => console.log(`# ${name}: ${found ? 'ok' : 'MOMENT NOT FOUND'}, ${crowd.people.map(p => p.state).join(' ')}`)
  const find = test => () => crowd.people.find(test)
  // From the road side of a person on the pavement, a little ahead of them.
  const beside = (p, far, h, fov, th = 1) => { const i = Math.sign(p.x - town.x), k = Math.sign(p.z - town.z), alongZ = Math.abs(p.x - town.x) < Math.abs(p.z - town.z); if (alongZ) look(p.x - i * far, h, p.z + k * far * .45, p.x, th, p.z, fov); else look(p.x + i * far * .45, h, p.z - k * far, p.x, th, p.z, fov) }
  const side = p => Math.sign(p.x - town.x)
  let frozen = false
  const shots = {
    street: () => { start(); const busy = until(150, () => crowd.people.filter(p => p.x > town.x && p.x < town.x + 10 && p.z < town.z + 56 && p.z > town.z + 22).length > 3); look(town.x + 4.4, 1.75, town.z + 62, town.x + 6.4, 1.3, town.z + 20, 50); report('street', busy) },
    corner: () => { start(); until(6); look(town.x - 3.4, 2.6, town.z + 17, town.x + 12, .9, town.z - 9, 58); report('corner', true) },
    pair: () => { start(); const p = until(200, find(q => q.state === 'talk' && q.mate && q.clock < 22 && Math.hypot(q.x - q.mate.x, q.z - q.mate.z) < 1.5 && q.speed < .1)); if (p) { until(1.5); beside(p, 4.2, 1.6, 40, .95) } report('pair', p) },
    kerb: () => { start(); addCar(town.x + 2.3, town.z + 24, 0, 0); const p = until(200, find(q => q.state === 'wait')); if (p) { until(.7); beside(p, 7, 1.7, 45) }; report('wait', p) },
    crossing: () => { start(); const p = until(200, find(q => q.state === 'cross' && q.speed > 1.2)); if (p) { until(1.4); look(p.x - 5, 1.6, p.z + 6, p.x, .9, p.z, 42) } report('cross', p) },
    dodge: () => {
      start(); const p = until(100, find(q => q.state === 'walk' && Math.abs(q.x - town.x) < 9 && q.z > town.z + 25 && q.z < town.z + 60))
      if (p) { addCar(p.x + .3, p.z + 34, 0, 17); until(3, () => p.state === 'flee' && Math.hypot(p.x - cars[0].x, p.z - cars[0].z) < 9); frozen = true; look(p.x - side(p) * 6.5, 1.7, p.z - 7, p.x, .8, p.z + 2.5, 48) }
      report('dodge', p)
    },
    stumble: () => {
      start(); const p = until(100, find(q => q.state === 'walk' && Math.abs(q.x - town.x) < 9 && q.z > town.z + 25 && q.z < town.z + 60))
      if (p) { addCar(p.x + .5, p.z + 2.7, 0, 9); until(1, () => p.state === 'stumble'); until(.28); frozen = true; look(p.x - side(p) * 5, 1.6, p.z - 4.5, p.x, .8, p.z, 42) }
      report('stumble', p)
    },
    cost: () => {
      start(); for (let i = 0; i < 12; i++) addCar(town.x + (i % 2 ? 2.3 : -2.3), town.z + 80 - i * 13, i % 2 ? 0 : Math.PI, 0)
      const a = performance.now(); for (let i = 0; i < 900; i++) crowd.update(1 / 60, player, camera, cars)
      console.log(`# cost: ${((performance.now() - a) / 900).toFixed(3)} ms per update with ${crowd.people.length} people, animation included, and ${cars.length} cars`)
      look(town.x + 2, 16, town.z + 60, town.x + 2, 0, town.z + 24, 50)
    },
  }
  for (const [name, shot] of Object.entries(shots)) shots[name] = () => { frozen = false; shot(); if (frozen) crowd.update(1e-4, player, camera, cars) }
  renderer.shadowMap.needsUpdate = true
  return { shots, update(dt) { if (!frozen) tick(dt) } }
}
