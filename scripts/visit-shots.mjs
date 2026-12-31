// Goes into houses and State One and takes pictures: node scripts/visit-shots.mjs [flats,cabin,trip]   (needs the dev server)
import { chromium } from 'playwright'
const wanted = (process.argv[2] || 'flats,cabin,trip').split(','), out = name => ({ path: `artifacts/visit-${name}.jpg`, type: 'jpeg', quality: 84 })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: process.env.SOFT ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), began = Date.now()
const page = await browser.newPage({ viewport: { width: 780, height: 440 } }), errors = []; page.setDefaultTimeout(process.env.SOFT ? 40000 : 12000)
page.on('pageerror', e => errors.push(e.stack?.split('\n').slice(0, 3).join(' | '))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 500)) })
const wait = ms => page.waitForTimeout(ms), run = (fn, arg) => page.evaluate(fn, arg), log = (...a) => console.log(((Date.now() - began) / 1000).toFixed(1), ...a)
const state = () => run(() => { const d = window.__open.debug, g = d.government; return { where: g.state.where, panel: g.state.panel, spot: g.spot()?.text, y: +d.walker.y.toFixed(2), x: Math.round(d.walker.x), z: Math.round(d.walker.z), fps: d.state.fps, calls: d.renderer.info.render.calls } })
const stand = (x, z, h, p = .12) => run(([a, b, c, q]) => { const d = window.__open.debug, y = d.walker.y; d.walker.place(-220 + a, -1774 + b, c, y + .1); d.rig.snap(c); d.rig.pitch = q }, [x, z, h, p])
const inside = name => page.waitForFunction(n => window.__open.debug.government.state.where === n && !window.__open.debug.government.frozen, name)
try {
  await page.goto('http://127.0.0.1:5174/open.html'); await page.waitForFunction(() => window.__open?.debug?.state.phase === 'ready', null, { timeout: 90000 }); await page.setViewportSize(process.env.SOFT ? { width: 640, height: 360 } : { width: 1100, height: 620 }); await run(() => { window.__open.start(); window.__open.setThreat('peace'); window.__open.debug.state.hours = 13 }); await wait(500)
  if (wanted.includes('flats')) {
    log('doors', await run(() => window.__open.debug.doors.length))
    for (const i of [0, 1, 2]) {
      const index = await run(k => { const d = window.__open.debug, n = d.doors.findIndex((q, j) => j % 3 === k && j > 20 + k * 40), q = d.doors[n]; d.standAt(q.x, q.z, q.heading + Math.PI); d.rig.snap(q.heading + Math.PI); return n }, i); await wait(500); if (!i) await page.screenshot(out('door')); log(index, await state())
      await page.keyboard.press('KeyF'); await inside(`flat${i}`); await wait(500); log(await state()); await page.screenshot(out(`f${i}a`)); await stand(-.4, 3.4, -.75); await wait(500); await page.screenshot(out(`f${i}b`)); await stand(3, .2, .5); await wait(500); await page.screenshot(out(`f${i}c`)); if (!i) { await stand(2.6, 1.8, 2.2); await wait(500); await page.screenshot(out('f0d')) }
      await stand(-6, 1.6, -1.57); await wait(300); await page.keyboard.press('KeyF'); await page.waitForFunction(() => !window.__open.debug.government.state.where && !window.__open.debug.government.frozen); await wait(200); log('out', await state())
    }
  }
  if (wanted.includes('cabin') || wanted.includes('trip')) {
    await run(() => { const d = window.__open.debug, b = d.vehicles.find(k => k.id === 'state-airliner-0'); const s = b.body, q = { x: s.x + Math.cos(s.heading) * b.door.x - Math.sin(s.heading) * b.door.z, z: s.z + Math.sin(s.heading) * b.door.x + Math.cos(s.heading) * b.door.z }; d.standAt(q.x, q.z, 0); d.rig.snap(-.8) }); await wait(700); log(await state()); await page.screenshot(out('board')); await page.keyboard.press('KeyF'); await inside('cabin'); await wait(500)
    if (wanted.includes('cabin')) for (const [n, x, z, h] of [['c0', 0, 7.4, 0], ['c1', 0, .2, 0], ['c2', .9, -5, -.5], ['c3', .6, -11.9, -.55], ['c4', 0, 7, Math.PI], ['c5', .4, 5.6, .9]]) { await stand(x, z, h); await wait(450); await page.screenshot(out(n)) }
    log(await state()); await stand(-.6, -5.4, -.2); await wait(400); await page.keyboard.press('KeyF'); await wait(700); await page.screenshot(out('panel')); log('panel', await state())
  }
  if (wanted.includes('trip')) {
    await page.getByRole('button', { name: /Home Airfield/ }).click(); await wait(1500); await page.screenshot(out('t0')); await run(() => { window.__open.debug.government.state.trip.t = 14 }); await stand(.9, -2.6, 1.3, .02); await wait(900); await page.screenshot(out('t1')); await stand(0, 3.4, 0, .08); await wait(500); await page.screenshot(out('t2')); await run(() => { window.__open.debug.government.state.trip.t = 45 }); await page.waitForFunction(() => !window.__open.debug.government.state.trip); await wait(400); log('landed', await state())
    await stand(-1.5, 6.6, -1.57); await wait(300); await page.keyboard.press('KeyF'); await page.waitForFunction(() => !window.__open.debug.government.state.where && !window.__open.debug.government.frozen); await wait(600); await page.screenshot(out('t3')); log('out', await state(), await run(() => { const d = window.__open.debug; return d.vehicles.filter(v => v.item?.id === 'limo').map(v => [Math.round(v.body.x), Math.round(v.body.z), v.body.health]) }))
  }
} catch (error) { log('FAILED', error.message.slice(0, 300)); await page.screenshot(out('failed')) }
console.log('errors', errors.slice(0, 5)); await browser.close()
