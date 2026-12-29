import { loadPassengerJet } from './interior.js'

const layout = {
  dims: { length: 28.61, span: 28.32, height: 11.27, halfWidth: 2.01, noseZ: -14.39, tailZ: 14.22, wingZ: -.4, wingY: 2.38 },
  gear: { noseZ: -10.528, mainZ: 0, track: 2.77, radius: .543 },
  seat: { x: -.43, y: 3.90, z: -11.9 },
  cabin: { x: 0, y: 4.29, z: 4.7 },
  door: { x: -4.15, z: -9.52 },
  camera: { distance: 41, height: 10 },
  lights: [[-14.11, 3.34, 3.63, 0xff241c, 1.0], [14.11, 3.34, 3.63, 0x25ff72, 1.0],
    [0, 5.65, 13.88, 0xffffff, .9], [0, 5.27, -2, 0xff2a1a, 1.9, 'beacon']],
  lamp: 26,
}

export async function loadAirframe() {
  return loadPassengerJet('airliner', layout)
}
