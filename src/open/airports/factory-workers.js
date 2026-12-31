import { AIR_BASE } from '../core/mapData.js'
import { createPosts } from '../government/crew.js'
import { FLOOR_LIFT } from './missile-factory.js'

export function createFactoryWorkers({ scene, map, people }) {
  const { x, z } = AIR_BASE.factory, y = map.areas.find(a => a.id === 'base-factory').y + FLOOR_LIFT
  const spots = [-18, -6, 6, 18].map((at, i) => ({
    x: x + 11.25, y, z: z + at, heading: i % 2 ? Math.PI / 2 : -Math.PI / 2,
    still: true, make: () => people.createCivilian(i + 2),
  }))
  spots.push({ x: x + 5.6, y, z: z + 30, heading: -Math.PI / 2, still: true, make: () => people.createOfficer() })
  const posts = createPosts({ scene, spots, reach: 105 })
  return {
    update(dt, eye) {
      posts.show(Math.hypot(eye.x - x, eye.y - y, eye.z - z) < 108)
      posts.update(dt, eye)
    },
    destroy: posts.destroy,
  }
}
