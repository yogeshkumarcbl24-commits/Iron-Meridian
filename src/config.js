// Tuning constants. SI units. World axes: +X east, +Y up, +Z south. Aircraft: +Z nose, +X left wing.
export const WORLD = { size: 24000, cells: 1024, limit: 13500, hardLimit: 16500 };
export const HOME = { x: -4500, z: 6800, h: 52 }, ENEMY = { x: 6200, z: -5200, h: 170 };
export const CITY = { x: 900, z: 2300, r: 1150, h: 38 };
export const RUNWAY = { half: 23, len: 1400 };
export const JET = {
  mass: 14000, wing: 38, dry: 92e3, burner: 152e3, gearH: 1.95,
  clSlope: 4.3, clMax: 1.55, stall: 0.40, cd0: 0.021, k: 0.105, wave: 0.045, cdGear: 0.03, cdBrake: 0.075,
  gMax: 8.5, gMin: -3, rollRate: 3.9, pitchRate: 0.85, yawRate: 0.28, fuel: 3600, burn: [0.35, 1.5, 6.5]
};
export const WEAPON = {
  gun: { speed: 1050, rpm: 1500, dmg: 9, life: 1.6, rounds: 720, spread: 0.0022 },
  aam: { name: 'AAM Lance', n: 6, range: 7000, cone: 0.42, lock: 1.1, accel: 230, burn: 4, max: 960, g: 34, dmg: 110, fuse: 13, life: 13 },
  agm: { name: 'AGM Hammer', n: 6, range: 6500, cone: 0.36, lock: 0.8, accel: 170, burn: 5, max: 620, g: 22, dmg: 160, fuse: 9, life: 16 },
  flares: 24
};
export const DIFF = { Recruit: { dmg: .32, react: 1.6, skill: .7 }, Pilot: { dmg: .58, react: 1, skill: .9 }, Ace: { dmg: 1, react: .65, skill: 1.05 } };
export const QUALITY = { Low: { pr: .7, shadow: 1024, trees: .3, clouds: .5, msaa: 0 }, Medium: { pr: 1, shadow: 1024, trees: .6, clouds: .8, msaa: 2 }, High: { pr: 1.25, shadow: 2048, trees: 1, clouds: 1, msaa: 4 }, Epic: { pr: 2, shadow: 4096, trees: 1, clouds: 1.2, msaa: 4 } };
