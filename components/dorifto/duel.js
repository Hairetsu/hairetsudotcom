import { fresh, recover, update } from './physics.js'
import { offset } from './course.js'

// Version 1. Both peers run identical cars, handling level, and automatic gears.
export const stakes = [0, 25, 50, 100, 250]
export const handlings = [
  { id: 'relaxed', label: 'Relaxed (Assisted)', short: 'Relaxed', easy: true, assist: true },
  { id: 'sport', label: 'Sport (Countersteer)', short: 'Sport', easy: false, assist: true },
  { id: 'unassisted', label: 'Unassisted (Raw)', short: 'Unassisted', easy: false, assist: false },
]
export function handlingMeta(id) {
  return handlings.find((h) => h.id === id) || handlings[0]
}
export const duration = 45
// Keep in sync with DURATIONS in convex/dorifto.ts.
export const durations = [30, 45, 60, 90, 120, 180]
export function clock(seconds) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}
export const batchSize = 6
export const hz = 120
export function startGrid(seat, handling = 'relaxed') {
  const mode = handlingMeta(handling)
  const s = fresh('duel')
  s.easy = mode.easy
  s.assist = mode.assist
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
