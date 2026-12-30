// Pilota automatico usato dai test per dimostrare che il percorso si può finire.
import { createBot } from '../src/game/bot.js';
import { STEP } from '../src/game/physics.js';

export function runAutopilot(course = 0, level = 'difficile', seed = 7, limit = 240) {
  let s = seed;
  const random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const bot = createBot(1, course, level, random);
  let t = 0, hits = 0, falls = 0;
  while (t < limit && !bot.player.finished) {
    t += STEP;
    bot.step(t);
    if (bot.player.events.includes('hit')) hits++;
    if (bot.player.events.includes('fall')) falls++;
  }
  return { player: bot.player, time: t, hits, falls };
}
