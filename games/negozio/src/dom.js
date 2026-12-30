// Aggiorna la pagina senza ricrearla: così i tocchi non si perdono e le animazioni non ripartono.
const keyOf = (n) => (n.nodeType === 1 ? n.getAttribute('data-k') : null);
const same = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName && keyOf(a) === keyOf(b);

function patch(node, next) {
  if (node.nodeType !== 1) { if (node.nodeValue !== next.nodeValue) node.nodeValue = next.nodeValue; return; }
  for (const { name } of [...node.attributes]) if (!next.hasAttribute(name)) node.removeAttribute(name);
  for (const { name, value } of [...next.attributes]) if (node.getAttribute(name) !== value) node.setAttribute(name, value);
  children(node, next);
}

function children(node, next) {
  const want = [...next.childNodes];
  want.forEach((w, i) => {
    let have = node.childNodes[i];
    if (have && !same(have, w)) {
      // Lo stesso elemento (con chiave) più avanti: lo sposto qui.
      const found = keyOf(w) && [...node.childNodes].slice(i + 1).find((n) => same(n, w));
      if (found) { node.insertBefore(found, have); have = found; }
      else { node.insertBefore(w, have); return; }
    }
    if (have) patch(have, w); else node.append(w);
  });
  while (node.childNodes.length > want.length) node.lastChild.remove();
}

export function morph(node, html) {
  const next = document.createElement('template');
  next.innerHTML = html;
  children(node, next.content);
}
