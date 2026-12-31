// Adattatore PeerJS. Usa il server di segnalazione pubblico di PeerJS;
// per le prove locali si può cambiare con VITE_PEER_HOST / VITE_PEER_PORT.
import { Peer } from 'peerjs';
import { hostRelay, joinRelay } from './relay.js';
import { makeCode } from './protocol.js';
import { PEER_PREFIX } from '../config.js';

const env = import.meta.env;
const options = env.VITE_PEER_HOST
  ? { host: env.VITE_PEER_HOST, port: Number(env.VITE_PEER_PORT), path: '/', secure: false }
  : { config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }] } };

function wrap(dc) {
  let closed = false;
  const closers = [];
  const queue = [];
  let handler = null;
  const close = () => {
    if (closed) return;
    closed = true;
    closers.forEach((f) => f());
    try { dc.close(); } catch { /* già chiuso */ }
  };
  // I messaggi grandi (disegni) viaggiano a pezzi: un canale dati ha un limite per messaggio.
  let parts = [];
  const receive = (d) => {
    if (d?.type === 'chunk') {
      parts.push(d.d);
      if (!d.last) return;
      const text = parts.join('');
      parts = [];
      try { d = JSON.parse(text); } catch { return; }
    }
    if (handler) handler(d); else queue.push(d);
  };
  dc.on('data', receive);
  dc.on('close', close);
  dc.on('error', close);
  dc.on('iceStateChanged', (s) => { if (s === 'failed' || s === 'closed') close(); });
  // Un telefono bloccato o fuori campo non sempre chiude il canale: controllo il battito.
  let last = Date.now();
  dc.on('data', () => { last = Date.now(); });
  const beat = setInterval(() => {
    if (closed) return clearInterval(beat);
    if (Date.now() - last > 8000) return close();
    if (dc.open) dc.send({ type: 'beat' });
  }, 1500);
  return {
    send: (m) => {
      if (closed || !dc.open) return;
      // Le fotografie vecchie non si accodano: con la linea piena si saltano.
      if (m?.type === 'view' && dc.dataChannel?.bufferedAmount > 8000) return false;
      const text = JSON.stringify(m);
      if (text.length <= 12000) return dc.send(m);
      for (let i = 0; i < text.length; i += 12000) {
        dc.send({ type: 'chunk', d: text.slice(i, i + 12000), last: i + 12000 >= text.length });
      }
    },
    close,
    onMessage: (f) => { handler = f; queue.splice(0).forEach(f); },
    onClose: (f) => closers.push(f),
  };
}

export function createRoom(onConnection, attempt = 0) {
  return new Promise((resolve, reject) => {
    const code = makeCode();
    // La stanza ascolta sia sulla via diretta (PeerJS) sia sul ripetitore.
    const relay = hostRelay(PEER_PREFIX + code, (ch) => onConnection(wrap(ch)));
    const peer = new Peer(PEER_PREFIX + code, options);
    let done = false;
    const destroy = () => { peer.destroy(); relay.destroy(); };
    const ok = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({ code, destroy });
    };
    const ko = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      destroy();
      reject(new Error('rete'));
    };
    // Se PeerJS non risponde, basta il ripetitore.
    const onlyRelay = () => relay.ready.then(ok, ko);
    const timer = setTimeout(onlyRelay, 6000);
    peer.on('open', ok);
    peer.on('connection', (dc) => dc.on('open', () => onConnection(wrap(dc))));
    peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => !peer.destroyed && peer.reconnect(), 1000); });
    peer.on('error', (e) => {
      if (done) return;
      if (e.type === 'unavailable-id' && attempt < 5) {
        done = true;
        clearTimeout(timer);
        destroy();
        createRoom(onConnection, attempt + 1).then(resolve, reject);
      } else onlyRelay();
    });
  });
}

export const RELAY_AFTER = 2500; // ms: poi si prova anche il ripetitore
export const DIRECT_LIMIT = 9000;

export function joinRoom(code) {
  return new Promise((resolve, reject) => {
    // ?ripetitore=1 nell'indirizzo forza il ripetitore (utile per le prove).
    const forced = /[?&]ripetitore=1/.test(globalThis.location?.search ?? '');
    let done = false, directError = forced ? 'rete' : null, relayError = null, relay = null, peer = null;
    let soon = null, limit = null;
    const clear = () => { clearTimeout(soon); clearTimeout(limit); };
    const check = () => {
      if (done || !directError || !relayError) return;
      done = true;
      clear();
      peer?.destroy();
      relay?.destroy();
      reject(new Error(directError === 'non-trovata' ? 'non-trovata' : 'rete'));
    };
    const startRelay = () => {
      if (relay || done) return;
      relay = joinRelay(PEER_PREFIX + code);
      relay.ready.then((ch) => {
        if (done) return relay.destroy();
        done = true;
        clear();
        peer?.destroy();
        resolve({ conn: wrap(ch), destroy: () => relay.destroy() });
      }, (e) => { relayError = e.message; check(); });
    };
    const directFailed = (why) => {
      if (done || directError) return;
      directError = why;
      peer?.destroy();
      startRelay();
      check();
    };
    if (forced) return startRelay();
    soon = setTimeout(startRelay, RELAY_AFTER);
    limit = setTimeout(() => directFailed('rete'), DIRECT_LIMIT);
    peer = new Peer(options);
    peer.on('error', (e) => directFailed(e.type === 'peer-unavailable' ? 'non-trovata' : 'rete'));
    peer.on('open', () => {
      if (done || directError) return;
      const dc = peer.connect(PEER_PREFIX + code, { reliable: true, serialization: 'json' });
      dc.on('open', () => {
        if (done) return;
        done = true;
        clear();
        relay?.destroy();
        resolve({ conn: wrap(dc), destroy: () => peer.destroy() });
      });
    });
  });
}
