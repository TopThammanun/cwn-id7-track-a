// mock-ai · CoolerCheck · same API contract as the GPU FastAPI server (POST /v1/detect)
// The result comes from the file name: a<cola>_f<fanta>_s<sprite>[_suffix].<ext>; other names = a8_f8_s8.
// "poison" in the name -> HTTP 500 every time · "fail1" / "fail2" -> HTTP 500 while X-Attempt <= 1 / 2
// "hold<seconds>" (e.g. hold50) -> answer after that many extra seconds (keeps the item PROCESSING, < 60 s).
const http = require("node:http");

const PORT = Number(process.env.PORT || 8101);
const NAME = process.env.MOCK_NAME || `mock-${PORT}`;
const DELAY_MS = Number(process.env.MOCK_DELAY_MS || 200);
const CONF_THRESHOLD = 0.25;
const IMGSZ = 640;
const W = 1920;
const H = 1080;

function countsFromName(filename) {
  const base = String(filename || "").split(/[\/]/).pop();
  const m = /^a(\d+)_f(\d+)_s(\d+)(?=[_.]|$)/i.exec(base);
  if (!m) return { cola: 8, fanta: 8, sprite: 8 };
  return { cola: Number(m[1]), fanta: Number(m[2]), sprite: Number(m[3]) };
}

// Boxes laid out on a grid; one extra low-confidence box per class shows that only
// conf >= conf_threshold is counted by the caller.
function makeBoxes(counts) {
  const boxes = [];
  const order = [["coca-cola", counts.cola], ["fanta", counts.fanta], ["sprite", counts.sprite]];
  let k = 0;
  for (const [cls, n] of order) {
    for (let i = 0; i < n; i += 1) {
      const col = k % 24;
      const row = Math.floor(k / 24) % 12;
      const x1 = 10 + col * 79;
      const y1 = 10 + row * 89;
      const conf = Number((0.9 - ((k * 37) % 30) / 1000).toFixed(4));
      boxes.push({ cls, conf, xyxy: [x1, y1, Math.min(W, x1 + 70), Math.min(H, y1 + 80)] });
      k += 1;
    }
    boxes.push({ cls, conf: 0.1234, xyxy: [W - 90, H - 100, W - 20, H - 20] });
  }
  return boxes;
}

function send(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) });
  res.end(body);
}

const server = http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    return send(res, 200, { status: "ok", model: "mock", name: NAME });
  }
  if (req.method !== "POST" || req.url !== "/v1/detect") {
    return send(res, 404, { error: "not found" });
  }
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    let body;
    try {
      body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      return send(res, 400, { error: "invalid json" });
    }
    const filename = String(body.filename || "");
    const attempt = Number(req.headers["x-attempt"] || 1);
    const started = Date.now();
    const lower = filename.toLowerCase();
    const hold = /hold(\d{1,2})/.exec(lower);
    setTimeout(() => {
      if (lower.includes("poison")) return send(res, 500, { error: "mock poison" });
      if (lower.includes("fail1") && attempt <= 1) return send(res, 500, { error: `mock fail1 attempt ${attempt}` });
      if (lower.includes("fail2") && attempt <= 2) return send(res, 500, { error: `mock fail2 attempt ${attempt}` });
      const counts = countsFromName(filename);
      send(res, 200, {
        model: "mock",
        raw: { boxes: makeBoxes(counts), conf_threshold: CONF_THRESHOLD, imgsz: IMGSZ },
        width: W,
        height: H,
        infer_ms: Date.now() - started,
        served_by: NAME,
      });
    }, DELAY_MS + (hold ? Number(hold[1]) * 1000 : 0));
  });
});

server.keepAliveTimeout = 65000;
server.listen(PORT, "127.0.0.1", () => console.log(`${NAME} listening on 127.0.0.1:${PORT} delay=${DELAY_MS}ms`));
process.on("SIGTERM", () => server.close(() => process.exit(0)));
