// Vercel: https://<project>.vercel.app/api/browse?cn=กต&p=1 — หน้ารายการหนังสือทั้งหมดในหมวดเลขหมู่
const { browseCallNo, renderBrowsePage } = require("../lib");

module.exports = async (req, res) => {
  const cn = String(req.query?.cn || "").trim().slice(0, 40);
  const p = Math.max(1, Math.min(50, Number(req.query?.p || 1)));
  if (!cn) return res.status(400).send("missing cn");
  try {
    const r = await browseCallNo(cn, p);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "s-maxage=600");
    res.status(200).send(renderBrowsePage({ ...r, startPage: p }));
  } catch (e) {
    console.error(e);
    res.status(500).send("ระบบค้นหาขัดข้องชั่วคราว");
  }
};
module.exports.config = { maxDuration: 30 };
