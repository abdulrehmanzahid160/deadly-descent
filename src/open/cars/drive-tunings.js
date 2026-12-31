// Handling data. Speeds in km/h, power in W, frequencies in Hz (front, rear), everything else SI.
//   gears: road speed at the red line in each gear     drive: share of the torque sent to the front
//   grip: tyre friction front, rear                    peak: slip angle (rad) where the tyre gives most; more = lazier
//   slide: grip left once the tyre is fully sliding    traction: wheel torque allowed, 1 = never spins on its own
//   offroad: below 0 loses extra grip on loose ground, 1 would not notice it
//   slideAngle: drift angle (rad) held on the throttle    steady: strength of the electronic stability help  roll: anti-roll bar stiffness front, rear, relative to the springs
export const TUNINGS = {
  super: {
    name: 'super', mass: 1470, power: 440e3, top: 270, reverse: 50, gears: [80, 124, 170, 216, 260, 302, 340], shift: .07,
    drive: .34, rearLoad: .56, cg: .42, grip: [1.2, 1.32], peak: .135, slide: .84, brake: 1.09, frontBrake: .62,
    spring: [1.75, 1.85], damping: .6, roll: [.25, .15], travel: .1, downforce: .95, lock: .6, steerRate: 1.1, traction: .8, steady: 1, offroad: -.25, slideAngle: 0.5, boost: 1.32, tough: 1,
  },
  muscle: {
    name: 'muscle', mass: 1720, power: 335e3, top: 225, reverse: 45, gears: [72, 116, 164, 212, 244, 276], shift: .14,
    drive: 0, rearLoad: .5, cg: .5, grip: [1.07, 1.1], peak: .165, slide: .87, brake: .99, frontBrake: .64,
    spring: [1.4, 1.35], damping: .46, roll: [.2, .05], travel: .13, downforce: .2, lock: .64, steerRate: 1, traction: .92, steady: .55, offroad: -.05, slideAngle: 0.62, boost: 1.32, tough: .85,
  },
  suv: {
    name: 'suv', mass: 2250, power: 245e3, top: 180, reverse: 40, gears: [58, 96, 136, 174, 206, 232], shift: .16,
    drive: .5, rearLoad: .5, cg: .66, grip: [.98, 1.05], peak: .18, slide: .88, brake: .94, frontBrake: .6,
    spring: [1.2, 1.25], damping: .44, roll: [.2, .12], travel: .2, downforce: 0, lock: .62, steerRate: .85, traction: 1, steady: 1, offroad: .62, slideAngle: 0.36, boost: 1.32, tough: .65,
  },
  classic: {
    name: 'classic', mass: 1050, power: 134e3, top: 200, reverse: 38, gears: [56, 92, 132, 172, 208], shift: .2,
    drive: 0, rearLoad: .52, cg: .48, grip: [1, 1.03], peak: .19, slide: .9, brake: .96, frontBrake: .6,
    spring: [1.3, 1.3], damping: .42, roll: [.12, .04], travel: .13, downforce: 0, lock: .66, steerRate: 1.15, traction: 1, steady: .5, offroad: .08, slideAngle: 0.6, boost: 1.32, tough: 1.1,
  },
  sedan: {
    name: 'sedan', mass: 1780, power: 220e3, top: 215, reverse: 42, gears: [64, 100, 138, 178, 220, 262], shift: .09,
    drive: .4, rearLoad: .5, cg: .52, grip: [1.08, 1.17], peak: .15, slide: .86, brake: 1.03, frontBrake: .62,
    spring: [1.4, 1.45], damping: .56, roll: [.24, .14], travel: .13, downforce: .3, lock: .62, steerRate: 1, traction: .82, steady: 1, offroad: 0, slideAngle: .44, boost: 1.32, tough: .85,
  },
  limo: { // Heavy and long, with a big engine and armour.
    name: 'limo', mass: 2650, power: 390e3, top: 225, reverse: 40, gears: [62, 98, 138, 180, 226, 262], shift: .1,
    drive: .5, rearLoad: .52, cg: .54, grip: [1.06, 1.16], peak: .15, slide: .87, brake: 1.02, frontBrake: .6,
    spring: [1.35, 1.4], damping: .6, roll: [.22, .14], travel: .14, downforce: .3, lock: .68, steerRate: .95, traction: 1, steady: 1, offroad: .15, slideAngle: .42, boost: 1.3, tough: .25,
  },
  pickup: {
    name: 'pickup', mass: 2150, power: 172e3, top: 180, reverse: 38, gears: [48, 80, 116, 152, 190], shift: .18,
    drive: .3, rearLoad: .42, cg: .68, grip: [.98, 1.03], peak: .18, slide: .88, brake: .95, frontBrake: .66,
    spring: [1.2, 1.5], damping: .42, roll: [.24, .06], travel: .21, downforce: 0, lock: .6, steerRate: .85, traction: 1.05, steady: .75, offroad: .55, slideAngle: .48, boost: 1.32, tough: .6,
  },
}

// grip: share of the asphalt grip. roll: rolling resistance, soft: extra per m/s. bump: height of the roughness (m).
// loose: 0..1, widens the tyre curve so slides start softly and are easy to hold.
export const SURFACES = {
  asphalt: { grip: 1, roll: .012, soft: 0, bump: 0, loose: 0 },
  concrete: { grip: .98, roll: .012, soft: 0, bump: 0, loose: 0 },
  paving: { grip: .94, roll: .015, soft: 0, bump: .002, loose: 0 },
  gravel: { grip: .7, roll: .03, soft: .0015, bump: .007, loose: .7 },
  sand: { grip: .56, roll: .06, soft: .004, bump: .006, loose: .9 },
  grass: { grip: .62, roll: .045, soft: .003, bump: .012, loose: .6 },
  snow: { grip: .44, roll: .05, soft: .003, bump: .008, loose: 1 },
  water: { grip: .45, roll: .08, soft: .006, bump: .01, loose: .8 },
}
export const DEFAULT_DIMS = { length: 4.55, width: 1.94, height: 1.22, wheelbase: 2.65, track: 1.62, wheelRadius: .35 }
