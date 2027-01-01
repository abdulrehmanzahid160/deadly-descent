// Pictures of the cleared road for the motorcade and of what comes for the player after a jump: node scripts/ride-shots.mjs [parade,night,ride,roof]
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
const wanted = (process.argv[2] || 'parade,night,ride,roof').split(','), out = name => ({ path: `artifacts/ride-${name}.jpg`, type: 'jpeg', quality: 84 })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), began = Date.now()
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = []; page.setDefaultTimeout(15000)
page.on('pageerror', e => errors.push(e.stack?.split('\n').slice(0, 3).join(' | '))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)) })
const wait = ms => page.waitForTimeout(ms), run = (fn, arg) => page.evaluate(fn, arg), log = (...a) => console.log(((Date.now() - began) / 1000).toFixed(1), ...a.map(x => typeof x === 'object' ? JSON.stringify(x) : x))
const skip = s => run(n => { const d = window.__open.debug; for (let i = 0; i < n * 30; i++) d.simulate(1 / 30) }, s)
const shot = async name => { await wait(450); await page.screenshot(out(name)) }
/** A picture from any place, while the game stands still. */
const look = async (name, eye, aim) => { const url = await run(([e, a]) => { const d = window.__open.debug; window.__open.pause(); d.camera.position.set(...e); d.camera.lookAt(...a); d.camera.updateMatrixWorld(); d.renderer.render(d.scene, d.camera); const data = d.renderer.domElement.toDataURL('image/jpeg', .86); window.__open.resume(); return data }, [eye, aim]); writeFileSync(out(name).path, Buffer.from(url.split(',')[1], 'base64')) }
const road = () => run(() => { const d = window.__open.debug, c = d.traffic.cars; return { kmh: Math.round(d.player.speed * 3.6), left: Math.round(d.autopilot.state.left), posts: d.clearway.posts.length, officers: d.clearway.people.filter(p => p.post).length, parked: c.filter(k => k.parked).length, cars: c.length, heli: d.overwatch.state.here && Math.round(Math.hypot(d.overwatch.body.x - d.player.x, d.overwatch.body.z - d.player.z)), up: d.overwatch.state.here && Math.round(d.overwatch.body.y - d.player.y), greet: d.crowd.people.filter(p => p.state === 'greet').length, people: d.crowd.people.length, fps: d.state.fps } })
const motorcade = async (goal, hours) => { await run(([g, h]) => { const d = window.__open.debug; window.__open.goHome(); d.state.hours = h; window.__open.setWeather('clear'); d.enter(d.vehicles.find(v => v.id === 'limo-home')); for (let i = 0; i < 90; i++) d.simulate(1 / 30); d.autoDrive(g); d.setEscort(true) }, [goal, hours]); await skip(12) }
try {
  await page.goto('http://127.0.0.1:5174/open.html'); await page.waitForFunction(() => window.__open?.debug?.state.phase === 'ready', null, { timeout: 100000 }); await run(() => window.__open.start()); await wait(400); log('ready')
  if (wanted.includes('parade')) {
    await motorcade('town', 11); log(await road()); await shot('p0'); let posts = 0, fans = 0
    for (let i = 0; i < 26; i++) { await skip(3); const s = await road(); if (!s.left) { log('arrived', s); break } if (s.posts > posts) { posts = s.posts; log(s); await shot(`p1-${posts}`) } if (s.greet > fans) { fans = s.greet; log(s); await shot(`p2-${fans}`); if (fans > 2) { await run(() => { window.__open.debug.input.look.x += 1.1 }); await shot(`p3-${fans}`) } } }
    await shot('p4'); await run(() => { const d = window.__open.debug, u = d.clearway.posts[0]; window.near = u && [u.x, u.z] })
    // An officer at a blocked side road, and somebody who waves, from close by.
    await run(() => window.__open.debug.autoDrive('airport'))
    const find = kind => run(k => { const d = window.__open.debug, list = () => k === 'officer' ? d.clearway.people.filter(p => p.post && p.age > 1).map(p => ({ o: p.avatar.object.position, h: p.post.facing })) : d.crowd.people.filter(p => p.wave > .9).map(p => ({ o: p, h: p.heading }))
      for (let i = 0; i < 1400; i++) { const near = list().find(p => Math.hypot(p.o.x - d.player.x, p.o.z - d.player.z) < 60); if (near && i > 20) { const { o, h } = near; return { eye: [o.x + Math.sin(h + .45) * 3.6, o.y + 1.7, o.z - Math.cos(h + .45) * 3.6], aim: [o.x, o.y + 1.25, o.z] } } d.simulate(1 / 30) } return null }, kind)
    for (const kind of ['fan', 'officer']) { const at = await find(kind); log(kind, at ? 'found' : 'none'); if (at) await look(kind, at.eye, at.aim) }
  }
  if (wanted.includes('night')) { await motorcade('town', 22); await skip(25); log(await road()); await shot('n0'); await skip(12); await shot('n1'); await run(() => { const d = window.__open.debug; d.setEscort(false); d.autoDrive(null) }); await skip(10); log('dismissed', await road()) }
  if (wanted.includes('ride')) for (const [name, x, z, hours] of [['wild', -1250, -700, 15], ['road', -350, 560, 12], ['lake', -400, 30, 18], ['sea', -900, 1830, 13]]) {
    await run(([px, pz, h]) => { const d = window.__open.debug; window.__open.goHome(); d.state.hours = h; const y = d.map.heightAt(px, pz); d.walker.place(px, pz, .6); d.chute.start({ x: px, y: y + 130, z: pz, vx: 0, vy: -20, vz: 0, heading: .6 }); d.rig.snap(.6) }, [x, z, hours])
    await skip(3); await run(() => window.__open.debug.chute.open()); await run(() => { const d = window.__open.debug; for (let i = 0; i < 3000 && d.chute.state.on && d.chute.state.phase !== 'float'; i++) d.simulate(1 / 30) })
    const info = () => run(() => { const d = window.__open.debug, s = d.pickup.state; return { kind: s.kind, phase: s.phase, left: Math.round(s.left), mode: d.state.mode, chute: d.chute.state.on && d.chute.state.phase, at: [Math.round(d.walker.x), Math.round(d.walker.z)] } })
    log(name, await info()); if (name === 'lake' || name === 'sea') await shot(`${name}0`); let t = 0
    const face = () => run(() => { const d = window.__open.debug, v = d.pickup.state.vehicle; if (v) { const h = Math.atan2(v.body.x - d.walker.x, d.walker.z - v.body.z); d.rig.snap(h); d.rig.pitch = .02 } })
    for (; t < 45; t += 1) { await skip(1); const s = await info(); if (s.left < 55 && t && !['there', 'hover', 'none'].includes(s.phase) && !(t % 3)) { await face(); await shot(`${name}1`) } if (['there', 'hover', 'none'].includes(s.phase) || s.mode !== 'foot') break }
    await skip(1); await face(); await shot(`${name}2`); log(name, 'after', t, 's', await info())
    const side = async (shotName, back, up) => { const v = await run(([b, u]) => { const d = window.__open.debug, a = d.pickup.state.vehicle.body, w = d.walker, h = Math.atan2(a.x - w.x, w.z - a.z) + 1.1; return { eye: [w.x - Math.sin(h) * b, w.y + u, w.z + Math.cos(h) * b], aim: [(a.x + w.x) / 2, (a.y + w.y) / 2 + 1.5, (a.z + w.z) / 2] } }, [back, up]); await look(shotName, v.eye, v.aim) }
    if (name === 'road') await side('road3', 12, 3)
    if (name === 'wild') { await run(() => { window.__open.callRide('drop') }); await skip(5); await side('drop1', 30, 4); await skip(5); await side('drop2', 18, 3); await skip(5.5); await side('drop3', 12, 3); log('drop', await info()) }
  }
  if (wanted.includes('desk')) { await run(() => { const d = window.__open.debug; window.__open.goHome(); d.standAt(-900, -700, 1); d.rig.snap(1) }); await skip(1); await shot('desk0'); await page.keyboard.press('KeyT'); await shot('desk1'); await page.keyboard.press('Escape'); await page.keyboard.press('KeyU'); await wait(300); log('called with the key', await run(() => window.__open.debug.pickup.state.kind)) }
  if (wanted.includes('roof')) {
    const at = await run(() => { const d = window.__open.debug; window.__open.goHome(); d.state.hours = 16; let best = null; d.colliders.query(500, 250, 300, s => { const g = d.map.heightAt(s.x, s.z); if (s.landable && s.maxY - g > 7 && s.maxY - g < 40 && Math.min(s.hx, s.hz) > 4 && (!best || s.hx * s.hz > best.hx * best.hz)) best = s }); if (!best) return null; d.standAt(best.x, best.z, 0, best.maxY + .1); for (let i = 0; i < 30; i++) d.simulate(1 / 30); const y = d.walker.y; window.__open.callRide('heli'); for (let i = 0; i < 900 && d.pickup.state.phase === 'coming'; i++) d.simulate(1 / 30); for (let i = 0; i < 30; i++) d.simulate(1 / 30); return { y, x: d.walker.x, z: d.walker.z, roof: best.maxY, phase: d.pickup.state.phase, heli: d.pickup.state.vehicle?.body.y } })
    log('roof', at); if (at) { await look('roof', [at.x + 11, at.y + 3, at.z + 11], [at.x, at.y + 4, at.z]); await wait(300); await page.keyboard.press('KeyF'); await skip(1); await skip(3); log('climbed up', await run(() => { const d = window.__open.debug; return { mode: d.state.mode, up: Math.round(d.player.y - d.map.heightAt(d.player.x, d.player.z)), health: d.player.body?.health } })); await page.screenshot(out('roof2')) }
  }
} catch (e) { log('FAILED', e.message.slice(0, 400)) }
log('errors', errors.slice(0, 6)); await browser.close()
