const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT || 5173);
const ROOT = __dirname;
const DATA_DIR = process.env.DATA_DIR || ROOT;
const DATA_FILE = path.join(DATA_DIR, "data.json");
const BLOB_PATHNAME = process.env.MATEMATIKS_BLOB_PATHNAME || "matematiks/data.json";
const BLOB_STORE_ID = process.env.MATEMATIKS_BLOB_STORE_ID || process.env.BLOB_STORE_ID;
const AUTH_USER = process.env.MATEMATIKS_USER || "matematiks";
const AUTH_PIN = process.env.MATEMATIKS_PIN || "matematiks2026";
const AUTH_DISABLED = process.env.DISABLE_AUTH === "true";
const SESSION_TOKEN = process.env.MATEMATIKS_SESSION_TOKEN || Buffer.from(`${AUTH_USER}:${AUTH_PIN}`).toString("base64url");
const USE_BLOB_STORAGE = Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.VERCEL_OIDC_TOKEN || BLOB_STORE_ID);

fs.mkdirSync(DATA_DIR, { recursive: true });

function defaultData() {
  return {
    students: [],
    schedules: [],
    packTemplates: [],
    lastVoucherTransactionId: null,
    updatedAt: new Date().toISOString()
  };
}

function readData() {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      const data = defaultData();
      fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
      return data;
    }
    return { ...defaultData(), ...JSON.parse(fs.readFileSync(DATA_FILE, "utf8")) };
  } catch (error) {
    console.error("No se pudo leer data.json", error);
    return defaultData();
  }
}

async function streamToText(stream) {
  const reader = stream.getReader();
  const chunks = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function readBlobData() {
  try {
    const { get } = await import("@vercel/blob");
    const result = await get(BLOB_PATHNAME, {
      access: "private",
      storeId: BLOB_STORE_ID,
      oidcToken: process.env.VERCEL_OIDC_TOKEN
    });
    if (result?.statusCode === 200 && result.stream) {
      return { ...defaultData(), ...JSON.parse(await streamToText(result.stream)) };
    }
  } catch (error) {
    console.error("No se pudo leer Vercel Blob", error);
  }
  return readData();
}

async function readDataStore() {
  return USE_BLOB_STORAGE ? readBlobData() : readData();
}

function writeData(data) {
  const cleanData = {
    students: Array.isArray(data.students) ? data.students : [],
    schedules: Array.isArray(data.schedules) ? data.schedules : [],
    packTemplates: Array.isArray(data.packTemplates) ? data.packTemplates : [],
    lastVoucherTransactionId: data.lastVoucherTransactionId || null,
    updatedAt: new Date().toISOString()
  };
  fs.writeFileSync(DATA_FILE, JSON.stringify(cleanData, null, 2));
  return cleanData;
}

async function writeDataStore(data) {
  const cleanData = {
    students: Array.isArray(data.students) ? data.students : [],
    schedules: Array.isArray(data.schedules) ? data.schedules : [],
    packTemplates: Array.isArray(data.packTemplates) ? data.packTemplates : [],
    lastVoucherTransactionId: data.lastVoucherTransactionId || null,
    updatedAt: new Date().toISOString()
  };
  if (!USE_BLOB_STORAGE) return writeData(cleanData);
  try {
    const { put } = await import("@vercel/blob");
    await put(BLOB_PATHNAME, JSON.stringify(cleanData, null, 2), {
      access: "private",
      allowOverwrite: true,
      contentType: "application/json",
      storeId: BLOB_STORE_ID,
      oidcToken: process.env.VERCEL_OIDC_TOKEN
    });
    return cleanData;
  } catch (error) {
    console.error("No se pudo escribir Vercel Blob", error);
    throw error;
  }
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  });
  res.end(JSON.stringify(payload));
}

function readCookies(req) {
  return Object.fromEntries((req.headers.cookie || "").split(";").filter(Boolean).map((item) => {
    const [key, ...value] = item.trim().split("=");
    return [key, decodeURIComponent(value.join("="))];
  }));
}

function serveLogin(res, error = "") {
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
  res.end(`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Ingresar | Matematiks Clases</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@500;700;800;900&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; }
    body {
      min-height: 100vh;
      margin: 0;
      display: grid;
      place-items: center;
      overflow: hidden;
      font-family: Manrope, system-ui, sans-serif;
      color: #f8fafc;
      background:
        radial-gradient(circle at 18% 18%, rgba(96,165,250,.38), transparent 26%),
        radial-gradient(circle at 82% 22%, rgba(45,212,191,.28), transparent 28%),
        radial-gradient(circle at 50% 92%, rgba(249,115,91,.24), transparent 30%),
        linear-gradient(135deg, #020617, #0f172a 52%, #10225f);
    }
    body::before {
      content: "";
      position: fixed;
      inset: 0;
      background-image:
        linear-gradient(rgba(255,255,255,.055) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255,255,255,.055) 1px, transparent 1px);
      background-size: 38px 38px;
      mask-image: radial-gradient(circle, black, transparent 78%);
    }
    .formula {
      position: fixed;
      color: rgba(255,255,255,.08);
      font-size: clamp(3rem, 9vw, 9rem);
      font-weight: 900;
      user-select: none;
      pointer-events: none;
    }
    .f1 { left: 5vw; top: 9vh; transform: rotate(-10deg); }
    .f2 { right: 3vw; top: 15vh; transform: rotate(8deg); }
    .f3 { left: 10vw; bottom: 8vh; transform: rotate(6deg); }
    .f4 { right: 13vw; bottom: 10vh; transform: rotate(-8deg); }
    .shell {
      position: relative;
      z-index: 1;
      width: min(92vw, 980px);
      display: grid;
      grid-template-columns: 1fr 410px;
      gap: 24px;
      align-items: stretch;
    }
    .brand, .card {
      border: 1px solid rgba(255,255,255,.14);
      background: rgba(15,23,42,.58);
      box-shadow: 0 30px 100px rgba(0,0,0,.38);
      backdrop-filter: blur(22px);
      border-radius: 32px;
    }
    .brand { padding: 42px; min-height: 520px; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; }
    .logo { width: 64px; height: 64px; display: grid; place-items: center; border-radius: 22px; background: #fff; color: #0f172a; font-size: 30px; font-weight: 900; }
    h1 { margin: 28px 0 0; font-size: clamp(2.4rem, 6vw, 5.4rem); line-height: .9; letter-spacing: -.08em; }
    .brand p { max-width: 560px; color: rgba(255,255,255,.72); font-size: 1.05rem; line-height: 1.8; font-weight: 700; }
    .chips { display: flex; flex-wrap: wrap; gap: 10px; }
    .chip { border: 1px solid rgba(255,255,255,.14); background: rgba(255,255,255,.08); padding: 10px 13px; border-radius: 999px; font-size: .78rem; font-weight: 900; text-transform: uppercase; letter-spacing: .08em; }
    .card { padding: 30px; align-self: center; }
    .eyebrow { margin: 0; color: #67e8f9; font-size: .75rem; font-weight: 900; text-transform: uppercase; letter-spacing: .18em; }
    h2 { margin: 10px 0 8px; font-size: 2rem; line-height: 1; }
    .hint { margin: 0 0 24px; color: rgba(255,255,255,.62); font-size: .95rem; line-height: 1.6; font-weight: 700; }
    label { display: grid; gap: 9px; color: rgba(255,255,255,.72); font-size: .78rem; font-weight: 900; text-transform: uppercase; letter-spacing: .12em; }
    input {
      width: 100%;
      border: 1px solid rgba(255,255,255,.16);
      background: rgba(255,255,255,.09);
      color: white;
      border-radius: 18px;
      padding: 16px 17px;
      font-size: 1rem;
      font-weight: 900;
      outline: none;
    }
    input:focus { border-color: #67e8f9; box-shadow: 0 0 0 5px rgba(103,232,249,.14); }
    button {
      width: 100%;
      margin-top: 16px;
      border: 0;
      border-radius: 18px;
      padding: 16px;
      color: #07111f;
      background: linear-gradient(135deg, #ffffff, #67e8f9 52%, #5eead4);
      font-size: .95rem;
      font-weight: 900;
      cursor: pointer;
      box-shadow: 0 18px 44px rgba(45,212,191,.22);
    }
    .error { margin: 0 0 14px; border: 1px solid rgba(248,113,113,.3); background: rgba(127,29,29,.34); color: #fecaca; padding: 12px; border-radius: 16px; font-weight: 900; font-size: .85rem; }
    .mini { margin-top: 18px; color: rgba(255,255,255,.45); font-size: .76rem; line-height: 1.6; font-weight: 800; }
    @media (max-width: 860px) {
      body { overflow: auto; padding: 18px; }
      .shell { grid-template-columns: 1fr; }
      .brand { min-height: 300px; padding: 28px; }
      .card { padding: 24px; }
      h1 { font-size: 3.1rem; }
      .formula { opacity: .55; }
    }
  </style>
</head>
<body>
  <div class="formula f1">∑</div>
  <div class="formula f2">π</div>
  <div class="formula f3">√x</div>
  <div class="formula f4">f′(x)</div>
  <main class="shell">
    <section class="brand">
      <div>
        <div class="logo">M</div>
        <h1>Matematiks<br/>Clases</h1>
        <p>Sistema privado para gestionar alumnos, packs, asistencia, vouchers QR y agenda académica.</p>
      </div>
      <div class="chips">
        <span class="chip">QR Pass</span>
        <span class="chip">Agenda</span>
        <span class="chip">Finanzas</span>
        <span class="chip">Alumnos</span>
      </div>
    </section>
    <section class="card">
      <p class="eyebrow">Acceso privado</p>
      <h2>Ingresar al panel</h2>
      <p class="hint">Escribí el usuario y PIN para abrir el sistema de Matematiks.</p>
      ${error ? `<p class="error">${error}</p>` : ""}
      <form method="POST" action="/login">
        <label>Usuario
          <input name="user" autocomplete="username" value="matematiks" />
        </label>
        <label style="margin-top:14px;">PIN
          <input name="pin" type="password" autocomplete="current-password" autofocus />
        </label>
        <button type="submit">Abrir sistema</button>
      </form>
      <p class="mini">Acceso protegido. Si olvidás el PIN, se cambia desde la configuración del servidor.</p>
    </section>
  </main>
</body>
</html>`);
}

function isAuthorized(req) {
  if (AUTH_DISABLED) return true;
  if (readCookies(req).matematiks_session === SESSION_TOKEN) return true;
  const header = req.headers.authorization || "";
  if (!header.startsWith("Basic ")) return false;
  const [user, pin] = Buffer.from(header.slice(6), "base64").toString("utf8").split(":");
  return user === AUTH_USER && pin === AUTH_PIN;
}

function requireAuth(req, res) {
  if (isAuthorized(req)) return true;
  serveLogin(res);
  return false;
}

function readBody(req, callback) {
  let body = "";
  req.on("data", (chunk) => {
    body += chunk;
    if (body.length > 20_000_000) req.destroy();
  });
  req.on("end", () => callback(body));
}

function serveFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".svg": "image/svg+xml"
  }[ext] || "application/octet-stream";

  fs.readFile(filePath, (error, content) => {
    if (error) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Archivo no encontrado");
      return;
    }
    res.writeHead(200, { "Content-Type": contentType, "Cache-Control": "no-store" });
    res.end(content);
  });
}

async function serveIndex(res) {
  fs.readFile(path.join(ROOT, "index.html"), "utf8", (error, html) => {
    if (error) {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("No se pudo cargar index.html");
      return;
    }
    readDataStore().then((data) => {
      const injected = `<script>window.__MATEMATIKS_SHARED_STATE__ = ${JSON.stringify(data)};</script>\n`;
      // Tolerante a LF/CRLF y a la indentacion: si el marcador cambia, el estado
      // igual se inyecta antes de </head> en lugar de perderse en silencio.
      const marker = /<script>\s*\r?\n\s*const STORAGE_KEY/;
      let output;
      if (marker.test(html)) {
        output = html.replace(marker, (match) => `${injected}${match}`);
      } else if (html.includes("</head>")) {
        console.warn("Marcador de inyeccion no encontrado: se inyecta el estado antes de </head>.");
        output = html.replace("</head>", `${injected}</head>`);
      } else {
        console.error("No se pudo inyectar el estado compartido en index.html.");
        output = html;
      }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      res.end(output);
    }).catch((dataError) => {
      console.error(dataError);
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("No se pudo cargar la base de datos");
    });
  });
}

async function handler(req, res) {
  const requestPath = decodeURIComponent((req.url || "/").split("?")[0] || "/");

  if (req.method === "OPTIONS") {
    sendJson(res, 200, { ok: true });
    return;
  }

  if (requestPath === "/health") {
    sendJson(res, 200, { ok: true });
    return;
  }

  if (requestPath === "/login" && req.method === "GET") {
    serveLogin(res);
    return;
  }

  if (requestPath === "/login" && req.method === "POST") {
    readBody(req, (body) => {
      const params = new URLSearchParams(body);
      const user = params.get("user") || "";
      const pin = params.get("pin") || "";
      if (user === AUTH_USER && pin === AUTH_PIN) {
        res.writeHead(302, {
          "Set-Cookie": `matematiks_session=${encodeURIComponent(SESSION_TOKEN)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`,
          "Location": "/"
        });
        res.end();
        return;
      }
      serveLogin(res, "Usuario o PIN incorrecto.");
    });
    return;
  }

  if (requestPath === "/logout") {
    res.writeHead(302, {
      "Set-Cookie": "matematiks_session=; Path=/; Max-Age=0",
      "Location": "/login"
    });
    res.end();
    return;
  }

  if (!requireAuth(req, res)) return;

  if (requestPath === "/api/state" && req.method === "GET") {
    sendJson(res, 200, await readDataStore());
    return;
  }

  if (requestPath === "/api/state.js" && req.method === "GET") {
    const body = `window.__matematiksReceiveState && window.__matematiksReceiveState(${JSON.stringify(await readDataStore())});`;
    res.writeHead(200, {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*"
    });
    res.end(body);
    return;
  }

  if (requestPath === "/api/state" && req.method === "POST") {
    readBody(req, async (body) => {
      try {
        sendJson(res, 200, await writeDataStore(JSON.parse(body || "{}")));
      } catch (error) {
        sendJson(res, 400, { ok: false, error: "JSON invalido" });
      }
    });
    return;
  }

  if (requestPath === "/api/state-form" && req.method === "POST") {
    readBody(req, async (body) => {
      try {
        const params = new URLSearchParams(body);
        await writeDataStore(JSON.parse(params.get("payload") || "{}"));
        res.writeHead(204, { "Access-Control-Allow-Origin": "*" });
        res.end();
      } catch (error) {
        res.writeHead(400);
        res.end("JSON invalido");
      }
    });
    return;
  }

  const safePath = requestPath;
  const filePath = safePath === "/" ? path.join(ROOT, "index.html") : path.join(ROOT, safePath);
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  if (path.basename(filePath) === "index.html") {
    await serveIndex(res);
    return;
  }
  serveFile(res, filePath);
}

if (process.env.VERCEL) {
  module.exports = handler;
} else {
  const server = http.createServer(handler);
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Matematiks Clases corriendo en http://127.0.0.1:${PORT}`);
  });
}
