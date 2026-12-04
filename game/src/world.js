// The Deepfield Surveyor world: a seeded star map (planets, refuel stations,
// asteroid fields and one far Beacon) plus the survey ship that flies it with
// thrust and drift. Pure simulation, no DOM: the same step() drives the live
// game, the screenshot staging and headless play-tests.
import { COUNTS, FUEL, GOAL, HULL, SCAN, SHIP, WORLD } from './config.js';
import { createRandom, intRange, pick, range } from './random.js';
import { makePlanetName, makeStationName } from './names.js';

export const EVENT_SCAN = 1;
export const EVENT_HIT = 2;
export const EVENT_WIN = 4;
export const EVENT_LOSE = 8;
export const EVENT_SIGNAL = 16;

const PLANET_TYPES = [
  { kind: 'Ocean', light: '#57b8e6', dark: '#1b4f72', data: [90, 170], credits: [10, 45], note: 'deep seas under thin ice' },
  { kind: 'Jungle', light: '#6fce7e', dark: '#1e5631', data: [80, 150], credits: [15, 50], note: 'a canopy that never sleeps' },
  { kind: 'Desert', light: '#eec27f', dark: '#8a5a2b', data: [70, 140], credits: [20, 60], note: 'glass dunes and old riverbeds' },
  { kind: 'Ice', light: '#e8f4fb', dark: '#5b84a6', data: [60, 120], credits: [5, 30], fuelCache: [25, 45], note: 'frozen fuel lakes near the pole' },
  { kind: 'Crystal', light: '#cfa8f5', dark: '#5b3a8e', data: [100, 190], credits: [45, 110], note: 'singing crystal fields' },
  { kind: 'Volcanic', light: '#f0835f', dark: '#6e2318', data: [110, 200], credits: [10, 40], note: 'fresh lava seas, rich spectra' },
  { kind: 'Barren', light: '#b8ab93', dark: '#574f42', data: [50, 110], credits: [5, 25], hullCache: [10, 25], note: 'a quiet rock with spare parts' },
  { kind: 'Gas Giant', light: '#e8b877', dark: '#7a4a21', data: [80, 160], credits: [25, 70], fuelCache: [20, 40], note: 'skim the upper winds for fuel' },
];

const NEBULA_COLORS = ['#2b3a67', '#3d2b5c', '#173f4d', '#4d2b3a', '#27355e'];

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function farFromAll(point, others, minDistance) {
  return others.every((other) => distance(point, other) >= minDistance);
}

function placePoint(random, others, minDistance, margin) {
  for (let attempt = 0; attempt < 400; attempt += 1) {
    const point = {
      x: range(random, margin, WORLD.width - margin),
      y: range(random, margin, WORLD.height - margin),
    };
    if (farFromAll(point, others, minDistance)) return point;
  }
  return { x: WORLD.width / 2, y: WORLD.height / 2 };
}

function makePlanet(random, usedNames, point) {
  const type = pick(random, PLANET_TYPES);
  const planet = {
    x: point.x,
    y: point.y,
    r: intRange(random, 34, 62),
    name: makePlanetName(random, usedNames),
    kind: type.kind,
    light: type.light,
    dark: type.dark,
    note: type.note,
    ring: type.kind === 'Gas Giant' || random() < 0.18,
    bandSeed: random() * Math.PI * 2,
    scanned: false,
    signal: false,
    yieldData: intRange(random, type.data[0], type.data[1]),
    yieldCredits: intRange(random, type.credits[0], type.credits[1]),
    yieldFuel: type.fuelCache ? intRange(random, type.fuelCache[0], type.fuelCache[1]) : 0,
    yieldHull: type.hullCache ? intRange(random, type.hullCache[0], type.hullCache[1]) : 0,
  };
  return planet;
}

function makeAsteroid(random, center) {
  const vertices = [];
  const points = intRange(random, 7, 10);
  const radius = range(random, 13, 32);
  for (let i = 0; i < points; i += 1) {
    const angle = (i / points) * Math.PI * 2;
    const wobble = range(random, 0.72, 1.15);
    vertices.push({ x: Math.cos(angle) * radius * wobble, y: Math.sin(angle) * radius * wobble });
  }
  return {
    x: center.x + range(random, -130, 130),
    y: center.y + range(random, -130, 130),
    r: radius,
    spin: range(random, -0.4, 0.4),
    angle: random() * Math.PI * 2,
    vertices,
  };
}

function buildMap(seed) {
  const random = createRandom(seed);
  const usedNames = new Set();
  const start = { x: 950, y: WORLD.height / 2 };
  const beacon = {
    x: range(random, WORLD.width - 1500, WORLD.width - 500),
    y: range(random, 500, 1700),
  };

  const planets = [];
  // One world close to the start so the first scan is a short hop away, and
  // fully in view on the title screen.
  const firstAngle = range(random, -0.45, 0.45);
  const firstDistance = range(random, 430, 520);
  planets.push(makePlanet(random, usedNames, {
    x: start.x + Math.cos(firstAngle) * firstDistance,
    y: start.y + Math.sin(firstAngle) * firstDistance,
  }));
  while (planets.length < COUNTS.planets) {
    const point = placePoint(random, [...planets, start, beacon], 640, 420);
    planets.push(makePlanet(random, usedNames, point));
  }
  // The three farthest worlds carry the Beacon triangulation signals.
  [...planets]
    .sort((a, b) => distance(b, start) - distance(a, start))
    .slice(0, GOAL.signals)
    .forEach((planet) => { planet.signal = true; });

  const stations = [];
  const firstStationAngle = range(random, 2.4, 3.4);
  stations.push({
    x: start.x + Math.cos(firstStationAngle) * 780,
    y: start.y + Math.sin(firstStationAngle) * 780,
    name: makeStationName(random, usedNames),
  });
  while (stations.length < COUNTS.stations) {
    const point = placePoint(random, [...planets, ...stations, start, beacon], 900, 500);
    stations.push({ x: point.x, y: point.y, name: makeStationName(random, usedNames) });
  }

  const asteroids = [];
  for (let cluster = 0; cluster < COUNTS.asteroidClusters; cluster += 1) {
    const center = placePoint(random, [...planets, ...stations, start, beacon], 420, 320);
    const rocks = intRange(random, 5, 9);
    for (let i = 0; i < rocks; i += 1) asteroids.push(makeAsteroid(random, center));
  }

  const nebulae = [];
  for (let i = 0; i < 8; i += 1) {
    nebulae.push({
      x: range(random, 0, WORLD.width),
      y: range(random, 0, WORLD.height),
      r: range(random, 520, 1150),
      color: pick(random, NEBULA_COLORS),
    });
  }

  const starTiles = [0.25, 0.55, 1].map((factor, layer) => {
    const stars = [];
    const count = [150, 110, 80][layer];
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: random() * 1280,
        y: random() * 720,
        r: range(random, 0.6, layer === 2 ? 2.1 : 1.4),
        a: range(random, 0.35, 1),
      });
    }
    return { factor, stars };
  });

  return { start, beacon, planets, stations, asteroids, nebulae, starTiles };
}

function freshState(seed) {
  const map = buildMap(seed);
  return {
    seed,
    time: 0,
    ship: {
      x: map.start.x,
      y: map.start.y,
      vx: 0,
      vy: 0,
      angle: -0.35,
      thrusting: false,
      braking: false,
    },
    fuel: FUEL.max,
    hull: HULL.max,
    data: 0,
    credits: 0,
    charted: 0,
    signals: 0,
    planets: map.planets,
    stations: map.stations,
    asteroids: map.asteroids,
    nebulae: map.nebulae,
    starTiles: map.starTiles,
    beacon: map.beacon,
    log: [{ title: 'Survey begun', detail: 'Chart 6 worlds, triangulate the Beacon, reach it.' }],
    banner: null,
    scan: null,
    particles: [],
    hitCooldown: 0,
    strandedTime: 0,
    beaconHintAt: -10,
    over: null,
    loseReason: '',
    docked: null,
  };
}

/** The nearest unscanned planet to the ship, or null when all are charted. */
export function nearestUnscanned(state) {
  let best = null;
  let bestDistance = Infinity;
  for (const planet of state.planets) {
    if (planet.scanned) continue;
    const d = distance(state.ship, planet);
    if (d < bestDistance) {
      bestDistance = d;
      best = planet;
    }
  }
  return best;
}

/** The unscanned planet inside scan range right now, or null. */
export function planetInScanRange(state) {
  let best = null;
  let bestDistance = Infinity;
  for (const planet of state.planets) {
    if (planet.scanned) continue;
    const d = distance(state.ship, planet);
    if (d <= SCAN.range + planet.r && d < bestDistance) {
      bestDistance = d;
      best = planet;
    }
  }
  return best;
}

/** Total score: survey data plus credits earned. */
export function scoreOf(state) {
  return state.data + state.credits;
}

function setBanner(state, title, sub) {
  state.banner = { title, sub, t: 3.4 };
}

function completeScan(state, planet) {
  planet.scanned = true;
  state.charted += 1;
  state.data += planet.yieldData;
  state.credits += planet.yieldCredits;
  const parts = [`+${planet.yieldData} Data`, `+${planet.yieldCredits} Credits`];
  if (planet.yieldFuel > 0) {
    state.fuel = Math.min(FUEL.max, state.fuel + planet.yieldFuel);
    parts.push(`+${planet.yieldFuel} Fuel cache`);
  }
  if (planet.yieldHull > 0) {
    state.hull = Math.min(HULL.max, state.hull + planet.yieldHull);
    parts.push(`+${planet.yieldHull} Hull parts`);
  }
  let event = EVENT_SCAN;
  if (planet.signal) {
    state.signals += 1;
    parts.push(`Beacon signal ${state.signals}/${GOAL.signals}`);
    event |= EVENT_SIGNAL;
  }
  state.log.push({
    title: `${planet.name} — ${planet.kind}`,
    detail: `${planet.note} · ${parts.join(' · ')}`,
  });
  setBanner(state, `DISCOVERED: ${planet.name}`, `${planet.kind} world · ${parts.join(' · ')}`);
  return event;
}

function spawnExhaust(state, random) {
  const ship = state.ship;
  const backX = ship.x - Math.cos(ship.angle) * SHIP.radius;
  const backY = ship.y - Math.sin(ship.angle) * SHIP.radius;
  for (let i = 0; i < 2; i += 1) {
    const spread = range(random, -0.35, 0.35);
    const speed = range(random, 60, 130);
    state.particles.push({
      x: backX,
      y: backY,
      vx: ship.vx * 0.35 - Math.cos(ship.angle + spread) * speed,
      vy: ship.vy * 0.35 - Math.sin(ship.angle + spread) * speed,
      life: 0,
      maxLife: range(random, 0.35, 0.7),
      size: range(random, 2, 4.5),
    });
  }
  if (state.particles.length > 260) {
    state.particles.splice(0, state.particles.length - 260);
  }
}

/**
 * One survey run. control = { turn: -1..1, thrust, brake, scan }.
 * step(dt, control) returns an EVENT_* bitmask for sound and announcements.
 */
export function createWorld(seed) {
  let state = freshState(seed);
  let particleRandom = createRandom((seed ^ 0x9e3779b9) | 0);

  function reset() {
    state = freshState(seed);
    particleRandom = createRandom((seed ^ 0x9e3779b9) | 0);
  }

  function step(dt, control) {
    if (state.over) return 0;
    let events = 0;
    state.time += dt;
    const ship = state.ship;

    ship.angle += control.turn * SHIP.turnRate * dt;
    ship.thrusting = Boolean(control.thrust && state.fuel > 0);
    ship.braking = Boolean(control.brake && state.fuel > 0);
    if (ship.thrusting) {
      ship.vx += Math.cos(ship.angle) * SHIP.thrustAccel * dt;
      ship.vy += Math.sin(ship.angle) * SHIP.thrustAccel * dt;
      state.fuel = Math.max(0, state.fuel - FUEL.thrustDrain * dt);
      spawnExhaust(state, particleRandom);
    }
    if (ship.braking) {
      const speed = Math.hypot(ship.vx, ship.vy);
      if (speed > 1) {
        const cut = Math.min(speed, SHIP.brakeAccel * dt);
        ship.vx -= (ship.vx / speed) * cut;
        ship.vy -= (ship.vy / speed) * cut;
      }
      state.fuel = Math.max(0, state.fuel - FUEL.brakeDrain * dt);
    }
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    // The survey area edge: soft bounce so the ship never leaves the map.
    if (ship.x < SHIP.radius) { ship.x = SHIP.radius; ship.vx = Math.abs(ship.vx) * 0.5; }
    if (ship.x > WORLD.width - SHIP.radius) { ship.x = WORLD.width - SHIP.radius; ship.vx = -Math.abs(ship.vx) * 0.5; }
    if (ship.y < SHIP.radius) { ship.y = SHIP.radius; ship.vy = Math.abs(ship.vy) * 0.5; }
    if (ship.y > WORLD.height - SHIP.radius) { ship.y = WORLD.height - SHIP.radius; ship.vy = -Math.abs(ship.vy) * 0.5; }

    // Asteroid fields: a strike costs hull and knocks the ship off line.
    state.hitCooldown = Math.max(0, state.hitCooldown - dt);
    for (const rock of state.asteroids) {
      rock.angle += rock.spin * dt;
      const d = distance(ship, rock);
      if (d < rock.r + SHIP.radius && d > 0.01) {
        const pushX = (ship.x - rock.x) / d;
        const pushY = (ship.y - rock.y) / d;
        ship.x = rock.x + pushX * (rock.r + SHIP.radius + 1);
        ship.y = rock.y + pushY * (rock.r + SHIP.radius + 1);
        ship.vx = pushX * Math.abs(ship.vx) * 0.6 + pushX * 60;
        ship.vy = pushY * Math.abs(ship.vy) * 0.6 + pushY * 60;
        if (state.hitCooldown <= 0) {
          state.hull = Math.max(0, state.hull - HULL.asteroidDamage);
          state.hitCooldown = HULL.hitCooldown;
          events |= EVENT_HIT;
          state.log.push({ title: 'Asteroid strike', detail: `Hull -${HULL.asteroidDamage} · steer clear of the fields` });
        }
      }
    }

    // Stations refuel and repair while the ship holds nearby.
    state.docked = null;
    for (const station of state.stations) {
      if (distance(ship, station) < 150) {
        state.docked = station;
        state.fuel = Math.min(FUEL.max, state.fuel + FUEL.stationRate * dt);
        state.hull = Math.min(HULL.max, state.hull + HULL.stationRepair * dt);
      }
    }

    // Scanning: hold the scan key inside range; leaving range loses progress.
    const target = planetInScanRange(state);
    if (control.scan && target && state.fuel > 0) {
      if (!state.scan || state.scan.planet !== target) {
        state.scan = { planet: target, progress: 0 };
      }
      state.scan.progress += dt;
      state.fuel = Math.max(0, state.fuel - FUEL.scanDrain * dt);
      if (state.scan.progress >= SCAN.seconds) {
        events |= completeScan(state, target);
        state.scan = null;
      }
    } else if (state.scan) {
      state.scan.progress = Math.max(0, state.scan.progress - dt * 2);
      if (state.scan.progress <= 0 || state.scan.planet !== target) state.scan = null;
    }

    // The Beacon opens only for a charted, triangulated survey.
    if (distance(ship, state.beacon) < 80) {
      if (state.charted >= GOAL.charted && state.signals >= GOAL.signals) {
        state.over = 'win';
        state.log.push({ title: 'Beacon reached', detail: `Survey complete · score ${scoreOf(state)}` });
        events |= EVENT_WIN;
      } else if (state.time - state.beaconHintAt > 6) {
        state.beaconHintAt = state.time;
        setBanner(state, 'BEACON LOCKED', `Chart ${GOAL.charted} worlds and find ${GOAL.signals} signals first (${state.charted}/${GOAL.charted} · ${state.signals}/${GOAL.signals})`);
      }
    }

    // Particles age out; the banner fades.
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const particle = state.particles[i];
      particle.life += dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      if (particle.life >= particle.maxLife) state.particles.splice(i, 1);
    }
    if (state.banner) {
      state.banner.t -= dt;
      if (state.banner.t <= 0) state.banner = null;
    }

    // Losing: a breached hull, or drifting dark with empty tanks.
    if (state.hull <= 0) {
      state.over = 'lose';
      state.loseReason = 'Hull breached in the asteroid fields.';
      events |= EVENT_LOSE;
    } else if (state.fuel <= 0 && Math.hypot(ship.vx, ship.vy) < 12) {
      state.strandedTime += dt;
      if (state.strandedTime > 3) {
        state.over = 'lose';
        state.loseReason = 'Out of fuel — drifting dark between the stars.';
        events |= EVENT_LOSE;
      }
    } else {
      state.strandedTime = 0;
    }

    return events;
  }

  return {
    get state() { return state; },
    reset,
    step,
  };
}
