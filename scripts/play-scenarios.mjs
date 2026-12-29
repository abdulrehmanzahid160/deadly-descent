import { installTools } from './play-tools.mjs'
const log = (label, data) => console.log(`   ${label}`, JSON.stringify(data))
const state = page => page.evaluate(() => window.__t.state())
const begin = async ({ page, wait }) => { await page.evaluate(() => { const g = window.__open; if (g.debug.state.phase === 'ready') g.start(); g.debug.state.busy = false; g.debug.toHome() }); await installTools(page); await wait(200) }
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
}
