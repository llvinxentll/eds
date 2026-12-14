// รันแบบ server ปกติ (เครื่องตัวเอง / VM / Docker): node server.js
const http = require("http");
const { CFG, processWebhook } = require("./lib");

http
  .createServer((req, res) => {
    if (req.method === "GET" && req.url === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ ok: true, mockEds: CFG.mockEds, dryRun: CFG.dryRun }));
    }
    if (req.method !== "POST" || req.url !== "/webhook") {
      res.writeHead(404);
      return res.end();
    }
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", async () => {
      const r = await processWebhook(Buffer.concat(chunks), req.headers["x-line-signature"]);
      res.writeHead(r.status);
      res.end(r.text);
    });
  })
  .listen(CFG.port, () => console.log(`EDS-LINE bot listening on :${CFG.port} (mockEds=${CFG.mockEds}, dryRun=${CFG.dryRun})`));
