import { NET, mapById } from "./config.js";
import { cleanCode, cleanLoadout, cleanName, makeCode } from "./netcode.js";

// Una stanza: chi c'è dentro, presenza, messaggi. Non sa nulla del collegamento usato (transport)
// né della partita. Un collegamento ha: send(msg), close(), backlog(), onMessage, onClose.

const TEXT = {
  full: "La stanza è piena.",
  version: "I due dispositivi hanno versioni diverse del gioco: ricaricate la pagina su entrambi.",
  lost: "Collegamento perso.",
  closed: "Chi ha creato la stanza l'ha chiusa.",
  code: `Il codice ha ${NET.codeLength} caratteri.`,
};

function watchdog(tick) {
  let before = Date.now();
  const timer = setInterval(() => {
    const at = Date.now();
    // Scheda o telefono sospesi: il silenzio non è colpa degli altri.
    tick(at, at - before > 5000);
    before = at;
  }, 1000);
  timer.unref?.();
  return () => clearInterval(timer);
}

export async function createRoom({ transport, name, loadout, map, play }) {
  const guests = new Map();
  let nextGuest = 1;
  let closed = false;
  let game = null;
  let code = "";
  let listener = null;

  for (let attempt = 0; !listener; attempt++) {
    code = makeCode();
    try {
      listener = await transport.listen(NET.prefix + code, accept);
    } catch (err) {
      if (err.code !== "taken" || attempt >= 4) throw err;
    }
  }

  const room = {
    role: "host",
    code,
    name: cleanName(name, "Host"),
    loadout: cleanLoadout(loadout),
    mode: "insieme",
    map: mapById(map).id,
    play: play === "difesa" ? "difesa" : "tdm",
    guests: () => [...guests.values()],
    onChange: null,
    // La partita in corso riceve: join(guest), leave(guest), message(guest, msg).
    attach(handler) {
      game = handler;
    },
    detach(handler) {
      if (game === handler) game = null;
    },
    send(guest, msg) {
      guest.link.send(msg);
    },
    broadcast(msg) {
      for (const g of guests.values()) g.link.send(msg);
    },
    backlog: (guest) => guest.link.backlog(),
    setMode(mode) {
      room.mode = mode;
      changed();
    },
    setMap(id) {
      room.map = mapById(id).id;
      changed();
    },
    setPlay(next) {
      room.play = next === "difesa" ? "difesa" : "tdm";
      changed();
    },
    close() {
      if (closed) return;
      closed = true;
      stop();
      for (const g of [...guests.values()]) {
        g.link.send({ k: "bye", why: TEXT.closed });
        g.link.close();
      }
      guests.clear();
      listener.close();
    },
  };

  function changed() {
    const people = [room.name, ...room.guests().map((g) => g.name)];
    room.broadcast({ k: "room", people, mode: room.mode, map: room.map, play: room.play });
    room.onChange?.();
  }

  function accept(link) {
    let guest = null;
    if (closed) return link.close();
    const refuse = (why) => {
      link.send({ k: "no", why });
      // Il tempo di far partire il messaggio.
      setTimeout(() => link.close(), 500);
    };
    link.onMessage = (msg) => {
      if (closed || !msg || typeof msg !== "object") return;
      if (!guest) {
        if (msg.k !== "hello") return;
        if (msg.v !== NET.version) return refuse(TEXT.version);
        const cap = room.play === "difesa" ? 3 : NET.maxGuests;
        if (guests.size >= cap) return refuse(TEXT.full);
        guest = { id: nextGuest++, name: freeName(cleanName(msg.name)), loadout: cleanLoadout(msg.loadout), link, seen: Date.now(), ping: 0 };
        guests.set(guest.id, guest);
        link.send({ k: "ok", name: guest.name });
        changed();
        game?.join(guest);
        return;
      }
      guest.seen = Date.now();
      if (msg.k === "ping") link.send({ k: "pong", t: msg.t });
      else if (msg.k === "pong") guest.ping = Math.max(0, Date.now() - msg.t);
      else if (msg.k === "class") guest.loadout = cleanLoadout(msg.loadout);
      else if (msg.k === "bye") drop(guest);
      else game?.message(guest, msg);
    };
    link.onClose = () => guest && drop(guest);
  }

  function freeName(wanted) {
    const used = new Set([room.name, ...room.guests().map((g) => g.name)]);
    let out = wanted;
    for (let n = 2; used.has(out); n++) out = `${wanted.slice(0, NET.nameLength - 2).trim()} ${n}`;
    return out;
  }

  function drop(guest) {
    if (!guests.delete(guest.id)) return;
    guest.link.close();
    game?.leave(guest);
    changed();
  }

  let beat = 0;
  const stop = watchdog((at, late) => {
    beat += 1;
    for (const g of room.guests()) {
      if (late) g.seen = at;
      if (at - g.seen > NET.timeout * 1000) drop(g);
      else if (beat % NET.pingEvery === 0) g.link.send({ k: "ping", t: at });
    }
  });

  return room;
}

export async function joinRoom({ transport, code, name, loadout }) {
  const clean = cleanCode(code);
  if (!clean) throw new Error(TEXT.code);
  const link = await transport.connect(NET.prefix + clean);
  let closed = false;
  let game = null;
  let seen = Date.now();
  let beat = 0;
  // I messaggi arrivati prima che la schermata sia pronta non si perdono.
  let early = [];

  const room = {
    role: "guest",
    code: clean,
    name: cleanName(name),
    people: [],
    mode: "insieme",
    map: mapById().id,
    play: "tdm",
    ping: 0,
    onChange: null,
    // Arriva quando l'host comincia una partita (o se è già in corso).
    onStart: null,
    onLost: null,
    attach(handler) {
      game = handler;
    },
    detach(handler) {
      if (game === handler) game = null;
    },
    send(msg) {
      link.send(msg);
    },
    setLoadout(next) {
      link.send({ k: "class", loadout: cleanLoadout(next) });
    },
    close() {
      if (closed) return;
      link.send({ k: "bye" });
      end();
    },
  };

  function end() {
    closed = true;
    stop();
    setTimeout(() => link.close(), 200);
  }

  function lost(why) {
    if (closed) return;
    end();
    room.onLost?.(why);
  }

  const stop = watchdog((at, late) => {
    beat += 1;
    if (late) seen = at;
    if (at - seen > NET.timeout * 1000) lost(TEXT.lost);
    else if (beat % NET.pingEvery === 0) link.send({ k: "ping", t: at });
  });

  await new Promise((resolve, reject) => {
    const fail = (why) => {
      if (!closed) end();
      reject(new Error(why));
    };
    const timer = setTimeout(() => fail("L'altro dispositivo non risponde."), NET.connectTimeout * 1000);
    link.onClose = () => {
      clearTimeout(timer);
      fail(TEXT.lost);
    };
    link.onMessage = (msg) => {
      if (msg?.k === "ok") {
        clearTimeout(timer);
        room.name = cleanName(msg.name);
        link.onClose = () => lost(TEXT.lost);
        link.onMessage = receive;
        resolve();
      } else if (msg?.k === "no") {
        clearTimeout(timer);
        fail(String(msg.why));
      }
    };
    link.send({ k: "hello", v: NET.version, name: room.name, loadout: cleanLoadout(loadout) });
  });

  function receive(msg) {
    if (closed || !msg || typeof msg !== "object") return;
    seen = Date.now();
    if (msg.k === "ping") link.send({ k: "pong", t: msg.t });
    else if (msg.k === "pong") room.ping = Math.max(0, Date.now() - msg.t);
    else if (msg.k === "bye") lost(String(msg.why || TEXT.closed));
    else if (msg.k === "room") {
      room.people = (Array.isArray(msg.people) ? msg.people : []).slice(0, NET.maxGuests + 1).map((n) => cleanName(n));
      room.mode = msg.mode === "divisi" ? "divisi" : "insieme";
      room.map = mapById(msg.map).id;
      room.play = msg.play === "difesa" ? "difesa" : "tdm";
      room.onChange?.();
    } else if (msg.k === "start") {
      if (room.onStart) room.onStart(msg);
      else early = [msg];
    } else if (game) game.message(msg);
    else if (early.length && early.length < 400) early.push(msg);
  }
  room.ready = () => {
    const waiting = early;
    early = [];
    waiting.forEach(receive);
  };
  return room;
}
