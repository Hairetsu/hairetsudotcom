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
  return {
    points,
    stage: valid(data.stage, Math.min(stages.length - 1, unlocked)),
    car: valid(data.car, unlocked),
    unlocked,
  }
}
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
