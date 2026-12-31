// Decides what stands where. Pure logic: writes geometry buffers and colliders, no DOM, so it runs in Node tests.
import { createPlan, Writer } from './mesh.js'
import { createGround } from './ground.js'
import { buildHome } from './home.js'
import { buildTown } from './town.js'
import { buildBatteries } from './battery.js'
import { buildCapital } from './capital.js'
import { buildAirfields } from './airfields.js'
import { buildAirBase } from './air-base.js'
import { buildSecurity } from './security.js'
import { buildRoadside } from './roadside.js'
import { buildBeachCity } from './beach-city.js'
import { buildBeachVilla } from './beach-villa.js'

/** only: list of parts to build (demos and tests); all of them by default. */
export function planBuildings({ map, colliders, only }) {
  const plan = createPlan({ map, colliders }), w = new Writer(plan)
  Object.assign(plan, { ground: createGround(), sidewalks: [], doors: [], parking: [], fountains: [], flags: [], beacons: [] })
  const parts = { home: buildHome, airfields: buildAirfields, base: buildAirBase, town: buildTown, capital: buildCapital, batteries: buildBatteries, security: buildSecurity, roadside: buildRoadside, amara: buildBeachCity, villa: buildBeachVilla }
  for (const [name, build] of Object.entries(parts)) if (!only || only.includes(name)) { plan.region = name; build(plan, w) }
  return plan
}
