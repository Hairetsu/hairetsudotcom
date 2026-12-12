// SI except where indicated. Axles are 1.25 m ahead and 1.48 m behind the CG.
export const car = {
  mass: 1360,
  yawInertia: 2210,
  front: 1.25,
  rear: 1.48,
  track: 1.72,
  cgHeight: 0.5,
  radius: 0.337,
  wheelInertia: 1.56,
  tireGrip: 1.24,
  lateralStiffness: 10.4,
  longitudinalStiffness: 12,
  brakeTorque: 5700,
  frontBias: 0.67,
  handbrakeTorque: 3050,
  differential: 95,
  aero: 0.43,
  rolling: 0.014,
  steerLock: 1.01,
  steeringRate: 4.9,
  finalDrive: 4.08,
  ratios: [-3.18, 0, 3.21, 2.11, 1.57, 1.23, 0.99, 0.82],
  torque: [
    [0, 204],
    [1200, 246],
    [2800, 348],
    [3900, 432],
    [5100, 454],
    [6200, 433],
    [7200, 385],
    [7900, 324],
    [8300, 206],
  ],
  redline: 8150,
  clutchRpm: 2950,
  efficiency: 0.92,
  substeps: 6,
}
// Tuning for Unassisted mode (digital keyboard shaping + mechanical front caster).
// Rates are per second, axle torque in Nm.
export const keyboard = {
  steerIn: 5,
  steerReturn: 12,
  counterRate: 16,
  counterThreshold: 0.04,
  centerGain: 0.68,
  lockSpeed: 4.6,
  highSpeed: 28,
  minLock: 0.1,
  throttleIn: 7.4,
  throttleOut: 11,
  handbrakeIn: 14,
  unwind: 2.5,
  launchTorque: 2650,
  straightTorque: 3250,
  cornerTorque: 2500,
  caster: 0.65,
  frontYawWeight: 0.75,
  extraGain: 0.78,
  steeringRate: 6.2,
  counterRackRate: 9,
}
export const [peakTorqueRpm] = car.torque.reduce((a, b) => (a[1] > b[1] ? a : b))

export function torqueAt(rpm) {
  for (let i = 1; i < car.torque.length; i++) {
    const a = car.torque[i - 1],
      b = car.torque[i]
    if (rpm <= b[0]) return a[1] + ((b[1] - a[1]) * (rpm - a[0])) / (b[0] - a[0])
  }
  return 0
}
