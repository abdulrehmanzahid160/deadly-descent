import { loadPassengerJet } from './interior.js'

const layout = {
  dims: { length: 18.63, span: 19.32, height: 6.84, halfWidth: 1.01, noseZ: -10.02, tailZ: 8.61, wingZ: -.36, wingY: 1.32 },
  gear: { noseZ: -7.032, mainZ: 0, track: 1.85, radius: .322 },
  seat: { x: -.42, y: 2.55, z: -7.45 },
  cabin: { x: 0, y: 2.91, z: -1.06 },
  door: { x: -1.81, z: -6.06 },
  camera: { distance: 27, height: 6.6 },
  lights: [[-9.55, 2.86, 3.07, 0xff241c, .85], [9.55, 2.86, 3.07, 0x25ff72, .85],
    [0, 3.88, 8.35, 0xffffff, .7], [0, 3.16, -2.2, 0xff2a1a, 1.2, 'beacon']],
  lamp: 20,
}

export async function loadAirframe() {
  return loadPassengerJet('bizjet', layout)
}
