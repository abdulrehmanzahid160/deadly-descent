import { AIR_BASE, AIRPORT, BEACH_GARAGES, CAPITAL, CITY_GARAGES, HOUSE, PLAY_LIMIT } from '../core/mapData.js'
import { clamp, wrapAngle } from '../core/noise.js'
import { JET_TYPES, LIGHT_PLANE } from './jet-types.js'
import { approachSpeed, RUNWAYS } from './flight-assist.js'

const GLIDE = Math.tan(4 * Math.PI / 180)
const TAU = Math.PI * 2
const bearing = (x, z) => Math.atan2(x, -z)
export const PADS = [
  { ...HOUSE.helipad, name: 'Home Helipad' },
  ...CITY_GARAGES.map(garage => ({ ...garage.helipad, name: garage.name })),
  ...BEACH_GARAGES.map(garage => ({ ...garage.helipad, name: garage.name })),
  { ...AIRPORT.helicopterSlot, r: 9, name: AIRPORT.name },
  { ...CAPITAL.helipad, name: CAPITAL.name },
  { ...AIR_BASE.helipad, name: AIR_BASE.name },
]

function arc(points, cx, cz, h, end, direction, radius) {
  const angle = ((end - h) * direction % TAU + TAU) % TAU
  const count = Math.ceil(angle * radius / 30)
  for (let i = 1; i <= count; i++) {
    const heading = h + i / count * angle * direction
    points.push({ x: cx - direction * radius * Math.cos(heading), z: cz - direction * radius * Math.sin(heading) })
  }
}

// Connect two oriented points with a turn, a straight leg and a turn.
function routes(body, gate, radius) {
  const options = []
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    const cx = body.x + a * radius * Math.cos(body.heading), cz = body.z + a * radius * Math.sin(body.heading)
    const ex = gate.x + b * radius * Math.cos(gate.heading), ez = gate.z + b * radius * Math.sin(gate.heading)
    const dx = ex - cx, dz = ez - cz, d = Math.hypot(dx, dz), offset = (b - a) * radius
    if (d <= Math.abs(offset)) continue
    const h = bearing(dx, dz) - Math.asin(offset / d)
    const points = [{ x: body.x, z: body.z }]
    arc(points, cx, cz, body.heading, h, a, radius)
    const x = cx - a * radius * Math.cos(h), z = cz - a * radius * Math.sin(h), length = Math.sqrt(d * d - offset * offset)
    const count = Math.ceil(length / 30)
    for (let i = 1; i <= count; i++) points.push({ x: x + Math.sin(h) * length * i / count, z: z - Math.cos(h) * length * i / count })
    arc(points, ex, ez, h, gate.heading, b, radius)
    options.push(points)
  }
  return options
}

export function createAutoland({ map, occupied = () => false }) {
  const state = { on: false, name: '', phase: '', left: 0 }
  const planeInput = { throttle: 0, pitch: 0, roll: 0, rudder: 0, brake: 0 }
  const heliInput = { forward: 0, strafe: 0, turn: 0, lift: 0 }
  const candidates = RUNWAYS.flatMap(({ name, runway }) => [0, Math.PI].map(reverse => {
    const heading = wrapAngle(runway.heading + reverse), fx = Math.sin(heading), fz = -Math.cos(heading)
    return { name, runway, heading, fx, fz, x: 0, z: 0, y: 0 }
  }))
  let target, pad, path, index, retry, spec, only = null
  /** Where this aircraft can be put down: runways long enough for it, or every helipad. */
  function sites(body) {
    if (body?.kind === 'heli') return PADS.map(({ name, x, z }) => ({ id: name, name, x, z }))
    const need = (JET_TYPES[body?.type] || LIGHT_PLANE).minRunway
    return RUNWAYS.filter(({ runway }) => runway.length >= need).map(({ name, runway }) => ({ id: name, name, x: runway.x, z: runway.z }))
  }

  function plan(body) {
    const speed = approachSpeed(spec)
    const radius = speed / (Math.sin(spec.bank) * spec.turn) * 1.27
    let best = Infinity
    target = null
    for (const runway of candidates) {
      if (only && runway.name !== only) continue
      const { length } = runway.runway
      if (length < spec.minRunway) continue
      // The aiming point: early on a runway that is only just long enough.
      const back = length / 2 - (length < spec.minRunway * 1.1 ? 35 : 125)
      runway.x = runway.runway.x - runway.fx * back; runway.z = runway.runway.z - runway.fz * back; runway.y = map.heightAt(runway.x, runway.z)
      const { x, y, z, fx, fz, heading } = runway
      for (const distance of [850, 1100, 650]) {
        const gate = { x: x - fx * distance, z: z - fz * distance, heading }
        if (Math.max(Math.abs(gate.x), Math.abs(gate.z)) > PLAY_LIMIT - 120) continue
        let finalPenalty = 0
        for (let d = 150; d < distance; d += 40) {
          finalPenalty += Math.max(0, map.heightAt(x - fx * d, z - fz * d) + 10 - y - d * GLIDE) * 15
        }
        for (const points of routes(body, gate, radius)) {
          let score = finalPenalty, peak = y
          for (let i = 1; i < points.length; i++) {
            const p = points[i], last = points[i - 1]
            score += Math.hypot(p.x - last.x, p.z - last.z)
            score += Math.max(0, Math.max(Math.abs(p.x), Math.abs(p.z)) - (PLAY_LIMIT - 175)) * 2
            peak = Math.max(peak, map.heightAt(p.x, p.z))
          }
          score += Math.max(0, peak + 40 - body.y) * 1.6 + distance * .4
          if (score >= best) continue
          best = score
          target = runway
          path = points
        }
      }
    }
    index = 1
    if (target) state.name = target.name
    return !!target
  }

  function stop() {
    Object.assign(state, { on: false, name: '', phase: '', left: 0 })
  }

  /** place: the name of a site from sites(), or nothing for the easiest one. */
  function start(body, place = null) {
    if (!body || body.onGround || body.crashed || !['plane', 'heli'].includes(body.kind)) return false
    target = pad = null
    only = place
    retry = false
    if (body.kind === 'heli') {
      let best = Infinity
      for (const candidate of PADS) {
        if (only && candidate.name !== only) continue
        const d = Math.hypot(candidate.x - body.x, candidate.z - body.z)
        if (d >= best || occupied(candidate, body)) continue
        best = d
        pad = candidate
      }
      if (!pad) return false
      Object.assign(state, { on: true, name: pad.name, phase: 'approach', left: best })
    } else {
      spec = JET_TYPES[body.type] || LIGHT_PLANE
      if (!plan(body)) return false
      Object.assign(state, { on: true, phase: 'approach', left: Math.hypot(target.x - body.x, target.z - body.z) })
    }
    return true
  }

  function heli(body) {
    const dx = pad.x - body.x, dz = pad.z - body.z, distance = Math.hypot(dx, dz)
    state.left = distance
    if (body.onGround) { stop(); return heliInput }
    const floor = map.heightAt(pad.x, pad.z), speed = Math.hypot(body.vx, body.vz)
    const descending = distance < 7 && speed < 4 || state.phase === 'descent' && distance < 11
    state.phase = descending ? 'descent' : 'approach'
    const sh = Math.sin(body.heading), ch = Math.cos(body.heading)
    let height = floor + Math.min(45, distance * .2) + 13
    if (!descending) {
      for (let fraction = 0; fraction <= 1; fraction += .2) {
        height = Math.max(height, map.heightAt(body.x + dx * fraction, body.z + dz * fraction) + 25)
      }
    }
    const travel = clamp(distance * .42, 0, 29) * clamp(1 - (height - body.y - 15) / 50, .12, 1)
    const ratio = travel / Math.max(distance, 1)
    const front = (dx * sh - dz * ch) * ratio, side = (dx * ch + dz * sh) * ratio
    const climb = descending ? -clamp((body.y - floor) * .24, .65, 4) : clamp((height - body.y) * .29, -5, 9)
    heliInput.forward = front / (front < 0 ? 15 : 62)
    heliInput.strafe = side / 15
    heliInput.turn = clamp(wrapAngle((distance > 50 ? bearing(dx, dz) : pad.heading) - body.heading) * 1.6, -1, 1)
    heliInput.lift = climb / (climb > 0 ? 10 : 8)
    return heliInput
  }

  function plane(body) {
    const { x, y, z, fx, fz, heading, runway } = target
    const dx = body.x - x, dz = body.z - z, along = -(dx * fx + dz * fz), cross = -dx * fz + dz * fx
    state.left = Math.hypot(dx, dz)
    planeInput.rudder = 0
    planeInput.brake = 0
    planeInput.roll = 0
    planeInput.pitch = 0
    planeInput.throttle = 0
    if (body.onGround) {
      state.phase = 'braking'
      planeInput.throttle = -1
      planeInput.brake = 1
      planeInput.roll = clamp(wrapAngle(heading - body.heading - clamp(cross * .019, -.20, .20)) * 3, -.4, .4)
      if (body.canExit) stop()
      return planeInput
    }

    const speed = Math.hypot(body.vx, body.vy, body.vz)
    const wanted = approachSpeed(spec)
    let aim, vertical
    if (state.phase === 'approach' || state.phase === 'go-around') {
      // Advance along the route locally so a later leg crossing this leg cannot skip a turn.
      while (index < path.length - 1) {
        const p = path[index], last = path[index - 1]
        if (Math.hypot(body.x - p.x, body.z - p.z) > 35 &&
            (body.x - p.x) * (p.x - last.x) + (body.z - p.z) * (p.z - last.z) < 0) break
        index++
      }
      const p = path[index], gate = path[path.length - 1], remaining = Math.max(0, path.length - 1 - index) * 26
      const look = path[Math.min(path.length - 1, index + Math.ceil(speed * 1.2 / 30))]
      aim = bearing(look.x - body.x, look.z - body.z)
      if (index >= path.length - 4 && Math.hypot(p.x - body.x, p.z - body.z) < 155) {
        aim = bearing(gate.x + fx * 110 - body.x, gate.z + fz * 110 - body.z)
      }
      let height = y + Math.max(0, along) * GLIDE + Math.min(90, remaining * .08)
      for (let i = index; i < path.length && i < index + 20; i += 2) {
        height = Math.max(height, map.heightAt(path[i].x, path[i].z) + 32)
      }
      vertical = clamp((height - body.y) * .30, -speed * .21, speed * .24)
      if (along > 270 && along < 1350 && Math.abs(cross) < 36 &&
          Math.abs(wrapAngle(heading - body.heading)) < .20 && index >= path.length - 7) state.phase = 'glide'
      else if (index === path.length - 1 && along < 230 && !retry) {
        retry = true
        plan(body)
        state.phase = 'go-around'
      }
    }

    if (state.phase === 'glide' || state.phase === 'flare') {
      const height = body.y - y
      aim = heading - Math.atan2(cross, Math.max(75, speed * 2.3))
      const flare = along < 85 && height < 8
      state.phase = flare ? 'flare' : 'glide'
      const unstable = Math.abs(cross) > runway.width * .32 || Math.abs(wrapAngle(heading - body.heading)) > .15 ||
        Math.abs(body.roll) > .17 || height > 13 || speed > wanted + 8
      if (along < 110 && unstable && !retry) {
        retry = true
        plan(body)
        state.phase = 'go-around'
        vertical = speed * .20
        aim = body.heading
      } else {
        const goal = Math.max(-3, along * GLIDE)
        vertical = flare ? clamp(-1.1 + (height - 3) * -.23, -2.3, -.65) :
          clamp(-speed * GLIDE + (goal - height) * .30, -speed * .21, speed * .19)
      }
    }

    if (state.phase === 'approach' || state.phase === 'go-around' || along > 175) {
      for (let t = .8; t < 8; t += .8) {
        const terrain = map.heightAt(body.x + body.vx * t, body.z + body.vz * t)
        if (state.phase === 'glide' && along - speed * t < 160) break
        vertical = Math.max(vertical, Math.min(speed * .27, (terrain + 19 - body.y) / t))
      }
    }
    planeInput.throttle = clamp((wanted - speed) * .27, -1, 1)
    planeInput.pitch = clamp(Math.atan2(vertical, Math.max(speed, 10)) / spec.pull - (body.vy - vertical) * .016, -.87, .87)
    planeInput.roll = clamp(wrapAngle(aim - body.heading) * 3.2 - body.yawRate * 1.25, -1, 1)
    return planeInput
  }

  function controls(_dt, body) {
    if (!state.on) return null
    if (body.crashed) { stop(); return null }
    return pad ? heli(body) : plane(body)
  }

  return { state, sites, start, stop, controls }
}
