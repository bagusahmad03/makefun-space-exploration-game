// Procedural names for the worlds and stations of a seeded map: syllable
// parts stitched by the generator, deduplicated so no two worlds share a name.
import { pick } from './random.js';

const OPENERS = [
  'Vess', 'Kor', 'Thal', 'Mir', 'Zan', 'Or', 'Bel', 'Cas', 'Dun', 'El',
  'Far', 'Gor', 'Hel', 'Is', 'Jar', 'Kel', 'Lor', 'Nar', 'Ost', 'Pel',
  'Quin', 'Rav', 'Sol', 'Tor', 'Ul', 'Var', 'Wyn', 'Xan', 'Yor', 'Zel',
];
const MIDDLES = ['a', 'e', 'i', 'o', 'u', 'ia', 'ea', 'au'];
const CLOSERS = [
  'ra', 'ion', 'ek', 'os', 'una', 'ar', 'is', 'or', 'eth', 'ax', 'um', 'ia',
];
const SUFFIXES = ['', '', '', ' Prime', ' Minor', ' Reach', ' Deep', ' Fall'];
const ROMAN = ['', ' II', ' III', ' IV', ' V', ' VI'];

const STATION_WORDS = [
  'Harbor', 'Depot', 'Anchor', 'Relay', 'Haven', 'Port', 'Watch', 'Gate',
];

/** A fresh world name not already in `used` (the set is updated). */
export function makePlanetName(random, used) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const name =
      pick(random, OPENERS) +
      pick(random, MIDDLES) +
      pick(random, CLOSERS) +
      pick(random, SUFFIXES) +
      pick(random, ROMAN);
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
  }
  const fallback = `Survey World ${used.size + 1}`;
  used.add(fallback);
  return fallback;
}

/** A station name like "Korath Harbor", also deduplicated through `used`. */
export function makeStationName(random, used) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const name =
      pick(random, OPENERS) +
      pick(random, MIDDLES) +
      pick(random, CLOSERS) +
      ' ' +
      pick(random, STATION_WORDS);
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
  }
  const fallback = `Station ${used.size + 1}`;
  used.add(fallback);
  return fallback;
}
