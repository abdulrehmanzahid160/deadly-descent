import { clamp, lerp, wrapAngle } from '../core/noise.js'

const SPACING = 1.5
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const direction = (heading, roadHeading) => Math.cos(heading - roadHeading) < 0 ? -1 : 1

function project(points, x, z, start, end, out, hint) {
  out.index = -1; out.distance = Infinity
  let best = Infinity
  for (let i = start; i < end; i++) {
    const a = points[i], b = points[i + 1], dx = b.x - a.x, dz = b.z - a.z, square = dx * dx + dz * dz
    if (square < .0001) continue
    const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / square, 0, 1)
    const d = (x - a.x - dx * t) ** 2 + (z - a.z - dz * t) ** 2
    const arc = lerp(a.arc, b.arc, t), cost = d + (Number.isFinite(hint) ? Math.min(200, Math.abs(hint - arc)) * .055 : 0)
    if (cost >= best) continue
    best = cost; out.distance = d; out.arc = arc; out.index = i
    out.lateral = ((z - a.z) * dx - (x - a.x) * dz) / Math.sqrt(square)
    out.point = t < .5 ? a : b
    out.heading = Math.atan2(dx, -dz)
  }
  out.distance = Math.sqrt(out.distance)
  return out
}

export function createEscortPath(map) {
  const crumbs = [], prediction = [], points = [], routeAt = {}, scratch = {}
  let route = null, source = null, firstPoint = null, sourceLength = 0, routeIndex = 0
  let clock = 0, odometer = 0, zero = 0, lastBody = null
  let lastX = 0, lastZ = 0, residual = 0, lastHeading = 0, road = null, dir = 1, lateral = 0

  function tag(x, z, h, arc) {
    const p = map.nearestRoad(x, z, 120)
    const d = p ? direction(h, p.heading) : 1
    return { x, z, heading: h, arc, road: p?.road, s: p?.s, dir: d, lateral: p ? p.lateral * d : 0,
      connector: !p || p.dist > p.road.halfWidth + 1 }
  }

  function reset() {
    crumbs.length = prediction.length = points.length = 0
    routeIndex = clock = odometer = zero = residual = 0
    lastBody = null; road = null; dir = 1; lateral = 0
  }

  function record(body, h) {
    const { x, z } = body
    let dx = x - lastX, dz = z - lastZ, d = Math.hypot(dx, dz)
    if (lastBody !== body || d > 35) {
      reset(); lastBody = body; crumbs.push(tag(x, z, h, 0)); d = dx = dz = 0
    }
    if (body.speed > .15 && dx * Math.sin(h) - dz * Math.cos(h) > 0) {
      for (let m = SPACING - residual; m <= d; m += SPACING) {
        crumbs.push(tag(lastX + dx * m / d, lastZ + dz * m / d, h, odometer + m))
      }
      odometer += d; residual = odometer - crumbs.at(-1).arc
      while (crumbs.length > 2 && odometer - crumbs[1].arc > 400) crumbs.shift()
    }
    if (Math.abs(wrapAngle(h - lastHeading)) > .17) { clock = 0; lastHeading = h }
    lastX = x; lastZ = z
  }

  function predictRoute(player, h) {
    if (!route || route.length < 2) return false
    project(route, player.x, player.z, Math.max(0, routeIndex - 12), Math.min(route.length - 1, routeIndex + 36), routeAt)
    if (routeAt.distance > 30 || routeAt.index < 0) {
      project(route, player.x, player.z, 0, route.length - 1, routeAt)
    }
    if (routeAt.distance > 60 || (routeAt.distance < 10 && Math.abs(wrapAngle(routeAt.heading - h)) > 1.7)) return false
    routeIndex = routeAt.index
    const a = route[routeIndex], b = route[routeIndex + 1], t = clamp((routeAt.arc - a.arc) / (b.arc - a.arc), 0, 1)
    prediction.push({ ...a, x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), arc: zero })
    for (let i = routeIndex + 1; i < route.length && route[i].arc - routeAt.arc <= 174; i++) {
      prediction.push({ ...route[i], arc: zero + route[i].arc - routeAt.arc })
    }
    const end = route.at(-1), tail = prediction.at(-1)
    if (tail && tail.x === end.x && tail.z === end.z) {
      // Keep the front rows moving through the destination while the player's car parks.
      if (!end.connector && end.road) {
        for (let d = 2.5; tail.arc + d <= zero + 173; d += 2.5) {
          const s = map.wrapS(end.road, end.s + d * end.dir)
          if (!end.road.closed && Math.abs(s - end.s) < d - .1) break
          const p = map.roadPose(end.road, s, end.lateral * end.dir)
          prediction.push({ ...end, x: p.x, z: p.z, heading: p.heading + (end.dir < 0 ? Math.PI : 0), s, arc: tail.arc + d })
        }
      } else {
        for (let d = 2.5; d <= 45 && tail.arc + d <= zero + 173; d += 2.5) {
          const x = end.x + Math.sin(end.heading) * d, z = end.z - Math.cos(end.heading) * d
          if (['grass', 'sand', 'water'].includes(map.groundAt(x, z, scratch).surface)) break
          prediction.push({ ...end, x, z, arc: tail.arc + d })
        }
      }
    }
    return true
  }

  function predictRoad(player, h) {
    const near = map.nearestRoad(player.x, player.z, 120)
    if (!near) return
    let r = near.road, s = near.s, d = direction(h, near.heading), run = 0
    const atEnd = !r.closed && (s < 1 || r.length - s < 1)
    if (atEnd && near.dist > r.halfWidth) {
      const outward = s < 1 ? -1 : 1
      const toward = (player.x - near.x) * Math.sin(near.heading) - (player.z - near.z) * Math.cos(near.heading)
      if (d === outward && toward * outward > 2 && r.id !== 'driveway') {
        const first = tag(player.x, player.z, h, zero)
        const y = map.heightAt(player.x, player.z)
        for (let step = 0; step <= 75; step += 2.5) {
          const x = player.x + Math.sin(h) * step, z = player.z - Math.cos(h) * step
          map.groundAt(x, z, scratch)
          if (step && (scratch.surface === 'water' || Math.abs(scratch.y - y) > 3)) break
          prediction.push({ ...first, x, z, arc: zero + step, heading: h, connector: true })
        }
        return
      }
      d = -outward
    }
    let previous = null
    for (let i = 0; run <= 173 && i < 120; i++) {
      const pose = map.roadPose(r, s)
      if (previous) run += distance(previous, pose)
      const point = { ...pose, heading: pose.heading + (d < 0 ? Math.PI : 0), road: r, s, dir: d, arc: zero + run, lateral: 0 }
      prediction.push(point); previous = point
      const next = s + 2.5 * d, bounded = map.wrapS(r, next)
      if (r.closed || next === bounded || Math.abs(s - bounded) > .01) { s = bounded; continue }
      let turn = Infinity, pick = null, pickDir = 1
      for (const other of map.roads) {
        if (other === r) continue
        const join = map.nearestRoad(pose.x, pose.z, 30, candidate => candidate === other)
        if (!join) continue
        for (const out of [1, -1]) {
          if (!other.closed && (out < 0 ? join.s < 2 : join.s > other.length - 2)) continue
          const a = Math.abs(wrapAngle(join.heading + (out < 0 ? Math.PI : 0) - point.heading))
          if (a < turn) { turn = a; pick = join; pickDir = out }
        }
      }
      if (!pick) break
      r = pick.road; d = pickDir; s = map.wrapS(r, pick.s + 2.5 * d)
    }
  }

  function update(dt, player, force = false) {
    const body = player.body, h = body?.heading ?? player.heading ?? 0
    if (player.mode === 'car' && body) record(body, h)
    if (!force && (clock -= dt) > 0) return
    zero = odometer; clock = .25
    prediction.length = 0
    if (!predictRoute(player, h)) predictRoad(player, h)
    const a = prediction[0]
    road = a?.road || null; dir = a?.dir || 1
    if (road) {
      map.roadPose(road, a.s, 0, scratch)
      lateral = ((player.x - scratch.x) * Math.cos(scratch.heading) + (player.z - scratch.z) * Math.sin(scratch.heading)) * dir
    }
    points.length = 0
    for (const p of crumbs) if (p.arc < zero - .2) points.push(p)
    for (const p of prediction) points.push(p)
  }

  function sample(relative, out) {
    if (!points.length) return null
    const arc = relative + odometer
    let lo = 0, hi = points.length - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (points[mid].arc < arc) lo = mid
      else hi = mid
    }
    const a = points[lo], b = points[hi], t = clamp((arc - a.arc) / Math.max(.001, b.arc - a.arc), 0, 1)
    const p = t < .5 ? a : b
    out.x = lerp(a.x, b.x, t); out.z = lerp(a.z, b.z, t)
    out.heading = a === b ? a.heading : a.heading + wrapAngle(b.heading - a.heading) * t
    out.road = p.road; out.s = p.s; out.dir = p.dir; out.lateral = lerp(a.lateral, b.lateral, t)
    out.connector = a.connector || b.connector || a.road !== b.road
    return out
  }

  return {
    update, reset, sample,
    project(x, z, out, hint) {
      project(points, x, z, 0, points.length - 1, out, hint === undefined ? undefined : hint + odometer)
      out.arc -= odometer
      return out
    },
    setRoute(next) {
      if (next === source && next?.[0] === firstPoint && next?.length === sourceLength) return
      source = next; firstPoint = next?.[0]; sourceLength = next?.length
      routeIndex = 0; clock = 0
      if (!Array.isArray(next) || !next.length || Number.isFinite(next[0].arc)) { route = next; return }
      let arc = 0
      route = next.map((p, i) => {
        const before = next[Math.max(0, i - 1)], after = next[Math.min(i + 1, next.length - 1)]
        if (i) arc += distance(before, p)
        return tag(p.x, p.z, Math.atan2(after.x - before.x, before.z - after.z), arc)
      })
    },
    get road() { return road },
    get dir() { return dir },
    get lateral() { return lateral },
    get trail() { return crumbs.length ? odometer - crumbs[0].arc : 0 },
    get forward() { return prediction.length ? prediction.at(-1).arc - odometer : 0 },
  }
}



