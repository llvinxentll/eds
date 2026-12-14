// Vercel: https://<project>.vercel.app/api/more?cn=กต — ปุ่ม "ดูเพิ่มเติม" ของหมวดเลขหมู่
// สแกนหาเล่มที่เลขหมู่ตรงหมวด แล้ว redirect ไปหน้าผลค้นหา EDS ด้วยรายการเลข AN (เพิ่ม &debug=1 เพื่อดู JSON)
const { callNoEdsLink, edsUiLink, edsSearch } = require("../lib");

module.exports = async (req, res) => {
  const cn = String(req.query?.cn || "").trim().slice(0, 40);
  if (!cn) return res.status(400).send("missing cn");
  try {
    const r = await callNoEdsLink(cn);
    if (req.query?.debug === "1") {
      // ตรวจว่า EDS หาเลข AN ชุดนี้เจอครบ (ใช้ search engine เดียวกับหน้า EDS)
      const v = await edsSearch(r.bquery, { rpp: 1 });
      return res.status(200).json({ ...r, edsTotalHits: v?.SearchResult?.Statistics?.TotalHits });
    }
    res.setHeader("Cache-Control", "s-maxage=3600");
    res.redirect(302, r.url);
  } catch (e) {
    console.error(e);
    res.redirect(302, edsUiLink(cn, "book")); // สำรอง: เปิดหน้า EDS ด้วยคำค้นเดิม
  }
};
module.exports.config = { maxDuration: 30 };
