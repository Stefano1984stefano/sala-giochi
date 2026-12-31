// Ripetitore di riserva. Se due dispositivi non riescono a parlarsi direttamente
// (WebRTC), i messaggi passano da un broker MQTT pubblico su WebSocket.
// Sono cifrati da dispositivo a dispositivo (ECDH + AES-GCM): il broker non li legge.
const env = import.meta.env ?? {};
export const BROKERS = env.VITE_RELAY_URLS
  ? env.VITE_RELAY_URLS.split(',')
  : ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt']; // il primo è il preferito
// Pausa minima tra due pacchetti: EMQX scarta quelli oltre circa 10 al secondo.
const gapOf = (url) => (url.includes('emqx') ? 110 : 40);
const PREFER_WAIT = 1500; // quanto aspetto il preferito se risponde prima l'altro

const enc = new TextEncoder(), dec = new TextDecoder();
const randomId = () => Math.random().toString(36).slice(2, 12);
const topicOf = (room, tail) => `salagiochi-ripetitore/v1/${room}/${tail}`;

// ---- MQTT 3.1.1, solo quello che serve (QoS 0) ----
const str = (s) => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
function packet(type, ...parts) {
  const size = parts.reduce((n, p) => n + p.length, 0);
  const head = [type];
  let n = size;
  do { head.push((n % 128) | (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n > 0);
  const out = new Uint8Array(head.length + size);
  out.set(head);
  let at = head.length;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

export function mqtt(url, topic, onMessage, onClose) {
  let ws, ping, over = false, buffer = new Uint8Array(0), ok, ko;
  const ready = new Promise((resolve, reject) => { ok = resolve; ko = reject; });
  ready.catch(() => {});
  const close = () => {
    if (over) return;
    over = true;
    clearInterval(ping);
    ko(new Error('rete'));
    try { ws.close(); } catch { /* già chiuso */ }
    onClose?.();
  };
  const raw = (bytes) => { if (!over && ws.readyState === 1) ws.send(bytes); };
  const handle = (type, body) => {
    if (type === 2) {
      if (body[1] !== 0) return close();
      raw(packet(0x82, [0, 1], str(topic), [0]));
    } else if (type === 9) ok();
    else if (type === 3) {
      const n = (body[0] << 8) | body[1];
      onMessage(dec.decode(body.subarray(2 + n)));
    }
  };
  const feed = (chunk) => {
    const all = new Uint8Array(buffer.length + chunk.length);
    all.set(buffer);
    all.set(chunk, buffer.length);
    buffer = all;
    for (;;) {
      let size = 0, mult = 1, i = 1;
      for (;;) {
        if (i >= buffer.length) return;
        const b = buffer[i++];
        size += (b & 127) * mult;
        mult *= 128;
        if (!(b & 128)) break;
        if (i > 4) return close();
      }
      if (buffer.length < i + size) return;
      const type = buffer[0] >> 4;
      const body = buffer.slice(i, i + size);
      buffer = buffer.slice(i + size);
      handle(type, body);
    }
  };
  try {
    ws = new WebSocket(url, 'mqtt');
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => {
      raw(packet(0x10, str('MQTT'), [4, 2, 0, 60], str(`sg${randomId()}`)));
      ping = setInterval(() => raw(packet(0xc0)), 25000);
    };
    ws.onmessage = (e) => feed(new Uint8Array(e.data));
    ws.onerror = close;
    ws.onclose = close;
  } catch { queueMicrotask(close); }
  return {
    ready,
    publish: (to, text) => raw(packet(0x30, str(to), enc.encode(text))),
    close,
  };
}

// ---- cifratura ----
const toB64 = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
};
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const curve = { name: 'ECDH', namedCurve: 'P-256' };
async function keyPair() {
  const pair = await crypto.subtle.generateKey(curve, false, ['deriveKey']);
  const pk = toB64(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
  return { pair, pk };
}
async function sharedKey(mine, theirs) {
  const other = await crypto.subtle.importKey('raw', fromB64(theirs), curve, false, []);
  return crypto.subtle.deriveKey({ name: 'ECDH', public: other }, mine.pair.privateKey,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

// Canale con la stessa forma di un canale dati di PeerJS.
// I messaggi vicini viaggiano insieme; ogni pacchetto è numerato: se ne manca uno
// il canale si chiude e il gioco rientra da solo, invece di restare disallineato.
function channel(key, post, onEnd, gap) {
  const listeners = {};
  let out = Promise.resolve(), into = Promise.resolve();
  let queue = [], timer = null, last = 0, sent = 0, expected = 0;
  const emit = (name, value) => (listeners[name] ?? []).forEach((f) => f(value));
  const flush = () => {
    clearTimeout(timer);
    timer = null;
    if (!queue.length) return;
    let size = 0, count = 0;
    while (count < queue.length && (count === 0 || size + queue[count].length < 40000)) size += queue[count++].length;
    const plain = enc.encode(`{"n":${sent++},"m":[${queue.splice(0, count).join(',')}]}`);
    last = Date.now();
    out = out.then(async () => {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const secret = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain));
      const bytes = new Uint8Array(12 + secret.length);
      bytes.set(iv);
      bytes.set(secret, 12);
      post({ k: 'd', d: toB64(bytes) });
    }).catch(() => {});
    if (queue.length) timer = setTimeout(flush, gap);
  };
  const ch = {
    open: true,
    on: (name, f) => (listeners[name] ??= []).push(f),
    send(message) {
      if (!ch.open) return;
      // Della partita in attesa di partire conta solo l'ultima fotografia.
      const text = JSON.stringify(message), old = message.type === 'view' ? queue.findIndex((q) => q.startsWith('{"type":"view"')) : -1;
      if (old >= 0) queue.splice(old, 1);
      queue.push(text);
      if (timer) return;
      const wait = last + gap - Date.now();
      if (wait <= 0) flush(); else timer = setTimeout(flush, wait);
    },
    receive(text) {
      into = into.then(async () => {
        const bytes = fromB64(text);
        const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, key, bytes.subarray(12));
        const { n, m } = JSON.parse(dec.decode(plain));
        if (!ch.open || n < expected) return;
        if (n > expected) return ch.close();
        expected++;
        for (const message of m) emit('data', message);
      }).catch(() => {});
    },
    close(tell = true) {
      if (!ch.open) return;
      while (queue.length) flush();
      clearTimeout(timer);
      ch.open = false;
      out = out.then(() => { if (tell) post({ k: 'bye' }); onEnd(); });
      emit('close');
    },
  };
  return ch;
}

const parse = (text) => { try { return JSON.parse(text); } catch { return null; } };

/** Lato di chi crea la stanza: ascolta su tutti i broker. */
export function hostRelay(room, onChannel) {
  let alive = true, readyOk, readyKo;
  const ready = new Promise((resolve, reject) => { readyOk = resolve; readyKo = reject; });
  ready.catch(() => {});
  const giveUp = setTimeout(() => readyKo(new Error('rete')), 10000);
  const guests = new Map(); // `${broker}|${ospite}` -> {pk, reply, key, ch}
  const links = [];

  BROKERS.forEach((url, n) => {
    const open = () => {
      if (!alive) return;
      let link;
      const onMessage = async (text) => {
        const m = parse(text);
        if (!alive || !m || typeof m.c !== 'string' || m.c.length > 20) return;
        const id = `${n}|${m.c}`;
        const answer = (body) => link.publish(topicOf(room, `g/${m.c}`), JSON.stringify(body));
        let g = guests.get(id);
        if (m.k === 'hi' && typeof m.pk === 'string') {
          if (!g) {
            if (guests.size >= 40) return;
            g = { pk: m.pk };
            guests.set(id, g);
            g.setup = keyPair().then(async (mine) => { g.key = await sharedKey(mine, m.pk); g.reply = mine.pk; });
            g.setup.catch(() => guests.delete(id));
          }
          if (g.pk !== m.pk) return;
          await g.setup.catch(() => {});
          if (g.reply) answer({ k: 'ok', pk: g.reply });
        } else if (g && m.k === 'd' && typeof m.d === 'string' && g.key) {
          // Il canale nasce al primo messaggio: così chi poi sceglie la via diretta non lascia fantasmi.
          if (!g.ch) {
            g.ch = channel(g.key, answer, () => guests.delete(id), gapOf(url));
            onChannel(g.ch);
          }
          g.ch.receive(m.d);
        } else if (g && m.k === 'bye') {
          g.ch?.close(false);
          guests.delete(id);
        }
      };
      link = mqtt(url, topicOf(room, 'h'), onMessage, () => {
        for (const [id, g] of guests) if (id.startsWith(`${n}|`)) { g.ch?.close(false); guests.delete(id); }
        if (alive) setTimeout(open, 2000);
      });
      links[n] = link;
      link.ready.then(() => { clearTimeout(giveUp); readyOk(); }, () => {});
    };
    open();
  });

  return {
    ready,
    destroy() {
      if (!alive) return;
      alive = false;
      clearTimeout(giveUp);
      for (const g of guests.values()) g.ch?.close();
      // Lascio partire i saluti prima di chiudere.
      setTimeout(() => links.forEach((l) => l?.close()), 300);
    },
  };
}

/** Lato di chi entra: bussa su tutti i broker e tiene il primo che risponde. */
export function joinRelay(room, timeout = 8000) {
  const me = randomId();
  const links = [];
  let done = false, reached = false, winner = null, chosen = null, knock = null, timer = null, fallback = null, resolve, reject;
  const answers = new Map(); // broker -> chiave pubblica di chi ha creato la stanza
  const ready = new Promise((a, b) => { resolve = a; reject = b; });
  ready.catch(() => {});
  const stop = (why) => {
    clearInterval(knock);
    clearTimeout(timer);
    clearTimeout(fallback);
    if (why && !done) { done = true; reject(new Error(why)); }
  };
  const destroy = () => {
    stop('rete');
    if (chosen?.open) {
      chosen.close();
      setTimeout(() => links.forEach((l) => l.close()), 300);
    } else links.forEach((l) => l.close());
  };

  timer = setTimeout(() => { stop(reached ? 'non-trovata' : 'rete'); destroy(); }, timeout);
  keyPair().then((mine) => {
    if (done) return;
    const hello = JSON.stringify({ c: me, k: 'hi', pk: mine.pk });
    const pick = async (n) => {
      if (winner || done) return;
      const link = links[n];
      winner = link;
      const key = await sharedKey(mine, answers.get(n)).catch(() => null);
      if (!key || done) return;
      done = true;
      stop();
      chosen = channel(key, (body) => link.publish(topicOf(room, 'h'), JSON.stringify({ c: me, ...body })), () => {}, gapOf(BROKERS[n]));
      links.forEach((l) => l !== link && l.close());
      resolve(chosen);
    };
    BROKERS.forEach((url, n) => {
      const link = mqtt(url, topicOf(room, `g/${me}`), (text) => {
        const m = parse(text);
        if (!m) return;
        if (m.k === 'ok' && !winner && !done) {
          answers.set(n, m.pk);
          if (n === 0) pick(0); else fallback ??= setTimeout(() => pick(n), PREFER_WAIT);
        } else if (link === winner && chosen) {
          if (m.k === 'd' && typeof m.d === 'string') chosen.receive(m.d);
          else if (m.k === 'bye') chosen.close(false);
        }
      }, () => { if (link === winner) chosen?.close(false); });
      links[n] = link;
      link.ready.then(() => { reached = true; if (!winner) link.publish(topicOf(room, 'h'), hello); }, () => {});
    });
    knock = setInterval(() => {
      if (!winner) links.forEach((l) => l.publish(topicOf(room, 'h'), hello));
    }, 800);
  }).catch(() => { stop('rete'); destroy(); });

  return { ready, destroy };
}
