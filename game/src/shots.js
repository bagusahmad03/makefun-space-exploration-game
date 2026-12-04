// The screenshot scenes behind ?shot=start|play|discovery|end. Each one plays
// the real rules forward from a fresh world under a simple survey autopilot
// (fly to the nearest unscanned world, brake into scan range, scan, refuel
// when the tanks run low), so every frame is a moment a short game really
// reaches and the same seed always gives the same frame.
import { GOAL, SCAN, STEP } from './config.js';
import { EVENT_SCAN, nearestUnscanned, planetInScanRange } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const IDLE = { turn: 0, thrust: false, brake: false, scan: false };
const MAX_STEPS = 60 * 1500;

function angleDifference(target, current) {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/** Steering toward a point: match a desired velocity, thrust when aligned. */
function flyToward(state, targetX, targetY, cruiseSpeed) {
  const ship = state.ship;
  const dx = targetX - ship.x;
  const dy = targetY - ship.y;
  const dist = Math.hypot(dx, dy) || 1;
  const desiredSpeed = Math.min(cruiseSpeed, Math.max(30, dist * 0.85));
  let desiredVx = (dx / dist) * desiredSpeed;
  let desiredVy = (dy / dist) * desiredSpeed;

  // Give asteroid fields a wide berth on the way through.
  for (const rock of state.asteroids) {
    const rx = ship.x - rock.x;
    const ry = ship.y - rock.y;
    const rd = Math.hypot(rx, ry);
    if (rd > 0.01 && rd < rock.r + 130) {
      desiredVx += (rx / rd) * 190;
      desiredVy += (ry / rd) * 190;
    }
  }

  const needX = desiredVx - ship.vx;
  const needY = desiredVy - ship.vy;
  const need = Math.hypot(needX, needY);
  const heading = Math.atan2(needY, needX);
  const diff = angleDifference(heading, ship.angle);
  const speed = Math.hypot(ship.vx, ship.vy);
  return {
    turn: Math.max(-1, Math.min(1, diff / 0.28)),
    thrust: need > 28 && Math.abs(diff) < 0.55,
    brake: speed > desiredSpeed + 55 && dist < 420,
    scan: false,
  };
}

function nearestStation(state) {
  let best = null;
  let bestDistance = Infinity;
  for (const station of state.stations) {
    const d = Math.hypot(state.ship.x - station.x, state.ship.y - station.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = station;
    }
  }
  return best;
}

/** The planet to survey next: nearest unscanned, signals first when due. */
function surveyTarget(state) {
  const signalsLeft = state.planets.filter((planet) => planet.signal && !planet.scanned);
  const chartedLeft = GOAL.charted - state.charted;
  if (signalsLeft.length > 0 && chartedLeft <= signalsLeft.length) {
    return signalsLeft.sort((a, b) =>
      Math.hypot(state.ship.x - a.x, state.ship.y - a.y) -
      Math.hypot(state.ship.x - b.x, state.ship.y - b.y))[0];
  }
  return nearestUnscanned(state);
}

/** One autopilot decision: refuel when low, scan in range, else fly on. */
function autopilotControl(state) {
  const ship = state.ship;
  const speed = Math.hypot(ship.vx, ship.vy);

  if (state.fuel < 30 || state.hull < 38) {
    const station = nearestStation(state);
    if (station) {
      if (state.docked === station) {
        return { turn: 0, thrust: false, brake: speed > 15, scan: false };
      }
      return flyToward(state, station.x, station.y, 330);
    }
  }

  const inRange = planetInScanRange(state);
  if (inRange && speed < 90) {
    return { turn: 0, thrust: false, brake: speed > 18, scan: true };
  }

  if (state.charted >= GOAL.charted && state.signals >= GOAL.signals) {
    return flyToward(state, state.beacon.x, state.beacon.y, 380);
  }

  const target = surveyTarget(state);
  if (target) {
    // Hold station beside the world, not on top of it, while scanning.
    const dx = ship.x - target.x;
    const dy = ship.y - target.y;
    const dist = Math.hypot(dx, dy) || 1;
    const holdDistance = target.r + 110;
    return flyToward(state, target.x + (dx / dist) * holdDistance, target.y + (dy / dist) * holdDistance, 360);
  }
  return flyToward(state, state.beacon.x, state.beacon.y, 380);
}

function runAutopilot(world, stopWhen) {
  for (let index = 0; index < MAX_STEPS; index += 1) {
    const state = world.state;
    if (state.over) break;
    if (stopWhen(state)) break;
    world.step(STEP, autopilotControl(state));
  }
}

/**
 * Set `world` to the named scene (start, play, discovery or end; any other
 * name is start) and return the screen to draw over it and the best score.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;

  if (name === 'play') {
    runAutopilot(world, (s) => s.charted >= 1 && s.ship.thrusting && Math.hypot(s.ship.vx, s.ship.vy) > 140);
    return { screen: SCREEN_PLAY, best: 0 };
  }

  if (name === 'discovery') {
    let scans = 0;
    for (let index = 0; index < MAX_STEPS && scans < 2; index += 1) {
      if (state.over) break;
      if (world.step(STEP, autopilotControl(state)) & EVENT_SCAN) scans += 1;
    }
    // Hold position for a beat so the discovery banner is still on screen.
    for (let index = 0; index < 18; index += 1) {
      world.step(STEP, { turn: 0, thrust: false, brake: true, scan: false });
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }

  if (name === 'end') {
    runAutopilot(world, () => false);
    return { screen: state.over ? SCREEN_OVER : SCREEN_PLAY, best: 0 };
  }

  // start: a quiet drift on the title screen, first world in view.
  for (let index = 0; index < 90; index += 1) world.step(STEP, IDLE);
  return { screen: SCREEN_TITLE, best: 0 };
}
