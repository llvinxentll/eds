// Vercel Serverless Function: https://<project>.vercel.app/api/webhook
const { CFG, processWebhook } = require("../lib");

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    // GET = ตรวจว่าตั้งค่าครบหรือยัง (แสดงแค่ว่ามี/ไม่มี ไม่แสดงค่าจริง)
    return res.status(200).json({
      ok: true,
      service: "EDS-LINE webhook",
      version: "0.5.5",
      configured: {
        LINE_CHANNEL_SECRET: !!CFG.lineSecret,
        LINE_CHANNEL_ACCESS_TOKEN: !!CFG.lineToken,
        EDS_USER_ID: !!CFG.edsUser,
        EDS_PASSWORD: !!CFG.edsPass,
        EDS_PROFILE: !!CFG.edsProfile,
      },
      limiter: CFG.edsLimiter,
      maxResults: CFG.maxResults,
      custid: CFG.custid,
      authtype: CFG.authtype,
      baseUrl: CFG.baseUrl,
      scopes: Object.keys(require("../lib").SCOPES),
      sort: CFG.sort,
    });
  }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const r = await processWebhook(Buffer.concat(chunks), req.headers["x-line-signature"]);
  res.status(r.status).send(r.text);
};
// ต้องได้ raw body เพื่อตรวจลายเซ็น จึงปิด bodyParser
module.exports.config = { api: { bodyParser: false }, maxDuration: 30 };
