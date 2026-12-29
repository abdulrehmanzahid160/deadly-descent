import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Scene } from 'three'
import { planBuildings } from '../buildings/layout.js'
import { extendGround } from '../buildings/ground.js'
import { createColliders } from '../core/colliders.js'
import { createWorldMap } from '../core/worldMap.js'
import { createGuards } from './guards.js'

function fixture(max) {
  const map = createWorldMap(), colliders = createColliders()
  const plan = planBuildings({ map, colliders, only: ['home', 'airfields'] })
  extendGround(map, plan.ground.surfaceAt)
  const baseCount = colliders.count
  const scene = new Scene(), cars = [], avatars = []
  function makeCar(type) {
    const model = new Group()
    model.userData = {
      type, dims: type === 'suv' ? { length: 5.1, width: 2.1, height: 2.44 } : { length: 5.4, width: 1.94, height: 1.66 },
      setSiren(on, time) { this.siren = on; this.time = time },
    }
    cars.push(model)
    return model
  }
  const people = { createOfficer() {
    const avatar = { object: new Group(), ticks: 0, update() { this.ticks++ }, dispose() { this.disposed = true } }
    avatars.push(avatar)
    return avatar
  } }
  const guards = createGuards({ scene, map, colliders, people, max, makePolice: () => makeCar('police'), makeSuv: color => {
    assert.equal(color, '#101316')
    return makeCar('suv')
  } })
  return { guards, map, scene, colliders, baseCount, cars, avatars }
}

test('all twelve posts and standing positions fit on clear grass beside the estate', t => {
  const { guards, map, colliders, avatars } = fixture()
  guards.setCount(12)
  assert.equal(guards.state.count, 12)
  let grade = 0, minSpacing = Infinity, driveMargin = Infinity
  for (const [i, b] of guards.bodies.entries()) {
    const { x, y, z, heading, hl, hw, height } = b
    const c = Math.cos(heading), s = Math.sin(heading), ys = [y]
    for (const a of [-hl, 0, hl]) for (const d of [-hw, 0, hw]) {
      const px = x + s * a + c * d, pz = z - c * a + s * d
      const ground = map.groundAt(px, pz), road = map.quickRoad(px, pz)
      assert.equal(ground.surface, 'grass', `post ${i}`)
      if (road) {
        const margin = road.dist - road.road.halfWidth
        assert.ok(margin > 2, `post ${i} leaves room on both edges for the motorcade`)
        driveMargin = Math.min(driveMargin, margin)
      }
      ys.push(ground.y)
    }
    grade = Math.max(grade, Math.max(...ys) - Math.min(...ys))
    assert.ok(Math.max(...ys) - Math.min(...ys) <= .35, `post ${i} is level`)
    const pos = avatars[i].object.position, hit = {}, p = { x: pos.x, y: pos.y, z: pos.z }
    assert.equal(map.groundAt(p.x, p.z).surface, 'grass')
    colliders.query(p.x, p.z, .4, shape => {
      if (shape.minY <= p.y + 1.8 && shape.maxY >= p.y + .05) {
        assert.equal(colliders.circleHit(shape, p.x, p.z, .4, hit), false, `guard ${i} at ${p.x}/${p.z} meets ${shape.tag} at ${shape.x}/${shape.z}`)
      }
    })
    colliders.query(x, z, hl + 1, shape => {
      if (shape.tag !== 'guard' && shape.minY < y + height && shape.maxY > y + .05) {
        assert.equal(colliders.circleHit(shape, x, z, Math.hypot(hl, hw), hit), false, `post ${i} clears ${shape.tag}`)
      }
    })
    for (const other of guards.bodies.slice(0, i)) {
      const spacing = Math.hypot(x - other.x, z - other.z)
      assert.ok(spacing >= 9)
      minSpacing = Math.min(minSpacing, spacing)
    }
  }
  t.diagnostic(`maximum tyre height difference ${grade.toFixed(2)} m, minimum post spacing ${minSpacing.toFixed(2)} m, minimum road-edge clearance ${driveMargin.toFixed(2)} m`)
  guards.destroy()
})

test('counts add and remove colliders, reuse models, and release the scene', () => {
  const { guards, scene, colliders, baseCount, cars, avatars } = fixture()
  const bodies = guards.bodies
  guards.setCount(99)
  assert.equal(bodies.length, 12)
  assert.equal(colliders.count, baseCount + 12)
  assert.deepEqual(cars.map(c => c.userData.type), Array.from({ length: 12 }, (_, i) => i % 2 ? 'police' : 'suv'))
  guards.setCount(3.9)
  assert.equal(bodies.length, 3)
  assert.equal(colliders.count, baseCount + 3)
  guards.setCount(-1)
  assert.equal(bodies.length, 0)
  assert.equal(colliders.count, baseCount)
  guards.setCount(12)
  assert.equal(cars.length, 12)
  assert.equal(avatars.length, 12)
  guards.destroy()
  assert.equal(bodies.length, 0)
  assert.equal(colliders.count, baseCount)
  assert.equal(scene.children.length, 0)
  assert.ok(avatars.every(a => a.disposed))
})

test('light, visibility, look and animation ranges follow the player', () => {
  const { guards, cars, avatars } = fixture(2)
  guards.setCount(12)
  assert.equal(guards.state.count, 2)
  const police = guards.bodies[1], officer = avatars[1], p = officer.object.position
  const heading = officer.object.rotation.y
  const player = { x: p.x + 5, y: p.y, z: p.z + 5 }
  for (let i = 0; i < 10; i++) guards.update(1 / 60, player, 0)
  assert.equal(officer.ticks, 5)
  assert.notEqual(officer.object.rotation.y, heading)
  assert.equal(cars[1].userData.siren, true)
  const sirenTime = cars[1].userData.time
  guards.update(1, player, 1)
  assert.ok(Math.abs(cars[1].userData.time - sirenTime - .55) < 1e-9)
  guards.update(1 / 60, { ...police, x: police.x + 450 }, 1)
  assert.equal(cars[1].userData.siren, false)
  assert.equal(cars[1].visible, true)
  guards.update(1 / 60, { ...police, x: police.x + 901 }, 1)
  assert.equal(cars[1].visible, false)
  assert.equal(officer.object.visible, false)
  assert.equal(officer.ticks, 6)
  guards.destroy()
})
