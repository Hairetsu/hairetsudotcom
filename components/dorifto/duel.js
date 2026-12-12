import { fresh, recover, update } from './physics.js'
import { offset } from './course.js'

// Version 1. The server only accepts controls. Both peers replay the same
// fixed ticks, with identical cars, steering assist and automatic gears.
export const stakes = [0, 25, 50, 100, 250]
export const duration = 45
export const batchSize = 6
export const hz = 120
export function startGrid(seat) {
  const s = fresh('duel')
  recover(s)
  const lane = seat === 0 ? -1.58 : 1.58
  Object.assign(s, offset(0, lane), { offset: lane, opening: 0 })
  return s
}
export function driveTick(s, input) {
  if (input.reset) recover(s)
  update(s, input)
}
export function pose(s) {
  const { x, y, z, slope, yaw, turn, spin, rearSpin, steering, load, slip, brake } = s
  return { x, y, z, slope, yaw, turn, spin, rearSpin, steering, load, slip, brake }
}
export const total = (s) => s.score + Math.round(s.combo)
