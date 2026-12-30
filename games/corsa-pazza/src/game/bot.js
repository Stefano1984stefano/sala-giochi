// Robot avversari: prova in anticipo alcune mosse e sceglie la prima che avanza senza farsi male.
import { createPlayer, stepPlayer, STEP } from './physics.js';
import { COURSES, moverX } from './course.js';

export const LEVELS = {
  facile: { pace: -0.27, blunder: 0.22, shortcut: 0.1 },
  normale: { pace: -0.15, blunder: 0.09, shortcut: 0.35 },
  difficile: { pace: -0.03, blunder: 0.01, shortcut: 0.75 },
};

function targetX(bot, q, t) {
  const course = COURSES[q.course];
  const raft = course.movers.find((m) => m.z + m.d / 2 > q.z + 1 && m.z - q.z < 12);
  if (raft) return moverX(raft, t + 0.4);
  const lane = course.lanes.find((l) => q.z > l.from && q.z < l.to);
  if (lane) return bot.takes(lane) ? lane.x : lane.easy;
  return bot.offset;
}

// Simula una mossa per 0,8 secondi: true se non si prende colpi e non cade.
function safe(p, input, t) {
  const q = { ...p, events: [], cooldown: { ...p.cooldown } };
  for (let i = 1; i <= 48; i++) {
    stepPlayer(q, input(q, t + i * STEP, i), t + i * STEP);
    if (q.events.includes('hit') || q.y < -1.5) return false;
  }
  return true;
}

export function createBot(slot, course, level = 'normale', random = Math.random) {
  const cfg = LEVELS[level] ?? LEVELS.normale;
  const player = createPlayer(slot, course);
  player.assist = cfg.pace;
  const choices = new Map();
  const bot = {
    player, pace: cfg.pace, offset: (slot - 1.5) * 0.7, steps: 0, move: null, left: 0, wait: 0,
    takes(lane) {
      if (!choices.has(lane)) choices.set(lane, random() < cfg.shortcut);
      return choices.get(lane);
    },
  };
  const steer = (q, time) => Math.max(-1, Math.min(1, targetX(bot, q, time) - q.x));
  const MOVES = [[1, false], [1, true], [0, false], [-1, false], [0, true]];

  function choose(t) {
    if (random() < cfg.blunder) return MOVES[0]; // ogni tanto va avanti senza guardare
    for (const [z, jump] of MOVES) {
      const plan = (q, time, i) => ({ x: steer(q, time), z: i <= 6 || z === 1 ? z : 0, jump: jump && i === 1 });
      if (safe(player, plan, t)) return [z, jump];
    }
    return MOVES[0];
  }

  /** Un passo di fisica al tempo di gara t. */
  bot.step = (t) => {
    let jump = false;
    if (bot.left <= 0) { bot.move = choose(t); bot.left = 6; jump = bot.move[1]; }
    bot.left--;
    stepPlayer(player, { x: steer(player, t), z: player.finished ? 0 : bot.move[0], jump }, t);
    return player;
  };
  return bot;
}
