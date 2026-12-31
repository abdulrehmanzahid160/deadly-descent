/** The bridge travels along the hall. Pause its clock while the factory is out of view. */
export function createFactoryMotion(mesh, { x, y, z }) {
  const reach = 125
  let phase = 0
  mesh.position.set(x, y, z)
  return {
    update(dt, eye) {
      mesh.visible = Math.hypot(eye.x - x, eye.y - y, eye.z - z) < reach
      if (!mesh.visible) return
      phase = (phase + dt * .045) % (Math.PI * 2)
      mesh.position.z = z + Math.sin(phase) * 24
    },
  }
}
