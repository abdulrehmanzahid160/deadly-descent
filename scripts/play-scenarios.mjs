import { installTools } from './play-tools.mjs'
import { AIRPORT, CITY_GARAGES, HOME_AIRFIELD, HOUSE, PLACES } from '../src/open/core/mapData.js'
import { JET_TYPES } from '../src/open/aircraft/jet-types.js'
const log = (label, data) => console.log(`   ${label}`, JSON.stringify(data))
const state = page => page.evaluate(() => window.__t.state())
const begin = async ({ page, wait }) => { await page.evaluate(() => { const g = window.__open; if (g.debug.state.phase === 'ready') g.start(); g.debug.state.busy = false; g.debug.toHome() }); await installTools(page); await wait(200) }
const check = (ok, message) => { if (!ok) console.log(`   FAIL ${message}`); return ok }

function timed(name, run) {
  return async ({ page, shot }) => {
    const deadline = Date.now() + 47000
    const original = await page.evaluate(() => {
      const g = window.__open, d = g.debug
      const settings = { desk: { ...d.desk }, hours: d.state.hours, cameraModes: { ...d.rig.modes }, cash: d.state.cash }
      if (d.state.phase === 'ready') g.start()
      if (d.state.phase === 'paused') g.resume()
      d.state.busy = false; d.toHome()
      return settings
    })
    const photo = async (label, frame, arg) => {
      const left = deadline + 5000 - Date.now()
      if (left < 1000) { check(false, `${name} missed ${label} at the time limit`); return }
      page.setDefaultTimeout(Math.min(left, 4500))
      try {
        await page.evaluate(frame, arg)
        await shot(label)
      } catch (error) {
        check(false, `${label}: ${error.message}`)
      } finally {
        page.setDefaultTimeout(30000)
        await page.evaluate(() => window.__t.endPhoto())
      }
    }
    try {
      await installTools(page, deadline)
      await run({ page, photo })
      check(Date.now() <= deadline, `${name} reached its real-time budget`)
    } catch (error) {
      check(false, `${name}: ${error.message}`)
    } finally {
      await page.evaluate(({ desk, hours, cameraModes, cash }) => {
        const g = window.__open, d = g.debug
        window.__t?.endPhoto(); window.__t?.untrack()
        d.state.busy = false; d.state.cash = cash; d.toHome()
        Object.assign(d.rig.modes, cameraModes); g.setDesk(desk); g.setTimeOfDay(hours)
      }, original)
    }
  }
}

function convoyView() {
  const d = window.__open.debug, t = window.__t, body = d.player.body
  const units = d.escort.units.filter(u => Math.hypot(u.x - body.x, u.z - body.z) <= 150)
  t.photo(() => t.above([body, ...units], body.heading + Math.PI, 20))
}

async function driveLeg(page, target, road, maxSeconds) {
  return page.evaluate(({ target: destination, road: id, maxSeconds: cap }) => {
    const d = window.__open.debug, t = window.__t, auto = d.autopilot.state
    if (destination) { d.autoDrive(null); d.autoDrive(destination) }
    const started = auto.on
    const seconds = started ? t.skip(cap, () => {
      const p = d.player
      if (!auto.on || !(p.body?.health > 0)) return false
      if (!id) return true
      const near = d.map.nearestRoad(p.x, p.z, 8)
      return near?.road.id !== id || Math.min(near.s, near.road.length - near.s) < 75
    }) : 0
    const { x, z } = d.player
    return { started, seconds, arrived: auto.arrived, road: d.map.nearestRoad(x, z, 12)?.road.id, left: Math.round(auto.left) }
  }, { target, road, maxSeconds })
}

export const scenarios = {
  async boot({ page, shot, wait, read }) {
    await wait(1200); await shot('title'); await page.evaluate(() => window.__open.start()); await wait(700); await shot('spawn'); log('spawned', await read())
  },
  async walk({ page, shot, wait, read }) {
    await page.keyboard.down('Shift'); await page.keyboard.down('w'); await wait(450); await shot('walk'); await wait(900); await page.keyboard.up('w'); await page.keyboard.up('Shift'); await wait(300)
    log('at the cars', await read()); log('prompt', await page.evaluate(() => document.body.innerText.match(/(Drive|Fly) [^\n]*/)?.[0]))
    await page.keyboard.press('f'); await wait(900); await shot('entering'); await wait(1900); log('entered', await read())
  },
  async drive({ page, shot, wait, read }) {
    await page.keyboard.down('w'); await wait(2200); await shot('driveout'); await page.keyboard.up('w'); log('driving out', await read())
  },
  /** Every car: get in, drive out of the garage, stop, get out. */
  async cars(tools) {
    const { page, shot, wait } = tools
    for (const id of await page.evaluate(() => window.__open.cars.map(c => c.id))) {
      await begin(tools)
      log(id, await page.evaluate(name => { const t = window.__t, m = t.sit(name); t.keys({ forward: true }); t.skip(2.2); t.keys({}); return { m, ...t.state() } }, id))
      await wait(500); await shot(`car-${id}`)
      log('out', await page.evaluate(() => { const t = window.__t, d = window.__open.debug; t.keys({ back: true }); t.skip(4, () => d.player.speed > .8); t.keys({}); d.interact(); t.skip(3); return t.state() }))
    }
  },
  async highway(tools) {
    const { page, shot, wait } = tools; await begin(tools)
    await page.evaluate(() => { const t = window.__t; t.sit('eclass'); t.onRoad('eclass', 'highway', 900, 1, 90); t.skip(14, () => t.steer(98)) })
    log('after 14 s', await state(page)); await page.evaluate(() => { window.__drive = setInterval(() => window.__t.steer(98), 40) }); await wait(3500); await shot('highway'); log('live', await state(page))
    await page.evaluate(() => clearInterval(window.__drive))
  },
  /** Speeding with the Ferrari until somebody notices, then a chase, then giving up. */
  async police(tools) {
    const { page, shot, wait } = tools; await begin(tools)
    log('noticed', await page.evaluate(() => { const t = window.__t, d = window.__open.debug; t.sit('ferrari'); t.onRoad('ferrari', 'highway', 900, 1, 150); let at = null; t.skip(150, s => { t.steer(190); if (d.police.state.status === 'pursuit') { at = s; return false } }); return { at, ...t.state() } }))
    await page.evaluate(() => { const t = window.__t; t.skip(9, () => t.steer(120)); window.__drive = setInterval(() => t.steer(110), 40) }); await wait(2500); await shot('chase'); log('chase', await state(page))
    await page.evaluate(() => { clearInterval(window.__drive); const t = window.__t, d = window.__open.debug; t.keys({ back: true }); t.skip(5, () => d.player.speed > .5); t.keys({}); t.skip(12, () => !d.state.busy) })
    await wait(500); await shot('busted'); log('stopped', await state(page)); await wait(3800); log('home again', await state(page))
  },
  async heli(tools) {
    const { page, shot, wait } = tools; await begin(tools)
    log('up', await page.evaluate(() => { const t = window.__t; t.sit('heli-home'); t.keys({ space: true }); t.skip(9); t.keys({ forward: true }); t.skip(9); return t.state() }))
    await wait(1800); await shot('heli'); log('flying', await state(page))
    log('down', await page.evaluate(() => { const t = window.__t, d = window.__open.debug; t.keys({}); t.skip(9); t.keys({ shift: true }); t.skip(60, () => !d.player.body.onGround); t.keys({}); t.skip(4); d.interact(); t.skip(2); return t.state() }))
    await wait(400); await shot('heli-landed')
  },
  /** Straight up from the helipad at home, hover, and down again. */
  async helipad(tools) {
    const { page, shot, wait } = tools; await begin(tools)
    log('up', await page.evaluate(() => { const t = window.__t; t.sit('heli-home'); t.keys({ space: true }); t.skip(7); t.keys({}); t.skip(4); return t.state() }))
    log('landed', await page.evaluate(() => { const t = window.__t, d = window.__open.debug; t.keys({ shift: true }); t.skip(60, () => !d.player.body.onGround); t.keys({}); t.skip(4); const s = t.state(); d.interact(); t.skip(2); return { ...s, after: d.state.mode } }))
    await wait(400); await shot('helipad')
  },
  async plane(tools) {
    const { page, shot, wait } = tools; await begin(tools)
    log('parked', await page.evaluate(() => { const t = window.__t; t.sit('plane-home'); return t.state() })); await wait(700); await shot('plane-parked')
    log('in the air', await page.evaluate(() => { const t = window.__t, d = window.__open.debug, b = t.find('plane-home').body, r = d.map.areas.find(a => /home-runway/.test(a.id || a.name || a.kind)); b.place((r ? r.x - (r.hx || r.w / 2 || 330) + 25 : -1040), 872, Math.PI / 2); t.keys({ forward: true }); t.skip(38); return t.state() }))
    await wait(1500); await shot('plane'); log('flying', await state(page))
  },
  async places(tools) {
    const { page, shot, wait } = tools; await begin(tools)
    for (const [name, x, z, yaw] of [['town', 500, 268, 0], ['airport', 600, 1330, Math.PI], ['lake', -400, 238, 0], ['airfield', -790, 800, 2.4], ['terrace', -760, 660, .3]]) {
      await page.evaluate(([x_, z_, h]) => { const d = window.__open.debug; d.walker.place(x_, z_, h); d.rig.snap(h); window.__t.skip(4) }, [x, z, yaw]); await wait(1800); await shot(`place-${name}`); log(name, await state(page))
    }
  },
  async night(tools) {
    const { page, shot, wait } = tools; await begin(tools)
    await page.evaluate(() => { const t = window.__t; window.__open.setTimeOfDay(22.5); t.sit('challenger'); t.onRoad('challenger', 'highway', 2600, 1, 80); t.skip(6, () => t.steer(90)); window.__drive = setInterval(() => t.steer(90), 40) }); await wait(2500); await shot('night'); log('night', await state(page))
    await page.evaluate(() => { clearInterval(window.__drive); window.__open.setTimeOfDay(10) })
  },
  convoy: timed('convoy', async ({ page, photo }) => {
    const count = await page.evaluate(() => {
      const g = window.__open, d = g.debug, t = window.__t
      g.setTimeOfDay(10); g.setDesk({ suvs: 6, police: 4 }); t.sit('eclass'); d.setEscort(true); t.track()
      return d.escort.units.length
    })
    check(count === 10, `convoy lined up ${count}/10 escorts`)
    await photo('convoy-driveway', convoyView)
    // Town is normally reached via Valley Road. Route via a point on the pass for this run.
    const highway = await driveLeg(page, PLACES.find(p => p.id === 'summit'), 'highway', 150)
    if (highway.road === 'highway') await photo('convoy-highway', convoyView)
    const pass = await driveLeg(page, null, 'pass', 210)
    log('convoy pass leg', pass)
    if (check(pass.started && pass.road === 'pass', 'convoy did not reach Col de la Mort')) await photo('convoy-pass', convoyView)
    const town = await driveLeg(page, 'town', null, 300)
    const result = await page.evaluate(() => {
      const d = window.__open.debug, p = d.player, t = window.__t
      return { ...t.metrics(), health: p.body?.health ?? 0, within150m: d.escort.units.filter(u => Math.hypot(u.x - p.x, u.z - p.z) <= 150).length }
    })
    log('convoy result (vehicle contacts sampled)', { ...town, seconds: +(highway.seconds + pass.seconds + town.seconds).toFixed(1), ...result })
    check(town.started && town.arrived, 'convoy did not arrive at town centre')
    check(result.health > 0 && result.within150m > 0, 'convoy lost the player car or its escorts')
    if (result.health > 0 && (town.arrived || highway.road !== 'highway' && town.road === 'highway')) await photo(`convoy-${town.arrived ? 'town' : 'highway'}`, convoyView)
  }),
  capital: timed('capital', async ({ page, photo }) => {
    await page.evaluate(() => {
      const g = window.__open, d = g.debug, t = window.__t, road = d.map.roadById['capital-road']
      g.setTimeOfDay(10); g.setDesk({ suvs: 4, police: 2, bodyguards: 4 }); t.sit('eclass')
      const at = d.map.nearestRoad(road.points?.[0]?.x ?? -540, road.points?.[0]?.z ?? -1441, 60, r => r.id === 'pass')
      t.onRoad('eclass', 'pass', at.s - 160, 1, 0); d.setEscort(true); t.track()
    })
    await page.waitForTimeout(500); log('menu', await page.evaluate(() => [...document.querySelectorAll('.dd-desk .dd-place span')].map(x => x.textContent))); await page.keyboard.press('Escape'); await page.waitForTimeout(200)
    const leg = await driveLeg(page, 'capital', null, 260)
    const end = await page.evaluate(() => { const d = window.__open.debug, p = d.player; return { ...window.__t.metrics(), x: Math.round(p.x), z: Math.round(p.z), health: p.body?.health, near: d.escort.units.filter(u => Math.hypot(u.x - p.x, u.z - p.z) < 90).length } })
    log('arrival at Government House', { ...leg, ...end })
    check(leg.arrived, 'motorcade did not arrive at Government House'); await photo('capital-arrival', convoyView)
    const out = await page.evaluate(() => {
      const d = window.__open.debug, t = window.__t, w = d.walker; t.untrack(); t.skip(3)
      d.interact ? d.interact() : window.__open.press?.('interact'); t.skip(3.4)
      const team = d.government.guards.team.filter(x => x.out)
      return { mode: d.state.mode, guards: team.length, far: team.map(x => +Math.hypot(x.x - w.x, x.z - w.z).toFixed(1)) }
    })
    log('out of the car', out); check(out.mode === 'foot' && out.guards === 4, 'bodyguards did not get out')
    await photo('capital-guards', () => window.__t.photo(0))
    const inside = await page.evaluate(() => {
      const d = window.__open.debug, t = window.__t, w = d.walker, door = { x: -220, z: -1757.8 }, seen = []
      const walk = (to, most) => t.skip(most, () => { const a = Math.atan2(to.x - w.x, -(to.z - w.z)); d.rig.snap(a); t.keys({ forward: true, shift: true }); return Math.hypot(to.x - w.x, to.z - w.z) > .8 })
      const first = walk({ x: w.x + 4.6, z: w.z }, 6) + walk({ x: w.x, z: w.z - 6 }, 6) + walk({ x: -220, z: -1748 }, 40), second = walk(door, 20); t.keys({}); seen.push({ walked: +(first + second).toFixed(1), x: +w.x.toFixed(1), z: +w.z.toFixed(1), spot: d.government.spot()?.id })
      d.interact?.(); t.skip(2.5); seen.push({ where: d.government.state.where, guards: d.government.guards.team.filter(x => x.out && Math.abs(x.y - w.y) < 1).length })
      return seen
    })
    log('walking in', inside); await photo('capital-office', () => window.__t.photo(0))
    const down = await page.evaluate(() => { const d = window.__open.debug, t = window.__t; d.government.go('bunker', true); t.skip(6); const w = d.walker; return { where: d.government.state.where, y: w.y, guards: d.government.guards.team.filter(x => x.out && Math.abs(x.y - w.y) < 1).length } })
    log('lift', down); check(down.where === 'bunker' && down.guards === 4, 'bodyguards missed the lift'); await photo('capital-bunker', () => window.__t.photo(0))
    await page.evaluate(() => { const d = window.__open.debug; d.government.go(null); window.__t.skip(3) })
  }),
  landing: timed('landing', async ({ page, photo }) => {
    for (const [id, x, z, height, heading, speed] of [['heli', -100, -1200, 160, 0, 30], ['jet', -1500, -900, 300, Math.PI / 2, 95], ['fighter', -1500, -900, 300, Math.PI / 2, 130], ['airliner', -1700, -1300, 420, Math.PI / 2, 110]]) {
      const result = await page.evaluate(([id, x, z, height, heading, speed]) => {
        const d = window.__open.debug, t = window.__t, v = d.vehicles.find(q => q.id === id) || d.vehicles.find(q => q.kind === (id === 'heli' ? 'heli' : 'plane')); t.sit(v.id)
        const b = v.body; b.place(x, z, heading); Object.assign(b, { y: d.map.heightAt(x, z) + height, altitude: height, onGround: false, engine: 1, vx: Math.sin(heading) * speed, vz: -Math.cos(heading) * speed, airspeed: speed }); d.setEscort(true); t.skip(.5)
        const sites = window.__open.getLandingSites().map(s => s.id + ':' + s.name), site = window.__open.getLandingSites().find(s => /white|capital/i.test(s.id + s.name)); window.__open.setAutoland(true, site?.id)
        const on = d.autoland.state.on, seconds = t.skip(240, () => !b.crashed && d.autoland.state.on)
        return { id: v.id, sites, on, seconds: Math.round(seconds), x: Math.round(b.x), y: +b.y.toFixed(1), z: Math.round(b.z), ground: b.onGround, crashed: b.crashed, kmh: Math.round(b.speed * 3.6) }
      }, [id, x, z, height, heading, speed])
      log('landing', result); check(result.ground && !result.crashed, id + ' did not land at Whitecrown')
      const met = await page.evaluate(() => {
        const d = window.__open.debug, t = window.__t, r = d.reception.state, p = d.player.body, at = () => r.car ? Math.round(Math.hypot(r.car.body.x - p.x, r.car.body.z - p.z)) : null, before = [r.phase, at()], seconds = t.skip(30, () => r.phase !== 'there')
        const out = { before, after: [r.phase, at()], seconds: +seconds.toFixed(1), car: r.car?.id, hp: r.car?.body.health, plane: p.health }; d.interact(); t.skip(3); return { ...out, mode: d.state.mode, guards: d.government.guards.team.filter(g => g.out).length }
      })
      log('met by the limousine', met); check(met.after[0] === 'there' && met.after[1] < 22, id + ' was not met by the limousine')
      await photo('landing-' + id, () => { const d = window.__open.debug, w = d.walker, c = d.reception.state.car?.body || w; window.__t.photo(() => { const mx = (w.x + c.x) / 2, mz = (w.z + c.z) / 2, a = Math.atan2(c.x - w.x, -(c.z - w.z)) + 1.9; d.camera.position.set(mx + Math.sin(a) * 15, w.y + 5, mz - Math.cos(a) * 15); d.camera.lookAt(mx, w.y + .8, mz); d.camera.fov = 52; d.camera.updateProjectionMatrix() }) })
    }
  }),
  dismiss: timed('dismiss', async ({ page }) => {
    const result = await page.evaluate(() => {
      const g = window.__open, d = g.debug, t = window.__t
      const id = 'ferrari', stage = () => t.onRoad(id, 'highway', 900, 1, 150)
      function speeding(seconds) {
        let overSeconds = 0, observedSpeeding = false, pursuit = false, highestKmh = 0
        t.skip(seconds, () => {
          const { x, z, speed } = d.player, limit = d.map.speedLimitAt(x, z), kmh = speed * 3.6
          highestKmh = Math.max(highestKmh, kmh)
          if (limit !== null && kmh > limit + 15) {
            overSeconds += 1 / 30
            observedSpeeding ||= d.police.units.some(u => u.sees && u.away < 160)
          }
          pursuit = d.police.state.status !== 'clear'
          if (pursuit || !d.player.body || d.player.body.health <= 0) return false
          t.steer(175)
        })
        return { pursuit, observedSpeeding, overSeconds: +overSeconds.toFixed(1), highestKmh: Math.round(highestKmh) }
      }
      g.setDesk({ suvs: 6, police: 4 }); t.sit(id); stage(); d.setEscort(true)
      const models = d.escort.units.map(u => u.model), protectedRun = speeding(24)
      d.setEscort(false)
      const dismissalSeconds = t.skip(60, () => t.steer(90))
      const remaining = models.filter(m => m.visible).length
      const dismissed = !d.escort.state.on && d.escort.units.length === 0 && remaining === 0
      d.toHome(); t.sit(id); stage()
      return { count: models.length, protectedRun, dismissalSeconds, dismissed, remaining, solo: speeding(100) }
    })
    log('dismiss result', result)
    check(result.count === 10, 'dismiss could not start the escort')
    check(result.protectedRun.overSeconds > 3 && result.protectedRun.observedSpeeding && !result.protectedRun.pursuit, 'escorted run needs sustained speeding in police view with no chase')
    check(result.dismissalSeconds === 60 && result.dismissed, 'escort cars still visible after 60 s')
    check(result.solo.overSeconds > 0 && result.solo.pursuit, 'unescorted speeding did not start a police chase')
  }),
  security: timed('security', async ({ page, photo }) => {
    const counts = await page.evaluate(() => [0, 6, 12].map(guards => {
      const g = window.__open, d = g.debug
      g.setDesk({ guards }); return d.guards.bodies.length
    }))
    log('security counts', counts)
    check(counts.every((count, i) => count === i * 6), 'guard counts should be 0, 6, 12')
    await photo('security-gate', garage => {
      const d = window.__open.debug, t = window.__t
      t.photo(() => t.above([{ x: -784, y: d.map.heightAt(-784, 660), z: 660 }, { x: garage.x, y: d.map.heightAt(garage.x, garage.z), z: garage.z }], .1, 33))
    }, HOUSE.garage)
    const result = await page.evaluate(() => {
      const d = window.__open.debug, t = window.__t, road = d.map.roadById.driveway
      t.sit('eclass'); t.track()
      const goal = d.map.roadPose(road, road.length - 100)
      d.autoDrive({ x: goal.x, z: goal.z, name: 'Home Drive' })
      const started = d.autopilot.state.on
      const seconds = t.skip(55, () => d.autopilot.state.on && d.player.body?.health > 0)
      const p = d.player
      const reachedDriveway = Math.hypot(p.x - goal.x, p.z - goal.z) < 10
      return { started, reachedDriveway, seconds, health: p.body?.health, ...t.metrics() }
    })
    log('security drive (vehicle contacts sampled)', result)
    check(result.started && result.reachedDriveway && result.contactSamples === 0 && result.health === 100, 'garage-to-driveway run did not clear the guards and gate without contact')
  }),
  jets: timed('jets', async ({ page, photo }) => {
    await photo('jets-east-apron', ids => {
      const t = window.__t
      t.photo(() => t.above(ids.map(id => t.find(id).body), Math.PI, 52))
    }, Object.keys(HOME_AIRFIELD.jetSlots))
    for (const [id, runway, views] of [
      ['turboprop', HOME_AIRFIELD.runway, ['outside', 'cockpit', 'cabin']],
      ['bizjet', HOME_AIRFIELD.runway, ['outside', 'cockpit', 'cabin']],
      ['fighter', HOME_AIRFIELD.runway, ['outside', 'cockpit']],
      ['airliner', AIRPORT.runway, ['outside', 'cockpit', 'cabin']],
    ]) {
      const result = await page.evaluate(({ id: aircraft, runway: strip, rotate }) => window.__t.takeoff(aircraft, strip, rotate), { id, runway, rotate: JET_TYPES[id].rotate })
      log(id, result)
      if (!check(result.reached && result.rotateKmh !== null && !result.crashed, `${id} did not rotate and reach 150 m AGL without crashing`)) continue
      for (const view of views) await photo(`jets-${id}-${view}`, mode => {
        const d = window.__open.debug
        if (mode === 3 && !d.player.body.cabin) throw new Error('Cabin camera is missing')
        window.__t.photo(mode)
      }, { outside: 0, cockpit: 2, cabin: 3 }[view])
    }
  }),
  formation: timed('formation', async ({ page, photo }) => {
    for (const [id, count] of [['turboprop', 4], ['heli-home', 2]]) {
      await page.evaluate(({ id: aircraft, runway }) => {
        const d = window.__open.debug, t = window.__t
        t.sit(aircraft)
        if (aircraft === 'turboprop') {
          const b = d.player.body
          b.place(runway.x - runway.length / 2 + 28, runway.z, runway.heading); b.applyToModel(); d.rig.snap(b.heading)
          t.skip(.1)
        }
        d.setEscort(true)
      }, { id, runway: HOME_AIRFIELD.runway })
      await page.waitForFunction(expected => window.__open.debug.wingmen.state.count === expected, count, { timeout: 4000, polling: 100 }).catch(() => {})
      const result = await page.evaluate(({ id: aircraft, rotate }) => {
        const g = window.__open, d = g.debug, t = window.__t, b = d.player.body
        let airborne = false, timeSinceLiftOff = 0
        if (aircraft === 'turboprop') {
          const flight = t.climb(rotate)
          airborne = flight.reached && !flight.crashed
          if (airborne) timeSinceLiftOff = flight.seconds - flight.liftOff
        } else {
          let liftOff = null
          g.setControl('space', true)
          const climb = t.skip(15, elapsed => {
            if (!b.onGround && liftOff === null) liftOff = elapsed
            return !b.crashed && b.altitude < 100
          })
          t.keys({})
          airborne = !b.onGround && !b.crashed
          if (airborne) timeSinceLiftOff = climb - liftOff
        }
        if (airborne) timeSinceLiftOff += t.skip(Math.max(0, 40 - timeSinceLiftOff), () => !b.crashed && !b.onGround && d.player.body === b)
        const distancesM = t.wingmen().map(({ position: p }) => +Math.hypot(p.x - b.x, p.y - b.y, p.z - b.z).toFixed(1)).sort((a, b) => a - b)
        return { airborne, seconds: +timeSinceLiftOff.toFixed(2), crashed: b.crashed, distancesM }
      }, { id, rotate: JET_TYPES.turboprop.rotate })
      log(id, result)
      if (check(result.airborne && Math.abs(result.seconds - 40) <= .04 && !result.crashed, `${id} did not sustain formation flight`)) {
        check(result.distancesM.length === count && result.distancesM.every(distance => distance <= 150), `${id} expected ${count} air escorts within 150 m`)
        await photo(`formation-${id}`, () => {
          const d = window.__open.debug, t = window.__t, b = d.player.body
          t.photo(() => t.above([b, ...t.wingmen().map(model => model.position)], b.heading + Math.PI, 22))
        })
      }
      await page.evaluate(() => window.__open.debug.toHome())
    }
  }),
  citygarage: timed('citygarage', async ({ page, photo }) => {
    for (const garage of CITY_GARAGES) {
      const cars = await page.evaluate(site => {
        const d = window.__open.debug
        d.toHome(); d.walker.place(site.x + Math.sin(site.opensToward) * 16, site.z - Math.cos(site.opensToward) * 16, site.opensToward)
        window.__t.skip(.1)
        return d.vehicles.filter(v => v.city && v.id.startsWith(`${site.id}-`)).length
      }, garage)
      check(cars === 2, `${garage.name} has ${cars}/2 parked cars`)
      for (const [light, hours] of [['day', 10], ['night', 22]]) await photo(`citygarage-${garage.id}-${light}`, ({ site, time }) => {
        const g = window.__open, d = g.debug, t = window.__t
        g.setTimeOfDay(time)
        t.photo(() => t.above([site, site.helipad].map(p => ({ ...p, y: d.map.heightAt(p.x, p.z) })), site.opensToward, 24))
      }, { site: garage, time: hours })
      if (cars !== 2) continue
      const result = await page.evaluate(id => {
        const g = window.__open, d = g.debug, t = window.__t
        g.setTimeOfDay(10); t.sit(`${id}-0`); t.track(); g.setControl('forward', true)
        const ring = d.map.roadById.ring
        const onStreet = () => !!d.map.nearestRoad(d.player.x, d.player.z, ring.halfWidth, candidate => candidate === ring)
        const seconds = t.skip(9, () => !onStreet() && d.player.body?.health > 0)
        const stats = t.metrics()
        t.keys({}); t.untrack()
        return { onStreet: onStreet(), seconds, health: d.player.body?.health, ...stats }
      }, garage.id)
      log(garage.name, result)
      check(result.onStreet && result.contactSamples === 0 && result.health === 100, `${garage.name} exit did not reach the street without contact`)
    }
  }),
}
