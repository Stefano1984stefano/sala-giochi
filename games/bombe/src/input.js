// Tastiera (WASD / frecce / spazio) e comandi touch (levetta + tasto salto).
export function createInput({ stickZone, stick, knob, jumpButton, boomButton, pad }) {
  const keys = new Set();
  let jumpQueued = false, boomQueued = false;
  let held = { x: 0, z: 0 }, padPointer = null;
  let touch = { x: 0, z: 0 };
  let pointer = null;
  let origin = { x: 0, y: 0 };

  const typing = (e) => e.target instanceof HTMLInputElement;
  addEventListener('keydown', (e) => {
    if (typing(e) || !document.body.classList.contains('playing')) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.code === 'Space' && !e.repeat) jumpQueued = true;
    if (['KeyE', 'ShiftLeft', 'ShiftRight'].includes(e.code) && !e.repeat) boomQueued = true;
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));

  const reset = () => {
    keys.clear(); pointer = null; touch = { x: 0, z: 0 }; jumpQueued = false; boomQueued = false;
    padPointer = null; held = { x: 0, z: 0 }; paint();
    stick.classList.remove('on'); knob.style.transform = '';
  };
  addEventListener('blur', reset);

  const move = (e) => {
    if (e.pointerId !== pointer) return;
    let dx = e.clientX - origin.x, dy = e.clientY - origin.y;
    const len = Math.hypot(dx, dy), max = 55;
    if (len > max) { dx *= max / len; dy *= max / len; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const dead = Math.hypot(dx, dy) < 8;
    touch = dead ? { x: 0, z: 0 } : { x: dx / max, z: -dy / max };
  };
  // Croce: il pollice può scivolare da una freccia all'altra senza staccarsi.
  function paint() { pad.dataset.dir = held.x > 0 ? 'right' : held.x < 0 ? 'left' : held.z > 0 ? 'up' : held.z < 0 ? 'down' : ''; }
  const aim = (e) => {
    const r = pad.getBoundingClientRect();
    const dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2;
    if (Math.hypot(dx, dy) < r.width * 0.09) held = { x: 0, z: 0 };
    else held = Math.abs(dx) > Math.abs(dy) ? { x: Math.sign(dx), z: 0 } : { x: 0, z: -Math.sign(dy) };
    paint();
  };
  const lift = (e) => { if (e.pointerId === padPointer) { padPointer = null; held = { x: 0, z: 0 }; paint(); } };
  pad.addEventListener('pointerdown', (e) => { e.preventDefault(); if (padPointer !== null) return; padPointer = e.pointerId; pad.setPointerCapture(e.pointerId); aim(e); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === padPointer) aim(e); });
  pad.addEventListener('pointerup', lift);
  pad.addEventListener('pointercancel', lift);
  boomButton.addEventListener('pointerdown', (e) => { e.preventDefault(); boomQueued = true; });

  stickZone.addEventListener('pointerdown', (e) => {
    if (pointer !== null || document.body.classList.contains('cross')) return;
    pointer = e.pointerId;
    origin = { x: e.clientX, y: e.clientY };
    stick.style.left = `${e.clientX}px`;
    stick.style.top = `${e.clientY}px`;
    stick.classList.add('on');
    stickZone.setPointerCapture(e.pointerId);
  });
  stickZone.addEventListener('pointermove', move);
  const end = (e) => {
    if (e.pointerId !== pointer) return;
    pointer = null; touch = { x: 0, z: 0 };
    stick.classList.remove('on'); knob.style.transform = '';
  };
  stickZone.addEventListener('pointerup', end);
  stickZone.addEventListener('pointercancel', end);
  jumpButton.addEventListener('pointerdown', (e) => { e.preventDefault(); jumpQueued = true; });

  return {
    reset,
    read() {
      const has = (...c) => c.some((k) => keys.has(k));
      const x = (has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0) + touch.x + held.x;
      const z = (has('KeyW', 'ArrowUp') ? 1 : 0) - (has('KeyS', 'ArrowDown') ? 1 : 0) + touch.z + held.z;
      return { x: Math.max(-1, Math.min(1, x)), z: Math.max(-1, Math.min(1, z)) };
    },
    takeJump() { const j = jumpQueued; jumpQueued = false; return j; },
    takeBoom() { const b = boomQueued; boomQueued = false; return b; },
    takePower() { const u = powerQueued; return u; },
  };
}
