// node scripts/phone-perf.mjs [url]   What loading and one frame cost at phone size: time per step, per source file, and what is drawn.
import { chromium } from '@playwright/test'
const url = process.argv[2] || 'http://localhost:5174/?phone=1', browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 800, height: 360 }, deviceScaleFactor: 2.75, hasTouch: true, isMobile: true }), cdp = await page.context().newCDPSession(page), t0 = Date.now(), at = () => ((Date.now() - t0) / 1000).toFixed(1)
page.on('pageerror', e => console.log('ERROR', e.message))
const top = ({ profile }, n) => {
  const self = new Map(), by = new Map(profile.nodes.map(node => [node.id, node])), fns = new Map(), total = profile.timeDeltas.reduce((a, b) => a + b, 0)
  profile.samples.forEach((id, i) => { const { callFrame: f } = by.get(id), file = f.url.split('/').slice(-2).join('/').split('?')[0] || f.functionName, ms = profile.timeDeltas[i] / 1000; self.set(file, (self.get(file) || 0) + ms); const k = `${file}:${f.functionName}`; fns.set(k, (fns.get(k) || 0) + ms) })
  const list = (map, m) => [...map].sort((a, b) => b[1] - a[1]).slice(0, m).map(([k, v]) => `  ${Math.round(v)} ms ${k}`).join('\n')
  return `total ${Math.round(total / 1000)} ms\n${list(self, n)}\n functions\n${list(fns, n + 6)}`
}
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 }); await cdp.send('Profiler.start')
await page.goto(url); let last = ''
while (Date.now() - t0 < 70000) {
  const text = await page.evaluate(() => [...document.querySelectorAll('button')].some(b => /^start$/i.test(b.textContent.trim())) ? 'READY' : document.body.innerText.replace(/\s+/g, ' ').slice(-40)).catch(() => '')
  const label = text.replace(/\d+\s*$/, '').trim(); if (label !== last) { console.log(at(), text); last = label } if (text === 'READY') break; if (/try again/i.test(text)) process.exit(1)
  await new Promise(r => setTimeout(r, 200))
}
console.log('LOAD', top(await cdp.send('Profiler.stop'), 22))
await page.evaluate(() => window.__open.start()); await page.waitForTimeout(3000)
const look = name => page.evaluate(name => new Promise(done => { const { renderer, state } = window.__open.debug, n = [], auto = renderer.info.autoReset; renderer.info.autoReset = false; let k = 0, t = performance.now(); const go = () => { n.push([renderer.info.render.calls, renderer.info.render.triangles]); renderer.info.reset(); if (++k < 30) requestAnimationFrame(go); else { renderer.info.autoReset = auto; const m = n.slice(5), avg = i => Math.round(m.reduce((a, b) => a + b[i], 0) / m.length); done(`${name}: ${avg(0)} calls, ${avg(1)} triangles, ${(1000 * 30 / (performance.now() - t)).toFixed()} fps, ${renderer.info.memory.textures} textures, ${renderer.info.memory.geometries} shapes, ${renderer.info.programs.length} programs, scale ${state.scale}`) } }; go() }), name)
console.log(await look('garage')); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await page.waitForTimeout(1500); console.log(await look('slow processor'))
await cdp.send('Profiler.start'); await page.waitForTimeout(4000); console.log('PLAY', top(await cdp.send('Profiler.stop'), 16))
await page.screenshot({ path: 'artifacts/phone-now.jpg', type: 'jpeg', quality: 70 })
await browser.close()
