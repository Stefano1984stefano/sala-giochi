// Comodità comuni: schermo sempre acceso, rientro nella stanza, invito con QR.
import qrcode from 'qrcode-generator';

let wanted = false, lock = null;
async function acquire() {
  if (!wanted || lock || document.visibilityState !== 'visible') return;
  try {
    lock = await navigator.wakeLock?.request('screen');
    lock?.addEventListener('release', () => { lock = null; });
    if (!wanted) { lock?.release(); lock = null; }
  } catch { /* il telefono non lo permette (es. risparmio batteria) */ }
}
export function keepAwake(on) {
  wanted = on;
  if (on) acquire(); else { lock?.release().catch(() => {}); lock = null; }
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', acquire);
  document.addEventListener('pointerdown', acquire);
}

export function showQr(container, url) {
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  const n = qr.getModuleCount(), quiet = 3, px = 5;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = (n + quiet * 2) * px;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#000';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) g.fillRect((x + quiet) * px, (y + quiet) * px, px, px);
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Codice QR per entrare nella stanza');
  canvas.className = 'qr';
  container.replaceChildren(canvas);
}

const LIFE = 30 * 60 * 1000;
/** Ricorda l'ultima stanza e mostra nel menu il bottone «Rientra» (un tocco). */
export function rejoinButton(key, onRejoin) {
  const name = `${key}-ultima`;
  const load = () => {
    try {
      const last = JSON.parse(localStorage.getItem(name));
      return last && Date.now() - last.t < LIFE ? last : null;
    } catch { return null; }
  };
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'rejoin';
  button.hidden = true;
  button.onclick = () => { const last = load(); if (last) onRejoin(last.code, last.id); };
  document.getElementById('create').before(button);
  const refresh = () => {
    const last = load();
    button.hidden = !last;
    if (last) button.textContent = `↩ Rientra nella stanza ${last.code}`;
  };
  refresh();
  return {
    refresh,
    remember(code, id) { try { localStorage.setItem(name, JSON.stringify({ code, id, t: Date.now() })); } catch { /* niente */ } },
    forget() { try { localStorage.removeItem(name); } catch { /* niente */ } refresh(); },
  };
}
