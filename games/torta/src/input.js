// Tastiera (WASD / frecce / spazio) e comandi touch (levetta + tasto salto).
export function createInput({ stickZone, stick, knob, jumpButton }) {
  const keys = new Set();
  let jumpQueued = false;
  let touch = { x: 0, z: 0 };
  let pointer = null;
  let origin = { x: 0, y: 0 };

  const typing = (e) => e.target instanceof HTMLInputElement;
  addEventListener('keydown', (e) => {
    if (typing(e) || !document.body.classList.contains('playing')) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.code === 'Space' && !e.repeat) jumpQueued = true;
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));

  const reset = () => {
    keys.clear(); pointer = null; touch = { x: 0, z: 0 }; jumpQueued = false;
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

  return {
    reset,
    read() {
      const has = (...c) => c.some((k) => keys.has(k));
      const x = (has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0) + touch.x;
      const z = (has('KeyW', 'ArrowUp') ? 1 : 0) - (has('KeyS', 'ArrowDown') ? 1 : 0) + touch.z;
      return { x: Math.max(-1, Math.min(1, x)), z: Math.max(-1, Math.min(1, z)) };
    },
    takeJump() { const j = jumpQueued; jumpQueued = false; return j; },
  };
}
