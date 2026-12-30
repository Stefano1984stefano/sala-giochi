// Disegni dei minigiochi su un quadrato 1000x1000.
import { COLORS } from './comune/protocol.js';
import { HOLES, CATCH_Y, BLOCK_H, ANIMALS, BUTTONS, COUNT_SHOW, COUNT_TURN } from './local.js';
import { PUCK, PADDLE, GOAL, SIDES, TURN } from './hockey.js';

const INK = '#1d1b3a';
export function createRenderer(canvas) {
  const g = canvas.getContext('2d');
  const circle = (x, y, r, fill, line = 8) => {
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = fill; g.fill();
    if (line) { g.lineWidth = line; g.strokeStyle = INK; g.stroke(); }
  };
  const box = (x, y, w, h, r, fill, line = 8) => {
    g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill();
    if (line) { g.lineWidth = line; g.strokeStyle = INK; g.stroke(); }
  };
  const text = (s, x, y, size, color = '#fff', outline = true) => {
    g.font = `900 ${size}px system-ui, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (outline) { g.lineWidth = size * 0.18; g.lineJoin = 'round'; g.strokeStyle = INK; g.strokeText(s, x, y); }
    g.fillStyle = color; g.fillText(s, x, y);
  };
  const emoji = (s, x, y, size) => text(s, x, y, size, '#000', false);
  const fill = (top, bottom) => {
    const gr = g.createLinearGradient(0, 0, 0, 1000);
    gr.addColorStop(0, top); gr.addColorStop(1, bottom);
    g.fillStyle = gr; g.fillRect(0, 0, 1000, 1000);
  };
  const eyes = (x, y, d, r) => [-1, 1].forEach((s) => { circle(x + s * d, y, r, '#fff', 4); circle(x + s * d + 3, y + 3, r * 0.5, INK, 0); });
  const buddy = (x, y, color, k = 1) => {
    box(x - 45 * k, y - 10 * k, 90 * k, 90 * k, 30 * k, color);
    circle(x, y - 55 * k, 52 * k, color); eyes(x, y - 62 * k, 20 * k, 13 * k);
    g.beginPath(); g.arc(x, y - 42 * k, 18 * k, 0.15, Math.PI - 0.15); g.lineWidth = 6; g.strokeStyle = INK; g.stroke();
  };

  const scenes = {
    tocca(v, local) {
      const { state, mine } = local;
      const colors = { aspetta: ['#ff6b6b', '#c92a4a'], verde: ['#63e68a', '#1f9d55'], fatto: ['#6ea8ff', '#3b4bb8'], presto: ['#ffb454', '#c2621a'] };
      fill(...colors[state]);
      if (state === 'aspetta') { circle(500, 400, 170, '#fff'); emoji('✋', 500, 410, 190); text('Aspetta…', 500, 700, 110); }
      if (state === 'verde') { circle(500, 420, 230, '#fff'); emoji('👆', 500, 430, 260); text('TOCCA!', 500, 790, 170); }
      if (state === 'fatto') { text(`${mine} ms`, 500, 420, 170, '#ffd23f'); text('Preso!', 500, 620, 90); }
      if (state === 'presto') { emoji('🙈', 500, 380, 250); text('Troppo presto!', 500, 640, 100); }
      text(`Giro ${v.turn + 1} di 6`, 500, 80, 56);
      if (v.previous) v.roster.forEach((p, i) => {
        const a = v.previous[i], x = 1000 / v.roster.length * (i + 0.5);
        circle(x, 890, 30, COLORS[p.color], 6);
        text(!a ? '—' : a.early ? 'presto' : `${a.ms}`, x, 955, 40);
      });
    },
    hockey(v) {
      const mySide = SIDES[v.seat];
      fill('#bfe9ff', '#8fd0ff');
      g.save();
      g.translate(500, 500); g.rotate(TURN[mySide]); g.translate(-500, -500);
      g.strokeStyle = '#ffffff'; g.lineWidth = 10;
      g.beginPath(); g.arc(500, 500, 150, 0, Math.PI * 2); g.stroke();
      SIDES.forEach((side, i) => {
        g.save(); g.translate(500, 500); g.rotate(-TURN[side]); g.translate(-500, -500);
        const p = v.roster[i];
        if (p) { g.fillStyle = COLORS[p.color]; g.fillRect(500 - GOAL / 2, 970, GOAL, 30); }
        g.fillStyle = '#2b3a67'; g.fillRect(0, 978, p ? 500 - GOAL / 2 : 1000, 22);
        if (p) g.fillRect(500 + GOAL / 2, 978, 500 - GOAL / 2, 22);
        g.restore();
      });
      v.paddles.forEach(([x, y], i) => { circle(x, y, PADDLE, COLORS[v.roster[i].color]); circle(x, y, PADDLE * 0.45, '#ffffff66', 6); });
      circle(v.puck[0], v.puck[1], PUCK, '#2b2d55'); circle(v.puck[0] - 8, v.puck[1] - 8, 9, '#ffffff88', 0);
      g.restore();
      v.roster.forEach((p, i) => text(String(v.scores[i]), 400 + (i % 4) * 66, 500, 56, COLORS[p.color]));
    },
    fune(v) {
      fill('#8fd8ff', '#dff6ff');
      g.fillStyle = '#6cc36a'; g.fillRect(0, 640, 1000, 360);
      g.fillStyle = '#8a5a34'; g.beginPath(); g.ellipse(500, 700, 110, 45, 0, 0, Math.PI * 2); g.fill();
      const off = v.pos * 140;
      g.strokeStyle = '#b07a3c'; g.lineWidth = 26; g.beginPath(); g.moveTo(60 + off, 560); g.lineTo(940 + off, 560); g.stroke();
      box(480 + off, 520, 40, 80, 8, '#ff5a5f');
      v.roster.forEach((p, i) => {
        const left = i % 2 === 0, k = Math.floor(i / 2);
        const x = (left ? 300 - k * 130 : 700 + k * 130) + off;
        buddy(x, 540 + ((v.pulls[i] % 2) * 14), COLORS[p.color]);
        if (i === v.seat) emoji('⬇️', x, 370, 70);
      });
      text(`${v.wins[0]}  –  ${v.wins[1]}`, 500, 130, 130, '#ffd23f');
      text(v.seat % 2 === 0 ? '⬅ Tu tiri a sinistra' : 'Tu tiri a destra ➡', 500, 260, 54);
      text('TIRA! Dito in giù, ancora e ancora', 500, 880, 52);
    },
    talpa(v, local) {
      fill('#8be07a', '#4cae4c');
      const up = local.up();
      HOLES.forEach((h, i) => {
        g.fillStyle = '#5a3a22'; g.beginPath(); g.ellipse(h.x, h.y + 60, 125, 48, 0, 0, Math.PI * 2); g.fill();
        const m = up.find((q) => q.hole === i);
        if (!m) return;
        const y = h.y;
        if (m.kind === 'coniglio') {
          [-35, 35].forEach((dx) => box(h.x + dx - 22, y - 130, 44, 110, 22, '#fff'));
          circle(h.x, y, 82, '#fff'); eyes(h.x, y - 10, 30, 19); circle(h.x, y + 25, 12, '#ff8fab', 0);
        } else {
          circle(h.x, y, 85, m.kind === 'oro' ? '#ffd23f' : '#a9744f'); eyes(h.x, y - 20, 32, 20);
          circle(h.x, y + 20, 24, '#ff8fab', 6); box(h.x - 18, y + 46, 16, 22, 3, '#fff', 4); box(h.x + 2, y + 46, 16, 22, 3, '#fff', 4);
        }
      });
      text(`Punti: ${local.score}`, 500, 80, 80, '#ffd23f');
    },
    stelle(v, local) {
      fill('#1b1e55', '#5b4bb5');
      for (let i = 0; i < 40; i++) circle((i * 263) % 1000, (i * 149) % 900, 3 + (i % 3), '#ffffff55', 0);
      for (const o of local.list) {
        if (o.done || local.t < o.at) continue;
        const y = local.y(o);
        if (o.kind === 'bomba') { circle(o.x, y, 48, '#2b2d55'); eyes(o.x, y, 17, 12); emoji('🔥', o.x + 34, y - 52, 40); }
        else {
          const r = o.kind === 'oro' ? 74 : 52;
          g.beginPath();
          for (let i = 0; i < 10; i++) {
            const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.48 : r;
            g.lineTo(o.x + Math.cos(a) * q, y + Math.sin(a) * q);
          }
          g.closePath(); g.fillStyle = o.kind === 'oro' ? '#ffb000' : '#ffe566'; g.fill(); g.lineWidth = 8; g.strokeStyle = INK; g.stroke();
          if (o.kind === 'oro') text('3', o.x, y + 6, 46);
        }
      }
      buddy(local.x, CATCH_Y + 50, COLORS[v.roster[v.seat].color]);
      box(local.x - 115, CATCH_Y - 40, 230, 55, 20, '#d99152');
      text(`Punti: ${local.score}`, 500, 80, 80, '#ffd23f');
    },
    torre(v, local) {
      fill('#ffd28a', '#ff8f70');
      const n = local.stack.length;
      const base = 920 + Math.max(0, n - 8) * BLOCK_H;
      const sandwich = (x, w, y, i) => {
        box(x - w / 2, y, w, BLOCK_H, 22, '#f3c27a');
        g.fillStyle = ['#5fe08a', '#ff5a5f', '#ffd23f'][i % 3]; g.fillRect(x - w / 2 + 6, y + 28, Math.max(0, w - 12), 14);
      };
      local.stack.forEach((b, i) => sandwich(b.x, b.w, base - (i + 1) * BLOCK_H, i));
      const m = local.moving();
      sandwich(m.x, m.w, base - (n + 1) * BLOCK_H - 70, n);
      box(0, base, 1000, 1000, 0, '#8a5a34', 0);
      text(`Punti: ${local.score}`, 500, 80, 80, '#ffd23f');
    },
    conta(v, local) {
      fill('#9be7d8', '#3fb6c9');
      const { i, turn, asking, local: t, over } = local.now();
      if (over) { emoji('🎉', 500, 420, 250); text(`Punti: ${local.score}`, 500, 680, 100, '#ffd23f'); return; }
      text(`Quanti ${ANIMALS[turn.want]} ?`, 500, 90, 90);
      if (!asking) {
        for (const it of turn.items) emoji(ANIMALS[it.k], it.x + Math.sin(t * 3 + it.y) * 10, it.y + Math.cos(t * 3 + it.x) * 10, 92);
        text(`Conta! ${Math.ceil(COUNT_SHOW - t)}`, 500, 910, 70, '#ffd23f');
      } else {
        emoji('🤔', 500, 420, 230);
        BUTTONS.forEach((b, k) => {
          const n = turn.options[k];
          const color = turn.picked === null ? '#fff' : n === turn.n ? '#5fe08a' : n === turn.picked ? '#ff5a5f' : '#fff';
          box(b.x - 130, b.y - 110, 260, 220, 40, color);
          text(String(n), b.x, b.y + 8, 130, INK, false);
        });
        text(`Giro ${i + 1} di 5 · ${Math.ceil(COUNT_TURN - t)}`, 500, 950, 46);
      }
    },
  };

  return {
    draw(v, local) { scenes[v.id](v, local); },
    idle() { fill('#7b4fd6', '#3a2478'); },
  };
}
