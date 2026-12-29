// The whole world layout, in metres. x = east, z = south (so north is -z), y = up.
// Heading: 0 faces north (-z), PI/2 faces east. forward = (sin h, -cos h), object.rotation.y = -h.
export const MAP_SIZE = 4096
export const MAP_HALF = MAP_SIZE / 2
export const MAP_CELL = 8
export const PLAY_LIMIT = 1960 // Aircraft and cars are turned back here.
export const DRIVE_SIDE = 'right'

export const LAKE = { x: -400, z: 30, rx: 330, rz: 185, y: 16 }

// Flattened ground. y is filled in from the natural terrain when the map is built.
export const PADS = [
  { id: 'house', x: -760, z: 590, hx: 46, hz: 36, blend: 42 },
  { id: 'town', x: 500, z: 250, hx: 265, hz: 265, blend: 95 },
  { id: 'airport', x: 600, z: 1440, hx: 660, hz: 150, blend: 80 },
]

// Paved areas that are not roads. Drivable, drawn as slabs AREA_LIFT above their pad.
export const AREA_LIFT = .06
export const AREAS = [
  { id: 'forecourt', pad: 'house', x: -778, z: 574, hx: 22, hz: 20, surface: 'paving' },
  { id: 'garage-floor', pad: 'house', x: -784, z: 598, hx: 9.6, hz: 4.4, surface: 'concrete' },
  { id: 'house-helipad', pad: 'house', x: -732, z: 572, hx: 10, hz: 10, surface: 'concrete' },
  { id: 'runway', pad: 'airport', x: 600, z: 1520, hx: 560, hz: 22, surface: 'asphalt' },
  { id: 'taxiway', pad: 'airport', x: 600, z: 1452, hx: 380, hz: 9, surface: 'asphalt' },
  { id: 'taxi-west', pad: 'airport', x: 240, z: 1479, hx: 10, hz: 20, surface: 'asphalt' },
  { id: 'taxi-mid', pad: 'airport', x: 560, z: 1426, hx: 10, hz: 18, surface: 'asphalt' },
  { id: 'taxi-east', pad: 'airport', x: 960, z: 1479, hx: 10, hz: 20, surface: 'asphalt' },
  { id: 'apron', pad: 'airport', x: 540, z: 1370, hx: 210, hz: 40, surface: 'concrete' },
  { id: 'airport-gate', pad: 'airport', x: 500, z: 1310, hx: 28, hz: 21, surface: 'asphalt' },
]

// The start of the game. The house faces north, over the lake.
export const HOUSE = {
  name: 'Home',
  spawn: { x: -784, z: 583, heading: Math.PI },
  garage: { x: -784, z: 598, hx: 9.6, hz: 4.4, height: 3.6, opensToward: 0 },
  building: { x: -751, z: 603, hx: 13, hz: 7.5 },
  carSlots: [-791, -786.35, -781.65, -777].map(x => ({ x, z: 597.6, heading: 0 })),
  helipad: { x: -732, z: 572, r: 9, heading: 0 },
}

export const AIRPORT = {
  name: 'Valley Airfield',
  runway: { x: 600, z: 1520, length: 1120, width: 44, heading: Math.PI / 2 },
  terminal: { x: 612, z: 1311, hx: 72, hz: 15 },
  tower: { x: 730, z: 1316, r: 7, height: 34 },
  hangars: [{ x: 300, z: 1352, hx: 24, hz: 22, opensToward: Math.PI / 2 }, { x: 300, z: 1404, hx: 24, hz: 22, opensToward: Math.PI / 2 }],
  planeSlot: { x: 440, z: 1376, heading: Math.PI },
  helicopterSlot: { x: 640, z: 1374, heading: Math.PI },
  // Leave a clear lane at x = 484..516 from the gate to the apron so cars can drive in.
}

export const PLACES = [
  { id: 'home', name: 'Home', x: -778, z: 574, icon: 'home' },
  { id: 'town', name: 'Marlow Town', x: 500, z: 250, icon: 'town' },
  { id: 'airport', name: 'Valley Airfield', x: 540, z: 1370, icon: 'airport' },
  { id: 'summit', name: 'Col de la Mort', x: -180, z: -1520, icon: 'summit' },
  { id: 'lake', name: 'Mirror Lake', x: -400, z: 30, icon: 'lake' },
]

// type decides the look. lanes = per direction. Later roads bend to meet earlier ones,
// so the order matters. startOn/endOn snap that end to the named road's centre line.
export const ROADS = [
  {
    id: 'highway', name: 'Valley Highway', type: 'highway', lanes: 2, laneWidth: 3.6, median: 1.2, shoulder: 1.5, limit: 100, grade: .07, closed: true, follow: .0014,
    points: [[-1240, 980], [-1420, 520], [-1440, 60], [-1330, -380], [-1010, -740], [-560, -880], [-60, -820], [420, -760], [900, -770], [1290, -560], [1490, -140], [1500, 330], [1370, 780], [1050, 1050], [560, 1130], [40, 1090], [-430, 1150], [-880, 1230]],
  },
  {
    id: 'valley-road', name: 'Valley Road', type: 'road', lanes: 1, laneWidth: 3.6, median: 0, shoulder: .7, limit: 70, grade: .09, startOn: 'highway', endOn: 'highway', follow: .003,
    points: [[-1440, 250], [-1180, 330], [-900, 415], [-620, 430], [-300, 400], [-20, 320], [160, 262], [300, 250], [500, 250], [700, 250], [860, 250], [1050, 235], [1270, 250], [1500, 250]],
  },
  {
    id: 'avenue', name: 'Marlow Avenue', type: 'street', lanes: 1, laneWidth: 3.8, median: 0, shoulder: 1, limit: 50, grade: .08, startOn: 'highway', endOn: 'highway', follow: .003,
    points: [[500, -760], [470, -560], [500, -330], [500, -120], [500, 40], [500, 250], [500, 460], [500, 620], [475, 860], [500, 1130]],
  },
  {
    id: 'ring', name: 'Town Ring', type: 'street', lanes: 1, laneWidth: 3.8, median: 0, shoulder: 1, limit: 50, grade: .08, closed: true, follow: .003, fillet: 26,
    points: [[320, 70], [680, 70], [680, 430], [320, 430]],
  },
  {
    id: 'airport-road', name: 'Airfield Road', type: 'street', lanes: 1, laneWidth: 3.8, median: 0, shoulder: 1, limit: 50, grade: .08, startOn: 'highway', follow: .004,
    points: [[500, 1130], [500, 1200], [500, 1250], [500, 1292]],
  },
  {
    id: 'pass', name: 'Col de la Mort', type: 'pass', lanes: 1, laneWidth: 3.5, median: 0, shoulder: .7, limit: 60, grade: .115, startOn: 'highway', endOn: 'highway', follow: .004,
    points: [[-600, -880], [-640, -960], [-780, -1010], [-900, -1055], [-935, -1115], [-870, -1160], [-650, -1165], [-480, -1185], [-430, -1240], [-495, -1292], [-700, -1295], [-850, -1312], [-892, -1370], [-825, -1422], [-600, -1435], [-380, -1462], [-180, -1520], [60, -1530], [255, -1475], [325, -1395], [250, -1325], [60, -1300], [-55, -1240], [-20, -1172], [160, -1150], [375, -1140], [490, -1065], [470, -960], [380, -880], [355, -768]],
  },
  {
    id: 'driveway', name: 'Home Drive', type: 'drive', lanes: 1, laneWidth: 2.8, median: 0, shoulder: .2, limit: 30, grade: .13, startOn: 'valley-road', follow: .006, traffic: false,
    points: [[-764, 424], [-768, 470], [-778, 515], [-778, 557]],
  },
]
