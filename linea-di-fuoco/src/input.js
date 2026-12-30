export function createInput(canvas, touchRoot) {
  const keys = new Set();
  const tapped = new Set();
  const mouse = { dx: 0, dy: 0, down: false, ads: false, locked: false };
  const touch = {
    active: false,
    moveX: 0,
    moveY: 0,
    lookDX: 0,
    lookDY: 0,
    fire: false,
    ads: false,
    jump: false,
    crouch: false,
    crouchTap: false,
    reload: false,
    grenade: false,
    tactical: false,
    swap: false,
    sprint: false,
    score: false,
    pause: false,
    streak: false,
  };

  const stick = touchRoot.querySelector("#stick");
  const knob = touchRoot.querySelector("#knob");
  const lookZone = touchRoot.querySelector("#look-zone");

  let stickId = null;
  let lookId = null;
  let stickOrigin = { x: 0, y: 0 };
  let lookLast = { x: 0, y: 0 };

  function onKey(e, down) {
    // Mentre si scrive un nome o un codice i tasti non sono comandi di gioco.
    if (e.target?.tagName === "INPUT") return;
    const k = e.code;
    if (["Space", "Tab", "KeyW", "KeyA", "KeyS", "KeyD", "KeyC", "KeyZ", "KeyR", "KeyG", "KeyF", "KeyQ", "Digit1", "Digit2", "Digit3", "Digit4", "ShiftLeft"].includes(k)) {
      e.preventDefault();
    }
    if (down) {
      if (!keys.has(k)) tapped.add(k);
      keys.add(k);
    } else keys.delete(k);
  }

  window.addEventListener("keydown", (e) => onKey(e, true));
  window.addEventListener("keyup", (e) => onKey(e, false));

  canvas.addEventListener("mousedown", (e) => {
    if (e.button === 0) mouse.down = true;
    if (e.button === 2) mouse.ads = true;
  });
  window.addEventListener("mouseup", (e) => {
    if (e.button === 0) mouse.down = false;
    if (e.button === 2) mouse.ads = false;
  });
  window.addEventListener("mousemove", (e) => {
    if (!mouse.locked) return;
    mouse.dx += e.movementX || 0;
    mouse.dy += e.movementY || 0;
  });
  document.addEventListener("pointerlockchange", () => {
    mouse.locked = document.pointerLockElement === canvas;
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  function setStick(x, y) {
    const max = 46;
    const dx = x - stickOrigin.x;
    const dy = y - stickOrigin.y;
    const len = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(max, len);
    const nx = (dx / len) * clamped;
    const ny = (dy / len) * clamped;
    knob.style.transform = `translate(${nx}px, ${ny}px)`;
    touch.moveX = nx / max;
    touch.moveY = -ny / max;
    touch.sprint = touch.moveY > 0.92;
  }

  function clearStick() {
    stickId = null;
    touch.moveX = 0;
    touch.moveY = 0;
    touch.sprint = false;
    knob.style.transform = "translate(0px, 0px)";
  }

  stick.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    stick.setPointerCapture(e.pointerId);
    stickId = e.pointerId;
    const rect = stick.getBoundingClientRect();
    stickOrigin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    touch.active = true;
    setStick(e.clientX, e.clientY);
  });
  stick.addEventListener("pointermove", (e) => {
    if (e.pointerId !== stickId) return;
    setStick(e.clientX, e.clientY);
  });
  stick.addEventListener("pointerup", (e) => {
    if (e.pointerId === stickId) clearStick();
  });
  stick.addEventListener("pointercancel", (e) => {
    if (e.pointerId === stickId) clearStick();
  });

  lookZone.addEventListener("pointerdown", (e) => {
    if (e.target !== lookZone) return;
    e.preventDefault();
    lookZone.setPointerCapture(e.pointerId);
    lookId = e.pointerId;
    lookLast = { x: e.clientX, y: e.clientY };
    touch.active = true;
  });
  lookZone.addEventListener("pointermove", (e) => {
    if (e.pointerId !== lookId) return;
    touch.lookDX += e.clientX - lookLast.x;
    touch.lookDY += e.clientY - lookLast.y;
    lookLast = { x: e.clientX, y: e.clientY };
  });
  const endLook = (e) => {
    if (e.pointerId === lookId) lookId = null;
  };
  lookZone.addEventListener("pointerup", endLook);
  lookZone.addEventListener("pointercancel", endLook);

  function hold(id, prop) {
    const el = touchRoot.querySelector(id);
    const start = (e) => {
      e.preventDefault();
      e.stopPropagation();
      touch.active = true;
      touch[prop] = true;
    };
    const end = (e) => {
      e.preventDefault();
      touch[prop] = false;
    };
    el.addEventListener("pointerdown", start);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("pointerleave", end);
  }

  function tap(id, prop) {
    const el = touchRoot.querySelector(id);
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      touch.active = true;
      touch[prop] = true;
    });
  }

  hold("#btn-fire", "fire");
  hold("#btn-ads", "ads");
  hold("#btn-crouch", "crouch");
  // Ricorda anche il tocco più breve di un fotogramma (serve alla scivolata).
  tap("#btn-crouch", "crouchTap");
  tap("#btn-jump", "jump");
  tap("#btn-reload", "reload");
  tap("#btn-nade", "grenade");
  tap("#btn-tac", "tactical");
  tap("#btn-swap", "swap");
  tap("#btn-score", "score");
  tap("#btn-pause", "pause");
  tap("#btn-streak", "streak");

  function consumeLook() {
    const out = { dx: mouse.dx + touch.lookDX, dy: mouse.dy + touch.lookDY };
    mouse.dx = 0;
    mouse.dy = 0;
    touch.lookDX = 0;
    touch.lookDY = 0;
    return out;
  }

  function consumeTap(prop) {
    const value = touch[prop];
    touch[prop] = false;
    return value;
  }

  function pressed(code) {
    return keys.has(code);
  }

  function consumeKey(code) {
    if (!tapped.has(code)) return false;
    tapped.delete(code);
    return true;
  }

  return {
    keys,
    mouse,
    touch,
    consumeLook,
    consumeTap,
    consumeKey,
    pressed,
    requestLock() {
      if (touch.active) return;
      canvas.requestPointerLock?.();
    },
    exitLock() {
      if (document.pointerLockElement) document.exitPointerLock();
    },
    wantsTouchUi() {
      return touch.active || window.matchMedia("(pointer: coarse)").matches;
    },
    endFrame() {
      tapped.clear();
    },
  };
}
