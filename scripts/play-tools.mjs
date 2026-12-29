// Runs inside the page: puts the player into any vehicle and lets a simple driver steer it, faster than real time.
export const installTools = (page, deadline = null) => page.evaluate(async limit => {
  const game = window.__open, d = game.debug, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), keys = o => { for (const k in d.input.held) d.input.held[k] = false; Object.assign(d.input.held, o) }
  const dynamics = limit && await import('/src/open/core/dynamics.js')
  const timeLeft = () => limit === null || Date.now() < limit
  const hot = new Set()
  let telemetry, originalContact, originalRigUpdate, photoPhase, photoMode

  function contact(a, b, hit) {
    const wa = a.yawRate || 0, wb = b?.yawRate || 0
    const vx = a.vx - (hit.pz - a.z) * wa - (b ? b.vx - (hit.pz - b.z) * wb : 0)
    const vz = a.vz + (hit.px - a.x) * wa - (b ? b.vz + (hit.px - b.x) * wb : 0)
    const speed = Math.max(0, -vx * hit.nx - vz * hit.nz)
    if (a === d.player.body || b === d.player.body) {
      telemetry.player = Math.max(telemetry.player, speed)
      if (speed > .05) { telemetry.contacts++; telemetry.lastHit = hit.shape?.tag || b?.kind || 'static' }
    }
    if (a.kind === 'escort' || b?.kind === 'escort') telemetry.escort = Math.max(telemetry.escort, speed)
  }

  function sampleVehicles() {
    hot.clear()
    if (d.player.body) hot.add(d.player.body)
    for (const body of d.escort.units) hot.add(body)
    const others = [...new Set([...d.player.parked, ...d.traffic.cars, ...d.police.units, ...hot])]
    const step = 1 / 30
    for (const a of hot) for (const b of others) {
      if (a === b || (a.kind === 'escort' && (b === d.player.body || b.kind === 'escort' && a.id > b.id))) continue
      if (Math.abs(a.x - b.x) > 14 || Math.abs(a.z - b.z) > 14) continue
      // Sample projected overlap before the solver has separated the two vehicles.
      const nextA = { ...a, x: a.x + a.vx * step, z: a.z + a.vz * step }
      const nextB = { ...b, x: b.x + b.vx * step, z: b.z + b.vz * step }
      const hit = dynamics.bodyOverlap(nextA, nextB)
      if (hit) contact(a, b, hit)
    }
  }

  const t = window.__t = {
    keys, timeLeft, find: id => d.vehicles.find(v => v.id === id),
    skip(seconds, each) {
      let i = 0
      for (const n = Math.round(seconds * 30); i < n; i++) {
        if ((i % 30 === 0 && !timeLeft()) || each?.(i / 30) === false) break
        if (telemetry) sampleVehicles()
        const start = telemetry ? performance.now() : 0
        d.simulate(1 / 30)
        if (telemetry) {
          telemetry.ms += performance.now() - start; telemetry.steps++
          for (const hit of d.traffic.hits) {
            telemetry.player = Math.max(telemetry.player, hit.speed)
            telemetry.contacts++; telemetry.lastHit = 'traffic'
          }
        }
      }
      return i / 30
    },
    sit(id) {
      if (d.state.mode !== 'foot') d.toHome()
      const v = t.find(id)
      if (!v) throw new Error(`Missing vehicle ${id}`)
      keys({}); d.enter(v); t.skip(limit === null || v.kind === 'car' ? 3.2 : .55)
      if (d.player.body !== v.body && limit !== null) throw new Error(`Could not enter ${id}`)
      return d.state.mode
    },
    track() {
      telemetry = { player: 0, escort: 0, contacts: 0, lastHit: null, steps: 0, ms: 0 }
      originalContact ||= d.colliders.bodyContact
      d.colliders.bodyContact = function (body) {
        const hit = originalContact.call(this, body)
        if (hit && (body === d.player.body || body.kind === 'escort')) contact(body, null, hit)
        return hit
      }
    },
    metrics() {
      const { player, escort, contacts, lastHit, steps, ms } = telemetry
      return { playerContactMps: +player.toFixed(2), escortContactMps: +escort.toFixed(2), contactSamples: contacts, lastHit, averageSimulateMs: steps ? +(ms / steps).toFixed(3) : null }
    },
    untrack() { if (originalContact) d.colliders.bodyContact = originalContact; telemetry = null },
    above(points, heading, minimum) {
      const centre = new d.THREE.Vector3()
      for (const point of points) centre.add(point)
      centre.divideScalar(points.length)
      const radius = Math.max(minimum, ...points.map(p => Math.hypot(p.x - centre.x, p.y - centre.y, p.z - centre.z)))
      const distance = radius * 2.4, angle = heading + .45
      d.camera.position.set(centre.x + Math.sin(angle) * distance * .64, centre.y + distance * .92, centre.z - Math.cos(angle) * distance * .64)
      d.camera.lookAt(centre); d.camera.fov = 50; d.camera.near = .2; d.camera.updateProjectionMatrix()
    },
    photo(view) {
      photoPhase = d.state.phase
      if (typeof view === 'number') { photoMode = d.rig.modes[d.state.mode]; d.rig.modes[d.state.mode] = view; d.present(.6) }
      if (typeof view === 'function') {
        originalRigUpdate = d.rig.update
        d.rig.update = view
        d.present(0)
      }
      d.state.phase = 'paused'
    },
    endPhoto() {
      if (originalRigUpdate) { d.rig.update = originalRigUpdate; originalRigUpdate = null }
      if (photoMode !== undefined) { d.rig.modes[d.state.mode] = photoMode; photoMode = undefined }
      if (photoPhase) { d.state.phase = photoPhase; photoPhase = null }
    },
    takeoff(id, runway, rotate) {
      t.sit(id)
      const b = d.player.body, offset = runway.length / 2 - 28
      b.place(runway.x - Math.sin(runway.heading) * offset, runway.z + Math.cos(runway.heading) * offset, runway.heading)
      b.applyToModel(); d.rig.snap(b.heading)
      return t.climb(rotate)
    },
    climb(rotate) {
      const b = d.player.body
      let rotateKmh = null, liftOff = null
      game.setControl('forward', true)
      const seconds = t.skip(45, elapsed => {
        if (b.crashed || d.player.body !== b || b.altitude >= 150) return false
        if (!b.onGround && liftOff === null) { liftOff = elapsed; rotateKmh = +(b.airspeed * 3.6).toFixed(1) }
        // Accelerate in the initial climb before asking for a steep pitch.
        game.setControl('arrowDown', b.onGround ? b.airspeed >= rotate * .88 : b.airspeed >= rotate * 1.32)
      })
      keys({})
      return { rotateKmh, seconds, liftOff, altitude: +b.altitude.toFixed(1), reached: b.altitude >= 150, crashed: b.crashed || d.player.body !== b }
    },
    wingmen() {
      const owned = new Set(d.vehicles.map(v => v.model))
      return d.scene.children.filter(model => model.visible && model.name === d.state.mode && !owned.has(model))
    },
    onRoad(id, road, s, dir, kmh) {
      const v = t.find(id), r = d.map.roadById?.[road] || d.map.roads.find(q => q.id === road), p = d.map.roadPose(r, s, d.map.laneOffset(r, r.lanes - 1, dir))
      v.body.place(p.x, p.z, p.heading + (dir < 0 ? Math.PI : 0), kmh / 3.6); v.body.engineOn = true; d.rig.snap(v.body.heading); t.route = { r, dir, v }; t.skip(.1)
    },
    /** One decision of the driver: keep to the lane at the wanted speed. */
    steer(kmh) {
      const { r, dir, v } = t.route, b = v.body, near = d.map.nearestRoad(b.x, b.z, 200); if (!near) return
      const road = near.road === r ? r : near.road, look = 9 + b.speed * .55, p = d.map.roadPose(road, near.s + dir * look, d.map.laneOffset(road, road.lanes - 1, dir))
      const e = wrap(Math.atan2(p.x - b.x, -(p.z - b.z)) - b.heading), v_ = b.speed * 3.6
      keys({ forward: v_ < kmh, back: v_ > kmh + 6, left: e < -.02, right: e > .02 })
    },
    state() { const p = d.player, b = p.body, r = d.info(); return { mode: d.state.mode, x: Math.round(p.x), y: +p.y.toFixed(1), z: Math.round(p.z), kmh: Math.round(p.speed * 3.6), hp: b && Math.round(b.health * 100) / 100, alt: b?.altitude && Math.round(b.altitude), ground: b?.onGround, fps: d.state.fps, scale: +d.state.scale.toFixed(2), calls: r.calls, ktris: Math.round(r.triangles / 1000), police: `${d.police.state.status} ${d.police.state.level}`, units: d.police.units.length, traffic: d.traffic.cars.length, people: d.crowd.people.length, cash: d.state.cash, finite: Number.isFinite(p.x + p.y + p.z) } },
  }
}, deadline)
