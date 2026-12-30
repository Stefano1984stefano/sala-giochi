import { SIZE, CENTER, KINDS, HEROES } from './game.js';
import { COLORS } from './comune/protocol.js';

const ICONS = { caffe: '☕', tripla: '🥿', fetta: '🍰' };

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const smooth = new Map();
  let shouts = [];
  const ease = (key, x, y, k) => {
    let p = smooth.get(key);
    if (!p || Math.hypot(x - p.x, y - p.y) > 150) smooth.set(key, (p = { x, y }));
    else { p.x += (x - p.x) * k; p.y += (y - p.y) * k; }
    return p;
  };
  const emoji = (char, x, y, size) => {
    ctx.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#000';
    ctx.fillText(char, x, y);
  };
  const circle = (x, y, r, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };

  return {
    reset() { smooth.clear(); shouts = []; },
    shout(seat, range, kind) { shouts.push({ seat, range, kind, t: performance.now() }); },
    draw(view, players, me, dt) {
      const px = canvas.clientWidth * (window.devicePixelRatio || 1);
      if (!px || !view) return;
      if (canvas.width !== Math.round(px)) canvas.width = canvas.height = Math.round(px);
      ctx.setTransform(canvas.width / SIZE, 0, 0, canvas.width / SIZE, 0, 0);
      const k = 1 - Math.exp(-dt * 18);
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        ctx.fillStyle = (x + y) % 2 ? '#f6e7c8' : '#efd9ad';
        ctx.fillRect(x * 100, y * 100, 100, 100);
      }
      // la torta: una fetta per ogni vita rimasta
      circle(CENTER, CENTER, 64, '#fff');
      for (let i = 0; i < view.slices; i++) {
        const a = (i / view.max) * Math.PI * 2 - Math.PI / 2;
        ctx.fillStyle = i % 2 ? '#ff8fab' : '#ffb3c6';
        ctx.beginPath(); ctx.moveTo(CENTER, CENTER); ctx.arc(CENTER, CENTER, 56, a, a + Math.PI * 2 / view.max); ctx.fill();
        circle(CENTER + Math.cos(a + 0.31) * 40, CENTER + Math.sin(a + 0.31) * 40, 6, '#d00036');
      }
      for (const [id, kind, x, y] of view.bonus) { circle(x, y, 24, '#ffffffcc'); emoji(ICONS[kind], x, y, 30); void id; }
      const time = performance.now();
      for (const [id, kind, x, y, hp, slow, stun] of view.enemies) {
        const info = KINDS[kind], p = ease(`e${id}`, x, y, k);
        // ombra, saltello e schiacciamento: camminano davvero
        const hop = stun ? 0 : Math.abs(Math.sin(time / (kind === 1 ? 70 : 130) + id));
        ctx.fillStyle = '#0002'; ctx.beginPath(); ctx.ellipse(p.x, p.y + info.r * 0.8, info.r * 0.8, info.r * 0.3, 0, 0, 7); ctx.fill();
        if (slow) circle(p.x, p.y, info.r * 1.1, '#ffffffaa');
        ctx.save();
        ctx.translate(p.x, p.y - hop * info.r * 0.25);
        ctx.rotate(stun ? 0 : Math.sin(time / 130 + id) * 0.14);
        ctx.scale(1 + (1 - hop) * 0.08, 1 - (1 - hop) * 0.08);
        emoji(info.face, 0, 0, info.r * 2.3);
        ctx.restore();
        if (stun) emoji('💫', p.x, p.y - info.r, 24);
        if ((info.hp > 2 || info.boss) && hp < 100) {
          ctx.fillStyle = '#0008'; ctx.fillRect(p.x - info.r, p.y - info.r - 12, info.r * 2, 7);
          ctx.fillStyle = '#d00036'; ctx.fillRect(p.x - info.r, p.y - info.r - 12, info.r * 2 * hp / 100, 7);
        }
      }
      for (const [id, x, y, damage] of view.shots) { const p = ease(`s${id}`, x, y, 0.8); emoji(damage > 1 ? '🥧' : '🥿', p.x, p.y, 28); }
      view.heroes.forEach(([x, y, , , coffee, triple, online, kind, stuck], i) => {
        if (!online) return;
        const p = ease(`h${i}`, x, y, k), color = COLORS[players[i]?.color ?? 0];
        if (i === me) { ctx.strokeStyle = color; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(p.x, p.y, 40, 0, 7); ctx.stroke(); }
        circle(p.x, p.y, 31, color);
        emoji(HEROES[kind].face, p.x, p.y + 2, 46);
        if (stuck) {
          circle(p.x, p.y, 36, '#fff3c4cc');
          emoji('🆘', p.x, p.y - 46, 34);
          ctx.font = 'bold 26px system-ui'; ctx.fillStyle = '#1b1b2f'; ctx.fillText(String(stuck), p.x, p.y);
        }
        if (coffee) emoji('☕', p.x - 30, p.y - 30, 22);
        if (triple) emoji('🥿', p.x + 30, p.y - 30, 22);
        ctx.font = 'bold 20px system-ui'; ctx.fillStyle = '#1b1b2f'; ctx.textAlign = 'center';
        ctx.fillText(players[i]?.name ?? '', p.x, p.y + 48);
      });
      const now = performance.now();
      shouts = shouts.filter((s) => now - s.t < (s.kind === 'swing' ? 180 : 450));
      for (const s of shouts) {
        const p = smooth.get(`h${s.seat}`);
        if (!p) continue;
        if (s.kind === 'swing') {
          const a = (now - s.t) / 180 * 6.3;
          ctx.strokeStyle = '#8d5524cc'; ctx.lineWidth = 10;
          ctx.beginPath(); ctx.arc(p.x, p.y, s.range, a, a + 2.2); ctx.stroke();
          continue;
        }
        const f = (now - s.t) / 450;
        ctx.strokeStyle = s.kind === 'cuoco' ? `rgba(255,255,255,${1 - f})` : `rgba(208,0,54,${1 - f})`; ctx.lineWidth = 12;
        ctx.beginPath(); ctx.arc(p.x, p.y, s.range * f, 0, 7); ctx.stroke();
        emoji({ bimbo: '📢', nonna: '🌀', cuoco: '🌾', cane: '🐾' }[s.kind], p.x, p.y - 52, 38);
      }
    },
  };
}
