import assert from 'node:assert/strict'
import test from 'node:test'
import { createCar } from './drive.js'

const dt = 1 / 60, kmh = 3.6, deg = 180 / Math.PI, laneWidth = 3.6
const map = {
  groundAt(x, z, out) { return Object.assign(out, { y: 0, surface: 'asphalt' }) },
  normalAt(x, z, out) { return Object.assign(out, { x: 0, y: 1, z: 0 }) },
}
const make = (tuning, speed) => createCar({ map, tuning }).place(0, 0, 0, speed / kmh)
const slip = car => Math.atan2(car.vx * Math.cos(car.heading) + car.vz * Math.sin(car.heading), car.speed) * deg
const rounded = data => Object.fromEntries(Object.entries(data).map(([key, value]) => [key, +value.toFixed(2)]))

test('keyboard manoeuvres on flat asphalt', () => {
  for (const id of ['super', 'muscle', 'suv', 'classic']) {
    const tap = make(id, 40), lane = make(id, 120), corner = make(id, 40), brake = make(id, 100), coast = make(id, 100)
    let peakTap = 0, centre = 0, lanePeak = 0, laneSlip = 0, laneHeading = 0
    let radiusSum = 0, radiusSamples = 0, turnTime = 0, exitSlip = 0, exitYaw = 0
    let stopDistance = 0, stopPull = 0, coastTime = 0, brakeRolling = 1
    for (let i = 0; i < 22; i++) {
      tap.update(dt, { steer: i < 6 ? 1 : 0 })
      peakTap = Math.max(peakTap, tap.steerAngle * deg)
      if (i === 0) centre = tap.steerAngle * deg
    }
    const tapResidual = tap.steerAngle * deg
    for (let i = 0; i < 150; i++) {
      const steer = i < 28 ? 1 : i < 56 ? -1 : 0
      lane.update(dt, { steer, throttle: Math.max(0, Math.min(1, .15 + (120 / kmh - lane.speed) * .65)) })
      lanePeak = Math.max(lanePeak, lane.x)
      laneSlip = Math.max(laneSlip, Math.abs(slip(lane)))
      laneHeading = Math.max(laneHeading, Math.abs(lane.heading * deg))
    }
    for (let i = 0; i < 180 && corner.heading < Math.PI / 2; i++) {
      const vx = corner.vx, vz = corner.vz
      corner.update(dt, { steer: 1, throttle: Math.max(0, Math.min(1, .22 + (40 / kmh - corner.speed) * .8)) })
      const speed = Math.hypot(corner.vx, corner.vz)
      if (corner.heading > .65) {
        radiusSum += speed ** 2 * dt * Math.hypot(vx, vz) / Math.abs(vx * corner.vz - vz * corner.vx)
        radiusSamples++
      }
      turnTime += dt
    }
    for (let i = 0; i < 120; i++) {
      corner.update(dt, { steer: i < 18 ? 1 : 0, throttle: 1 })
      exitSlip = Math.max(exitSlip, Math.abs(slip(corner)))
      exitYaw = Math.max(exitYaw, Math.abs(corner.yawRate))
    }
    for (let i = 0; i < 300 && brake.speed > .05; i++) {
      brake.update(dt, { brake: 1 })
      stopDistance = -brake.z
      stopPull = Math.max(stopPull, Math.abs(brake.x))
      if (brake.speed > 15 / kmh) {
        for (const wheel of brake.wheels) brakeRolling = Math.min(brakeRolling, wheel.omega * brake.dims.wheelRadius / brake.speed)
      }
    }
    for (let i = 0; i < 1200 && coast.speed * kmh > 80; i++) { coast.update(dt); coastTime += dt }
    const result = { firstTapDeg: centre, peakTapDeg: peakTap, tapResidualDeg: tapResidual,
      laneMetres: lane.x, laneOvershoot: Math.max(0, lanePeak - laneWidth), laneSlipDeg: laneSlip,
      laneHeadingDeg: laneHeading, laneFinalHeading: lane.heading * deg, radius: radiusSum / radiusSamples,
      turnTime, exitSlipDeg: exitSlip, exitYaw, stopDistance, stopPull, brakeRolling, coastTime }
    console.log(id, rounded(result))
    assert.ok(centre > 0 && centre < .17 && peakTap > 1 && peakTap < 4 && Math.abs(tapResidual) < 1.2, `${id} tap`)
    assert.ok(lane.x > 1.8 && lane.x < 5.4 && result.laneOvershoot < 2, `${id} lane width ${lane.x}`)
    assert.ok(laneSlip < 4 && laneHeading < 14 && Math.abs(result.laneFinalHeading) < 4, `${id} lane stability`)
    assert.ok(result.radius > 10 && result.radius < 15 && corner.speed > 40 / kmh, `${id} town turn and exit speed`)
    assert.ok(exitSlip < 5 && exitYaw < 1.2, `${id} full-throttle exit`)
    assert.ok(brake.speed < .3 && stopDistance > 30 && stopDistance < 45 && stopPull < .05 && brakeRolling > .5, `${id} service brake`)
    assert.ok(coastTime > 2 && coastTime < 3.6, `${id} lift-off`)
  }
})

test('holding the handbrake allows deliberate rotation, then release catches it', () => {
  for (const id of ['super', 'muscle', 'suv', 'classic']) {
    const car = make(id, 75)
    let peak = 0
    for (let i = 0; i < 33; i++) {
      car.update(dt, { steer: 1, handbrake: true })
      peak = Math.max(peak, Math.abs(slip(car)))
    }
    for (let i = 0; i < 72; i++) car.update(dt, { throttle: 1 })
    console.log(id, 'handbrake slip and recovery', rounded({ peak, recovered: Math.abs(slip(car)), yaw: Math.abs(car.yawRate) }))
    assert.ok(peak > 12, `${id} deliberate slide`)
    assert.ok(Math.abs(slip(car)) < 16 && Math.abs(car.yawRate) < 1, `${id} handbrake recovery`)
  }
})

test('boost adds speed while steering, and each car runs out of power near its own top speed', () => {
  const tops = { super: 269, muscle: 224, suv: 179, classic: 199 }
  for (const [id, target] of Object.entries(tops)) {
    const normal = make(id, 110), boosted = make(id, 110), top = make(id, 0)
    let peak = 0
    for (let i = 0; i < 120; i++) {
      const steer = i < 45 ? 1 : 0
      normal.update(dt, { steer, throttle: 1 })
      boosted.update(dt, { steer, throttle: 1, boost: true })
      peak = Math.max(peak, Math.abs(slip(boosted)))
    }
    let sprint = 0
    for (let i = 0; i < 4200; i++) {
      top.update(dt, { throttle: 1 })
      if (!sprint && top.speed * kmh >= 100) sprint = (i + 1) * dt
      if (top.z < -900) top.z += 1200
    }
    const extra = (boosted.speed - normal.speed) * kmh
    console.log(id, rounded({ sprint, top: top.speed * kmh, extra, boostSlip: peak }))
    assert.ok(extra > 2 && peak < 6, `${id} usable boost`)
    assert.ok(Math.abs(top.speed * kmh - target) < 5 && sprint > 0, `${id} top speed`)
  }
})
