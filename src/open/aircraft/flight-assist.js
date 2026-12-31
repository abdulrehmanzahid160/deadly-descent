import { AIR_BASE, AIRPORT, CAPITAL, HOME_AIRFIELD } from '../core/mapData.js'
import { clamp, smoothstep } from '../core/noise.js'

export const RUNWAYS = [HOME_AIRFIELD, AIRPORT, CAPITAL, AIR_BASE]
export const approachSpeed = spec => spec.rotate * 1.11

export function onRunway(x, z, heading, extension = 0, beside = 0) {
  return RUNWAYS.some(({ runway }) => {
    const sh = Math.sin(runway.heading), ch = Math.cos(runway.heading), dx = x - runway.x, dz = z - runway.z
    return Math.abs(dx * ch + dz * sh) < runway.width / 2 + beside &&
      Math.abs(dx * sh - dz * ch) < runway.length / 2 + extension &&
      Math.abs(Math.sin(heading - runway.heading)) < .14 + beside * .01
  })
}

export function terrainPath(map, body, height, speed, pitch, target) {
  if (height >= 60 || speed < 15 || pitch < -.72 || onRunway(body.x, body.z, body.heading, 260, 18)) return target
  const clearance = 5 + Math.min(9, height * .32)
  for (const time of [1, 2, 3, 4]) {
    const floor = map.heightAt(body.x + body.vx * time, body.z + body.vz * time)
    const needed = (floor + clearance - body.y) / (speed * time)
    target = Math.max(target, clamp(needed * 1.2, -.35, .25))
  }
  return target
}

export function speedChange(spec, v, command, brake, engine) {
  const slow = smoothstep(spec.rotate * 1.14, spec.rotate * .96, v)
  const power = Math.max(slow, command, 0) * engine
  const thrust = spec.acceleration * power * smoothstep(spec.topSpeed, spec.topSpeed * .65, v)
  const drag = spec.airBrake * Math.max(-command, brake, 0) * (1 - slow)
  return thrust - drag - Math.max(0, v - spec.topSpeed) * .7
}
