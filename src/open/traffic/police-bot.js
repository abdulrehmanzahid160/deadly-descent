// A scripted player for the police tests and the demo: drives a road in one lane at a wished speed with a fast car.
import { clamp } from '../core/noise.js'
import { moveBody, steerBody } from './vehicle.js'

export function createBot(map, network, { id = 'highway', s = 0, dir = 1, lane = 0, speed = 0, dims = {} } = {}) {
  const road = map.roadById[id], pose = map.roadPose(road, s, map.laneOffset(road, lane, dir)), heading = pose.heading + (dir < 0 ? Math.PI : 0)
  const body = {
    kind: 'car', x: pose.x, y: pose.y, z: pose.z, heading, pitch: 0, roll: 0, vx: Math.sin(heading) * speed, vy: 0, vz: -Math.cos(heading) * speed, yawRate: 0, speed, groundY: pose.y,
    hl: 2.28, hw: .97, height: 1.22, mass: 1470, wheelbase: 2.65, maxSteer: .6, steer: 0, curve: 0, surface: 'asphalt', ...dims,
  }
  const player = { mode: 'car', body, x: body.x, y: body.y, z: body.z, vx: body.vx, vz: body.vz, speed, parked: [] }, at = { s: 0, lat: 0 }
  const bot = {
    body, player, road, s, dir, lat: map.laneOffset(road, lane, 1), want: speed, travelled: 0, skill: 1.02,
    update(dt) {
      if (network.project(road, bot.s, body.x, body.z, at)) bot.s = map.wrapS(road, at.s)
      const look = clamp(Math.abs(body.speed) * .6, 6, 30), p = map.roadPose(road, bot.s + look * dir, bot.lat * dir, pose)
      const dx = p.x - body.x, dz = p.z - body.z, right = dx * Math.cos(body.heading) + dz * Math.sin(body.heading)
      body.curve = clamp(2 * right / Math.max(4, dx * dx + dz * dz), -.25, .25); steerBody(body, dt)
      moveBody(body, dt, map, { want: Math.min(bot.want, network.fastSpeed(road, dir, bot.s) * bot.skill), power: Math.min(10, 270 / Math.max(5, body.speed)), brake: 10, grip: 12 })
      bot.travelled += body.speed * dt
      bot.publish()
    },
    publish() { player.x = body.x; player.y = body.y; player.z = body.z; player.vx = body.vx; player.vz = body.vz; player.speed = Math.hypot(body.vx, body.vz) },
  }
  return bot
}
