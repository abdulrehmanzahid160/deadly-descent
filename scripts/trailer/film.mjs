// Films the real game frame by frame for the trailer: node scripts/trailer/film.mjs <out folder> <shots or all> [stills]   (needs the dev server on 5174)
// The game's own clock is stopped and moved by hand, 1/30 s for each picture, so the film is smooth on any computer. FFMPEG=path to ffmpeg.
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { once } from 'node:events'
import { installTools } from '../play-tools.mjs'
const { SHOTS } = await import(process.env.SHOTS || './shots.mjs') // SHOTS=./clip-shots.mjs: the short clips.

const [folder, list = 'all', mode] = process.argv.slice(2), stills = mode === 'stills', names = list === 'all' ? Object.keys(SHOTS) : list.split(','), FPS = 30
mkdirSync(folder, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } }), errors = new Set(); page.setDefaultTimeout(60000)
page.on('pageerror', e => errors.add(e.stack?.split('\n').slice(0, 3).join(' | '))); page.on('console', m => { if (m.type() === 'error') errors.add(m.text().slice(0, 300)) })
try {
  await page.goto('http://127.0.0.1:5174/open.html'); await page.waitForFunction(() => window.__open?.debug?.state.phase === 'ready', null, { timeout: 90000 })
  await installTools(page)
  await page.evaluate(() => {
    const game = window.__open, d = game.debug, { THREE, camera } = d, own = d.rig.update, filmed = d.government.shot, canvas = d.renderer.domElement
    game.start(); game.setMuted(true); window.requestAnimationFrame = () => 0
    const f = window.__f = { view: null, t: 0, e: new THREE.Vector3(), a: new THREE.Vector3(), u: new THREE.Vector3(),
      /** A point beside something that moves: right, up and ahead of it. */
      by(b, right, up, ahead, out = new THREE.Vector3()) { const c = Math.cos(b.heading), s = Math.sin(b.heading); return out.set(b.x + c * right + s * ahead, b.y + up, b.z + s * right - c * ahead) },
      /** Puts an aircraft into the air, already flying. */
      fly(id, x, y, z, heading, speed) { const v = d.vehicles.find(k => k.id === id), b = v.body; b.place(x, z, heading); Object.assign(b, { y, vx: Math.sin(heading) * speed, vz: -Math.cos(heading) * speed, vy: 0, onGround: false, engine: 1, throttle: .7, gearDown: 0 }); return b },
      reset() { f.view = null; f.each = f.slow = null; d.works.skip(); window.__t.keys({}); game.setThreat('peace'); game.setWeather('clear'); d.weather.set('clear', 1); d.WET.uWet.value = 0; d.toHome(); f.info = f.mine = f.hit = f.look = f.h = null; d.chute.reset(); d.government.strike.clear() },
      /** One picture of the film. */
      frame(t, dt) { f.t = t; dt *= f.slow?.(t) ?? 1; f.each?.(t, dt); for (let i = 0; i < 2; i++) d.simulate(dt / 2); d.present(dt) } }
    d.rig.update = (dt, view, look) => { if (!f.view) return own(dt, view, look); const v = f.view(f.t, d, f); camera.position.copy(v.eye); if (v.up) camera.up.copy(v.up); else camera.up.set(0, 1, 0); camera.lookAt(v.aim); camera.up.set(0, 1, 0); if (v.roll) camera.rotateZ(v.roll); camera.fov = v.fov || 55; camera.near = v.near || .15; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); return 'chase' }
    d.government.shot = () => f.view ? null : filmed()
    // The gun of the tank follows f.gun, not the camera that films it, and there is no crosshair.
    const seen = d.arms.present; d.arms.present = camera => seen(camera, false); game.setQuality('high')
    /** Rain at once, with puddles that are already there. */
    f.rain = (hours, name = 'rain') => { d.weather.set(name, 1); d.state.weather = name; d.WET.uWet.value = 1; d.state.hours = hours }
    /** The motorcade on its way through Marlow Town in the rain, up to the moment when the limousine has come this far east. */
    f.convoy = async (until, hours = 20.45) => {
      const t = window.__t, limo = d.vehicles.find(v => v.item?.id === 'limo'), from = d.map.nearestRoad(-60, 335, 200); f.rain(hours); t.sit(limo.id); t.onRoad(limo.id, 'valley-road', from.s, 1, 45); d.setEscort(true); t.skip(1); await new Promise(r => setTimeout(r, 1200)); d.autoDrive('airport'); t.skip(70, () => d.player.body.x < until)
    }
    /** Holds the helicopter of the motorcade at f.air (right, up, ahead of the limousine), turned by f.turn. */
    f.hover = () => { const o = d.overwatch.body, b = d.player.body; if (!o || !d.overwatch.state.here) return; f.by(b, f.air[0], f.air[1], f.air[2], f.u); Object.assign(o, { x: f.u.x, y: f.u.y, z: f.u.z, vx: b.vx, vz: b.vz, vy: 0, heading: b.heading + (f.turn || 0), pitch: -.1, roll: 0 }) }
    /** Turns the searchlight of that helicopter to a point on the ground. */
    f.shine = (x, z) => { const o = d.overwatch.body; d.overwatch.light.aim(o.x + Math.sin(o.heading) * 2.2, o.y + .5, o.z - Math.cos(o.heading) * 2.2, x, d.map.heightAt(x, z), z, 1) }
    window.__grab = quality => canvas.toDataURL('image/jpeg', quality).slice(23)
  })
  for (const name of names) {
    const shot = SHOTS[name], began = Date.now(), total = Math.round(shot.seconds * FPS)
    await page.evaluate(() => window.__f.reset())
    await page.evaluate(shot.ready)
    await page.evaluate(([view, each, slow]) => { const shot = (0, eval)(`({ ${[view, each, slow].filter(Boolean).join(', ')} })`); window.__f.view = shot.view || null; window.__f.each = shot.each || null; window.__f.slow = shot.slow || null }, [shot.view && shot.view.toString(), shot.each?.toString(), shot.slow?.toString()])
    if (stills) {
      const at = new Set([1, Math.round(total / 2), total - 1])
      for (let i = 0, n = 0; i < total; i++) { const shown = at.has(i), data = await page.evaluate(([t, dt, show]) => { const f = window.__f; if (show) { f.frame(t, dt); return window.__grab(.8) } f.t = t; f.each?.(t, dt); window.__open.debug.simulate(dt); return null }, [i / FPS, 1 / FPS, shown]); if (data) writeFileSync(`${folder}/${name}-${n++}.jpg`, Buffer.from(data, 'base64')) }
    } else {
      const coder = spawn(process.env.FFMPEG, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(FPS), '-i', '-', '-c:v', 'libx264', '-crf', '10', '-preset', 'ultrafast', '-threads', '2', '-pix_fmt', 'yuv420p', '-color_range', 'tv', `${folder}/${name}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] })
      for (let i = 0; i < total; i++) { const data = await page.evaluate(([t, dt]) => { window.__f.frame(t, dt); return window.__grab(.95) }, [i / FPS, 1 / FPS]); if (!coder.stdin.write(Buffer.from(data, 'base64'))) await once(coder.stdin, 'drain') }
      coder.stdin.end(); await once(coder, 'close')
    }
    console.log(name, `${((Date.now() - began) / 1000).toFixed(1)} s`, JSON.stringify(await page.evaluate(() => window.__f.info || window.__t.state())))
  }
} catch (e) { console.log('FAILED', e.stack.slice(0, 700)) }
console.log(errors.size ? [...errors].slice(0, 6) : 'no errors'); await browser.close()
