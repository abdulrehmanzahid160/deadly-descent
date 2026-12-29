// Puts a car model where the simulated car is. Works on any object with position and rotation, so it needs no Three.js.
const glow = (target, on, bright, dim) => {
  if (!target) return
  if (Array.isArray(target)) { for (const item of target) glow(item, on, bright, dim); return }
  const material = target.isMaterial || target.emissiveIntensity !== undefined ? target : target.material
  if (Array.isArray(material)) glow(material, on, bright, dim)
  else if (material && material.emissiveIntensity !== undefined) material.emissiveIntensity = on ? bright : dim
  else if (target.isObject3D) target.visible = on
}

/** Model groups follow the contract: userData.wheels = [{ spin, steer, front, left, radius }], steeringWheel, brakeLights, reverseLights. */
export function poseModel(group, car) {
  const data = group.userData
  group.rotation.order = 'YXZ'
  group.position.set(car.x, car.y + car.lift, car.z)
  group.rotation.set(car.pitch + car.bodyPitch, -car.heading, -(car.roll + car.bodyRoll))
  if (data.wheels) for (const part of data.wheels) {
    const wheel = car.wheels[(part.front ? 0 : 2) + (part.left ? 0 : 1)], hub = part.steer || part.spin
    if (!hub) continue
    if (part.restY === undefined) part.restY = hub.position.y
    hub.position.y = part.restY + wheel.compression
    if (part.spin === hub) hub.rotation.order = 'YXZ'
    if (part.front) hub.rotation.y = -car.steerAngle
    if (part.spin) part.spin.rotation.x = -wheel.spin
  }
  if (data.steeringWheel) data.steeringWheel.rotation.z = -(car.steerAngle * 3.4 + car.steer * .5)
  glow(data.brakeLights, car.braking > .02, 5, .9)
  glow(data.reverseLights, car.reversing, 3, 0)
}
