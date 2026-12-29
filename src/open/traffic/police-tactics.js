// Where each police unit wants to be: far away it follows the shortest way along the roads, on the same road it closes in
// lane by lane, and near the player it takes one of the places around the car (behind, beside, in front).
import { clamp, wrapAngle } from '../core/noise.js'
import { UNIT, chooseLine } from './police-driver.js'

const REAR = 0, LEFT = 1, RIGHT = 2, FRONT = 3, BACK_LEFT = 4, BACK_RIGHT = 5
// Which places are filled first, by level. A player who has stopped gets blocked in from the front.
const ORDER = [[], [REAR, LEFT, FRONT, RIGHT, BACK_LEFT, BACK_RIGHT], [LEFT, REAR, FRONT, RIGHT, BACK_LEFT, BACK_RIGHT], [FRONT, LEFT, REAR, RIGHT, BACK_LEFT, BACK_RIGHT]]
const SLOW = [FRONT, LEFT, RIGHT, REAR, BACK_LEFT, BACK_RIGHT]

export function createTactics({ map, network }) {
  const pose = {}, at = { s: 0, lat: 0, heading: 0, y: 0 }, slots = Array.from({ length: 6 }, () => ({ along: 0, lat: 0, unit: null }))

  /** Keeps body.road, s, lat, roadHeading, onRoad up to date. */
  function locate(b) {
    if (b.road && (b.recheck = (b.recheck || 0) - 1) > 0 && network.project(b.road, b.s, b.x, b.z, at) && Math.abs(at.lat) < b.road.halfWidth + 2 && Math.abs(at.y - b.y) < 6) {
      b.s = map.wrapS(b.road, at.s); b.lat = at.lat; b.roadHeading = at.heading; b.onRoad = true; return
    }
    const found = map.nearestRoad(b.x, b.z, 90)
    b.recheck = 6
    if (!found) { b.road = null; b.onRoad = false; return }
    b.road = found.road; b.s = found.s; b.lat = found.lateral; b.roadHeading = found.heading; b.onRoad = found.dist < found.road.halfWidth + 6
  }
  /** Signed distance along a road, the short way round. */
  function between(road, from, to) {
    const d = to - from
    return road.closed ? ((d % road.length) + road.length * 1.5) % road.length - road.length / 2 : d
  }

  /** Hands out the places around the player to the units near by. */
  function assign(units, prey, level) {
    const slow = prey.speed < 5, bold = level >= 3, len = prey.hl + UNIT.hl, side = prey.hw + UNIT.hw, order = slow ? SLOW : ORDER[Math.min(3, level)]
    const set = (i, along, lat) => { slots[i].along = along; slots[i].lat = lat; slots[i].unit = null }
    set(REAR, -len - (slow ? .8 : bold ? .6 : 5), 0)
    set(LEFT, slow ? 0 : .4, -side - (slow ? .75 : bold ? .2 : .55)); set(RIGHT, slow ? 0 : .4, side + (slow ? .75 : bold ? .2 : .55))
    set(FRONT, len + (slow ? .8 : 2), 0)
    set(BACK_LEFT, -len - UNIT.hl * 2 - 2, -1.9); set(BACK_RIGHT, -len - UNIT.hl * 2 - 2, 1.9)
    let waiting = 0
    for (const u of units) {
      const dx = u.x - prey.x, dz = u.z - prey.z
      u.away = Math.hypot(dx, dz); u.along = dx * prey.fx + dz * prey.fz; u.beside = -dx * prey.fz + dz * prey.fx
      u.last = u.slot; u.slot = -1
      if (u.role === 'chase' && u.away < 60) waiting++
    }
    for (const i of order) {
      if (!waiting) break
      const slot = slots[i]
      if (prey.onRoad && !prey.foot && (i === LEFT || i === RIGHT) && !slow) {
        // No room beside the player on this side of the road.
        const across = prey.lat * prey.dir + slot.lat
        if (Math.abs(across) > prey.road.halfWidth - UNIT.hw + .45) continue
      }
      let best = 90, pick = null
      for (const u of units) if (u.role === 'chase' && u.slot < 0 && u.away < 60) {
        const cost = Math.abs(u.along - slot.along) + 2 * Math.abs(u.beside - slot.lat) - (u.last === i ? 6 : 0)
        if (cost < best) { best = cost; pick = u }
      }
      if (pick) { pick.slot = i; slot.unit = pick; waiting-- }
    }
  }

  /** Aim point and speed for one unit in pursuit. */
  function pursue(u, prey, ctx) {
    const dy = Math.abs(prey.y - u.y), slow = prey.speed < 4
    u.away = Math.hypot(prey.x - u.x, prey.z - u.z); u.stray = .45; u.ram = u.backing = false
    if (prey.foot) { onFoot(u, prey, ctx); return }
    if (prey.onRoad && u.onRoad && u.road === prey.road) {
      const gap = between(u.road, u.s, prey.s)
      if (Math.abs(gap) < u.away * 1.5 + 10 ? !(slow && u.away < 32) : true) { sameRoad(u, prey, ctx, gap); return }
    }
    if ((u.away < 32 && dy < 5) || (!prey.onRoad && u.away < 170) || (!u.onRoad && u.away < 90 && dy < 14)) direct(u, prey, ctx)
    else travel(u, prey.road, prey.road ? prey.s + prey.dir * clamp(prey.speed * 1.5, 0, 60) : 0, prey, ctx, 1)
  }

  function onFoot(u, prey, ctx) {
    if (u.away > 45 && u.onRoad && prey.road && (u.away > 120 || prey.onRoad)) { travel(u, prey.road, prey.s, prey, ctx, .8); return }
    u.tx = prey.x; u.tz = prey.z; u.stray = .15
    u.want = u.away < 4.6 ? 0 : Math.min(16, Math.sqrt(9 * (u.away - 4)))
  }

  const slotOf = u => u.slot >= 0 ? slots[u.slot] : null
  function sameRoad(u, prey, ctx, gap) {
    const { road } = u, dir = prey.speed > 3 ? prey.dir : gap < 0 ? -1 : 1, along = -gap * dir, slot = slotOf(u), v = Math.max(0, u.speed)
    if (along > 140 && !(Math.cos(u.heading - u.roadHeading) * dir > .3)) {
      // Far ahead and facing the player: drive to meet them on the right-hand side.
      follow(u, road, -dir, Math.abs(map.laneOffset(road, 0, 1)), ctx, Math.min(24, u.skill.top)); return
    }
    const edge = road.halfWidth - u.hw + .25, theirs = prey.lat * dir, mine = u.lat * dir, wide = prey.hw + u.hw
    if (along < -38 || !slot) {
      const queue = slot ? 0 : along > -45 ? -26 - 7 * u.rank : 0
      if (along < -38 || along < 0) { follow(u, road, dir, clamp(theirs, 0, edge), ctx, queue && along > queue ? prey.speed - 2 : along < -90 ? 99 : prey.speed + clamp((-along - 10) * .5, 2, 30)); return }
    }
    const goal = slot ? slot.along : prey.hl + u.hl + 2, error = goal - along
    let lat = theirs + (slot ? slot.lat : 0), want = prey.speed + clamp(error * .6, -12, 24)
    const nose = prey.hl + u.hl
    // Going round the player instead of through them.
    if (Math.abs(mine - theirs) < wide + .5 && ((goal > nose && along < nose + .8) || (goal < -nose && along > -nose))) {
      if (!u.side || Math.abs(theirs + u.side * (wide + .8)) > edge) u.side = Math.abs(mine - theirs) > .5 && Math.abs(theirs + Math.sign(mine - theirs) * (wide + .8)) < edge ? Math.sign(mine - theirs) : theirs > 0 ? -1 : 1
      lat = theirs + u.side * (wide + .9)
      if (goal > nose && along > -nose - 1 && Math.abs(mine - lat) > .9) want = Math.min(want, prey.speed + 1)
    } else if (goal > nose && along < nose + .8) lat = theirs + Math.sign(mine - theirs) * (wide + .7)
    else u.side = 0
    if (goal > nose && along > nose && slot) {
      // In front: match the line, then slow down so the player has to brake.
      want = along > goal + 14 ? Math.max(9, prey.speed - 5 - (along - goal) * .25) : Math.max(0, prey.speed - 1.5 - ctx.level * .8 + (goal - along) * .5)
    }
    if (ctx.level >= 3 && slot && Math.abs(error) < 3) u.ram = true
    const bend = network.fastSpeed(road, dir, u.s) * u.skill.skill * 1.05
    u.want = clamp(want, 0, Math.min(bend, u.skill.top)); u.stray = .3
    const look = clamp(v * .7, 8, 34)
    map.roadPose(road, u.s + look * dir, clamp(lat, -edge, edge) * dir, pose)
    u.tx = pose.x; u.tz = pose.z; u.line = clamp(lat, -edge, edge)
  }

  /** Along a road at speed, round the traffic. */
  function follow(u, road, dir, wish, ctx, want) {
    const v = Math.max(0, u.speed), look = clamp(v * .75, 8, 42)
    chooseLine(u, road, dir, wish, ctx)
    map.roadPose(road, u.s + look * dir, u.line * dir, pose)
    u.tx = pose.x; u.tz = pose.z
    u.want = Math.max(0, Math.min(want, u.lineV, network.fastSpeed(road, dir, u.s) * u.skill.skill, u.skill.top))
  }

  /** Straight over open ground, or the last metres around a slow player. */
  function direct(u, prey, ctx) {
    const slot = slotOf(u), slow = prey.speed < 4, lead = clamp(u.away / (Math.abs(u.speed) + 12), 0, 1.3)
    const a = slot ? slot.along : -14 - 6 * u.rank, l = slot ? slot.lat : (u.rank % 2 ? 3 : -3)
    const x = prey.x + prey.fx * a - prey.fz * l + prey.vx * lead, z = prey.z + prey.fz * a + prey.fx * l + prey.vz * lead
    const dx = x - u.x, dz = z - u.z, d = Math.hypot(dx, dz)
    u.stray = prey.onRoad ? .2 : 0
    if (slow) {
      u.tx = x; u.tz = z
      const sin = Math.sin(u.heading), cos = Math.cos(u.heading), on = dx * sin - dz * cos
      if (on < -1.2 && d < 28 && sin * prey.fx - cos * prey.fz > .4) {
        // Overshot: back up into place instead of turning round.
        u.backing = true; u.want = -Math.min(7, Math.sqrt(5 * d)); u.curve = clamp(2 * (dx * cos + dz * sin) / (d * d), -.2, .2)
        return
      }
      // Close enough counts: a car pressed against the player's does not need to shuffle.
      u.want = d < 1.5 || (u.away < prey.hl + u.hl + 1.6 && Math.abs(u.speed) < 1 && u.settled > 1.2) ? 0 : Math.min(15, Math.sqrt(6.5 * Math.max(0, d - .8)) + .8)
      return
    }
    const ahead = clamp(Math.abs(u.speed) * .5, 4, 16), blend = d < 14 ? 1 - d / 14 : 0
    u.tx = x + prey.fx * ahead * blend; u.tz = z + prey.fz * ahead * blend
    const along = dx * prey.fx + dz * prey.fz, off = Math.abs(wrapAngle(Math.atan2(dx, -dz) - u.heading))
    u.want = d < 14 ? clamp(prey.speed + along * .7, 3, 45) : clamp(prey.speed + d * .5, 8, 45) * (off > 1.2 ? .4 : 1)
    if (ctx.level >= 3 && d < 5) u.ram = true
  }

  /** The shortest way along the roads to a place on another road. */
  function travel(u, road, s, prey, ctx, pace) {
    if (!u.road) { u.tx = prey.x; u.tz = prey.z; u.want = 12; u.stray = 0; return }
    if (!road) { road = u.road; s = u.s + 200 }
    s = map.wrapS(road, s)
    if (!u.onRoad) {
      map.roadPose(u.road, u.s, 0, pose)
      u.tx = pose.x; u.tz = pose.z; u.want = 13; u.stray = 0
      return
    }
    if ((u.routeT -= ctx.step) <= 0 || !u.legs?.length || u.legs[0].road !== u.road) { u.legs = network.route(u.road, u.s, road, s).legs; u.routeT = .7 }
    const [leg, next] = u.legs
    if (!leg) { u.tx = prey.x; u.tz = prey.z; u.want = 8; return }
    const left = leg.road.closed ? ((leg.to - u.s) * leg.dir % leg.road.length + leg.road.length) % leg.road.length : (leg.to - u.s) * leg.dir
    const lane = Math.abs(map.laneOffset(leg.road, 0, 1)), top = pace * u.skill.top
    follow(u, leg.road, leg.dir, lane, ctx, top)
    if (!next) { if (pace < 1) u.want = Math.min(u.want, Math.sqrt(8 * Math.max(0, left)) + 2); return }
    const turn = Math.abs(wrapAngle(map.roadPose(leg.road, leg.to, 0, pose).heading + (leg.dir < 0 ? Math.PI : 0) - map.roadPose(next.road, next.from, 0, at2).heading - (next.dir < 0 ? Math.PI : 0)))
    if (turn > .35) u.want = Math.min(u.want, Math.sqrt((turn > .9 ? 8.2 : 13) ** 2 + 12 * Math.max(0, left - 9)))
    const look = clamp(Math.max(0, u.speed) * .75, 8, 42)
    if (left < look && left > -20) {
      map.roadPose(next.road, next.from + next.dir * (look - left), Math.abs(map.laneOffset(next.road, 0, 1)) * next.dir, pose)
      u.tx = pose.x; u.tz = pose.z; u.stray = .15
      if (left < 5) u.routeT = 0
    }
  }
  const at2 = {}
  return { locate, assign, pursue, travel, follow, between, slots }
}
