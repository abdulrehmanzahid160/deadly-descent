// The people who ride with the player when the motorcade is on: a driver at the wheel and a secretary in front.
// The player sits in the back, or beside the driver in a car with two seats.
const TWO_SEATS = new Set(['ferrari'])
const HIP = .7 // The hips are about this far below the eyes.

export function createStaff({ scene, people }) {
  const driver = people.createGuard?.(3) || people.createCivilian(0), secretary = people.createCivilian(1)
  for (const person of [driver, secretary]) { person.object.visible = false; scene.add(person.object) }
  secretary.passenger = true
  let seated = null
  const longer = vehicle => vehicle.item?.stretch || 0 // How much further back the rear seat of a limousine is.
  const twoSeats = vehicle => TWO_SEATS.has(vehicle.item?.id)
  /** Where the player's eyes are while being driven. */
  function eye(vehicle) {
    const { x, y, z } = vehicle.seat
    return twoSeats(vehicle) ? { x: -x, y, z } : { x: -x * .3, y: y + .06, z: z + .8 + longer(vehicle) } // Between the front seats, so that the road can be seen.
  }
  const place = ({ x, y, z }) => ({ x, z, hip: Math.max(.2, y - HIP) })
  /** atWheel: the player sits at the wheel, so the driver follows in one of the SUVs. */
  function update(dt, vehicle, inside, atWheel) {
    const { x, y, z } = vehicle?.seat || {}
    if (vehicle !== seated) {
      seated = vehicle
      for (const person of [driver, secretary]) {
        person.object.visible = !!vehicle
        // The seat height is read when the clip starts, so the place comes first.
        if (vehicle) { person.stop(); person.placeAtCar(vehicle.model, 'drive', place(vehicle.seat)); person.play('drive') } else person.stop()
      }
    }
    if (!vehicle) return
    driver.placeAtCar(vehicle.model, 'drive', place(vehicle.seat))
    driver.object.visible = !atWheel; driver.setMotion(0, { turning: (vehicle.body.steerAngle || 0) * 2 }); driver.update(dt)
    // In a car with two seats the secretary follows in one of the SUVs.
    secretary.object.visible = !twoSeats(vehicle)
    if (secretary.object.visible) { secretary.placeAtCar(vehicle.model, 'drive', place({ x: -x, y, z })); secretary.update(dt) }
    // From inside, the head in front must not fill the view of a player beside or behind it.
    if (inside && twoSeats(vehicle)) secretary.object.visible = false
  }
  return { eye, seat: vehicle => place(twoSeats(vehicle) ? eye(vehicle) : vehicle.item?.id === 'challenger' ? { x: -vehicle.seat.x, y: vehicle.seat.y - .17, z: vehicle.seat.z + .68 } : { x: -vehicle.seat.x, y: vehicle.seat.y, z: vehicle.seat.z + .84 + longer(vehicle) }), update, destroy() { for (const person of [driver, secretary]) { scene.remove(person.object); person.dispose?.() } } }
}
