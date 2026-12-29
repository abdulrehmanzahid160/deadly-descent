import { AREAS, HOUSE } from '../core/mapData.js'
import { clamp, wrapAngle } from '../core/noise.js'

const BLACK = '#101316'
const VISIBLE = 900, LIGHTS = 400, ANIMATION = 120, LOOK = 15
const PARK_ANGLES = [0, -.5, .5, -1, 1, Math.PI / 2]
const SAMPLE = [-1, 0, 1]

function postAnchors(map) {
  const road = map.roadById.driveway
  const pad = HOUSE.helipad, garage = HOUSE.garage
  const lane = AREAS.find(area => area.id === 'estate-lane')
  const apron = AREAS.find(area => area.id === 'home-apron')
  const roadside = (back, side, offset) => {
    const p = map.roadPose(road, road.length - back, side * (road.halfWidth + offset))
    return { ...p, stand: side, search: 12 }
  }
  return [
    roadside(12, -1, 6), roadside(12, 1, 6),
    roadside(42, -1, 6), roadside(61, 1, 6),
    roadside(90, -1, 6), roadside(112, 1, 6),
    { x: lane.x - 3, z: 669, heading: 0, stand: -1 },
    { x: pad.x - 24, z: pad.z - 8, heading: Math.PI / 2, stand: -1 },
    { x: pad.x + 16, z: pad.z + 1, heading: Math.PI, stand: -1 },
    { x: garage.x + 4, z: garage.z + 18, heading: Math.PI, stand: 1 },
    { x: lane.x - lane.hx - 5, z: 744, heading: Math.PI, stand: 1 },
    { x: apron.x - 37, z: apron.z + apron.hz + 6, heading: Math.PI / 2, stand: 1 },
  ]
}

export function createGuards({ scene, map, colliders, people, makePolice, makeSuv, max = 12 }) {
  const bodies = [], state = { count: 0 }, entries = [], anchors = postAnchors(map)
  const capacity = clamp(Math.floor(max), 0, anchors.length)
  const ground = {}, contact = {}, paints = new Map()
  let frame = 0, time = 0, previousDt = 0, destroyed = false

  function openGrass(x, z, margin) {
    map.groundAt(x, z, ground)
    if (ground.surface !== 'grass') return false
    const road = map.quickRoad(x, z)
    if (road && road.dist < road.road.halfWidth + 2 + margin) return false
    return !AREAS.some(a => Math.abs(x - a.x) <= a.hx + margin && Math.abs(z - a.z) <= a.hz + margin)
  }

  function occupied(x, y, z, r, height) {
    let hit = false
    colliders?.query?.(x, z, r, shape => {
      hit = shape.minY < y + height && shape.maxY > y + .03 && colliders.circleHit(shape, x, z, r, contact)
      return hit
    })
    return hit
  }

  function findPost(anchor, hl, hw, height) {
    const { stand } = anchor
    const rc = Math.cos(anchor.heading), rs = Math.sin(anchor.heading)
    const radius = Math.hypot(hl, hw)
    for (let ring = 0; ring <= (anchor.search ?? 4); ring++) {
      for (let side = -ring; side <= ring; side++) for (let along = -ring; along <= ring; along++) {
        if (Math.max(Math.abs(side), Math.abs(along)) !== ring) continue
        const x = anchor.x + (side * rc + along * rs) * 2
        const z = anchor.z + (side * rs - along * rc) * 2
        if (entries.some(e => Math.hypot(x - e.body.x, z - e.body.z) < 9) || !openGrass(x, z, radius)) continue
        const y = ground.y
        if (occupied(x, y, z, radius + .15, height)) continue
        for (const turn of PARK_ANGLES) {
          const heading = anchor.heading + turn, c = Math.cos(heading), s = Math.sin(heading)
          let low = y, high = y
          for (const a of SAMPLE) for (const b of SAMPLE) {
            const h = map.heightAt(x + a * hl * s + b * hw * c, z - a * hl * c + b * hw * s)
            low = Math.min(low, h); high = Math.max(high, h)
          }
          if (high - low > .35) continue
          const gx = x + c * stand * (hw + .95), gz = z + s * stand * (hw + .95)
          if (!openGrass(gx, gz, .45) || occupied(gx, ground.y, gz, .5, 1.9)) continue
          return { x, y, z, heading, gx, gy: ground.y, gz, facing: heading + stand * Math.PI / 2 }
        }
      }
    }
    return null
  }

  function paintBlack(model) {
    const source = model.userData?.paint
    if (!source?.color || !source.clone) return
    if (!paints.has(source)) {
      const paint = source.clone()
      paint.color.set(BLACK)
      paints.set(source, paint)
    }
    const paint = paints.get(source)
    model.traverse(node => { if (node.material === source) node.material = paint })
    model.userData.paint = paint
  }

  function createEntry(index) {
    const police = index % 2 === 1
    const model = police ? makePolice() : makeSuv(BLACK)
    const { length = 4.9, width = 2, height = 2.4 } = model.userData?.dims || {}
    const hl = length / 2, hw = width / 2
    const post = findPost(anchors[index], hl, hw, height)
    if (!post) return null
    if (!police) paintBlack(model)
    const { x, y, z, heading, gx, gy, gz, facing } = post
    const body = { kind: 'guard', x, y, z, heading, hl, hw, height, vx: 0, vz: 0, mass: 1e6 }
    model.position.set(x, y, z)
    const s = Math.sin(heading), c = Math.cos(heading)
    const pitch = Math.atan2(map.heightAt(x + hl * s, z - hl * c) - map.heightAt(x - hl * s, z + hl * c), 2 * hl)
    const tilt = Math.atan2(map.heightAt(x + hw * c, z + hw * s) - map.heightAt(x - hw * c, z - hw * s), 2 * hw)
    model.rotation.set(pitch, -heading, tilt, 'YXZ')
    model.visible = false
    scene.add(model)
    const avatar = people?.createOfficer?.() ?? people?.createCivilian?.(index)
    if (avatar) {
      avatar.object.position.set(gx, gy, gz)
      avatar.object.rotation.y = -facing
      avatar.object.visible = false
      avatar.setMotion?.(0)
      scene.add(avatar.object)
    }
    return { body, model, avatar, police, facing, heading: facing, collider: null, lightsOn: false }
  }

  function setLights(entry, on, index) {
    if (entry.police && (on || entry.lightsOn)) entry.model.userData?.setSiren?.(on, time * .55 + index * .19)
    entry.lightsOn = on
  }

  function setCount(n) {
    if (destroyed) return
    const requested = clamp(Math.floor(Number(n) || 0), 0, capacity)
    while (bodies.length > requested) {
      const index = bodies.length - 1
      const entry = entries[index]
      if (entry.collider) colliders.remove(entry.collider)
      entry.collider = null
      entry.model.visible = false
      if (entry.avatar) entry.avatar.object.visible = false
      setLights(entry, false, index)
      bodies.pop()
    }
    while (bodies.length < requested) {
      const index = bodies.length
      const entry = entries[index] ?? createEntry(index)
      if (!entry) break
      entries[index] = entry
      const b = entry.body
      if (colliders?.remove && colliders.addBox) {
        entry.collider = colliders.addBox({ x: b.x, z: b.z, hx: b.hw, hz: b.hl, heading: b.heading, minY: b.y - .05, maxY: b.y + b.height, tag: 'guard' })
      }
      bodies.push(b)
    }
    state.count = bodies.length
  }

  function update(dt, player, _night) {
    if (!player || destroyed) return
    time += dt
    const turnDt = Math.min(.1, dt + previousDt)
    previousDt = dt
    frame++
    for (let i = 0; i < bodies.length; i++) {
      const entry = entries[i], { body, model, avatar } = entry
      const dy = (player.y ?? body.y) - body.y
      const distanceSq = (player.x - body.x) ** 2 + (player.z - body.z) ** 2 + dy ** 2
      model.visible = distanceSq <= VISIBLE ** 2
      setLights(entry, distanceSq <= LIGHTS ** 2, i)
      if (!avatar) continue
      avatar.object.visible = model.visible
      if (distanceSq > (ANIMATION + 4) ** 2 || (frame + i) % 2) continue
      const p = avatar.object.position
      const dx = player.x - p.x, dz = player.z - p.z, d = dx * dx + dz * dz + dy * dy
      if (d > ANIMATION ** 2) continue
      const target = d < LOOK ** 2 ? Math.atan2(dx, -dz) : entry.facing
      const step = clamp(wrapAngle(target - entry.heading), -turnDt * 2, turnDt * 2)
      entry.heading += step
      avatar.object.rotation.y = -entry.heading
      avatar.setMotion?.(0, { turning: step / (turnDt || 1) })
      avatar.update(turnDt)
    }
  }

  function destroy() {
    setCount(0)
    destroyed = true
    for (const { model, avatar } of entries) {
      scene.remove(model)
      if (avatar) {
        scene.remove(avatar.object)
        avatar.dispose?.()
      }
    }
    for (const paint of paints.values()) paint.dispose()
    paints.clear()
    entries.length = 0
  }

  return { bodies, state, setCount, update, destroy }
}
