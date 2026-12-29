import { loadHeroCar } from '../../vehicles'
import { loadPeople, CAR_STANCE } from '../person/index.js'

// Strips show one movement at several moments, side by side or advancing over the ground.
export default async ({ THREE, scene, camera, studio, params }) => {
  studio()
  const people = await loadPeople()
  const stage = new THREE.Group(); scene.add(stage)
  let live = []
  const clear = () => { live.forEach(a => a.dispose()); live = []; stage.clear() }
  const add = (avatar, x = 0, z = 0, yaw = 0) => { avatar.object.position.set(x, 0, z); avatar.object.rotation.y = yaw; stage.add(avatar.object); live.push(avatar); return avatar }
  const run = (avatar, seconds, step = 1 / 60) => { for (let t = 0; t < seconds; t += step) avatar.update(step) }
  const look = (px, py, pz, tx, ty, tz, fov = 30) => { camera.fov = fov; camera.updateProjectionMatrix(); camera.position.set(px, py, pz); camera.lookAt(tx, ty, tz) }
  const freeze = { on: false }

  // Side view of one stride; every figure stands where the ground speed has carried it, so a planted foot must overlap itself.
  const strip = (speed, count, make = () => people.createPlayer()) => () => {
    clear(); freeze.on = true
    const spacing = 1.15
    for (let i = 0; i < count; i++) {
      const a = add(make(), i * spacing - (count - 1) * spacing / 2, 0, -Math.PI / 2)
      a.phase = 0; a.setMotion(speed); run(a, 1); a.phase = i / count; a.update(0)
    }
    look(0, 1.05, count * 1.62, 0, .9, 0, 28)
  }
  const oneShot = (name, count, view) => async () => {
    clear(); freeze.on = true
    for (let i = 0; i < count; i++) {
      const a = add(people.createPlayer(), 0, (i - (count - 1) / 2) * 1.7, name === 'exitCar' ? Math.PI / 2 : -Math.PI / 2)
      a.play(name); run(a, a.current.length * i / (count - 1) - .02)
    }
    view()
  }
  const car = params.get('car') === '0' ? null : await loadHeroCar()
  const withCar = () => { clear(); freeze.on = true; if (car) stage.add(car) }
  const carMoment = (name, k, view) => () => {
    withCar(); const a = people.createPlayer(); add(a); a.placeAtCar(car || stage, name); a.play(name); run(a, a.current.length * k - .02); view()
  }
  const sideOfCar = () => look(-4.9, 1.7, -2.2, -.7, .72, -.1, 24)

  // Metres per second by which planted feet slip, measured on the live skeleton.
  const slip = () => {
    const report = [], v = new THREE.Vector3()
    for (const [who, make] of [['man', () => people.createPlayer()], ['woman', () => people.createCivilian(1)]]) for (const speed of [.4, .8, 1.2, 1.6, 2.4, 3.2, 4.2, 5.5]) {
      const a = make(); a.setMotion(speed); run(a, 1.5)
      const last = {}; let sum = 0, worst = 0, n = 0, low = 9
      for (let i = 0; i < 240; i++) {
        a.update(1 / 120); a.object.position.z -= speed / 120; a.object.updateMatrixWorld(true)
        const feet = ['L', 'R'].flatMap(side => ['Toe0', 'Foot'].map(k => {
          const p = a.model.getObjectByName(`Bip01_${side}_${k}`).getWorldPosition(v).clone(), before = last[side + k]
          last[side + k] = p; if (k === 'Toe0') low = Math.min(low, p.y)
          // Rest heights are 2 mm (toe) and 102 mm (ankle): only count joints that are down on the ground.
          return before && p.y < (k === 'Foot' ? .112 : .014) ? Math.hypot(p.x - before.x, p.z - before.z) * 120 : 99
        }))
        const planted = Math.min(...feet)
        if (planted < 50) { sum += planted; worst = Math.max(worst, planted); n++ }
      }
      report.push(`${who} ${speed}: contact ${Math.round(n / 2.4)}% slip ${(sum / n).toFixed(2)} worst ${worst.toFixed(2)}, lowest toe ${low.toFixed(3)}`)
      a.dispose()
    }
    report.forEach(line => console.log('# ' + line))
  }

  return {
    shots: {
      front: () => { clear(); freeze.on = true; run(add(people.createPlayer()), .5); look(1.1, 1.35, -4.2, 0, .92, 0) },
      back: () => { clear(); freeze.on = true; run(add(people.createPlayer()), .5); look(-1.2, 1.4, 4.2, 0, .92, 0) },
      face: () => { clear(); freeze.on = true; run(add(people.createPlayer()), .5); look(.28, 1.72, -1.15, 0, 1.63, 0, 26) },
      blink: () => { clear(); freeze.on = true; const a = add(people.createPlayer()); run(a, .5); a.nextBlink = -.08; a.update(0); look(.12, 1.7, -.8, 0, 1.66, 0, 24) },
      officer: () => { clear(); freeze.on = true; const o = people.createOfficer(); if (o) run(add(o), .5); look(.9, 1.5, -2.6, 0, 1.2, 0, 34) },
      idle: () => { clear(); freeze.on = true; [0, .7, 1.4, 2.1, 2.8].forEach((t, i) => { const a = add(people.createPlayer(), i * 1.1 - 2.2, 0, .3); a.clock = 0; a.nextLook = i > 2 ? 0 : 99; run(a, .4 + t) }); look(0, 1.3, -7.4, 0, .9, 0) },
      walk: strip(1.6, 8), jog: strip(3, 8), run: strip(5.5, 8),
      slow: strip(.7, 8), womanwalk: strip(1.4, 8, () => people.createCivilian(1)), womanrun: strip(5, 8, () => people.createCivilian(3)),
      front3: () => { clear(); freeze.on = true; [1.6, 1.6, 3, 5.5, 5.5].forEach((v, i) => { const a = add(people.createPlayer(), i * 1.3 - 2.6); a.setMotion(v); run(a, 1); a.phase = i % 2 ? .3 : .05; a.update(0) }); look(.6, 1.5, -8, 0, .9, 0) },
      turn: () => { clear(); freeze.on = true; for (let i = 0; i < 6; i++) { const a = add(people.createPlayer(), i * 1.2 - 3); if (i < 4) { a.setMotion(0, { turning: -1.2 }); run(a, .3 + i * .35) } else { a.setMotion(5.5, { turning: i === 4 ? -1.6 : 1.6 }); run(a, 1.1) } } look(0, 1.4, -8, 0, .9, 0) },
      air: () => { clear(); freeze.on = true; for (let i = 0; i < 5; i++) { const a = add(people.createPlayer(), i * 1.4 - 2.8, 0, -Math.PI / 2 + .3); a.setMotion(i > 2 ? 5 : 0); run(a, .6); a.setMotion(i > 2 ? 5 : 0, { grounded: false }); run(a, .08 + (i % 3) * .14); a.object.position.y = .15 + (i % 3) * .15 } look(0, 1.4, 8, 0, 1, 0) },
      enter: oneShot('enterCar', 8, () => look(-15, 3.2, -1, .4, .8, 0, 34)),
      exit: oneShot('exitCar', 8, () => look(-15, 3.2, -1, .4, .8, 0, 34)),
      ...Object.fromEntries([.02, .2, .33, .45, .54, .62, .7, .8, 1].map((k, i) => [`car${i}`, carMoment('enterCar', k, sideOfCar)])),
      ...Object.fromEntries([.1, .25, .36, .46, .56, .7].map((k, i) => [`out${i}`, carMoment('exitCar', k, sideOfCar)])),
      drive: () => { withCar(); if (car) car.traverse(o => { if (o.name === 'glass') o.visible = false }); const a = people.createPlayer(); add(a); a.placeAtCar(car || stage, 'drive'); a.play('drive'); run(a, .5); look(-3.1, 1.35, .05, -.3, .85, -.1, 30) },
      wheel: () => { withCar(); const a = people.createPlayer(); add(a); a.placeAtCar(car || stage, 'drive'); a.play('drive'); a.setMotion(0, { turning: 0 }); run(a, .5); look(-.05, 1.25, .75, -.36, .75, -.4, 50) },
      talk: () => { clear(); freeze.on = true; for (let i = 0; i < 6; i++) { const a = add(i % 2 ? people.createCivilian(1) : people.createPlayer(), i * 1.1 - 2.75, 0, .2); a.play('talk'); run(a, 1 + i * .9) } look(0, 1.3, -7.6, 0, .9, 0) },
      civilians: () => { clear(); freeze.on = true; for (let i = 0; i < people.civilianCount; i++) run(add(people.createCivilian(i), i * 1 - 2), .5 + i * .3); const o = people.createOfficer(); if (o) run(add(o, people.civilianCount - 2), .5); look(.5, 1.35, -7.4, .5, .92, 0) },
      civback: () => { clear(); freeze.on = true; for (let i = 0; i < people.civilianCount; i++) { const a = add(people.createCivilian(i), i * 1 - 2); a.setMotion(1.4); run(a, 1); a.phase = i * .2; a.update(0) } const o = people.createOfficer(); if (o) { const a = add(o, 3); a.setMotion(1.4); run(a, 1) } look(.5, 1.35, 7.4, .5, .92, 0) },
      faces: () => { clear(); freeze.on = true; const list = [0, 1, 2, 3, 4].map(i => people.createCivilian(i)); list.push(people.createOfficer()); list.filter(Boolean).forEach((a, i) => run(add(a, i * .5 - 1.25), .5)); look(0, 1.66, -3.6, 0, 1.58, 0, 26) },
      crowd: () => { clear(); freeze.on = false; for (let i = 0; i < 12; i++) { const a = add(people.createCivilian(i), (i % 4) * 1.3 - 2, Math.floor(i / 4) * 1.6 - 1, i); a.setMotion([1.4, 0, 1.6, 5][i % 4]) } const t = performance.now(); for (let i = 0; i < 300; i++) live.forEach(a => a.update(1 / 60)); console.log(`# 12 people: ${((performance.now() - t) / 300).toFixed(2)} ms of animation per frame`); look(1, 2.6, -8, 0, .8, 0, 40) },
      slip: () => { clear(); slip(); strip(1.6, 4)() },
    },
    update: dt => { if (!freeze.on) live.forEach(a => a.update(dt)) },
    stance: CAR_STANCE,
  }
}
