const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT || 5173);
const ROOT = __dirname;
const DATA_DIR = process.env.DATA_DIR || ROOT;
const DATA_FILE = path.join(DATA_DIR, "data.json");
const AUTH_USER = process.env.MATEMATIKS_USER || "matematiks";
const AUTH_PIN = process.env.MATEMATIKS_PIN || "matematiks2026";
const AUTH_DISABLED = process.env.DISABLE_AUTH === "true";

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

function isAuthorized(req) {
  if (AUTH_DISABLED) return true;
  const header = req.headers.authorization || "";
  if (!header.startsWith("Basic ")) return false;
  const [user, pin] = Buffer.from(header.slice(6), "base64").toString("utf8").split(":");
  return user === AUTH_USER && pin === AUTH_PIN;
}

function requireAuth(req, res) {
  if (isAuthorized(req)) return true;
  res.writeHead(401, {
    "WWW-Authenticate": 'Basic realm="Matematiks Clases"',
    "Content-Type": "text/plain; charset=utf-8"
  });
  res.end("Acceso protegido");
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

function serveIndex(res) {
  fs.readFile(path.join(ROOT, "index.html"), "utf8", (error, html) => {
    if (error) {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("No se pudo cargar index.html");
      return;
    }
    const injected = `<script>window.__MATEMATIKS_SHARED_STATE__ = ${JSON.stringify(readData())};</script>\n`;
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(html.replace("<script>\n    const STORAGE_KEY", `${injected}<script>\n    const STORAGE_KEY`));
  });
}

const server = http.createServer((req, res) => {
  if (req.method === "OPTIONS") {
    sendJson(res, 200, { ok: true });
    return;
  }

  if (req.url === "/health") {
    sendJson(res, 200, { ok: true });
    return;
  }

  if (!requireAuth(req, res)) return;

  if (req.url === "/api/state" && req.method === "GET") {
    sendJson(res, 200, readData());
    return;
  }

  if (req.url.startsWith("/api/state.js") && req.method === "GET") {
    const body = `window.__matematiksReceiveState && window.__matematiksReceiveState(${JSON.stringify(readData())});`;
    res.writeHead(200, {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*"
    });
    res.end(body);
    return;
  }

  if (req.url === "/api/state" && req.method === "POST") {
    readBody(req, (body) => {
      try {
        sendJson(res, 200, writeData(JSON.parse(body || "{}")));
      } catch (error) {
        sendJson(res, 400, { ok: false, error: "JSON invalido" });
      }
    });
    return;
  }

  if (req.url === "/api/state-form" && req.method === "POST") {
    readBody(req, (body) => {
      try {
        const params = new URLSearchParams(body);
        writeData(JSON.parse(params.get("payload") || "{}"));
        res.writeHead(204, { "Access-Control-Allow-Origin": "*" });
        res.end();
      } catch (error) {
        res.writeHead(400);
        res.end("JSON invalido");
      }
    });
    return;
  }

  const safePath = decodeURIComponent(req.url.split("?")[0] || "/");
  const filePath = safePath === "/" ? path.join(ROOT, "index.html") : path.join(ROOT, safePath);
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  if (path.basename(filePath) === "index.html") {
    serveIndex(res);
    return;
  }
  serveFile(res, filePath);
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Matematiks Clases corriendo en http://127.0.0.1:${PORT}`);
});
