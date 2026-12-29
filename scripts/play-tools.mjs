// Runs inside the page: puts the player into any vehicle and lets a simple driver steer it, faster than real time.
export const installTools = page => page.evaluate(() => {
  const d = window.__open.debug, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), keys = o => { for (const k in d.input.held) d.input.held[k] = false; Object.assign(d.input.held, o) }
  const t = window.__t = {
    keys, find: id => d.vehicles.find(v => v.id === id),
    skip(seconds, each) { for (let i = 0, n = Math.round(seconds * 30); i < n; i++) { if (each && each(i / 30) === false) break; d.simulate(1 / 30) } },
    sit(id) { if (d.state.mode !== 'foot') d.toHome(); const v = t.find(id); keys({}); d.enter(v); t.skip(3.2); return d.state.mode },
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
})
