import { dress } from './dress.js'
import { createJetSim } from './jet-sim.js'
import { JET_TYPES } from './jet-types.js'

const loaders = {
  fighter: () => import('./model-fighter.js'),
  turboprop: () => import('./model-turboprop.js'),
  bizjet: () => import('./model-bizjet.js'),
  airliner: () => import('./model-airliner.js'),
}

export async function createJet(type, ctx) {
  if (!Object.hasOwn(loaders, type)) throw new RangeError(`Unknown aircraft: ${type}`)
  const { loadAirframe } = await loaders[type]()
  const frame = await loadAirframe()
  const body = createJetSim(JET_TYPES[type], frame, ctx)
  const { root, seat, door, camera, cabin, spinners, lights, lamp, animate } = frame
  Object.assign(body, { seat, door, camera, cabin })
  return dress(body, ctx.map, root, {
    rest: b => b.standHeight, pivot: b => b.massHeight, spinners, lights, lamp,
    animate: dt => animate(body, dt),
  })
}
