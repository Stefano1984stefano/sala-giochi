import { games } from "./games.js";

const grid = document.getElementById("game-grid");

function safeHref(url) {
  if (typeof url !== "string") return null;
  // Percorso interno della Sala Giochi, con eventuale query (?stanza=ABCD).
  if (url.startsWith("/") && !url.startsWith("//") && !url.includes("\\")) {
    return import.meta.env.BASE_URL + url.slice(1);
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
  } catch {
    return null;
  }
  return null;
}

function safeCover(path) {
  if (typeof path !== "string") return null;
  if (!path.startsWith("/copertine/") || path.includes("..") || path.includes("\\")) {
    return null;
  }
  if (!path.endsWith(".svg") && !path.endsWith(".png") && !path.endsWith(".jpg")) return null;
  return import.meta.env.BASE_URL + path.slice(1);
}

function coverMarkup(game) {
  const cover = safeCover(game.cover);
  if (!cover) return previewMarkup(game.preview);
  return `<img class="preview-art" src="${escapeHtml(cover)}" alt="Copertina di ${escapeHtml(game.title)}" width="1280" height="720" />`;
}

function iconMarkup(game) {
  const icon = safeCover(game.icon);
  if (!icon) return "";
  return `<img class="game-icon" src="${escapeHtml(icon)}" alt="" width="40" height="40" />`;
}

function previewMarkup(kind) {
  switch (kind) {
    case "linea-di-fuoco":
      return `
        <svg class="preview-art" viewBox="0 0 640 360" role="img" aria-label="Anteprima di Linea di Fuoco: città nel deserto e via di notte">
          <defs>
            <linearGradient id="ldf-sky" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#1b2748"/>
              <stop offset="55%" stop-color="#3a2a28"/>
              <stop offset="100%" stop-color="#121826"/>
            </linearGradient>
            <linearGradient id="ldf-sand" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#c9844a"/>
              <stop offset="100%" stop-color="#7a4a2a"/>
            </linearGradient>
            <linearGradient id="ldf-night" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#1a2744"/>
              <stop offset="100%" stop-color="#0d1424"/>
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#ldf-sky)"/>
          <circle cx="92" cy="70" r="28" fill="#ffd089"/>
          <circle cx="92" cy="70" r="42" fill="#ffd089" opacity="0.18"/>
          <path d="M0 250 C80 210, 150 230, 230 200 C300 176, 360 210, 430 188 L430 360 L0 360 Z" fill="url(#ldf-sand)"/>
          <g fill="#2a211c">
            <rect x="48" y="168" width="46" height="92"/>
            <rect x="104" y="142" width="38" height="118"/>
            <rect x="152" y="176" width="54" height="84"/>
            <rect x="216" y="128" width="42" height="132"/>
            <rect x="268" y="158" width="50" height="102"/>
          </g>
          <g fill="#ffcc73">
            <rect x="58" y="182" width="8" height="10"/>
            <rect x="74" y="198" width="8" height="10"/>
            <rect x="114" y="158" width="8" height="10"/>
            <rect x="114" y="180" width="8" height="10"/>
            <rect x="166" y="192" width="8" height="10"/>
            <rect x="184" y="210" width="8" height="10"/>
            <rect x="226" y="146" width="8" height="10"/>
            <rect x="226" y="170" width="8" height="10"/>
            <rect x="280" y="176" width="8" height="10"/>
            <rect x="296" y="198" width="8" height="10"/>
          </g>
          <rect x="320" y="0" width="320" height="360" fill="url(#ldf-night)" opacity="0.92"/>
          <path d="M320 250 L640 250 L640 360 L320 360 Z" fill="#151c2c"/>
          <path d="M320 268 L640 292 L640 360 L320 360 Z" fill="#1d2738"/>
          <g fill="#243044">
            <rect x="348" y="118" width="52" height="132"/>
            <rect x="412" y="96" width="44" height="154"/>
            <rect x="468" y="132" width="58" height="118"/>
            <rect x="538" y="108" width="48" height="142"/>
          </g>
          <g fill="#7ec8ff">
            <rect x="360" y="136" width="8" height="10"/>
            <rect x="378" y="158" width="8" height="10"/>
            <rect x="424" y="114" width="8" height="10"/>
            <rect x="424" y="140" width="8" height="10"/>
            <rect x="484" y="150" width="8" height="10"/>
            <rect x="504" y="172" width="8" height="10"/>
            <rect x="550" y="126" width="8" height="10"/>
            <rect x="566" y="150" width="8" height="10"/>
          </g>
          <g>
            <rect x="392" y="214" width="4" height="46" fill="#8b93a7"/>
            <circle cx="394" cy="210" r="8" fill="#ffe08a"/>
            <rect x="512" y="206" width="4" height="54" fill="#8b93a7"/>
            <circle cx="514" cy="202" r="8" fill="#ffe08a"/>
          </g>
          <circle cx="168" cy="292" r="18" fill="none" stroke="#ff6b6b" stroke-width="3"/>
          <path d="M168 268 V316 M144 292 H192" stroke="#ff6b6b" stroke-width="3"/>
        </svg>
      `;
    case "corsa-pazza":
      return `
        <svg class="preview-art" viewBox="0 0 640 360" role="img" aria-label="Anteprima di Corsa Pazza: percorso a ostacoli con robottini">
          <defs>
            <linearGradient id="cp-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#1b2a4a"/>
              <stop offset="100%" stop-color="#0f1730"/>
            </linearGradient>
            <linearGradient id="cp-track" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#3d4f3a"/>
              <stop offset="100%" stop-color="#243226"/>
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#cp-sky)"/>
          <circle cx="520" cy="70" r="26" fill="#ffd23f"/>
          <path d="M0 210 L640 170 L640 360 L0 360 Z" fill="url(#cp-track)"/>
          <path d="M40 250 H600" stroke="#ffd23f" stroke-width="8" stroke-dasharray="18 14"/>
          <g fill="#ff5a5f">
            <rect x="150" y="188" width="28" height="54" rx="6"/>
            <rect x="300" y="176" width="28" height="54" rx="6"/>
            <rect x="450" y="164" width="28" height="54" rx="6"/>
          </g>
          <g>
            <circle cx="120" cy="268" r="18" fill="#2ec4ff"/>
            <rect x="108" y="250" width="24" height="16" rx="4" fill="#2ec4ff"/>
            <circle cx="250" cy="256" r="18" fill="#ffd23f"/>
            <rect x="238" y="238" width="24" height="16" rx="4" fill="#ffd23f"/>
            <circle cx="390" cy="244" r="18" fill="#5fe08a"/>
            <rect x="378" y="226" width="24" height="16" rx="4" fill="#5fe08a"/>
          </g>
        </svg>
      `;
    case "bombe":
      return `
        <svg class="preview-art" viewBox="0 0 640 360" role="img" aria-label="Anteprima di Bombe nel Labirinto: labirinto con robottini e bombe colorate">
          <rect width="640" height="360" fill="#141b2e"/>
          <g fill="#243152">
            <rect x="40" y="36" width="120" height="28" rx="4"/>
            <rect x="200" y="36" width="28" height="120" rx="4"/>
            <rect x="268" y="88" width="140" height="28" rx="4"/>
            <rect x="448" y="36" width="28" height="150" rx="4"/>
            <rect x="516" y="120" width="84" height="28" rx="4"/>
            <rect x="40" y="200" width="28" height="120" rx="4"/>
            <rect x="108" y="248" width="150" height="28" rx="4"/>
            <rect x="300" y="180" width="28" height="140" rx="4"/>
            <rect x="368" y="248" width="160" height="28" rx="4"/>
            <rect x="568" y="200" width="28" height="120" rx="4"/>
          </g>
          <circle cx="150" cy="150" r="22" fill="#ff5a5f"/>
          <circle cx="150" cy="150" r="8" fill="#ffd089"/>
          <circle cx="470" cy="210" r="22" fill="#2ec4ff"/>
          <circle cx="470" cy="210" r="8" fill="#d7f3ff"/>
          <g>
            <circle cx="250" cy="190" r="16" fill="#ffd23f"/>
            <rect x="238" y="174" width="24" height="14" rx="4" fill="#ffd23f"/>
            <circle cx="390" cy="120" r="16" fill="#5fe08a"/>
            <rect x="378" y="104" width="24" height="14" rx="4" fill="#5fe08a"/>
          </g>
        </svg>
      `;
    case "disegna":
      return `
        <svg class="preview-art" viewBox="0 0 640 360" role="img" aria-label="Anteprima di Disegna e Indovina: foglio, matita e punti interrogativi">
          <rect width="640" height="360" fill="#172033"/>
          <rect x="150" y="48" width="340" height="250" rx="18" fill="#f4efe4"/>
          <path d="M210 230 C250 150, 300 140, 340 190 C370 228, 410 210, 440 160" fill="none" stroke="#2ec4ff" stroke-width="10" stroke-linecap="round"/>
          <circle cx="250" cy="150" r="16" fill="#ff5a5f"/>
          <path d="M430 78 L500 148 L470 178 L400 108 Z" fill="#ffd23f"/>
          <path d="M470 178 L500 148 L512 176 L482 206 Z" fill="#c9844a"/>
          <text x="188" y="292" fill="#243056" font-size="42" font-family="Trebuchet MS, sans-serif">?</text>
          <text x="430" y="292" fill="#243056" font-size="42" font-family="Trebuchet MS, sans-serif">?</text>
        </svg>
      `;
    case "torta":
      return `
        <svg class="preview-art" viewBox="0 0 640 360" role="img" aria-label="Anteprima di Difendi la Torta: torta e ciabatta">
          <rect width="640" height="360" fill="#1a2438"/>
          <ellipse cx="320" cy="250" rx="150" ry="28" fill="#243044"/>
          <rect x="210" y="168" width="220" height="78" rx="16" fill="#f0c27a"/>
          <ellipse cx="320" cy="168" rx="110" ry="28" fill="#ffe0a8"/>
          <circle cx="280" cy="150" r="10" fill="#ff5a5f"/>
          <circle cx="330" cy="142" r="10" fill="#ff5a5f"/>
          <circle cx="360" cy="156" r="10" fill="#ff5a5f"/>
          <path d="M150 120 C190 90, 250 100, 270 140 C250 150, 190 160, 150 140 Z" fill="#8b5a3c"/>
          <rect x="168" y="128" width="70" height="18" rx="8" fill="#6d432c"/>
          <circle cx="470" cy="120" r="16" fill="#5fe08a"/>
          <circle cx="510" cy="150" r="12" fill="#2ec4ff"/>
          <circle cx="450" cy="160" r="10" fill="#ffd23f"/>
        </svg>
      `;
    case "coming-soon-a":
      return `
        <svg class="preview-art" viewBox="0 0 640 360" role="img" aria-label="Anteprima di un gioco in arrivo">
          <defs>
            <linearGradient id="soon-a" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#1a2340"/>
              <stop offset="100%" stop-color="#12182b"/>
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#soon-a)"/>
          <circle cx="320" cy="168" r="78" fill="#243056"/>
          <circle cx="320" cy="168" r="54" fill="none" stroke="#ffb347" stroke-width="8" stroke-dasharray="12 10"/>
          <rect x="292" y="150" width="56" height="44" rx="8" fill="#ffb347"/>
          <path d="M304 150 V136 a16 16 0 0 1 32 0 V150" fill="none" stroke="#ffb347" stroke-width="8"/>
          <circle cx="148" cy="86" r="4" fill="#7ec8ff"/>
          <circle cx="500" cy="74" r="3" fill="#ff6b6b"/>
          <circle cx="470" cy="250" r="5" fill="#3ddc97"/>
          <circle cx="180" cy="268" r="3" fill="#ffd089"/>
        </svg>
      `;
    case "coming-soon-b":
      return `
        <svg class="preview-art" viewBox="0 0 640 360" role="img" aria-label="Anteprima di un gioco in arrivo">
          <defs>
            <linearGradient id="soon-b" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#18233c"/>
              <stop offset="100%" stop-color="#101624"/>
            </linearGradient>
          </defs>
          <rect width="640" height="360" fill="url(#soon-b)"/>
          <path d="M0 250 C120 210, 220 270, 340 230 C460 190, 540 240, 640 210 L640 360 L0 360 Z" fill="#1c2a22"/>
          <path d="M0 286 C140 250, 250 300, 380 268 C500 240, 560 280, 640 258 L640 360 L0 360 Z" fill="#243628"/>
          <g fill="#2d3d58">
            <rect x="86" y="168" width="70" height="70" rx="12"/>
            <rect x="176" y="148" width="70" height="90" rx="12"/>
            <rect x="394" y="158" width="70" height="80" rx="12"/>
            <rect x="484" y="138" width="70" height="100" rx="12"/>
          </g>
          <g fill="#ffb347">
            <circle cx="121" cy="198" r="8"/>
            <circle cx="211" cy="188" r="8"/>
            <circle cx="429" cy="194" r="8"/>
            <circle cx="519" cy="184" r="8"/>
          </g>
          <path d="M250 210 H390" stroke="#7ec8ff" stroke-width="6" stroke-linecap="round" stroke-dasharray="10 12"/>
        </svg>
      `;
    default:
      return `
        <svg class="preview-art" viewBox="0 0 640 360" role="img" aria-label="Anteprima del gioco">
          <rect width="640" height="360" fill="#172033"/>
          <circle cx="320" cy="180" r="54" fill="#243056"/>
          <polygon points="304,150 304,210 356,180" fill="#ffb347"/>
        </svg>
      `;
  }
}

function renderCard(game) {
  const available = game.status === "available";
  const href = available ? safeHref(game.href) : null;
  const maps =
    Array.isArray(game.maps) && game.maps.length
      ? `<ul class="maps">${game.maps
          .map((map) => `<li>${escapeHtml(map)}</li>`)
          .join("")}</ul>`
      : "";

  const action = href
    ? `<a class="play" href="${escapeHtml(href)}">Gioca</a>`
    : `<span class="play is-disabled" aria-disabled="true">In arrivo</span>`;

  return `
    <article class="card${available ? "" : " is-soon"}">
      <div class="preview">${coverMarkup(game)}</div>
      <div class="card-body">
        <div class="card-top">
          <h3>${iconMarkup(game)}${escapeHtml(game.title)}</h3>
          <p class="players">${playersLabel(game)}</p>
        </div>
        <p class="desc">${escapeHtml(game.description)}</p>
        ${maps}
        ${action}
      </div>
    </article>
  `;
}

function playersLabel(game) {
  if (game.status === "coming-soon" || !game.players || game.players === "—") {
    return "Presto";
  }
  return `<span>${escapeHtml(game.players)}</span> giocatori`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

grid.innerHTML = games.map(renderCard).join("");
