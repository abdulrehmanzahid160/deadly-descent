import { CAR_MODELS, loadCarModel, loadPoliceModel, loadTrafficModels } from '../cars/models.js'
// ?car=<id> loads one garage car only; default: all four.
export default async ({ scene, camera, params, studio }) => {
  const { sun } = studio(), want = params.get('car'), list = CAR_MODELS.filter(c => !want || want.split(',').includes(c.id)), cars = {}
  for (const item of list) { cars[item.id] = await loadCarModel(item.id); scene.add(cars[item.id]) }
  const dark = on => { sun.intensity = on ? .1 : 3; scene.environmentIntensity = on ? .09 : .6; scene.background.set(on ? 0x05070b : 0x9fb0ba) }
  const show = (id, x = 0, z = 0, turn = 0) => { const c = cars[id]; c.visible = true; c.position.set(x, 0, z); c.rotation.y = turn }
  const only = id => { dark(false); camera.fov = 38; camera.updateProjectionMatrix(); for (const c of Object.values(cars)) { c.visible = false; for (const w of c.userData.wheels) if (w.steer) w.steer.rotation.y = 0 } if (id) show(id) }
  const look = (p, t) => { camera.position.set(...p); camera.lookAt(...t) }
  const shots = {}
  for (const { id, dims } of list) {
    const s = dims.length / 4.5, h = dims.height
    shots[`${id}-front`] = () => { only(id); cars[id].userData.wheels.forEach(w => { if (w.steer) w.steer.rotation.y = .3 }); look([-3.7 * s, 1.25 * h, -4.7 * s], [0, h * .42, -.1]) }
    shots[`${id}-rear`] = () => { only(id); look([3.6 * s, 1.35 * h, 4.7 * s], [0, h * .42, .1]) }
    shots[`${id}-side`] = () => { only(id); look([-7.4 * s, h * .62, 0], [0, h * .5, 0]) }
    shots[`${id}-close`] = () => { only(id); look([-2 * s, h * .75, -2.9 * s], [-.45, h * .42, -1.2 * s]) }
    shots[`${id}-cockpit`] = () => { only(id); camera.fov = 72; camera.updateProjectionMatrix(); const { seat } = cars[id].userData; look([seat.x, seat.y, seat.z], [seat.x, seat.y - .16, seat.z - 1]) }
    shots[`${id}-night`] = () => { only(id); dark(true); const d = cars[id].userData; d.brakeLights.emissiveIntensity = 4; d.headLights.emissiveIntensity = 5; look([3.4 * s, 1.3 * h, 4.4 * s], [0, h * .42, 0]) }
    shots[`${id}-dusk`] = () => { only(id); dark(true); const d = cars[id].userData; d.brakeLights.emissiveIntensity = 1; d.headLights.emissiveIntensity = 5; look([-3 * s, 1.2 * h, -4.2 * s], [0, h * .42, 0]) }
  }
  shots.lineup = () => { only(); list.forEach(({ id }, i) => show(id, (i - (list.length - 1) / 2) * 2.7, 0, .35)); look([-1.2, 2.4, -10], [0, .6, 0]) }
  if (params.has('others')) {
    const police = await loadPoliceModel(), traffic = await loadTrafficModels()
    shots.police = () => { only(); scene.add(police); police.userData.setSiren(true, .1); look([-4, 1.7, -5], [0, .6, 0]) }
    shots.traffic = () => { only(); police.visible = false; traffic.forEach((t, i) => { const c = t.make(['#b9bdc0', '#7d1b20', '#20344f', '#d8d6cc', '#2b2f33', '#5a6650'][i % 6]); c.position.x = (i - (traffic.length - 1) / 2) * 2.6; c.rotation.y = .35; scene.add(c) }); look([-1, 2.6, -11], [0, .6, 0]) }
  }
  return { shots }
}
