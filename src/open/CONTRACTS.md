# Open world: how the parts fit together

A small open world in Three.js r185. The player starts on foot at home, picks one of their 4 cars from the garage, drives a
two-way highway, a town and a mountain pass, is chased by police when speeding, and can fly a helicopter and a small plane.
They can get out anywhere, but can only drive vehicles they own. Realistic look, arcade feel. Quality bar: `src/vehicles.js` `loadHeroCar()`.

## Shared foundation (read-only for everybody except the integrator)
- `core/mapData.js` layout constants. `core/worldMap.js` `createWorldMap()`: heights, roads, lanes, queries. `core/colliders.js` static obstacles. `core/dynamics.js` vehicle impacts. `core/noise.js` seeded random, noise, clamp, lerp, smoothstep, wrapAngle.
- Units: metres, seconds, m/s, radians. x = east, z = south, y = up. **Heading 0 = north (-z), PI/2 = east.** forward = (sin h, -cos h), right = (cos h, sin h). `object.rotation.y = -heading`; models face -Z. For full rotation use Euler order 'YXZ' with x = pitch (nose up positive) and z = -roll (right side down positive).
- Traffic drives on the right (`map.laneOffset(road, lane, dir)`).
- A **body** is `{ kind, x, y, z, heading, pitch, roll, vx, vy, vz, yawRate, hl, hw, height, mass }`: y is where the tyres touch, hl/hw are half length/width. Extra fields are fine.
- **emit(type, data)** is passed to every factory. Types: `impact {x,y,z,speed,nx,nz,kind:'static'|'vehicle',body,other}`, `nearMiss {speed}`, `toast {text}`, `wanted {level}`, `busted {fine}`, `escaped {reward}`, `horn {x,z}`, `splash {x,z}`, `crashed {kind}`. Unknown types are ignored.
- **player** (passed to updates) = `{ mode: 'foot'|'car'|'heli'|'plane', body, x, y, z, vx, vz, speed }` (body is null on foot; speed is horizontal m/s).
- **quality** is 'low' | 'medium' | 'high'.
- Randomness that shapes the world must be seeded.

## Modules and who calls what
```
scenery/index.js    createScenery({ scene, renderer, map, colliders, quality }) -> { update(dt, focus{x,y,z}, camera), setQuality(q), setTimeOfDay(hours 0..24), night (0..1), sunDirection, destroy() }
buildings/index.js  createBuildings({ scene, map, colliders, quality }) -> { update(dt, focus, camera), setNight(0..1), setQuality(q), sidewalks: [[{x,z},...] closed loops], destroy() }
cars/drive.js       createCar({ map, colliders, emit, dims, tuning }) -> car (a body plus the fields in that task)      TUNINGS = { super, muscle, suv, classic }
cars/effects.js     createEffects({ scene, map }) -> { skid(id, x, z, width, strength), smoke(x,y,z,amount,color), sparks(x,y,z,nx,nz,strength), dust(...), update(dt), clear(), destroy() }
cars/models.js      CAR_MODELS, loadCarModel(id), loadPoliceModel(), loadTrafficModels()   (being made in parallel; see its interface below)
person/index.js     loadPeople() (being made in parallel)
traffic/traffic.js  createTraffic({ scene, map, colliders, emit, models, count }) -> { cars (bodies), update(dt, player, night), setQuality(q), reset(), destroy() }
traffic/police.js   createPolice({ scene, map, colliders, emit, traffic, makeModel }) -> { units (bodies), state, update(dt, player, night), reset(), destroy() }
aircraft/index.js   createHelicopter({ map, colliders, emit }), createPlane({ map, colliders, emit }) -> aircraft (a body plus model and controls)
ui/                 React HUD, menus, minimap (see that task)          audio/index.js  createAudio()
game.js             integrator: loop, input, camera, getting in and out, wiring
```
Model group `userData` (cars): `{ dims:{length,width,height,wheelbase,track,wheelRadius}, paint, wheels:[{spin,steer,front,left,radius}], steeringWheel, brakeLights, headLights, reverseLights, seat:{x,y,z}, door:{x,z}, setSiren(on,time) }`. `loadTrafficModels()` resolves to `[{ id, dims, make(color) -> Group }]`. Until that file exists use `createTraffic()` from `src/vehicles.js` behind the same shape.

## Performance (hard requirement)
Target: 60 FPS at 1440x900 on 'medium' on an Intel integrated GPU, everything together. So: merge or instance static geometry, share materials, cull by distance, no per-frame allocation in hot paths, no real point lights (use emissive materials and additive glow sprites or light-pool decals), textures at most 1024 px. Rough share per frame on 'medium', shadows included: scenery 120 draw calls / 350k triangles, buildings 80 / 150k, all traffic 60 / 150k. Slabs, roads and markings: use small lifts plus polygonOffset to avoid z-fighting. The renderer may use a reversed depth buffer, so do not write custom depth code.

## Working rules
- Several people work in this one checkout. Touch ONLY the files named in your task. No git add/commit/checkout/stash/push, no package installs, no deleting files you did not create. If the foundation has a bug or lacks something, work round it locally and say so in your report.
- The machine has under 1 GB of free RAM. One Chrome at a time: always go through `node scripts/shot.mjs`, which has a lock (if it is busy it waits). Never start a browser or a server yourself; the dev server is already running on 127.0.0.1:5174.
- Pure logic must run in Node: import with file extensions, and no DOM or WebGL at module top level. Write fast `node:test` checks in `tests/<module>.test.mjs` (a few seconds) and run them with `node --test`. Independent quick checks (lint, node tests) can run at the same time in one command. Keep any script to about a minute.
- Looks: write `src/open/demos/<name>.demo.js` (see `demos/harness.js`, `demos/hero.demo.js`, `demos/map.demo.js`), run `node scripts/shot.mjs <name> [--only a,b] [--query "x=1"] [--size 1440x900] [--bench]`, then open `artifacts/<name>-<shot>.jpg` with Read and criticise it hard: would this look good in a trailer? Fix and repeat. Simulation demos can step the simulation many times inside a shot function.
- `npx eslint <your files>` must pass. Short comments that explain why. No TODOs, no dead code.
- Report briefly: what exists, exact exports, measured numbers (calls, triangles, ms), what you tested, and what is still weak.

## Many hands (from 15:25)
About twenty people now work here, each with their own files, and test browsers are the scarce resource. So: do the work in code and Node tests first, take one demo run with several views instead of many small ones, run only your own tests, and one heavy command at a time. Finish by the shortest route: working and tested first, at most two rounds of polish, no nice-to-haves. Never edit a file you do not own; if you need a change there, say so in your report.

**Deadline: the owner plays the assembled game at 15:45.** Have a version that works (even if plain) saved on disk by 15:38, importable without errors at all times: write new code in one go, never leave a file half-edited. Improve it afterwards. `src/open/parts.js` swaps in a stand-in for any module that fails to import, so a broken file means your part is missing from the first play.
