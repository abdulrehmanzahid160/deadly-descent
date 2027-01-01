// Pictures of feet on uneven ground and hands on the wheel in the real game: node scripts/ik-shots.mjs [feet,eyes-<vehicle>]
import fs from 'node:fs/promises'
import { chromium } from 'playwright'
const wanted = (process.argv[2] || 'feet,eyes-ferrari').split(','), began = Date.now()
for (;;) { try { await fs.mkdir('.shotlock'); break } catch { const age = await fs.stat('.shotlock').then(s => Date.now() - s.mtimeMs, () => 0); if (age > 120000) await fs.rm('.shotlock', { recursive: true, force: true }); if (Date.now() - began > 200000) { console.log('GAVE UP waiting for the browser'); process.exit(2) } await new Promise(r => setTimeout(r, 500)) } }
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), errors = new Set()
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(20000)
  page.on('pageerror', e => errors.add(e.stack?.split('\n').slice(0, 3).join(' | '))); page.on('console', m => { if (m.type() === 'error') errors.add(m.text().slice(0, 800)) })
  const run = (fn, arg) => page.evaluate(fn, arg), log = (...a) => console.log(((Date.now() - began) / 1000).toFixed(1), ...a)
  await page.goto('http://127.0.0.1:5174/open.html'); await page.waitForFunction(() => window.__open?.debug?.state.phase === 'ready', null, { timeout: 100000 }); await run(() => window.__open.start()); log('ready')
  await run(() => { window.__look = (eye, at) => { const { camera, renderer, scene } = window.__open.debug; camera.position.set(...eye); camera.lookAt(...at); camera.fov = 40; camera.near = .05; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); renderer.setRenderTarget(null); renderer.render(scene, camera); return renderer.domElement.toDataURL('image/jpeg', .88) } })
  const save = async (name, data) => fs.writeFile(`artifacts/ik-${name}.jpg`, Buffer.from(data.split(',')[1], 'base64'))
  if (wanted.includes('feet')) {
    const spots = await run(() => { const d = window.__open.debug, w = d.walker, out = [], home = { x: w.x, z: w.z }; for (let i = 0; i < 60000 && out.length < 5; i++) { const x = home.x + (Math.random() - .5) * 160, z = home.z + (Math.random() - .5) * 160, y = d.map.groundAt(x, z, {}).y, a = w.footing(x - .1, z, y + .3), b = w.footing(x + .1, z, y + .3); if (Math.abs(a - b) > .1 && Math.abs(a - b) < .4 && !out.some(o => Math.hypot(o.x - x, o.z - z) < 9)) out.push({ x, z, a, b }) } return out })
    log(JSON.stringify(spots))
    for (const [i, s] of spots.entries()) for (const look of i < 1 ? ['off', 'on'] : ['on']) await save(`feet${i}${look === 'off' ? '-before' : ''}`, await run(([p, on]) => { const d = window.__open.debug; d.walker.place(p.x, p.z, 0, Math.max(p.a, p.b) + .05); for (let k = 0; k < 60; k++) d.simulate(1 / 60); const { x, y, z } = d.walker; if (!on) d.avatar.update(0); return window.__look([x + 1.1, y + .75, z - 2.2], [x, y + .45, z]) }, [s, look === 'on']))
  }
  if (wanted.includes('why')) { // Which part turns the driver's view black?
    await run(() => { const d = window.__open.debug, v = d.vehicles.find(k => k.item?.id === 'ferrari' || k.id === 'ferrari'); d.enter(v); for (let i = 0; i < 90; i++) d.simulate(1 / 30); d.rig.modes.car = 3 })
    for (const [name, film, head, show] of [['all', 'full', .001, true], ['nofilm', 'off', .001, true], ['head', 'full', .08, true], ['hidden', 'full', 1, false]]) {
      log(name, await run(([f, h, on]) => { const d = window.__open.debug; window.__open.setFilm(f); d.simulate(1 / 60); d.avatar.head.scale.setScalar(h); d.avatar.object.visible = on; d.avatar.object.updateMatrixWorld(true); d.present(1 / 60); window.__shot = d.renderer.domElement.toDataURL('image/jpeg', .85); return JSON.stringify({ cam: d.camera.position.toArray().map(v => +v.toFixed(2)), head: new d.THREE.Vector3().setFromMatrixPosition(d.avatar.head.matrixWorld).toArray().map(v => +v.toFixed(2)), near: d.camera.near }) }, [film, head, show]))
      await save(`why-${name}`, await run(() => window.__shot))
    }
  }
  for (const id of wanted.filter(name => name.startsWith('eyes-')).map(name => name.slice(5))) { // The player's own view: eyes-limo-home, eyes-ferrari
    await run(car => { const d = window.__open.debug, v = d.vehicles.find(k => k.id === car || k.item?.id === car); d.enter(v); for (let i = 0; i < 90; i++) d.simulate(1 / 30); d.rig.modes.car = 3; window.__car = v }, id)
    for (const [name, key] of [['straight', null], ['right', 'KeyD']]) { if (key) await page.keyboard.down(key); await page.waitForTimeout(700); await page.screenshot({ path: `artifacts/ik-${id}-${name}.jpg`, type: 'jpeg', quality: 86 }); if (key) await page.keyboard.up(key) }
    break
  }
  log('errors', [...errors].slice(0, 4).join('\n') || 'none')
} finally { await browser.close(); await fs.rm('.shotlock', { recursive: true, force: true }) }
