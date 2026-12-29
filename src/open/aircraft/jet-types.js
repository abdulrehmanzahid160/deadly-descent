export const JET_TYPES = {
  fighter: { type: 'fighter', mass: 9000, topSpeed: 250, rotate: 46, acceleration: 4.8, bank: 1.396, rollRate: 2.6, turn: .50, pull: .92, loops: true },
  turboprop: { type: 'turboprop', mass: 3200, topSpeed: 480 / 3.6, rotate: 38, acceleration: 4.0, bank: 1.12, rollRate: 1.8, turn: .39, pull: .57 },
  bizjet: { type: 'bizjet', mass: 16000, topSpeed: 650 / 3.6, rotate: 47, acceleration: 4.25, bank: 1.05, rollRate: 1.45, turn: .34, pull: .48 },
  airliner: { type: 'airliner', mass: 44000, topSpeed: 560 / 3.6, rotate: 55, acceleration: 3.7, bank: .82, rollRate: .94, turn: .27, pull: .35 },
}
