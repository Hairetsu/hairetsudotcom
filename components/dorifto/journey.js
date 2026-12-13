export const stages = [
  { name: 'Fuji Pass', goal: 200, theme: 'fuji', subtitle: 'Sunset bends' },
  { name: 'Izu Coast', goal: 500, theme: 'coast', subtitle: 'Ocean sweepers' },
  { name: 'Cedar Ridge', goal: 950, theme: 'fuji', subtitle: 'Forest hairpins' },
  { name: 'Tokyo Heights', goal: 1600, theme: 'night', subtitle: 'Midnight finale' },
]
export const cars = [
  { name: 'Shiro RS', color: 0xe8ecfc, power: 1, grip: 1, inertia: 1, spokes: 6, style: 'Balanced' },
  { name: 'Kaze S', color: 0xe32123, power: 0.94, grip: 1.07, inertia: 0.85, spokes: 5, style: 'Agile' },
  {
    name: 'Hibiki GT',
    color: 0x136aff,
    power: 1.14,
    grip: 1.02,
    inertia: 1.08,
    spokes: 10,
    style: 'High torque',
  },
  {
    name: 'Raijin R',
    color: 0xffac09,
    power: 1.23,
    grip: 1.1,
    inertia: 0.95,
    spokes: 7,
    style: 'Track tuned',
  },
  { name: 'Hana X', color: 0xeb519f, power: 1.32, grip: 1.08, inertia: 0.9, spokes: 12, style: 'Champion' },
]
export function journey(data = {}) {
  const points = stages.map((level, i) => Math.min(level.goal, Math.max(0, Number(data.points?.[i]) || 0)))
  const current = points.findIndex((p, i) => p < stages[i].goal)
  const unlocked = current < 0 ? stages.length : current
  const valid = (n, cap) => (Number.isInteger(n) && n >= 0 && n <= cap ? n : 0)
  // Easy courses are free practice: always open, outside the unlock chain.
  const practice = Number.isInteger(data.practice) && maps[data.practice]?.easy ? data.practice : null
  return {
    points,
    stage: valid(data.stage, Math.min(stages.length - 1, unlocked)),
    car: valid(data.car, unlocked),
    unlocked,
    practice,
  }
}
// Index into `maps` for the course this trip drives.
export const tripMap = (j) => j.practice ?? j.stage
export function award(j, points) {
  const i = j.stage
  j.points[i] = Math.min(stages[i].goal, j.points[i] + points)
  if (i === j.unlocked && j.points[i] >= stages[i].goal) {
    j.unlocked++
    return cars[j.unlocked].name
  }
  return ''
}
export const routes = [
  null,
  [
    [0, 0, 0],
    [-7, -1, -42],
    [-53, -3, -102],
    [-139, -2, -121],
    [-179, -3, -169],
    [-265, -7, -218],
    [-342, -8, -197],
    [-391, -7, -130],
    [-395, -4, -38],
    [-360, -2, 29],
    [-279, 2, 57],
    [-254, 5, 116],
    [-212, 7, 159],
    [-113, 5, 178],
    [-41, 2, 144],
    [-26, 1, 93],
    [1, 1, 49],
  ],
  [
    [0, 0, 0],
    [-6, 1, -32],
    [-32, 4, -55],
    [-61, 6, -52],
    [-100, 9, -10],
    [-133, 11, -21],
    [-145, 10, -65],
    [-124, 8, -111],
    [-147, 7, -146],
    [-194, 5, -135],
    [-232, 4, -81],
    [-290, 1, -59],
    [-312, -2, -21],
    [-287, -4, 17],
    [-237, -6, 33],
    [-221, -5, 65],
    [-241, -4, 117],
    [-222, -2, 153],
    [-180, 0, 151],
    [-141, 2, 87],
    [-103, 3, 90],
    [-51, 2, 135],
    [-10, 0, 121],
    [5, -1, 76],
    [0, -1, 42],
  ],
  [
    [0, 0, 0],
    [-1, 0, -35],
    [-28, 0, -78],
    [-12, 1, -147],
    [-59, 2, -193],
    [-127, 2, -185],
    [-171, 0, -125],
    [-232, -2, -111],
    [-298, -5, -144],
    [-329, -5, -120],
    [-325, -4, -56],
    [-378, -2, 11],
    [-363, 1, 56],
    [-308, 2, 72],
    [-248, 4, 33],
    [-195, 5, 42],
    [-171, 3, 85],
    [-192, 2, 150],
    [-155, 0, 187],
    [-103, -1, 177],
    [-54, 0, 123],
    [16, 1, 96],
    [10, 0, 46],
  ],
]

// Online battle maps. Indexes are stored on rooms, so only append.
// The first four are the journey stages; `look` picks the scenery set in road.js.
export const maps = [
  ...stages.map((st, i) => ({ name: st.name, subtitle: st.subtitle, theme: st.theme, look: i, easy: false, route: routes[i] })),
  {
    name: 'Lakeside Loop',
    subtitle: 'Easy · Lakeside sweepers',
    theme: 'fuji',
    look: 0,
    easy: true,
    route: [
      [0, 0, 0], [0, 1, -69], [-19, 2, -150], [-72, 4, -210], [-143, 5, -211], [-199, 6, -162],
      [-232, 7, -99], [-252, 6, -43], [-269, 6, 14], [-278, 6, 78], [-268, 6, 148], [-232, 6, 209],
      [-179, 6, 251], [-116, 5, 269], [-54, 4, 250], [-12, 3, 192], [2, 1, 120], [0, 0, 57],
    ],
  },
  {
    name: 'Shonan Sweep',
    subtitle: 'Easy · Ocean cruise',
    theme: 'coast',
    look: 1,
    easy: true,
    route: [
      [0, 0, 0], [1, 1, -66], [-29, 3, -123], [-91, 4, -138], [-150, 5, -125], [-199, 6, -108],
      [-242, 5, -86], [-284, 5, -58], [-335, 5, -23], [-387, 5, 34], [-393, 5, 108], [-341, 5, 159],
      [-282, 5, 182], [-237, 4, 201], [-190, 3, 216], [-140, 2, 215], [-88, 1, 201], [-34, -1, 174],
      [-1, -1, 120], [1, -1, 58],
    ],
  },
  {
    name: 'Cedar Meadow',
    subtitle: 'Easy · Forest flow',
    theme: 'fuji',
    look: 2,
    easy: true,
    route: [
      [0, 0, 0], [-1, 0, -52], [-18, 0, -97], [-59, -1, -121], [-104, -1, -125], [-141, -2, -132],
      [-182, -4, -155], [-244, -4, -167], [-302, -5, -137], [-326, -5, -75], [-327, -4, -17], [-326, -3, 35],
      [-309, -2, 81], [-268, -1, 105], [-223, 0, 109], [-187, 1, 116], [-145, 1, 138], [-84, 0, 151],
      [-25, 0, 120], [-1, 0, 58],
    ],
  },
  {
    name: 'Bayshore Loop',
    subtitle: 'Easy · Night highway',
    theme: 'night',
    look: 3,
    easy: true,
    route: [
      [0, 0, 0], [-1, 0, -63], [5, 0, -137], [-4, 0, -225], [-54, 0, -284], [-130, -1, -277],
      [-198, -2, -227], [-248, -3, -169], [-285, -4, -111], [-315, -4, -55], [-342, -4, 8], [-364, -3, 82],
      [-369, -2, 168], [-335, -1, 237], [-267, 0, 256], [-199, 0, 239], [-139, 0, 218], [-80, 0, 192],
      [-27, 0, 142], [-1, 0, 70],
    ],
  },
]
