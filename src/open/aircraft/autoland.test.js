import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorldMap } from '../core/worldMap.js'
import { createColliders } from '../core/colliders.js'
import { AIR_BASE, AIRPORT, CAPITAL, HOME_AIRFIELD } from '../core/mapData.js'
import { createAutoland } from './autoland.js'
import { createJetSim } from './jet-sim.js'
import { createPlaneSim } from './plane-sim.js'
import { createHeliSim } from './heli-sim.js'
import { JET_TYPES, LIGHT_PLANE } from './jet-types.js'

const map = createWorldMap(), dt = 1 / 30
const model = {
  dims: { length: 14, span: 12, height: 4, halfWidth: 1, noseZ: -9, tailZ: 5, wingZ: 0, wingY: 1.8 },
  gear: { noseZ: -6, mainZ: 0, track: 1.6, radius: .34 },
}
const starts = [
  [-1700, 820, 80, 1.57], [100, 820, 125, -1.57], [-950, 500, 170, 0],
  [-1150, -550, 80, 1], [500, -1150, 190, -1], [650, 1000, 500, 3.1],
  [1700, 1340, 130, 1.7], [1700, 100, 150, 2.1], [-1000, 1350, 240, 1.2],
  [-500, -1050, 230, .3], [0, 1750, 160, 3.1], [1550, -450, 260, 2],
]

for (const spec of [...Object.values(JET_TYPES), LIGHT_PLANE, { type: 'heli', topSpeed: 40 }]) {
  test(`${spec.type} autoland from 12 varied starts`, () => {
    const failures = []
    for (const [x, z, height, heading] of starts) {
      const world = { map, colliders: createColliders() }
      const body = spec.type === 'light' ? createPlaneSim(world) : spec.type === 'heli' ? createHeliSim(world) : createJetSim(spec, model, world)
      const pilot = createAutoland({ map })
      const speed = spec.topSpeed * .87
      body.place(x, z, heading)
      Object.assign(body, { y: map.heightAt(x, z) + height, altitude: height, onGround: false, engine: 1,
        vx: Math.sin(heading) * speed, vz: -Math.cos(heading) * speed, airspeed: speed })
      assert.ok(pilot.start(body))
      let touchdown, phase
      for (let i = 0; i < 175 / dt && pilot.state.on && !body.crashed; i++) {
        phase = pilot.state.phase
        const input = pilot.controls(dt, body)
        body.update(dt, input)
        if (body.onGround) touchdown ??= { x: body.x, z: body.z, health: body.health }
      }
      const field = [AIRPORT, HOME_AIRFIELD, CAPITAL, AIR_BASE].find(({ runway: r }) => { const s = Math.sin(r.heading), c = Math.cos(r.heading), dx = touchdown?.x - r.x, dz = touchdown?.z - r.z; return Math.abs(dx * s - dz * c) < r.length / 2 && Math.abs(dx * c + dz * s) < r.width / 2 })
      if (body.crashed || !body.canExit || !touchdown || touchdown.health < .99 || spec.type !== 'heli' && !field) {
        failures.push(`${x},${z} via ${pilot.state.name} / ${phase}: ${JSON.stringify(touchdown)} stopped ${body.canExit} crashed ${body.crashed} at ${body.x.toFixed()},${body.z.toFixed()},${body.y.toFixed()}`)
      }
    }
    assert.deepEqual(failures, [])
  })
  test(`${spec.type} lands where the player asks`, () => {
    const failures = []; let tried = 0
    const make = () => { const world = { map, colliders: createColliders() }; return spec.type === 'light' ? createPlaneSim(world) : spec.type === 'heli' ? createHeliSim(world) : createJetSim(spec, model, world) }
    for (const site of createAutoland({ map }).sites(make())) for (const [x, z, height, heading] of starts) {
      const body = make(), pilot = createAutoland({ map }), speed = spec.topSpeed * .87
      body.place(x, z, heading)
      Object.assign(body, { y: map.heightAt(x, z) + height, altitude: height, onGround: false, engine: 1, vx: Math.sin(heading) * speed, vz: -Math.cos(heading) * speed, airspeed: speed })
      tried++
      if (!pilot.start(body, site.id)) { failures.push(`${site.name} from ${x},${z}: no way`); continue }
      for (let i = 0; i < 260 / dt && pilot.state.on && !body.crashed; i++) body.update(dt, pilot.controls(dt, body))
      const far = Math.hypot(body.x - site.x, body.z - site.z)
      if (body.crashed || !body.onGround || !body.canExit || far > (spec.type === 'heli' ? 5 : 600)) failures.push(`${site.name} from ${x},${z}: crashed ${body.crashed} on ground ${body.onGround} at ${body.x.toFixed()},${body.z.toFixed()}`)
    }
    console.log(`# ${spec.type}: ${tried - failures.length} of ${tried} chosen landings`)
    assert.deepEqual(failures, [])
  })
}
