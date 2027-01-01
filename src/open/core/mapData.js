// The whole world layout, in metres. x = east, z = south (so north is -z), y = up.
// Heading: 0 faces north (-z), PI/2 faces east. forward = (sin h, -cos h), object.rotation.y = -h.
export const MAP_SIZE = 4096
export const MAP_HALF = MAP_SIZE / 2
export const MAP_CELL = 8
export const PLAY_LIMIT = 1960 // Aircraft and cars are turned back here.
export const DRIVE_SIDE = 'right'

export const LAKE = { x: -400, z: 30, rx: 330, rz: 185, y: 16 }

/** The sea in the south-west. shore: where the water begins (its z for each x); land lies north of it. beach: from x to x the sand is wide. */
export const SEA = {
  name: 'Amara Bay', y: 34, beach: [-1700, -640],
  shore: [[-12800, -3600], [-6500, 200], [-4200, 700], [-3000, 1080], [-2400, 1330], [-2048, 1492], [-1850, 1588], [-1700, 1612], [-1500, 1606], [-1300, 1612], [-1120, 1614], [-900, 1612], [-760, 1614], [-620, 1632], [-450, 1690], [-280, 1800], [-120, 1960], [60, 2220], [400, 2950], [1000, 4400], [2200, 7600], [4600, 14000]],
}

// Flattened ground. Without a y, the height comes from the natural terrain when the map is built.
// level: roads are already level this far outside it, so the edge never sticks out of a road that climbs up to it.
// The estate (mansion in front, private airfield behind it) is a hilltop above the lake.
const HILL = 106, SNOW = 236, BASE = 57.4
export const PADS = [
  { id: 'house', x: -760, z: 700, hx: 78, hz: 44, blend: 190, y: HILL },
  { id: 'strip', x: -730, z: 828, hx: 370, hz: 84, blend: 190, y: HILL },
  { id: 'town', x: 500, z: 250, hx: 265, hz: 265, blend: 95 },
  { id: 'airport', x: 600, z: 1440, hx: 660, hz: 150, blend: 80 },
  // The beach city, and the player's villa on the sand west of it.
  { id: 'amara', x: -1089, z: 1435, hx: 389, hz: 117, blend: 46, y: 38.6 },
  { id: 'villa', x: -1612, z: 1486, hx: 66, hz: 62, blend: 46, y: 38.6 },
  // The capital lies on a snowy shelf between the pass and the high peaks, with its missile silo just west of it.
  { id: 'capital', x: -260, z: -1705, hx: 372, hz: 122, blend: 125, y: SNOW, level: 16 },
  { id: 'silo', x: -748, z: -1722, hx: 40, hz: 36, blend: 55, y: SNOW + 4, level: 8 },
  // The air base lies between the highway and the western mountains. Two lower strips keep both approaches free of hills.
  { id: 'base-north', x: -1655, z: -470, hx: 34, hz: 90, blend: 60, y: BASE - 4 },
  { id: 'base-south', x: -1655, z: 520, hx: 34, hz: 80, blend: 60, y: BASE - 4 },
  { id: 'base', x: -1575, z: 30, hx: 112, hz: 385, blend: 60, y: BASE },
]

// Paved areas that are not roads. Drivable, drawn as slabs AREA_LIFT above their pad.
export const AREA_LIFT = .06
export const AREAS = [
  { id: 'forecourt', pad: 'house', x: -784, z: 680, hx: 40, hz: 22, surface: 'paving' },
  { id: 'garage-apron', pad: 'house', x: -808, z: 706.8, hx: 10.5, hz: 5, surface: 'paving' },
  { id: 'garage-floor', pad: 'house', x: -808, z: 716, hx: 9.6, hz: 4.4, surface: 'concrete' },
  { id: 'house-helipad', pad: 'house', x: -704, z: 676, hx: 10, hz: 10, surface: 'concrete' },
  { id: 'estate-lane', pad: 'house', x: -828, z: 722, hx: 5, hz: 37, surface: 'paving' },
  { id: 'home-apron', pad: 'strip', x: -790, z: 786, hx: 60, hz: 28, surface: 'concrete' },
  { id: 'home-taxiway', pad: 'strip', x: -790, z: 836.5, hx: 8, hz: 23, surface: 'asphalt' },
  { id: 'home-runway', pad: 'strip', x: -730, z: 872, hx: 345, hz: 13, surface: 'asphalt' },
  { id: 'home-hall', pad: 'strip', x: -883, z: 797, hx: 32.9, hz: 36, surface: 'concrete' },
  { id: 'home-hall-taxiway', pad: 'strip', x: -890, z: 846, hx: 10, hz: 13, surface: 'asphalt' },
  { id: 'home-stand-taxiway', pad: 'strip', x: -822, z: 836.5, hx: 9, hz: 22.4, surface: 'asphalt' },
  { id: 'home-apron-east', pad: 'strip', x: -622, z: 806, hx: 62, hz: 32, surface: 'concrete' },
  { id: 'home-taxiway-east', pad: 'strip', x: -622, z: 848.5, hx: 10, hz: 11, surface: 'asphalt' },
  { id: 'home-tower-apron', pad: 'strip', x: -744, z: 846, hx: 17, hz: 13.2, surface: 'concrete' },
  { id: 'city-garage-west', pad: 'town', x: 291, z: 146, hx: 23, hz: 32, surface: 'concrete' },
  { id: 'city-garage-east', pad: 'town', x: 709, z: 354, hx: 23, hz: 32, surface: 'concrete' },
  { id: 'city-garage-south', pad: 'town', x: 616, z: 459, hx: 32, hz: 23, surface: 'concrete' },
  { id: 'runway', pad: 'airport', x: 600, z: 1520, hx: 560, hz: 22, surface: 'asphalt' },
  { id: 'taxiway', pad: 'airport', x: 600, z: 1452, hx: 380, hz: 9, surface: 'asphalt' },
  { id: 'taxi-west', pad: 'airport', x: 240, z: 1479, hx: 10, hz: 20, surface: 'asphalt' },
  { id: 'taxi-mid', pad: 'airport', x: 560, z: 1426, hx: 10, hz: 18, surface: 'asphalt' },
  { id: 'taxi-east', pad: 'airport', x: 960, z: 1479, hx: 10, hz: 20, surface: 'asphalt' },
  { id: 'apron', pad: 'airport', x: 540, z: 1370, hx: 210, hz: 40, surface: 'concrete' },
  { id: 'stand-taxiway', pad: 'airport', x: 395, z: 1426.5, hx: 11, hz: 16.6, surface: 'asphalt' },
  { id: 'taxi-stand', pad: 'airport', x: 395, z: 1479.5, hx: 11, hz: 18.6, surface: 'asphalt' },
  { id: 'airport-gate', pad: 'airport', x: 500, z: 1310, hx: 28, hz: 21, surface: 'asphalt' },
  { id: 'capital-runway', pad: 'capital', x: -260, z: -1606, hx: 345, hz: 13, surface: 'asphalt' },
  { id: 'capital-taxiway', pad: 'capital', x: -432, z: -1628, hx: 9, hz: 9, surface: 'asphalt' },
  { id: 'capital-apron', pad: 'capital', x: -432, z: -1653, hx: 56, hz: 16, surface: 'concrete' },
  { id: 'capital-apron-lane', pad: 'capital', x: -396, z: -1677.5, hx: 4, hz: 8.5, surface: 'asphalt' },
  { id: 'capital-tower-apron', pad: 'capital', x: -338, z: -1632, hx: 17, hz: 13.2, surface: 'concrete' },
  { id: 'capital-helipad', pad: 'capital', x: -132, z: -1650, hx: 11, hz: 11, surface: 'concrete' },
  { id: 'capital-helipad-lane', pad: 'capital', x: -132, z: -1673.5, hx: 3.5, hz: 12.5, surface: 'asphalt' },
  { id: 'capital-halls', pad: 'capital', x: -38, z: -1649.5, hx: 74, hz: 30.6, surface: 'concrete' },
  { id: 'capital-heliport', pad: 'capital', x: 58, z: -1641.5, hx: 22, hz: 22.6, surface: 'concrete' },
  { id: 'capital-plaza', pad: 'capital', x: -220, z: -1722, hx: 66, hz: 27.5, surface: 'paving' },
  { id: 'capital-garage', pad: 'capital', x: -290.9, z: -1722, hx: 4.9, hz: 9, surface: 'concrete' },
  { id: 'battery-home', pad: 'house', x: -672, z: 702, hx: 7, hz: 7.6, surface: 'concrete' },
  { id: 'battery-home-2', pad: 'house', x: -672, z: 684, hx: 4, hz: 3.4, surface: 'concrete' },
  { id: 'battery-home-3', pad: 'strip', x: -560, z: 851, hx: 4, hz: 3.4, surface: 'concrete' },
  { id: 'battery-town', pad: 'town', x: 329, z: 23, hx: 7, hz: 7.6, surface: 'concrete' },
  { id: 'battery-town-2', pad: 'town', x: 309, z: 36, hx: 4, hz: 3.4, surface: 'concrete' },
  { id: 'battery-airport', pad: 'airport', x: 830, z: 1336, hx: 7, hz: 7.6, surface: 'concrete' },
  { id: 'battery-airport-2', pad: 'airport', x: 852, z: 1336, hx: 4, hz: 3.4, surface: 'concrete' },
  { id: 'battery-airport-3', pad: 'airport', x: 212, z: 1420, hx: 4, hz: 3.4, surface: 'concrete' },
  { id: 'battery-capital-2', pad: 'capital', x: -560, z: -1632, hx: 4, hz: 3.4, surface: 'concrete' },
  { id: 'silo-yard', pad: 'silo', x: -748, z: -1722, hx: 30, hz: 26, surface: 'concrete' },
  { id: 'beach-garage', pad: 'amara', x: -1449.4, z: 1392, hx: 24.5, hz: 26, surface: 'concrete' },
  { id: 'marina-yard', pad: 'amara', x: -742, z: 1516, hx: 34, hz: 26, surface: 'paving' },
  { id: 'villa-court', pad: 'villa', x: -1594, z: 1462, hx: 46, hz: 15, surface: 'paving' },
  { id: 'villa-garage', pad: 'villa', x: -1573, z: 1484, hx: 11, hz: 7, surface: 'concrete' },
  { id: 'villa-helipad', pad: 'villa', x: -1660, z: 1444, hx: 11, hz: 11, surface: 'concrete' },
  { id: 'base-runway', pad: 'base', x: -1655, z: 30, hx: 16, hz: 345, surface: 'asphalt' },
  { id: 'base-taxiway', pad: 'base', x: -1608, z: 30, hx: 7, hz: 340, surface: 'asphalt' },
  { id: 'base-taxi-north', pad: 'base', x: -1627, z: -299, hx: 12, hz: 11, surface: 'asphalt' },
  { id: 'base-taxi-state', pad: 'base', x: -1627, z: -90, hx: 12, hz: 14, surface: 'asphalt' },
  { id: 'base-taxi-south', pad: 'base', x: -1627, z: 359, hx: 12, hz: 11, surface: 'asphalt' },
  { id: 'base-apron', pad: 'base', x: -1560.5, z: 24, hx: 40.5, hz: 286, surface: 'concrete' },
  { id: 'base-halls', pad: 'base', x: -1498.6, z: -157, hx: 21.4, hz: 105, surface: 'concrete' },
  { id: 'base-factory', pad: 'base', x: -1496, z: 100, hx: 24, hz: 38, surface: 'concrete' },
  { id: 'base-dock', pad: 'base', x: -1496, z: 152, hx: 24, hz: 14, surface: 'concrete' },
  { id: 'base-walk', pad: 'base', x: -1510.5, z: -40, hx: 9.5, hz: 3, surface: 'paving' },
  { id: 'battery-base', pad: 'base', x: -1482, z: -318, hx: 7, hz: 7.6, surface: 'concrete' },
  { id: 'battery-base-2', pad: 'base', x: -1482, z: -302, hx: 4, hz: 3.4, surface: 'concrete' },
]

// The start of the game. The mansion faces north over the lake; the private airfield is behind it, to the south.
export const HOUSE = {
  name: 'Home',
  spawn: { x: -808, z: 705, heading: Math.PI },
  garage: { x: -808, z: 716, hx: 9.6, hz: 4.4, height: 3.6, opensToward: 0 },
  building: { x: -750, z: 714, hx: 32, hz: 11 },
  pool: { x: -700, z: 712, hx: 13, hz: 18 }, // Terrace with the pool, east of the mansion.
  carSlots: [-815, -810.35, -805.65, -801].map(x => ({ x, z: 715.6, heading: 0 })),
  stateSlot: { x: -776, z: 699.4, heading: Math.PI / 2 }, // The state limousine waits beside the front door.
  helipad: { x: -704, z: 676, r: 9, heading: 0 },
}

export const HOME_AIRFIELD = {
  name: 'Home Airfield',
  runway: { x: -730, z: 872, length: 690, width: 26, heading: Math.PI / 2 },
  hangar: { x: -712, z: 784, hx: 17, hz: 15, opensToward: -Math.PI / 2 },
  hall: { name: 'State Two', x: -890, z: 782, half: 20, deep: 18, high: 12.6, bays: [0] }, // The president's own plane, west of the apron.
  planeSlot: { x: -775, z: 784, heading: Math.PI },
  // The collection on the east apron, facing the runway.
  jetSlots: { turboprop: { x: -664, z: 800, heading: Math.PI }, bizjet: { x: -637, z: 802, heading: Math.PI }, fighter: { x: -608, z: 800, heading: Math.PI }, fighter2: { x: -588, z: 800, heading: Math.PI } },
  // The estate lane (x = -833..-823) leads from the forecourt past the garage to the apron.
}

// The player's garages in the city, just outside the ring street. Each is a building with three bays (hx along the front, hz deep),
// open towards the street, with a helipad beside it. The first two bays hold cars, the third is free.
const garage = (id, name, x, z, opensToward, pad) => {
  const c = Math.cos(opensToward), s = Math.sin(opensToward)
  return { id, name, x, z, hx: 8.4, hz: 4.6, height: 4.2, opensToward, bays: [-5.2, 0, 5.2].map(k => ({ x: x + c * k, z: z + s * k, heading: opensToward })), helipad: { x: pad[0], z: pad[1], r: 8.5, heading: opensToward } }
}
export const CITY_GARAGES = [
  garage('west', 'West Side Garage', 276, 162, Math.PI / 2, [284, 128]),
  garage('east', 'East Side Garage', 724, 338, -Math.PI / 2, [716, 372]),
  garage('south', 'South Side Garage', 600, 474, 0, [634, 466]),
]

/** The state's own garage, on the west side of the square in the capital. No helipad: the city has one. */
export const STATE_GARAGE = { ...garage('state', 'State Garage', -291, -1722, Math.PI / 2, [0, 0]), helipad: null }

/** Port Amara, the city on the beach: its square, the pier and the marina. The garage is on its west side. */
export const AMARA = {
  name: 'Port Amara',
  square: { x: -1120, z: 1486.5, hx: 33, hz: 39 },
  promenade: { x0: -1438, x1: -778, z0: 1534.7, z1: 1551.6 },
  pier: { x: -1120, half: 4.2, z0: 1551, z1: 1712, head: 15 }, // head: radius of the round platform at the end.
  marina: { x0: -782, x1: -652, z0: 1588, z1: 1630 },
}
/** The player's villa on the beach. Its front looks south over the sea. */
export const VILLA = {
  name: 'Beach Villa', x: -1612, z: 1500,
  helipad: { x: -1660, z: 1444, r: 9, heading: Math.PI / 2 },
  door: { x: -1612, z: 1478, heading: Math.PI },
}
/** A wooden jetty in front of the villa, from the sand into the water. */
export const VILLA_JETTY = { x: -1640, z0: 1591, z1: 1652 }
/** The player's speedboats, each beside a jetty with its bow to the open sea. */
export const BOATS = [
  { id: 'boat-marina', name: 'Speedboat', x: -766.9, z: 1671.3, heading: Math.PI },
  { id: 'boat-villa', name: 'Villa speedboat', x: -1636.9, z: 1645.5, heading: Math.PI },
]
export const BEACH_GARAGES = [
  garage('beach', 'Beach Garage', -1462, 1400, Math.PI / 2, [-1452, 1376]),
  { ...garage('villa', 'Villa Garage', -1573, 1484, 0, [-1660, 1444]), helipad: VILLA.helipad },
]

// The commercial airport.
export const AIRPORT = {
  name: 'Valley International',
  runway: { x: 600, z: 1520, length: 1120, width: 44, heading: Math.PI / 2 },
  terminal: { x: 612, z: 1311, hx: 72, hz: 15 },
  tower: { x: 730, z: 1316, r: 7, height: 34 },
  hangars: [{ x: 300, z: 1352, hx: 24, hz: 22, opensToward: Math.PI / 2 }, { x: 300, z: 1404, hx: 24, hz: 22, opensToward: Math.PI / 2 }],
  planeSlot: { x: 440, z: 1376, heading: Math.PI },
  helicopterSlot: { x: 640, z: 1374, heading: Math.PI },
  airlinerSlot: { x: 560, z: 1384, heading: Math.PI }, // In line with the middle taxiway.
  // Leave a clear lane at x = 484..516 from the gate to the apron so cars can drive in.
}

// The capital, up in the snow. The government house faces south over the square; the missiles stand in the yard west of the city.
export const CAPITAL = {
  name: 'Whitecrown',
  runway: { x: -260, z: -1606, length: 690, width: 26, heading: Math.PI / 2 },
  planeSlot: { x: -462, z: -1653, heading: Math.PI },
  helipad: { x: -132, z: -1650, r: 9, heading: 0 },
  // The state's aircraft: three halls that open towards the runway, and two helicopters beside them. bays: metres from the middle.
  halls: [{ name: 'State One', x: -90, z: -1662, half: 20, deep: 18, high: 12.6, bays: [0] }, { name: 'State Flight', x: -41, z: -1662, half: 26, deep: 18, high: 9.4, bays: [14.5, -4, -18] }, { name: 'Air Force', x: 10, z: -1662, half: 22, deep: 18, high: 9.4, bays: [-10, 10] }],
  aircraft: [['airliner', 'State One', -90, -1662], ['bizjet', 'State business jet', -55.5, -1661], ['turboprop', 'State turboprop', -37, -1661], ['plane', 'State light plane', -23, -1660], ['fighter', 'Air force jet', 0, -1661], ['fighter', 'Second air force jet', 20, -1661], ['heli', 'State helicopter', 47, -1640], ['heli', 'Second state helicopter', 69, -1640]]
    .map(([type, name, x, z], i) => ({ id: `state-${type}-${i}`, type, name, x, z, heading: Math.PI })),
  house: { x: -220, z: -1774, hx: 38, hz: 12 }, // Its front wall is at z + hz.
  door: { x: -220, z: -1759.4, heading: Math.PI }, // Where one stands after coming out.
  square: { x: -220, z: -1716 },
  silos: [[-764, -1734], [-740, -1734], [-764, -1712], [-740, -1712]].map(([x, z]) => ({ x, z, r: 3.4 })),
}

/** The air base between the Valley Highway and the western mountains. Its runway lies north-south, unlike all the others, and its
 *  buildings stand in a row on the east side, open towards the apron. half, deep, high, bays: see stateHangar(). */
const BASE_WEST = -Math.PI / 2
export const AIR_BASE = {
  name: 'Iron Ridge Air Base',
  runway: { x: -1655, z: 30, length: 690, width: 32, heading: 0 },
  hangars: [{ name: 'Fighter Wing', x: -1498, z: -132, half: 22, deep: 18, high: 9.4, bays: [-10, 10] }, { name: 'Transport Wing', x: -1498, z: -84, half: 22, deep: 18, high: 12.6, bays: [0] }],
  shelters: [-246, -222, -198, -174].map(z => ({ x: -1504, z, half: 8, deep: 13 })), // Each holds one jet.
  helipad: { x: -1552, z: 262, r: 9, heading: BASE_WEST },
  command: { x: -1509, z: 2, hx: 7, hz: 21 },
  factory: { name: 'Missile Factory', x: -1496, z: 100, hx: 22, hz: 36, high: 11 }, // Long side along the apron.
  barracks: [{ x: -1510, z: 181 }, { x: -1510, z: 208 }],
  dome: { x: -1492, z: 276 },
  gate: { x: -1474, z: 250 }, // Opposite Valley Road, so that the two make one crossing for the traffic.
  // What the player can fly from here, and the jets that only stand there.
  aircraft: [['fighter', 'Air base jet', -1501, -142], ['fighter', 'Second air base jet', -1504, -222], ['heli', 'Air base helicopter', -1552, 262]]
    .map(([type, name, x, z], i) => ({ id: `base-${type}-${i}`, type, name, x, z, heading: BASE_WEST })),
  parked: [{ x: -1501, z: -122 }, { x: -1504, z: -198 }, { x: -1546, z: 180 }, { x: -1546, z: 201 }].map(p => ({ ...p, heading: BASE_WEST })),
}

/** The president's two planes, State One in the capital and State Two in the hall at home, and the stands where the captain takes them.
 *  own: the plane that lives at that airfield, and its hall. */
export const STATE_ONE = {
  ids: ['state-airliner-0', 'home-airliner'],
  stops: [
    { id: 'capital', name: CAPITAL.name, x: -432, z: -1653, runway: CAPITAL.runway, own: { id: 'state-airliner-0', x: -90, z: -1662 } },
    { id: 'home', name: HOME_AIRFIELD.name, x: -822, z: 788, runway: HOME_AIRFIELD.runway, own: { id: 'home-airliner', x: HOME_AIRFIELD.hall.x, z: HOME_AIRFIELD.hall.z } },
    { id: 'airport', name: AIRPORT.name, x: 395, z: 1384, runway: AIRPORT.runway },
    { id: 'base', name: AIR_BASE.name, x: -1560, z: -90, runway: AIR_BASE.runway, heading: BASE_WEST }, // heading: how it stands after a flight, PI when left out.
  ],
}

/** Control towers. The country is defended from the cab when Korvath attacks. door: where one goes in; plane: where the state jet waits. */
export const TOWERS = [
  { id: 'home', name: 'Home Airfield', x: -710, z: 838, drop: 11, door: { x: -718, z: 838 }, plane: { x: -744, z: 846, heading: Math.PI } },
  { id: 'airport', name: 'Valley International', x: AIRPORT.tower.x, z: AIRPORT.tower.z, drop: 0, door: { x: 730, z: 1324.2 }, plane: { x: 738, z: 1396, heading: -Math.PI / 2 } },
  { id: 'capital', name: 'Whitecrown', x: -304, z: -1640, drop: 11, door: { x: -312, z: -1640 }, plane: { x: -338, z: -1632, heading: 0 } },
  { id: 'base', name: AIR_BASE.name, x: -1494, z: -40, drop: 9, door: { x: -1502, z: -40 }, plane: { x: -1546, z: -40, heading: BASE_WEST } },
]

/** Anti-missile batteries and what they guard. The ids of the airfields match TOWERS. */
export const BATTERIES = [
  { id: 'home', name: 'your home', x: -672, z: 702, hx: 7, hz: 7.6, guards: { x: -760, z: 760 }, more: [{ x: -672, z: 684 }, { x: -560, z: 851 }] },
  { id: 'town', name: 'Marlow Town', x: 329, z: 23, hx: 7, hz: 7.6, guards: { x: 500, z: 250 }, more: [{ x: 309, z: 36 }] },
  { id: 'airport', name: 'Valley International', x: 830, z: 1336, hx: 7, hz: 7.6, guards: { x: 600, z: 1400 }, more: [{ x: 852, z: 1336 }, { x: 212, z: 1420 }] },
  { id: 'capital', name: 'Whitecrown', x: -761, z: -1701, hx: 9, hz: 3, guards: { x: -260, z: -1560 }, more: [{ x: -560, z: -1632 }] },
  { id: 'base', name: AIR_BASE.name, x: -1482, z: -318, hx: 7, hz: 7.6, guards: { x: -1520, z: 0 }, more: [{ x: -1482, z: -302 }] },
]

export const PLACES = [
  { id: 'home', name: 'Home', x: -784, z: 690, icon: 'home' },
  { id: 'home-airfield', name: 'Home Airfield', x: -730, z: 850, icon: 'airport' },
  { id: 'range', name: 'Proving Ground', x: -455, z: 794, icon: 'tank' },
  { id: 'town', name: 'Marlow Town', x: 500, z: 250, icon: 'town' },
  { id: 'airport', name: 'Valley International', x: 540, z: 1370, icon: 'airport' },
  { id: 'summit', name: 'Col de la Mort', x: -180, z: -1520, icon: 'summit' },
  { id: 'lake', name: 'Mirror Lake', x: -400, z: 30, icon: 'lake' },
  { id: 'capital', name: 'Whitecrown', x: -220, z: -1712, icon: 'town' },
  { id: 'amara', name: AMARA.name, x: -1120, z: 1470, icon: 'beach' },
  { id: 'villa', name: VILLA.name, x: -1604, z: 1464, icon: 'home' },
  { id: 'base', name: AIR_BASE.name, x: -1535, z: 250, icon: 'airport' },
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
    id: 'airport-road', name: 'Airport Road', type: 'street', lanes: 1, laneWidth: 3.8, median: 0, shoulder: 1, limit: 50, grade: .08, startOn: 'highway', follow: .004,
    points: [[500, 1130], [500, 1200], [500, 1250], [500, 1292]],
  },
  {
    id: 'pass', name: 'Col de la Mort', type: 'pass', lanes: 1, laneWidth: 3.5, median: 0, shoulder: .7, limit: 60, grade: .115, startOn: 'highway', endOn: 'highway', follow: .004,
    points: [[-600, -880], [-640, -960], [-780, -1010], [-900, -1055], [-935, -1115], [-870, -1160], [-650, -1165], [-480, -1185], [-430, -1240], [-495, -1292], [-700, -1295], [-850, -1312], [-892, -1370], [-825, -1422], [-600, -1435], [-380, -1462], [-180, -1520], [60, -1530], [255, -1475], [325, -1395], [250, -1325], [60, -1300], [-55, -1240], [-20, -1172], [160, -1150], [375, -1140], [490, -1065], [470, -960], [380, -880], [355, -768]],
  },
  {
    id: 'capital-road', name: 'Crown Avenue', type: 'road', lanes: 1, laneWidth: 3.6, median: 0, shoulder: 1, limit: 60, grade: .1, startOn: 'pass', endOn: 'pass', follow: .004,
    points: [[-540, -1441], [-544, -1472], [-586, -1496], [-654, -1526], [-676, -1580], [-656, -1642], [-600, -1684], [-520, -1690], [-370, -1690], [-220, -1690], [-60, -1690], [40, -1690], [98, -1682], [140, -1648], [152, -1604], [136, -1566], [98, -1553], [40, -1557], [12, -1552], [4, -1534]],
  },
  {
    id: 'capital-west', name: 'Winter Street', type: 'street', lanes: 1, laneWidth: 3.6, median: 0, shoulder: .8, limit: 40, grade: .08, startOn: 'capital-road', endOn: 'capital-road', follow: .004,
    points: [[-318, -1690], [-318, -1720], [-318, -1766], [-326, -1784], [-344, -1792], [-420, -1792], [-496, -1792], [-514, -1784], [-522, -1766], [-522, -1720], [-522, -1690]],
  },
  {
    id: 'capital-east', name: 'Assembly Street', type: 'street', lanes: 1, laneWidth: 3.6, median: 0, shoulder: .8, limit: 40, grade: .08, startOn: 'capital-road', endOn: 'capital-road', follow: .004,
    points: [[-122, -1690], [-122, -1720], [-122, -1766], [-114, -1784], [-96, -1792], [-36, -1792], [24, -1792], [42, -1784], [50, -1766], [50, -1720], [50, -1690]],
  },
  {
    id: 'silo-road', name: 'Silo Road', type: 'drive', lanes: 1, laneWidth: 3, median: 0, shoulder: .4, limit: 30, grade: .12, startOn: 'capital-road', follow: .004, traffic: false,
    points: [[-640, -1658], [-668, -1680], [-698, -1704], [-722, -1716]],
  },
  {
    id: 'base-road', name: 'Base Road', type: 'drive', lanes: 1, laneWidth: 3.4, median: 0, shoulder: .4, limit: 30, grade: .11, startOn: 'highway', follow: .004, traffic: false,
    points: [[-1448, 250], [-1466, 250], [-1492, 250], [-1521.5, 250]],
  },
  {
    id: 'driveway', name: 'Home Drive', type: 'drive', lanes: 1, laneWidth: 2.8, median: 0, shoulder: .2, limit: 30, grade: .115, startOn: 'valley-road', follow: .004, traffic: false,
    points: [[-560, 428], [-600, 474], [-700, 500], [-840, 512], [-935, 535], [-968, 575], [-930, 612], [-850, 612], [-800, 622], [-784, 660]],
  },
  // Port Amara: a ring with the promenade on its south side, and four streets between.
  {
    id: 'amara-ring', name: 'Beach Drive', type: 'street', lanes: 1, laneWidth: 3.6, median: 0, shoulder: .8, limit: 40, grade: .08, closed: true, follow: .004, fillet: 24,
    points: [[-1420, 1350], [-820, 1350], [-820, 1530], [-1420, 1530]],
  },
  {
    id: 'amara-road', name: 'Coast Road', type: 'street', lanes: 1, laneWidth: 3.6, median: 0, shoulder: .8, limit: 50, grade: .08, startOn: 'highway', endOn: 'amara-ring', follow: .004,
    points: [[-940, 1211], [-951, 1248], [-966, 1286], [-970, 1318], [-970, 1350], [-970, 1440], [-970, 1530]],
  },
  {
    id: 'amara-west', name: 'Palm Street', type: 'street', lanes: 1, laneWidth: 3.6, median: 0, shoulder: .8, limit: 40, grade: .08, startOn: 'amara-ring', endOn: 'amara-ring', follow: .004,
    points: [[-1270, 1350], [-1270, 1400], [-1270, 1440], [-1270, 1530]],
  },
  {
    id: 'amara-mid', name: 'Orange Street', type: 'street', lanes: 1, laneWidth: 3.6, median: 0, shoulder: .8, limit: 40, grade: .08, startOn: 'amara-ring', endOn: 'amara-ring', follow: .004,
    points: [[-1420, 1440], [-1345, 1440], [-1270, 1440], [-1120, 1440], [-970, 1440], [-895, 1440], [-820, 1440]],
  },
  {
    id: 'amara-centre', name: 'Market Street', type: 'street', lanes: 1, laneWidth: 3.6, median: 0, shoulder: .8, limit: 40, grade: .08, startOn: 'amara-ring', endOn: 'amara-mid', follow: .004,
    points: [[-1120, 1350], [-1120, 1395], [-1120, 1440]],
  },
  {
    id: 'villa-drive', name: 'Villa Drive', type: 'drive', lanes: 1, laneWidth: 2.8, median: 0, shoulder: .2, limit: 30, grade: .1, startOn: 'amara-ring', follow: .004, traffic: false,
    points: [[-1420, 1476], [-1450, 1476], [-1490, 1470], [-1530, 1464], [-1556, 1462]],
  },
  {
    id: 'marina-drive', name: 'Marina Drive', type: 'drive', lanes: 1, laneWidth: 2.8, median: 0, shoulder: .2, limit: 30, grade: .1, startOn: 'amara-ring', follow: .004, traffic: false,
    points: [[-820, 1500], [-800, 1503], [-784, 1508], [-768, 1511]],
  },
]
