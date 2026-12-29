// Walks the government house in the dev game and takes pictures: node scripts/gov-shots.mjs [office,bunker,...]
import { chromium } from 'playwright'
const wanted = (process.argv[2] || 'door,office,bunker,sim,launch').split(','), out = name => ({ path: `artifacts/gov-${name}.jpg`, type: 'jpeg', quality: 84 })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), began = Date.now()
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), errors = []
page.on('pageerror', e => errors.push(e.stack?.split('\n').slice(0, 3).join(' | '))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 500)) })
const wait = ms => page.waitForTimeout(ms), run = fn => page.evaluate(fn), log = (...a) => console.log(((Date.now() - began) / 1000).toFixed(1), ...a)
const state = () => run(() => { const d = window.__open.debug, g = d.government; return { where: g.state.where, panel: g.state.panel, phase: g.strike.state.phase, spot: g.spot()?.id, y: +d.walker.y.toFixed(2), fps: d.state.fps, calls: d.renderer.info.render.calls } })
try {
  await page.goto('http://127.0.0.1:5174/open.html'); await page.waitForFunction(() => window.__open?.debug?.state.phase === 'ready', null, { timeout: 90000 })
  await run(() => { window.__open.start(); const d = window.__open.debug; d.standAt(-220, -1757.6, 0); d.rig.snap(0) }); await wait(1500); log('door', await state())
  if (wanted.includes('door')) { await run(() => { const d = window.__open.debug; d.standAt(-216, -1744, 0); d.rig.snap(0) }); await wait(1200); await page.screenshot(out('door')); await run(() => { const d = window.__open.debug; d.standAt(-220, -1757.6, 0) }); await wait(300) }
  await run(() => window.__open.debug.government.use()); await wait(2600); log('office', await state()); await page.screenshot(out('office'))
  if (wanted.includes('office')) {
    await run(() => { const d = window.__open.debug, w = d.walker; w.place(-220 - 4, -1774 - 1.5, 2.3, 170.2); d.rig.snap(2.3) }); await wait(700); await page.screenshot(out('office2'))
    await run(() => { const d = window.__open.debug, w = d.walker; w.place(-220 + 1.9, -1774 + 4.6, -.6, 170.2); d.rig.snap(-.6) }); await wait(700); await page.screenshot(out('office3'))
    await run(() => { window.__open.debug.government.use() }); await wait(700); log('desk', await state()); await page.screenshot(out('desk')); await run(() => window.__open.government.close()); await wait(200)
  }
  await run(() => window.__open.debug.government.go('bunker', true)); await wait(5200); log('bunker', await state()); await page.screenshot(out('bunker'))
  await run(() => { const d = window.__open.debug, w = d.walker; w.place(-220, -1774 + 4.4, 0, 110.5); d.rig.snap(0) }); await wait(900); log('platform', await state()); await page.screenshot(out('bunker2'))
  if (wanted.includes('bunker')) { await run(() => { const d = window.__open.debug; d.walker.place(-220 + 1, -1774 - 6.4, 2.7, 110.2); d.rig.snap(2.7) }); await wait(800); await page.screenshot(out('bunker3')); await run(() => { const d = window.__open.debug; d.walker.place(-220, -1774 + 4.4, 0, 110.5); d.rig.snap(0) }); await wait(300) }
  await run(() => window.__open.debug.government.use()); await wait(900); log('command', await state()); await page.screenshot(out('command'))
  if (wanted.includes('sim')) { log('sim', await run(() => window.__open.government.simulate('korvath-north', 'large'))); await wait(5000); await page.screenshot(out('sim1')); await wait(7000); await page.screenshot(out('sim2')); await run(() => window.__open.government.clear()) }
  if (wanted.includes('launch')) {
    log('own city refused', await run(() => window.__open.government.launch('town', 'large', window.__open.debug.government.code()) === false), 'wrong code refused', await run(() => window.__open.government.launch('korvath-missile', 'large', 'x') === false))
    log('launch', await run(() => window.__open.government.launch('korvath-missile', 'large', window.__open.debug.government.code()))); await wait(4000); await page.screenshot(out('count'))
    const until = phase => page.waitForFunction(p => window.__open.debug.government.strike.state.phase === p, phase, { timeout: 30000 })
    await until('lift'); await wait(1300); await page.screenshot(out('lift1')); await wait(2300); await page.screenshot(out('lift2')); await wait(2400); await page.screenshot(out('lift3')); await until('flight'); await wait(6000); await page.screenshot(out('flight'))
    await until('impact'); await wait(2000); await page.screenshot(out('impact0')); await wait(1700); await page.screenshot(out('impact1')); await wait(3000); await page.screenshot(out('impact2')); await wait(5000); await page.screenshot(out('impact3')); await until('result'); await wait(900); log('after', await state()); await page.screenshot(out('result'))
    await run(() => { window.__open.government.close(); const g = window.__open.debug.government; g.go(null) }); await wait(2500); await run(() => { const d = window.__open.debug; d.standAt(-250, -1705, 1.45); d.rig.snap(1.45); d.rig.pitch = -.12 }); await wait(1200); log('outside', await state()); await page.screenshot(out('cloud'))
  }
} catch (e) { log('FAILED', e.message.slice(0, 300)); await page.screenshot(out('failed')) }
console.log('errors', JSON.stringify([...new Set(errors)].slice(0, 6), null, 1)); await browser.close()
