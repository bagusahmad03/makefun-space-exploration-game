// Deepfield Surveyor tuning: every number the world, renderer and screenshot
// staging share, in one place so a balance change never hides in a draw call.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 6400, height: 6400 };
export const STEP = 1 / 60;

export const SHIP = {
  radius: 14,
  turnRate: 2.7, // radians per second
  thrustAccel: 270, // pixels per second squared
  brakeAccel: 330,
  maxSpeed: 430,
};

export const FUEL = {
  max: 100,
  thrustDrain: 6.5, // per second of thrust
  brakeDrain: 2.5,
  scanDrain: 1.2,
  stationRate: 30, // per second while docked near a station
};

export const HULL = {
  max: 100,
  asteroidDamage: 8,
  hitCooldown: 0.9, // seconds of grace after a rock strike
  stationRepair: 4, // per second while docked near a station
};

export const SCAN = { range: 330, seconds: 1.4 };
export const GOAL = { charted: 6, signals: 3 };
export const COUNTS = { planets: 14, stations: 3, asteroidClusters: 11 };
export const BEST_KEY = 'deepfield-surveyor-best';
