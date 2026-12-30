// Tastiera (WASD / frecce / spazio) e comandi touch (levetta + tasto salto).
export function createInput({ stickZone, stick, knob, jumpButton, powerButton }) {
  const keys = new Set();
  let jumpQueued = false;
  let powerQueued = false;
  let touch = { x: 0, z: 0 };
  let pointer = null;
  let origin = { x: 0, y: 0 };
  let reach = 55, auto = false;

  const typing = (e) => e.target instanceof HTMLInputElement;
  addEventListener('keydown', (e) => {
    if (typing(e) || !document.body.classList.contains('playing')) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.code === 'Space' && !e.repeat) jumpQueued = true;
    if (['KeyE', 'ShiftLeft', 'ShiftRight'].includes(e.code) && !e.repeat) powerQueued = true;
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));

  const reset = () => {
    keys.clear(); pointer = null; touch = { x: 0, z: 0 }; jumpQueued = false; powerQueued = false;
    stick.classList.remove('on'); knob.style.transform = '';
  };
  addEventListener('blur', reset);

  const move = (e) => {
    if (e.pointerId !== pointer) return;
    let dx = e.clientX - origin.x, dy = e.clientY - origin.y;
    const len = Math.hypot(dx, dy), max = reach;
    if (len > max) { dx *= max / len; dy *= max / len; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const dead = Math.hypot(dx, dy) < reach * 0.15;
    touch = dead ? { x: 0, z: 0 } : { x: dx / max, z: -dy / max };
  };
  stickZone.addEventListener('pointerdown', (e) => {
    if (pointer !== null) return;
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
  powerButton.addEventListener('pointerdown', (e) => { e.preventDefault(); powerQueued = true; });

  return {
    reset,
    /** sensitivity: 'bassa' | 'media' | 'alta'; autoRun: si corre da soli, la levetta sterza. */
    configure(sensitivity, autoRun) { reach = { bassa: 80, media: 55, alta: 36 }[sensitivity] ?? 55; auto = !!autoRun; },
    read() {
      const has = (...c) => c.some((k) => keys.has(k));
      const x = (has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0) + touch.x;
      let z = (has('KeyW', 'ArrowUp') ? 1 : 0) - (has('KeyS', 'ArrowDown') ? 1 : 0) + touch.z;
      // Corsa automatica: avanti sempre; levetta o freccia in giù per frenare.
      if (auto) z = z < -0.45 ? z : z < -0.15 ? 0 : 1;
      return { x: Math.max(-1, Math.min(1, x)), z: Math.max(-1, Math.min(1, z)) };
    },
    takeJump() { const j = jumpQueued; jumpQueued = false; return j; },
    takePower() { const u = powerQueued; powerQueued = false; return u; },
  };
}
