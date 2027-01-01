// The main battle tank.
//
//   const tank = createTank({ map, colliders, emit, finish: 0 })        // 0 desert sand, 1 woodland, 2 winter white
//   scene.add(tank.model); tank.body.place(x, z, heading)
//   tank.update(dt, input, { yaw, pitch })                              // input as for a car; aim: where the camera looks, pitch up positive
//   shells.add(tank.fire())                                             // null while reloading
//
// body also works on its own like every car body: body.aim = { yaw, pitch }; body.update(dt, input); body.applyTo(model).
import { createTankBody, createShells, GUN, RIG, TANK_DIMS, TANK_TUNING } from './sim.js'
import { createTankModel, createTracers, FINISHES } from './model.js'

export { createShells, createTankBody, createTankModel, createTracers, FINISHES, GUN, RIG, TANK_DIMS, TANK_TUNING }

export function createTank({ map, colliders, emit = () => {}, finish = 0 }) {
  const body = createTankBody({ map, colliders, emit }), model = createTankModel({ finish }), { seat, door, setNight, dispose } = model.userData
  body.applyTo(model)
  return {
    body, model, seat, door, setNight, dispose,
    update(dt, input, aim = body.aim) { body.update(dt, input, aim); body.applyTo(model) },
    fire: () => body.fire(),
  }
}
