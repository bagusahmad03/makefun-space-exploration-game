// Canvas renderer for Deepfield Surveyor: parallax starfield and nebulae,
// gradient planets with rings, the survey ship with its engine flame and
// drift vector, and the full HUD — fuel and hull figures, the discovery log,
// a minimap, scan prompts and the title / pause / end screens.
import { FUEL, GOAL, HULL, SCAN, SHIP, VIEW, WORLD } from './config.js';
import { planetInScanRange, scoreOf } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const INK = '#d9f2ff';
const DIM = '#8fb8cc';
const ACCENT = '#57e6c9';
const WARN = '#ffb454';
const DANGER = '#ff6b6b';
const PANEL = 'rgba(8, 18, 32, 0.82)';
const PANEL_EDGE = 'rgba(87, 230, 201, 0.45)';
const FONT = '"Segoe UI", system-ui, sans-serif';
const MONO = 'ui-monospace, Consolas, monospace';

function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
}

function bar(ctx, x, y, w, fraction, color) {
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(x, y, w, 9);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * clamp(fraction, 0, 1), 9);
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line === '' ? word : `${line} ${word}`;
    if (ctx.measureText(next).width > maxWidth && line !== '') {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');

  function cameraFor(state, screen) {
    // On the title screen the ship sits lower-left of the title text, in view.
    const focusX = screen === SCREEN_TITLE ? 430 : VIEW.width / 2;
    const focusY = screen === SCREEN_TITLE ? 480 : VIEW.height / 2;
    return {
      x: clamp(state.ship.x - focusX, 0, WORLD.width - VIEW.width),
      y: clamp(state.ship.y - focusY, 0, WORLD.height - VIEW.height),
    };
  }

  function drawBackdrop(state, cam) {
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    sky.addColorStop(0, '#050914');
    sky.addColorStop(0.55, '#081226');
    sky.addColorStop(1, '#0a0f24');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    for (const nebula of state.nebulae) {
      const x = nebula.x - cam.x;
      const y = nebula.y - cam.y;
      if (x < -nebula.r || y < -nebula.r || x > VIEW.width + nebula.r || y > VIEW.height + nebula.r) continue;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, nebula.r);
      glow.addColorStop(0, nebula.color + '55');
      glow.addColorStop(1, nebula.color + '00');
      ctx.fillStyle = glow;
      ctx.fillRect(x - nebula.r, y - nebula.r, nebula.r * 2, nebula.r * 2);
    }

    for (const tile of state.starTiles) {
      const offX = -((cam.x * tile.factor) % VIEW.width);
      const offY = -((cam.y * tile.factor) % VIEW.height);
      ctx.fillStyle = '#ffffff';
      for (let tx = -1; tx <= 1; tx += 1) {
        for (let ty = -1; ty <= 1; ty += 1) {
          for (const star of tile.stars) {
            const x = star.x + offX + tx * VIEW.width;
            const y = star.y + offY + ty * VIEW.height;
            if (x < -3 || y < -3 || x > VIEW.width + 3 || y > VIEW.height + 3) continue;
            ctx.globalAlpha = star.a;
            ctx.beginPath();
            ctx.arc(x, y, star.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawBeacon(state, cam) {
    const x = state.beacon.x - cam.x;
    const y = state.beacon.y - cam.y;
    if (x < -160 || y < -160 || x > VIEW.width + 160 || y > VIEW.height + 160) return;
    const pulse = 1 + Math.sin(state.time * 2.4) * 0.12;
    ctx.strokeStyle = 'rgba(255, 120, 220, 0.55)';
    ctx.lineWidth = 2;
    for (let ring = 0; ring < 3; ring += 1) {
      ctx.beginPath();
      ctx.arc(x, y, (26 + ring * 16) * pulse, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#ff78dc';
    ctx.beginPath();
    ctx.moveTo(x, y - 18);
    ctx.lineTo(x + 12, y);
    ctx.lineTo(x, y + 18);
    ctx.lineTo(x - 12, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('THE BEACON', x, y + 52);
  }

  function drawStation(state, cam, station) {
    const x = station.x - cam.x;
    const y = station.y - cam.y;
    if (x < -120 || y < -120 || x > VIEW.width + 120 || y > VIEW.height + 120) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(state.time * 0.15);
    ctx.strokeStyle = ACCENT;
    ctx.fillStyle = 'rgba(20, 60, 70, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2;
      const px = Math.cos(angle) * 26;
      const py = Math.sin(angle) * 26;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = Math.sin(state.time * 3) > 0 ? ACCENT : '#1d5c4f';
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.font = `600 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${station.name} · REFUEL`, x, y + 46);
  }

  function drawPlanet(state, cam, planet) {
    const x = planet.x - cam.x;
    const y = planet.y - cam.y;
    if (x < -220 || y < -220 || x > VIEW.width + 220 || y > VIEW.height + 220) return;
    const shipDistance = Math.hypot(state.ship.x - planet.x, state.ship.y - planet.y);

    if (planet.ring) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.32);
      ctx.strokeStyle = 'rgba(230, 220, 190, 0.5)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(0, 0, planet.r * 1.65, planet.r * 0.5, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const body = ctx.createRadialGradient(
      x - planet.r * 0.35, y - planet.r * 0.35, planet.r * 0.15,
      x, y, planet.r,
    );
    body.addColorStop(0, planet.light);
    body.addColorStop(1, planet.dark);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(x, y, planet.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, planet.r, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    for (let band = 0; band < 3; band += 1) {
      const by = y - planet.r * 0.5 + band * planet.r * 0.45 + Math.sin(planet.bandSeed + band) * 4;
      ctx.beginPath();
      ctx.ellipse(x, by, planet.r * 1.05, planet.r * 0.16, 0.06, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(x + planet.r * 0.45, y + planet.r * 0.3, planet.r * 0.85, planet.r * 0.95, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (planet.ring) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.32);
      ctx.strokeStyle = 'rgba(230, 220, 190, 0.65)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(0, 0, planet.r * 1.65, planet.r * 0.5, 0, 0, Math.PI);
      ctx.stroke();
      ctx.restore();
    }

    if (state.scan && state.scan.planet === planet) {
      const fraction = clamp(state.scan.progress / SCAN.seconds, 0, 1);
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, planet.r + 12, -Math.PI / 2, -Math.PI / 2 + fraction * Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(87, 230, 201, 0.35)';
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.arc(x, y, SCAN.range, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.textAlign = 'center';
    if (planet.scanned) {
      ctx.fillStyle = INK;
      ctx.font = `600 14px ${FONT}`;
      ctx.fillText(planet.name, x, y + planet.r + 22);
      ctx.fillStyle = DIM;
      ctx.font = `12px ${FONT}`;
      ctx.fillText(`${planet.kind} · charted`, x, y + planet.r + 39);
    } else if (shipDistance < 900) {
      ctx.fillStyle = WARN;
      ctx.font = `600 13px ${FONT}`;
      ctx.fillText('Unknown world', x, y + planet.r + 22);
      ctx.fillStyle = DIM;
      ctx.font = `11px ${FONT}`;
      ctx.fillText(shipDistance <= SCAN.range + planet.r ? 'in scan range' : 'fly closer to scan', x, y + planet.r + 38);
    }
  }

  function drawAsteroids(state, cam) {
    ctx.fillStyle = '#6e6a63';
    ctx.strokeStyle = '#a49d90';
    ctx.lineWidth = 1;
    for (const rock of state.asteroids) {
      const x = rock.x - cam.x;
      const y = rock.y - cam.y;
      if (x < -70 || y < -70 || x > VIEW.width + 70 || y > VIEW.height + 70) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rock.angle);
      ctx.beginPath();
      rock.vertices.forEach((vertex, index) => {
        if (index === 0) ctx.moveTo(vertex.x, vertex.y);
        else ctx.lineTo(vertex.x, vertex.y);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawShip(state, cam) {
    const ship = state.ship;
    const x = ship.x - cam.x;
    const y = ship.y - cam.y;

    // The drift vector: where momentum is carrying the ship.
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 25) {
      ctx.strokeStyle = 'rgba(120, 220, 255, 0.45)';
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + ship.vx * 0.55, y + ship.vy * 0.55);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    for (const particle of state.particles) {
      const fade = 1 - particle.life / particle.maxLife;
      ctx.globalAlpha = fade * 0.8;
      ctx.fillStyle = '#ffb454';
      ctx.beginPath();
      ctx.arc(particle.x - cam.x, particle.y - cam.y, particle.size * fade + 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ship.angle);
    if (ship.thrusting) {
      const flicker = 16 + Math.sin(state.time * 42) * 5;
      const flame = ctx.createLinearGradient(-SHIP.radius, 0, -SHIP.radius - flicker, 0);
      flame.addColorStop(0, '#ffd98a');
      flame.addColorStop(0.5, '#ff9a3d');
      flame.addColorStop(1, 'rgba(255, 90, 40, 0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-SHIP.radius + 2, -5);
      ctx.lineTo(-SHIP.radius - flicker, 0);
      ctx.lineTo(-SHIP.radius + 2, 5);
      ctx.closePath();
      ctx.fill();
    }
    const hull = ctx.createLinearGradient(0, -12, 0, 12);
    hull.addColorStop(0, '#e8f4fb');
    hull.addColorStop(0.5, '#9fb9cc');
    hull.addColorStop(1, '#5d7d94');
    ctx.fillStyle = hull;
    ctx.strokeStyle = '#22384a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(-6, -6);
    ctx.lineTo(-14, -13);
    ctx.lineTo(-10, 0);
    ctx.lineTo(-14, 13);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = ACCENT;
    ctx.fillRect(-4, -2, 12, 4);
    ctx.fillStyle = '#123a52';
    ctx.beginPath();
    ctx.arc(8, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function objectiveText(state) {
    if (state.charted < GOAL.charted) return `Objective: chart ${GOAL.charted} worlds (${state.charted}/${GOAL.charted})`;
    if (state.signals < GOAL.signals) return `Objective: find Beacon signals (${state.signals}/${GOAL.signals})`;
    return 'Objective: reach the Beacon';
  }

  function drawHud(state) {
    panel(ctx, 16, 16, 308, 158);
    ctx.textAlign = 'left';
    ctx.fillStyle = ACCENT;
    ctx.font = `700 15px ${FONT}`;
    ctx.fillText('DEEPFIELD SURVEYOR', 30, 40);
    ctx.fillStyle = INK;
    ctx.font = `600 13px ${MONO}`;
    ctx.fillText(`FUEL ${Math.ceil(state.fuel)}`, 30, 66);
    bar(ctx, 118, 57, 150, state.fuel / FUEL.max, state.fuel < 25 ? DANGER : '#57b8e6');
    ctx.fillText(`HULL ${Math.ceil(state.hull)}`, 30, 90);
    bar(ctx, 118, 81, 150, state.hull / HULL.max, state.hull < 30 ? DANGER : '#6fce7e');
    ctx.fillStyle = INK;
    ctx.font = `600 14px ${MONO}`;
    ctx.fillText(`DATA ${state.data}   CREDITS ${state.credits}`, 30, 118);
    ctx.fillText(`CHARTED ${state.charted}/${GOAL.charted}   SIGNALS ${state.signals}/${GOAL.signals}`, 30, 142);
    ctx.fillStyle = DIM;
    ctx.font = `12px ${MONO}`;
    ctx.fillText(`SCORE ${scoreOf(state)}`, 30, 162);

    const objective = objectiveText(state);
    ctx.font = `600 15px ${FONT}`;
    const objectiveWidth = ctx.measureText(objective).width + 36;
    panel(ctx, (VIEW.width - objectiveWidth) / 2, 16, objectiveWidth, 36);
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.fillText(objective, VIEW.width / 2, 40);

    // The discovery log: newest first, titles and yields at a glance. The
    // panel hugs its entries instead of leaving a tall empty box.
    const logX = VIEW.width - 356;
    ctx.font = `11.5px ${FONT}`;
    const entries = state.log.slice(-6).reverse().map((entry) => ({
      title: entry.title,
      lines: wrapText(ctx, entry.detail, 312),
    }));
    const logHeight = Math.min(330, 44 + entries.reduce((sum, entry) => sum + 23 + entry.lines.length * 14, 0));
    panel(ctx, logX, 16, 340, logHeight);
    ctx.textAlign = 'left';
    ctx.fillStyle = ACCENT;
    ctx.font = `700 14px ${FONT}`;
    ctx.fillText('DISCOVERY LOG', logX + 14, 40);
    let cursorY = 62;
    for (const entry of entries) {
      ctx.fillStyle = INK;
      ctx.font = `600 13px ${FONT}`;
      ctx.fillText(entry.title, logX + 14, cursorY);
      cursorY += 16;
      ctx.fillStyle = DIM;
      ctx.font = `11.5px ${FONT}`;
      for (const line of entry.lines) {
        ctx.fillText(line, logX + 14, cursorY);
        cursorY += 14;
      }
      cursorY += 7;
      if (cursorY > 16 + logHeight - 12) break;
    }

    ctx.fillStyle = 'rgba(143, 184, 204, 0.9)';
    ctx.font = `12px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('W thrust · A/D turn · S brake · hold E scan · mouse hold = fly to cursor · P pause', 16, VIEW.height - 14);

    drawMinimap(state);
    drawPrompts(state);
    drawBanner(state);
    drawBeaconArrow(state);
  }

  function drawMinimap(state) {
    const size = 172;
    const x = VIEW.width - size - 16;
    const y = VIEW.height - size - 16;
    panel(ctx, x, y, size, size);
    const sx = size / WORLD.width;
    const sy = size / WORLD.height;
    for (const planet of state.planets) {
      ctx.fillStyle = planet.scanned ? planet.light : '#5c7185';
      ctx.beginPath();
      ctx.arc(x + planet.x * sx, y + planet.y * sy, planet.scanned ? 3.4 : 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = ACCENT;
    for (const station of state.stations) {
      ctx.fillRect(x + station.x * sx - 3, y + station.y * sy - 3, 6, 6);
    }
    if (state.signals > 0) {
      ctx.fillStyle = '#ff78dc';
      const bx = x + state.beacon.x * sx;
      const by = y + state.beacon.y * sy;
      ctx.beginPath();
      ctx.moveTo(bx, by - 5);
      ctx.lineTo(bx + 4, by);
      ctx.lineTo(bx, by + 5);
      ctx.lineTo(bx - 4, by);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x + state.ship.x * sx, y + state.ship.y * sy, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = DIM;
    ctx.font = `10px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('SURVEY MAP', x + 8, y + 15);
  }

  function drawPrompts(state) {
    ctx.textAlign = 'center';
    if (state.docked) {
      const text = `Docked at ${state.docked.name} — refueling and repairing`;
      ctx.font = `600 14px ${FONT}`;
      const w = ctx.measureText(text).width + 32;
      panel(ctx, (VIEW.width - w) / 2, VIEW.height - 96, w, 34);
      ctx.fillStyle = ACCENT;
      ctx.fillText(text, VIEW.width / 2, VIEW.height - 74);
      return;
    }
    if (state.scan) {
      const fraction = clamp(state.scan.progress / SCAN.seconds, 0, 1);
      panel(ctx, VIEW.width / 2 - 150, VIEW.height - 96, 300, 44);
      ctx.fillStyle = INK;
      ctx.font = `600 13px ${FONT}`;
      ctx.fillText(`SCANNING… ${Math.round(fraction * 100)}%`, VIEW.width / 2, VIEW.height - 78);
      bar(ctx, VIEW.width / 2 - 120, VIEW.height - 70, 240, fraction, ACCENT);
      return;
    }
    const target = planetInScanRange(state);
    if (target) {
      const text = 'In scan range — hold E (or click the world) to scan';
      ctx.font = `600 14px ${FONT}`;
      const w = ctx.measureText(text).width + 32;
      panel(ctx, (VIEW.width - w) / 2, VIEW.height - 96, w, 34);
      ctx.fillStyle = WARN;
      ctx.fillText(text, VIEW.width / 2, VIEW.height - 74);
    }
  }

  function drawBanner(state) {
    if (!state.banner) return;
    const alpha = clamp(state.banner.t / 0.8, 0, 1);
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.fillStyle = ACCENT;
    ctx.font = `800 34px ${FONT}`;
    ctx.fillText(state.banner.title, VIEW.width / 2, 150);
    ctx.fillStyle = INK;
    ctx.font = `600 16px ${FONT}`;
    ctx.fillText(state.banner.sub, VIEW.width / 2, 178);
    ctx.globalAlpha = 1;
  }

  function drawBeaconArrow(state) {
    if (state.signals < 1) return;
    const cam = cameraFor(state, SCREEN_PLAY);
    const bx = state.beacon.x - cam.x;
    const by = state.beacon.y - cam.y;
    if (bx >= 0 && bx <= VIEW.width && by >= 0 && by <= VIEW.height) return;
    const cx = VIEW.width / 2;
    const cy = VIEW.height / 2;
    const angle = Math.atan2(by - cy, bx - cx);
    const ex = clamp(bx, 70, VIEW.width - 70);
    const ey = clamp(by, 70, VIEW.height - 70);
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(angle);
    ctx.fillStyle = '#ff78dc';
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-8, -8);
    ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ff9fe8';
    ctx.font = `600 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('BEACON', ex, ey + 26);
  }

  function drawOverlay(state, screen, best) {
    if (screen === SCREEN_PLAY) return;
    ctx.fillStyle = 'rgba(3, 7, 16, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = ACCENT;
      ctx.font = `800 58px ${FONT}`;
      ctx.fillText('DEEPFIELD SURVEYOR', VIEW.width / 2, 250);
      ctx.fillStyle = INK;
      ctx.font = `600 19px ${FONT}`;
      ctx.fillText('Chart the deep field. Triangulate the Beacon. Come home with the data.', VIEW.width / 2, 292);
      ctx.font = `16px ${FONT}`;
      ctx.fillStyle = DIM;
      const lines = [
        'Fly with thrust and drift: W thrust · A/D turn · S brake · or hold the mouse',
        'Hold E near a world to scan it — discoveries pay data, fuel caches and signals',
        'Refuel at stations, mind the asteroid fields, and watch your fuel: routes are decisions',
        `Chart ${GOAL.charted} worlds, find ${GOAL.signals} Beacon signals, then reach the Beacon`,
      ];
      lines.forEach((line, index) => ctx.fillText(line, VIEW.width / 2, 344 + index * 28));
      ctx.fillStyle = WARN;
      ctx.font = `700 21px ${FONT}`;
      ctx.fillText('Press Enter or click to launch', VIEW.width / 2, 500);
      if (best > 0) {
        ctx.fillStyle = DIM;
        ctx.font = `14px ${FONT}`;
        ctx.fillText(`Best survey score: ${best}`, VIEW.width / 2, 536);
      }
    } else if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = INK;
      ctx.font = `800 40px ${FONT}`;
      ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
      ctx.font = `16px ${FONT}`;
      ctx.fillStyle = DIM;
      ctx.fillText('Press P to resume', VIEW.width / 2, VIEW.height / 2 + 36);
    } else if (screen === SCREEN_OVER) {
      const won = state.over === 'win';
      ctx.fillStyle = won ? ACCENT : DANGER;
      ctx.font = `800 48px ${FONT}`;
      ctx.fillText(won ? 'BEACON REACHED' : 'SURVEY LOST', VIEW.width / 2, 240);
      ctx.fillStyle = INK;
      ctx.font = `600 18px ${FONT}`;
      ctx.fillText(won ? 'The deep field is charted. The data is coming home.' : state.loseReason, VIEW.width / 2, 282);
      ctx.font = `16px ${MONO}`;
      const stats = [
        `Worlds charted: ${state.charted}   Beacon signals: ${state.signals}`,
        `Data: ${state.data}   Credits: ${state.credits}   Fuel left: ${Math.ceil(state.fuel)}`,
        `SCORE: ${scoreOf(state)}   BEST: ${best}`,
      ];
      stats.forEach((line, index) => ctx.fillText(line, VIEW.width / 2, 332 + index * 30));
      ctx.fillStyle = WARN;
      ctx.font = `700 19px ${FONT}`;
      ctx.fillText('Press Enter to fly again', VIEW.width / 2, 470);
    }
  }

  function draw(state, screen, best) {
    const cam = cameraFor(state, screen);
    drawBackdrop(state, cam);
    drawBeacon(state, cam);
    for (const station of state.stations) drawStation(state, cam, station);
    for (const planet of state.planets) drawPlanet(state, cam, planet);
    drawAsteroids(state, cam);
    drawShip(state, cam);
    drawHud(state);
    drawOverlay(state, screen, best);
  }

  return { draw };
}
