// A beam of light and the bright patch where it meets the ground. Used by the towers and by the helicopter above the motorcade.
import * as THREE from 'three'

/** The beam starts at the lamp, points to -z and fades on its way. */
export function beamShape() {
  const geometry = new THREE.ConeGeometry(1, 1, 20, 6, true).translate(0, -.5, 0).rotateX(Math.PI / 2), p = geometry.attributes.position, c = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) c.fill(Math.max(0, 1 - Math.abs(p.getZ(i))) ** 1.6, i * 3, i * 3 + 3)
  geometry.setAttribute('color', new THREE.BufferAttribute(c, 3)); return geometry
}
/** The spot fades towards its edge. */
export function spotShape() {
  const geometry = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), c = new Float32Array(geometry.attributes.position.count * 3)
  c.fill(1, 0, 3); geometry.setAttribute('color', new THREE.BufferAttribute(c, 3)); return geometry
}
export const shine = opacity => new THREE.MeshBasicMaterial({ color: 0xdfeaff, vertexColors: true, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })

/** One light that points wherever aim() says. */
export function createSearchlight(scene, { wide = .085 } = {}) {
  const geometry = [beamShape(), spotShape()], materials = [shine(.2), shine(.35)], beam = new THREE.Mesh(geometry[0], materials[0]), spot = new THREE.Mesh(geometry[1], materials[1]), to = new THREE.Vector3()
  beam.renderOrder = spot.renderOrder = 5; beam.visible = spot.visible = false; scene.add(beam, spot)
  return {
    beam, spot,
    /** From the lamp to the ground. strength 0 puts it out. */
    aim(x, y, z, gx, gy, gz, strength) {
      beam.visible = spot.visible = strength > .01; if (!beam.visible) return
      const d = Math.hypot(gx - x, gy - y, gz - z), r = d * wide
      beam.position.set(x, y, z); beam.lookAt(to.set(2 * x - gx, 2 * y - gy, 2 * z - gz)); beam.scale.set(r, r, d * 1.1) // lookAt turns +z to the point, the beam runs along -z.
      spot.position.set(gx, gy + .2, gz); spot.rotation.y = -Math.atan2(gx - x, z - gz); spot.scale.set(r * 1.05, 1, r * 1.05 * Math.min(2.6, d / Math.max(1, y - gy)))
      materials[0].opacity = .16 * strength; materials[1].opacity = .4 * strength
    },
    destroy() { scene.remove(beam, spot); for (const item of [...geometry, ...materials]) item.dispose() },
  }
}
