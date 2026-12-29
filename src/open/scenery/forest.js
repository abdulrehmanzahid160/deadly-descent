// All plants and rocks: trees and bushes (trees.js, plants.js), boulders, grass and flowers (ground-cover.js).
import * as THREE from 'three'
import { plantForest } from './placement.js'
import { createGrass, createRocks } from './ground-cover.js'
import { createTrees } from './trees.js'

/** forest: the density grid from forestGrid(). Reads shared.renderer, shared.anisotropy, shared.terrain (uniforms), shared.shadow and shared.view. */
export function createForest({ map, rules, shared, colliders, forest, quality }) {
  const trees = createTrees({ shared, colliders, plan: plantForest(map, rules, forest) }), rocks = createRocks({ map, rules, shared, colliders }), grass = createGrass({ shared })
  const group = new THREE.Group(); group.name = 'forest'
  group.add(trees.group, rocks.group, grass.group)
  let force = true
  const api = {
    group,
    /** Fills the buffers for the captured surroundings, seen from one point in every direction. */
    capture(from) { trees.capture(from); force = true },
    /** shared.view = { eye, look, frustum } is refreshed by index.js just before this call. */
    update() { const seen = { ...shared.view, force }; trees.update(seen); rocks.update(seen); force = false },
    setQuality(q) { trees.setQuality(q); rocks.setQuality(q); grass.setQuality(q); force = true },
    destroy() { trees.destroy(); rocks.destroy(); grass.destroy() },
  }
  api.setQuality(quality)
  return api
}
