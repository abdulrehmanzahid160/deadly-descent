// What is guarded, and what stands and walks there. Pure data: buildings/security.js builds the fixed things, security.js puts the people in.
// To guard another place, add an entry. Metres, headings as everywhere (0 north, PI/2 east).
//   posts: soldiers who stand, the most important first. patrols: ways that two soldiers walk up and down. towers: each has a soldier on top.
//   checkpoints: heading is the way in, width the free road; kind 'bar' or 'bollards' (posts that sink into the ground); side: 1 puts the booth on
//   the right, -1 on the left, 0 leaves it out; gap moves it further out, slim keeps everything in one line. walls: concrete blocks left and right of it. vehicles: 'carrier' (8 wheels) or 'scout'.
//   battery: the id in BATTERIES whose fights the guns here join in.
const N = 0, E = Math.PI / 2, S = Math.PI, W = -Math.PI / 2
const post = (x, z, heading, kind = 'guard') => ({ x, z, heading, kind }), at = (x, z, heading = 0, kind) => kind ? { x, z, heading, kind } : { x, z, heading }

export const SITES = [
  {
    id: 'mansion', name: 'Your home', x: -760, z: 700, r: 130, battery: 'home',
    posts: [post(-792.2, 654.8, N, 'gate'), post(-777.4, 654.8, N, 'gate'), post(-766.9, 699.4, N, 'door'), post(-761.1, 699.4, N, 'door'), post(-780.6, 648.4, N, 'gate'), post(-770.2, 743.6, S), post(-758.3, 743.6, S), post(-716.4, 690.4, .8), post(-820.6, 698, E), post(-747, 662.4, -2.4)],
    patrols: [[[-691.5, 663.5], [-691.5, 689], [-715.4, 689], [-715.4, 663.5]], [[-774, 654.6], [-692, 654.6]], [[-837.4, 690], [-837.4, 736]]],
    towers: [at(-830.5, 660.5), at(-678.5, 664), at(-678, 738, E), at(-842, 754, W)],
    checkpoints: [{ x: -787.7, z: 648.6, heading: 2.868, width: 7, kind: 'bar', side: 1, walls: [1, 0] }, { x: -784.9, z: 656.1, heading: S, width: 8.6, kind: 'bollards' }],
    vehicles: [at(-767, 650.5, W, 'carrier'), at(-722, 650.8, W, 'scout')], guns: [{ x: -665, z: 726 }, { x: -846, z: 700 }],
    cameras: [at(-742.4, 652.6, W), at(-836.2, 684, E)], bags: [at(-778.4, 649.4, N)], fences: [],
  },
  {
    id: 'home-airfield', name: 'Home Airfield', x: -745, z: 825, r: 200, battery: 'home',
    posts: [post(-834.6, 760.4, N, 'gate'), post(-908.4, 803, S, 'door'), post(-871.6, 803, S, 'door'), post(-731.2, 768.4, W), post(-719.6, 834.6, W, 'door'), post(-690, 806.4, S), post(-558.4, 790, W), post(-841.4, 838, S)],
    patrols: [[[-900, 892], [-560, 892]], [[-868, 838], [-846, 838], [-846, 854], [-868, 854], [-868, 838]], [[-556, 776], [-556, 836]]],
    towers: [at(-922, 792, W), at(-551, 806, E), at(-690, 900, S), at(-830, 900, S)],
    checkpoints: [{ x: -828, z: 757.25, heading: S, width: 10.8, kind: 'bar', side: 1, gap: 1.1, walls: [0, 0] }],
    vehicles: [at(-857, 846, S, 'carrier'), at(-668, 850, S, 'carrier'), at(-690, 778, S, 'scout')], guns: [{ x: -928, z: 836 }, { x: -545, z: 836 }],
    cameras: [at(-846, 816, S), at(-692, 816, S)], bags: [at(-690, 806.4, S)], fences: [],
  },
  {
    id: 'government', name: 'Government House', x: -220, z: -1730, r: 120, battery: 'capital',
    posts: [post(-225.2, -1752.2, S, 'door'), post(-214.8, -1752.2, S, 'door'), post(-256.2, -1700.6, S, 'gate'), post(-183.8, -1700.6, S, 'gate'), post(-262, -1757.4, S), post(-178, -1757.4, S), post(-268.4, -1700.6, S, 'gate'), post(-171.6, -1700.6, S, 'gate'), post(-280.6, -1709.4, E), post(-159.6, -1712, W)],
    patrols: [[[-252, -1752.6], [-238, -1752.6]], [[-202, -1752.6], [-188, -1752.6]], [[-289, -1779], [-289, -1769], [-264, -1769], [-264, -1779]]],
    towers: [at(-292.6, -1759.6, S), at(-147.6, -1759.6, S)],
    checkpoints: [{ x: -263, z: -1696, heading: N, width: 7, kind: 'bar', side: -1, slim: true, walls: [3, 0] }, { x: -177, z: -1696, heading: N, width: 7, kind: 'bar', side: 1, slim: true, walls: [0, 3] }, { x: -220, z: -1695.8, heading: N, width: 74, kind: 'bollards' }],
    vehicles: [at(-272, -1756.4, S, 'carrier'), at(-168, -1756.4, S, 'carrier'), at(-281.4, -1757, S, 'scout'), at(-158.6, -1757, S, 'scout')], guns: [{ x: -276, z: -1775 }, { x: -164, z: -1775 }],
    cameras: [at(-259, -1752, S), at(-181, -1752, S)], bags: [], fences: [[-296.4, -1764, -258.4, -1764], [-181.6, -1764, -143.8, -1764]],
  },
  {
    id: 'silo', name: 'Silo yard', x: -742, z: -1722, r: 60, battery: 'capital',
    posts: [post(-709.4, -1714.6, 2, 'gate'), post(-714.6, -1705.6, 2, 'gate'), post(-721.4, -1728, E), post(-775, -1728, W)],
    patrols: [[[-782, -1690], [-782, -1746]], [[-746, -1692.4], [-722, -1692.4]]],
    towers: [at(-783.4, -1753.4, W), at(-712.6, -1753.4, E), at(-712.6, -1691.2, E)],
    checkpoints: [{ x: -707.5, z: -1709.2, heading: -1.117, width: 7.4, kind: 'bar', side: 1, walls: [1, 0] }],
    vehicles: [at(-712.6, -1732, E, 'carrier'), at(-712.4, -1740, E, 'scout')], guns: [{ x: -783.6, z: -1684.6 }], cameras: [at(-716, -1696.6, E)], bags: [], fences: [],
  },
  {
    id: 'capital-airfield', name: 'Whitecrown airfield', x: -230, z: -1640, r: 200, battery: 'capital',
    posts: [post(-107.6, -1641, S, 'door'), post(-72.4, -1641, S, 'door'), post(-313.6, -1637, W, 'door'), post(-401.8, -1672, N, 'gate'), post(-136.8, -1664, N, 'gate'), post(-42, -1640.6, S), post(9, -1640.6, S), post(-492, -1646, S)],
    patrols: [[[-290, -1622.4], [-150, -1622.4]], [[-366, -1622], [-366, -1664]], [[-148, -1664], [-148, -1630]]],
    towers: [at(-500, -1630, S), at(-262, -1634, S), at(92, -1632, E)],
    checkpoints: [], vehicles: [at(-160, -1638, S, 'carrier'), at(-282, -1652, S, 'scout'), at(-508, -1652, S, 'carrier')], guns: [{ x: -230, z: -1634 }, { x: 92, z: -1650 }],
    cameras: [at(-290, -1626, S)], bags: [at(-250, -1626, S)], fences: [],
  },
  {
    id: 'airport', name: 'Valley International', x: 580, z: 1350, r: 260, battery: 'airport',
    posts: [post(493, 1279.6, N, 'gate'), post(507.4, 1279.6, N, 'gate'), post(530.6, 1300, W, 'gate'), post(469, 1330.8, E), post(531, 1331.6, W), post(738.6, 1325.6, S, 'door'), post(752, 1396, W), post(330.6, 1331.4, E), post(545, 1415.4, N), post(694, 1415.4, N)],
    patrols: [[[414, 1418], [542, 1418]], [[580, 1418], [738, 1418]], [[756, 1334], [756, 1402]]],
    towers: [at(538, 1318), at(757, 1412, S), at(424, 1426, S), at(541, 1282.4)],
    checkpoints: [{ x: 500, z: 1273, heading: S, width: 11.4, kind: 'bar', side: 1, walls: [2, 0] }],
    vehicles: [at(521, 1281, N, 'carrier'), at(479, 1281.4, N, 'scout'), at(516, 1426, E, 'carrier'), at(690, 1426, E, 'scout'), at(764, 1370, W, 'carrier')], guns: [{ x: 768, z: 1346 }, { x: 600, z: 1426 }],
    cameras: [at(534, 1326, S), at(754, 1330, W)], bags: [at(488.6, 1278, N)], fences: [],
  },
  {
    id: 'town', name: 'Marlow Town', x: 500, z: 250, r: 330, battery: 'town',
    posts: [post(456.6, 259.4, N, 'door'), post(463.4, 259.4, N, 'door'), post(281.6, 151.2, E, 'door'), post(281.6, 172.8, E, 'door'), post(718.4, 327.2, W, 'door'), post(718.4, 348.8, W, 'door'), post(589.2, 468.4, N, 'door'), post(610.8, 468.4, N, 'door'), post(700, 66, 2.4), post(698, 440, 2.4), post(306, 68, -.8), post(340, 28, E)],
    patrols: [[[316, 32], [342, 32]]],
    towers: [], checkpoints: [], vehicles: [at(436, 270, N, 'scout'), at(706, 60, .8, 'carrier'), at(704, 446, 2.4, 'scout'), at(300, 60, -.8, 'scout')], guns: [{ x: 309, z: 22 }, { x: 716, z: 452 }],
    cameras: [], bags: [at(701, 65, .8), at(699.4, 441.4, 2.4)], fences: [],
  },
  {
    id: 'base', name: 'Iron Ridge Air Base', x: -1530, z: 60, r: 320, battery: 'base',
    posts: [post(-1477, 243.6, E, 'gate'), post(-1477, 256.4, E, 'gate'), post(-1518.6, 78, W, 'door'), post(-1518.6, 122, W, 'door'), post(-1522, -142, W), post(-1522, -84, W), post(-1518, -210, W), post(-1564, 252, E), post(-1530, 30, W), post(-1530, 160, W)],
    patrols: [[[-1597, -230], [-1597, 40]], [[-1597, 60], [-1597, 290]], [[-1524, 216], [-1524, 290]]],
    towers: [at(-1474, 300, E), at(-1474, -290, E), at(-1530, 330, S)], checkpoints: [],
    vehicles: [at(-1508, 238, E, 'carrier'), at(-1508, 262, E, 'scout'), at(-1580, -278, S, 'carrier')], guns: [{ x: -1482, z: -340 }, { x: -1530, z: 316 }],
    cameras: [], bags: [], fences: [],
  },
  {
    id: 'villa', name: 'Beach Villa', x: -1612, z: 1486, r: 90, battery: 'airport',
    posts: [post(-1553, 1456, E, 'gate'), post(-1553, 1468, E, 'gate'), post(-1615, 1476, N, 'door'), post(-1609, 1476, N, 'door'), post(-1640, 1476, N), post(-1648, 1454, E), post(-1636, 1540, S), post(-1588, 1540, S)],
    patrols: [[[-1660, 1532], [-1660, 1470]], [[-1556, 1500], [-1556, 1536]]],
    towers: [], checkpoints: [], vehicles: [at(-1562, 1443.4, E, 'carrier'), at(-1630, 1443.4, E, 'scout')], guns: [],
    cameras: [], bags: [], fences: [],
  },
]

/** Where the interceptors of a battery start: its own launchers, and the ones beside it (more). */
export const launchPoints = ({ id, x, z, more = [] }) => [...(id === 'capital' ? [-8, 0, 8].map(k => ({ x: x + k, z })) : [-1, 1].map(s => ({ x: x + 1.6, z: z + s * 4.3 }))), ...more]
/** The close-range guns that help a battery. */
export const gunsOf = battery => SITES.filter(site => site.battery === battery.id).flatMap(site => site.guns)
