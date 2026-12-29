export const JET_TYPES = {
  fighter: { type: 'fighter', mass: 9000, topSpeed: 120, rotate: 46, acceleration: 4.8, airBrake: 8.5, bank: .72, rollRate: 1.1, turn: .43, pull: .34, minRunway: 620, loops: true },
  turboprop: { type: 'turboprop', mass: 3200, topSpeed: 75, rotate: 38, acceleration: 4.0, airBrake: 5.4, bank: .65, rollRate: .93, turn: .42, pull: .30, minRunway: 460 },
  bizjet: { type: 'bizjet', mass: 16000, topSpeed: 85, rotate: 47, acceleration: 4.25, airBrake: 5.2, bank: .63, rollRate: .9, turn: .43, pull: .29, minRunway: 620 },
  airliner: { type: 'airliner', mass: 44000, topSpeed: 80, rotate: 55, acceleration: 3.7, airBrake: 4.8, bank: .60, rollRate: .82, turn: .44, pull: .27, minRunway: 680 },
}

export const LIGHT_PLANE = { type: 'light', topSpeed: 80, rotate: 29, acceleration: 3.2, airBrake: 5, bank: .72, rollRate: 1.1, turn: .45, pull: .32, minRunway: 360 }
