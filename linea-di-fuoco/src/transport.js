import { NET } from "./config.js";
import { hostRelay, joinRelay } from "./relay.js";

// Collegamento diretto tra dispositivi (WebRTC) con PeerJS. Il server pubblico di PeerJS serve solo
// a far incontrare i due dispositivi: i dati della partita passano direttamente tra loro.
// PeerJS si scarica solo quando si crea o si cerca una stanza.
// Se la via diretta non va, i messaggi passano dal ripetitore cifrato.

const TEXT = {
  "peer-unavailable": "Stanza non trovata: controlla il codice e che la stanza sia ancora aperta.",
  "browser-incompatible": "Questo browser non permette il collegamento diretto.",
  network: "Il server di collegamento non risponde. Controlla internet e riprova.",
  timeout: "Non riesco a collegarmi all'altro dispositivo. Provate a usare la stessa wifi.",
};

function problem(type) {
  const err = new Error(TEXT[type] || TEXT.network);
  err.code = type === "unavailable-id" ? "taken" : type;
  return err;
}

async function openPeer(id) {
  const { Peer } = await import("peerjs");
  const peer = id ? new Peer(id, NET.peer) : new Peer(NET.peer);
  return new Promise((resolve, reject) => {
    const fail = (type) => {
      clearTimeout(timer);
      peer.destroy();
      reject(problem(type));
    };
    const timer = setTimeout(() => fail("network"), NET.connectTimeout * 1000);
    peer.once("open", () => {
      clearTimeout(timer);
      peer.off("error", onError);
      resolve(peer);
    });
    const onError = (err) => fail(err.type);
    peer.on("error", onError);
  });
}

function wrap(conn) {
  let closed = false;
  const link = {
    onMessage: null,
    onClose: null,
    send(msg) {
      if (!closed && conn.open) conn.send(msg);
    },
    backlog: () => conn.dataChannel?.bufferedAmount || 0,
    close() {
      closed = true;
      conn.close();
    },
  };
  const gone = () => {
    if (closed) return;
    closed = true;
    link.onClose?.();
  };
  conn.on("data", (msg) => !closed && link.onMessage?.(msg));
  conn.on("close", gone);
  conn.on("error", (err) => console.warn("Collegamento:", err.type || err.message));
  return link;
}

function relayConn(ch, relay) {
  let closed = false, onMessage = null, onClose = null;
  const queue = [];
  ch.on("data", (m) => {
    if (onMessage) onMessage(m);
    else queue.push(m);
  });
  ch.on("close", () => {
    if (closed) return;
    closed = true;
    relay?.destroy();
    onClose?.();
  });
  return {
    get onMessage() { return onMessage; },
    set onMessage(f) {
      onMessage = f;
      if (f) queue.splice(0).forEach(f);
    },
    get onClose() { return onClose; },
    set onClose(f) { onClose = f; },
    send(r) {
      if (!closed && ch.open) ch.send(r);
    },
    backlog() { return 0; },
    close() {
      if (closed) return;
      closed = true;
      ch.close();
      relay?.destroy();
    },
  };
}

export const peerTransport = {
  async listen(id, onLink) {
    const relay = hostRelay(id, (ch) => onLink(relayConn(ch)));
    let peer = null, closed = false;
    try {
      peer = await openPeer(id);
    } catch (err) {
      if (err.code === "taken") {
        relay.destroy();
        throw err;
      }
      try {
        await relay.ready;
      } catch {
        relay.destroy();
        throw err;
      }
      return {
        close() {
          if (closed) return;
          closed = true;
          relay.destroy();
        },
      };
    }
    peer.on("connection", (conn) => {
      const link = wrap(conn);
      if (conn.open) onLink(link);
      else conn.once("open", () => onLink(link));
    });
    peer.on("disconnected", () => setTimeout(() => !closed && !peer.destroyed && peer.disconnected && peer.reconnect(), 3000));
    peer.on("error", (err) => console.warn("Stanza:", err.type));
    return {
      close() {
        closed = true;
        setTimeout(() => peer.destroy(), 500);
        relay.destroy();
      },
    };
  },

  async connect(id) {
    const forced = /[?&]ripetitore=1/.test(location.search);
    return new Promise((resolve, reject) => {
      let done = false, directError = forced ? "rete" : null, relayError = null, relay = null, peer = null, soon = null, limit = null;
      const clear = () => {
        clearTimeout(soon);
        clearTimeout(limit);
      };
      const fail = () => {
        if (done || !directError || !relayError) return;
        done = true;
        clear();
        peer?.destroy();
        relay?.destroy();
        reject(problem(directError === "peer-unavailable" ? "peer-unavailable" : "timeout"));
      };
      const startRelay = () => {
        if (relay || done) return;
        relay = joinRelay(id);
        relay.ready.then((ch) => {
          if (done) return relay.destroy();
          done = true;
          clear();
          peer?.destroy();
          resolve(relayConn(ch, relay));
        }, (err) => {
          relayError = err.message;
          fail();
        });
      };
      const directFailed = (why) => {
        if (done || directError) return;
        directError = why;
        peer?.destroy();
        startRelay();
        fail();
      };
      if (forced) return startRelay();
      soon = setTimeout(startRelay, 2500);
      limit = setTimeout(() => directFailed("timeout"), 9000);
      openPeer(null).then((opened) => {
        if (done || directError) {
          opened.destroy();
          return;
        }
        peer = opened;
        const conn = peer.connect(id, { reliable: true, serialization: "json" });
        const link = wrap(conn);
        const closeLink = link.close;
        link.close = () => {
          closeLink();
          peer.destroy();
        };
        conn.once("open", () => {
          if (done) return;
          done = true;
          clear();
          relay?.destroy();
          resolve(link);
        });
        peer.on("error", (err) => directFailed(err.type));
      }, (err) => directFailed(err.code === "peer-unavailable" ? "peer-unavailable" : "network"));
    });
  },
};
