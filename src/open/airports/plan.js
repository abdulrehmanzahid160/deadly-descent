// Decides what stands on both airfields. Pure logic: writes geometry buffers and colliders, no DOM, so it runs in Node tests.
import { createPlan, Writer } from '../buildings/mesh.js'
import { createGround } from '../buildings/ground.js'
import { buildInternational, radarDish } from './field.js'
import { buildBaseSite } from './air-base.js'
import { buildMissileFactory } from './missile-factory.js'

/** home: buildHomeAirfield(plan, writer). only: 'international' or 'home' (demos and tests). */
export function planAirports({ map, colliders, home, only }) {
  const plan = createPlan({ map, colliders }), w = new Writer(plan)
  Object.assign(plan, { ground: createGround(), parking: [], flags: [], radar: null, dish: null })
  if (only !== 'home') {
    plan.region = 'international'; buildInternational(plan, w)
    // The dish turns, so it is a small zone of its own that never joins the others.
    const dish = plan.zone('dish', { x: plan.radar.x, z: plan.radar.z }); dish.y = plan.radar.y
    w.at(dish, plan.radar.x, plan.radar.y, plan.radar.z, 0, () => radarDish(w)); plan.zones.delete('dish'); plan.dish = dish.sets.solid
  }
  if (home && only !== 'international') { plan.region = 'home-airfield'; home(plan, w) }
  if (!only) { plan.region = 'air-base'; buildBaseSite(plan, w); buildMissileFactory(plan, w) }
  return plan
}
