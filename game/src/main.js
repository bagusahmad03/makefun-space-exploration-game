// Boot and the one loop for Deepfield Surveyor: input is read every frame,
// the world advances in fixed 1/60 s steps, and the renderer paints what is
// there. Screens: title, play, paused and survey over (won or lost).
//
// ?seed=N fixes the star map. ?shot=start|play|discovery|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP, VIEW, WORLD } from './config.js';
import { createWorld, EVENT_HIT, EVENT_LOSE, EVENT_SCAN, EVENT_SIGNAL, EVENT_WIN, scoreOf } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

/** A tiny WebAudio blip; created lazily on the first user gesture. */
function makeBeeper() {
  let context = null;
  return function beep(frequency, seconds) {
    try {
      if (!context) context = new window.AudioContext();
      if (context.state === 'suspended') context.resume();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.06, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + seconds);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + seconds);
    } catch {
      // No audio (headless or blocked): the game plays silently.
    }
  };
}

function runGame() {
  const input = createInput(canvas);
  const beep = makeBeeper();
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let mouseScan = false;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Survey started. Chart 6 worlds, find 3 Beacon signals, reach the Beacon.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const score = scoreOf(world.state);
    if (score > best) {
      best = score;
      saveBest(best);
    }
    announce(world.state.over === 'win'
      ? `Beacon reached. Score ${score}. Best ${best}.`
      : `Survey lost. ${world.state.loseReason} Score ${score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  /** Keyboard control, with the mouse layered on: hold to fly, click a world to scan it. */
  function readControl() {
    const control = input.control();
    const state = world.state;
    const camX = Math.min(Math.max(state.ship.x - VIEW.width / 2, 0), WORLD.width - VIEW.width);
    const camY = Math.min(Math.max(state.ship.y - VIEW.height / 2, 0), WORLD.height - VIEW.height);
    if (input.takePointerPress()) {
      mouseScan = state.planets.some((planet) => {
        const px = planet.x - camX;
        const py = planet.y - camY;
        return Math.hypot(control.pointerX - px, control.pointerY - py) < planet.r + 26;
      });
    }
    if (!control.pointerDown) mouseScan = false;
    if (mouseScan && control.pointerDown) {
      control.scan = true;
      control.thrust = false;
    } else if (control.pointerDown) {
      const shipScreenX = state.ship.x - camX;
      const shipScreenY = state.ship.y - camY;
      const wanted = Math.atan2(control.pointerY - shipScreenY, control.pointerX - shipScreenX);
      let diff = wanted - state.ship.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      control.turn = Math.max(-1, Math.min(1, diff / 0.25));
      control.thrust = Math.abs(diff) < 0.9;
    }
    return control;
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { turn: 0, thrust: false, brake: false, scan: false });
      return;
    }
    const events = world.step(STEP, readControl());
    if (events & EVENT_SCAN) {
      const found = world.state.log[world.state.log.length - 1];
      announce(`Discovered: ${found.title}. ${found.detail}`);
      beep(880, 0.18);
    }
    if (events & EVENT_SIGNAL) beep(1320, 0.25);
    if (events & EVENT_HIT) {
      announce(`Asteroid strike. Hull ${Math.ceil(world.state.hull)}.`);
      beep(140, 0.2);
    }
    if (events & (EVENT_WIN | EVENT_LOSE)) {
      beep(events & EVENT_WIN ? 1046 : 196, 0.4);
      endGame();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Deepfield Surveyor. Press Enter or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
