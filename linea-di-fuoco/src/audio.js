import { AUDIO } from "./config.js";
import { SOUND_NAMES, SOUND_RATE, roomEcho, soundPath, soundSamples } from "./sounds.js";

// Riproduce i suoni di sounds.js: quelli del giocatore in primo piano, gli altri nel punto in cui avvengono.
export function createAudio(getVolume) {
  let ctx = null;
  let master = null;
  let world = null;
  let echo = null;
  let backdrop = null;
  let small = false;
  let voices = 0;
  const buffers = new Map();
  const last = new Map();
  const ears = { x: 0, y: 1.6, z: 0, isBlocked: null };

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    small = window.matchMedia("(pointer: coarse)").matches;
    master = ctx.createGain();
    master.gain.value = getVolume();
    // Tanti spari insieme non devono gracchiare.
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.knee.value = 10;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.16;
    master.connect(limiter);
    limiter.connect(ctx.destination);
    world = ctx.createGain();
    world.connect(master);
    // Eco al chiuso: si alza e si abbassa entrando e uscendo.
    echo = ctx.createGain();
    echo.gain.value = 0;
    const room = ctx.createConvolver();
    const channels = roomEcho(AUDIO.echoSeconds, ctx.sampleRate);
    const response = ctx.createBuffer(2, channels[0].length, ctx.sampleRate);
    channels.forEach((c, i) => response.getChannelData(i).set(c));
    room.buffer = response;
    world.connect(echo);
    echo.connect(room);
    room.connect(master);
    return ctx;
  }

  function unlock() {
    const audio = ensure();
    if (audio && audio.state === "suspended") audio.resume();
    setVolume(getVolume());
  }

  function setVolume(value) {
    if (master) master.gain.value = value;
  }

  const silent = () => !ensure() || getVolume() <= 0;

  function bufferOf(name) {
    if (!buffers.has(name)) {
      const samples = soundSamples(name);
      const buffer = ctx.createBuffer(1, samples.length, SOUND_RATE);
      buffer.getChannelData(0).set(samples);
      buffers.set(name, buffer);
    }
    return buffers.get(name);
  }

  // Calcola i suoni un po' alla volta, prima che servano: in partita non ci sono scatti.
  function prepare() {
    if (!ensure()) return;
    const todo = SOUND_NAMES.filter((n) => !buffers.has(n));
    const next = () => {
      const name = todo.shift();
      if (!name) return;
      bufferOf(name);
      setTimeout(next, 0);
    };
    next();
  }

  // at: punto { x, y, z } nel mondo; senza, il suono è "in testa" al giocatore.
  function play(name, { gain = 1, at = null, range = 30, vary = 0.04, urgent = false } = {}) {
    if (silent()) return;
    let cutoff = 20000;
    if (at) {
      const distance = Math.hypot(at.x - ears.x, at.y - ears.y, at.z - ears.z);
      if (distance >= range) return;
      const path = soundPath(distance, range, distance > 1.5 && !!ears.isBlocked?.(at), AUDIO);
      if (!path) return;
      gain *= path.gain;
      cutoff = path.cutoff;
    }
    // Troppi suoni insieme: si lasciano perdere quelli meno importanti.
    const most = small ? AUDIO.voicesPhone : AUDIO.voicesPc;
    if (gain < 0.004 || voices >= (urgent ? most + 8 : most)) return;
    const src = ctx.createBufferSource();
    src.buffer = bufferOf(name);
    src.playbackRate.value = 1 + (Math.random() * 2 - 1) * vary;
    const level = ctx.createGain();
    level.gain.value = gain;
    let node = src;
    if (cutoff < 12000) {
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = cutoff;
      node.connect(filter);
      node = filter;
    }
    node.connect(level);
    node = level;
    if (at) {
      const panner = ctx.createPanner();
      panner.panningModel = small ? "equalpower" : "HRTF";
      // La distanza è già nel volume: qui serve solo la direzione.
      panner.rolloffFactor = 0;
      if (panner.positionX) {
        panner.positionX.value = at.x;
        panner.positionY.value = at.y;
        panner.positionZ.value = at.z;
      } else panner.setPosition(at.x, at.y, at.z);
      node.connect(panner);
      node = panner;
    }
    node.connect(world);
    voices += 1;
    src.onended = () => {
      voices -= 1;
      node.disconnect();
    };
    src.start();
  }

  // Non più di un suono dello stesso tipo ogni tot secondi.
  function spaced(key, seconds) {
    const t = ctx ? ctx.currentTime : 0;
    if (last.has(key) && t - last.get(key) < seconds) return false;
    last.set(key, t);
    return true;
  }

  // Suoni dell'interfaccia: note semplici, fuori dal mondo di gioco.
  function tone(freq, duration, type, peak, slide, wait = 0) {
    if (silent()) return;
    const at = ctx.currentTime + wait;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (slide) osc.frequency.exponentialRampToValueAtTime(slide, at + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(g);
    g.connect(master);
    osc.start(at);
    osc.stop(at + duration + 0.02);
  }

  const foot = (surface) => `foot-${surface}-${(Math.random() * 3) | 0}`;

  return {
    unlock,
    setVolume,
    prepare,
    // Dove sono le orecchie, a ogni fotogramma. isBlocked(punto): c'è un muro in mezzo?
    listen({ x, y, z, yaw, pitch }, indoors, isBlocked) {
      if (!ctx) return;
      Object.assign(ears, { x, y, z, isBlocked });
      const l = ctx.listener;
      const fx = -Math.sin(yaw) * Math.cos(pitch);
      const fy = Math.sin(pitch);
      const fz = -Math.cos(yaw) * Math.cos(pitch);
      const ux = Math.sin(yaw) * Math.sin(pitch);
      const uy = Math.cos(pitch);
      const uz = Math.cos(yaw) * Math.sin(pitch);
      if (l.positionX) {
        const values = { positionX: x, positionY: y, positionZ: z, forwardX: fx, forwardY: fy, forwardZ: fz, upX: ux, upY: uy, upZ: uz };
        for (const [k, v] of Object.entries(values)) l[k].value = v;
      } else {
        l.setPosition(x, y, z);
        l.setOrientation(fx, fy, fz, ux, uy, uz);
      }
      echo.gain.setTargetAtTime(indoors ? AUDIO.echo : 0, ctx.currentTime, 0.12);
    },
    // Sottofondo della mappa: "wind" o "night". Senza nome si ferma.
    ambience(name = null) {
      backdrop?.stop();
      backdrop = null;
      if (!name || !ensure()) return;
      const src = ctx.createBufferSource();
      src.buffer = bufferOf(name);
      src.loop = true;
      const g = ctx.createGain();
      g.gain.value = AUDIO.ambience;
      src.connect(g);
      g.connect(master);
      src.start();
      backdrop = src;
    },
    // Sparo: at solo per gli altri. Il proprio è in primo piano.
    shoot(id, at = null) {
      if (at) play(`shot-${id}`, { at, gain: AUDIO.shots, range: AUDIO.shotRange });
      else play(`shot-${id}`, { gain: AUDIO.ownShot, urgent: true, vary: 0.025 });
    },
    whiz(at) {
      if (ensure() && spaced("whiz", 0.07)) play("whiz", { at, gain: AUDIO.whiz, range: 8, vary: 0.12 });
    },
    // part: "mag-out", "mag-in", "bolt" o "shell".
    reload(part) {
      play(part, { gain: AUDIO.reload, urgent: true });
    },
    empty() {
      play("empty", { gain: 0.6, urgent: true });
    },
    foot(surface, run, at = null, quiet = 1) {
      const gain = (run ? 1 : 0.6) * quiet;
      if (at) play(foot(surface), { at, gain: AUDIO.steps * gain, range: AUDIO.stepRange, vary: 0.08 });
      else play(foot(surface), { gain: AUDIO.ownSteps * gain, vary: 0.08 });
    },
    land(strength, at = null) {
      play("land", at ? { at, gain: AUDIO.steps * strength, range: AUDIO.stepRange } : { gain: 0.15 + 0.45 * strength });
    },
    impact(surface, at) {
      if (!ensure() || !spaced(`impact-${surface}`, 0.035)) return;
      const name = ["wood", "metal", "earth", "flesh"].includes(surface) ? surface : "wall";
      play(`hit-${name}`, { at, gain: AUDIO.impacts, range: AUDIO.impactRange, vary: 0.14 });
    },
    explode(at) {
      play("explode", { at, gain: AUDIO.blasts, range: AUDIO.blastRange, urgent: true, vary: 0.08 });
    },
    bang(at) {
      play("bang", { at, gain: AUDIO.blasts, range: AUDIO.shotRange, urgent: true });
    },
    bounce(at) {
      play("bounce", { at, gain: AUDIO.impacts, range: AUDIO.impactRange, vary: 0.1 });
    },
    smoke(at) {
      play("smoke", { at, gain: AUDIO.impacts, range: AUDIO.impactRange });
    },
    rotor(at) {
      play("rotor", { at, gain: AUDIO.rotor, range: AUDIO.blastRange, vary: 0.02 });
    },
    ring() {
      play("ring", { gain: AUDIO.ring, vary: 0, urgent: true });
    },
    hit() {
      tone(880, 0.05, "square", 0.07, 660);
    },
    kill() {
      tone(520, 0.08, "triangle", 0.1, 780);
      tone(780, 0.1, "triangle", 0.08, 980, 0.07);
    },
    hurt() {
      play("hit-flesh", { gain: 0.9, urgent: true });
      tone(140, 0.12, "sawtooth", 0.06, 70);
    },
    ui() {
      tone(640, 0.05, "triangle", 0.06, 820);
    },
    streak() {
      tone(400, 0.12, "triangle", 0.1, 600);
      tone(600, 0.16, "triangle", 0.1, 900, 0.12);
    },
  };
}
