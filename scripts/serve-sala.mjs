import { createServer } from "node:http";
import { readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";

const root = new URL("../dist/", import.meta.url);
const port = Number(process.env.PORT || 4175);

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".png": "image/png",
};

function safeFile(urlPath) {
  const clean = normalize(decodeURIComponent(urlPath)).replace(/^(\.\.(\/|\\|$))+/, "");
  const path = join(root.pathname, clean);
  if (!path.startsWith(root.pathname)) return null;
  try {
    const stat = statSync(path);
    if (stat.isDirectory()) return safeFile(join(urlPath, "index.html"));
    return path;
  } catch {
    return null;
  }
}

createServer((req, res) => {
  const url = new URL(req.url || "/", "http://127.0.0.1");
  if (url.pathname === "/pirati" || url.pathname === "/castello" || url.pathname === "/negozio" || url.pathname === "/cordoli") {
    res.writeHead(302, { Location: `${url.pathname}/${url.search}` });
    res.end();
    return;
  }
  const file = safeFile(url.pathname === "/" ? "/index.html" : url.pathname);
  if (!file) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Non trovato.");
    return;
  }
  res.writeHead(200, { "Content-Type": types[extname(file)] || "application/octet-stream" });
  res.end(readFileSync(file));
}).listen(port, "127.0.0.1", () => {
  console.log(`sala ${port}`);
});
