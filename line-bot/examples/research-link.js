// สร้างลิงก์หน้าผลค้น EBSCO Research (research.ebsco.com) ของหอสมุด มธ.
// ทดสอบจริง 16 ธ.ค. 2569: กต → 873 รายการ หมวด กต ทั้งหมด เรียงปีใหม่ล่าสุดก่อน
//
// ใช้:  node examples/research-link.js มังงะ
//       node examples/research-link.js นิยาย
//       node examples/research-link.js "การตลาดดิจิทัล" tudc

const BASE = "https://research.ebsco.com/c/gaopen/search/results";

// คำประเภทหนังสือ → หมวดเลขหมู่ (เหมือน GENRE ใน lib.js)
const GENRE = {
  "มังงะ": "กต", "manga": "กต", "การ์ตูน": "กต", "การ์ตูนญี่ปุ่น": "กต", "comic": "กต", "comics": "กต",
  "นิยาย": "นว", "นวนิยาย": "นว", "novel": "นว", "novels": "นว",
};
// หมวดที่ค้นจากหัวเรื่องได้แม่นกว่า (เหมือน CALLNO_QUERY ใน lib.js)
const CLASS_QUERY = { "นว": "SU นวนิยาย" };

// แหล่ง → ตัวกรองของ research.ebsco.com
const SCOPES = {
  book: { limiters: ["FC:Y"], books: true },   // หนังสือในห้องสมุด
  tudc: { limiters: ["FC1:Y"] },               // TU Digital Collections
  article: { limiters: ["RV:Y"] },             // บทความ peer reviewed
  all: { limiters: [] },                       // ทุกแหล่ง
};
// Source Type = Books (ค่าที่หน้าเว็บสร้างเมื่อกดตัวกรอง Books)
// ต้องใส่ เพราะ FC:Y บนหน้า Research รวมดัชนีวารสาร มธ. (TUIDX) มาด้วย
const BOOKS_FACET = "sourceTypes:NDMwQks=";

function callNoQuery(code) {
  return CLASS_QUERY[code] || `${code} NOT (TI ${code} OR AU ${code} OR SU ${code})`;
}

/**
 * @param {string} term  คำค้นที่ล้างแล้ว เช่น "มังงะ", "กต", "AU ว.วินิจฉัยกุล"
 * @param {string} scope book | tudc | article | all
 * @param {object} opt   { classCode: "กต" } ถ้ารู้อยู่แล้วว่าเป็นหมวดเลขหมู่
 */
function researchLink(term, scope = "book", opt = {}) {
  const s = SCOPES[scope] || SCOPES.book;
  const code = opt.classCode || (scope === "book" ? GENRE[term.trim().toLowerCase()] : null);
  const q = code ? callNoQuery(code) : term;

  // ใช้ URLSearchParams: เข้ารหัสให้ถูก และไม่มี "+" หรือช่องว่างเกินท้ายค่า
  const p = new URLSearchParams();
  p.set("q", q);
  if (s.limiters.length) p.set("limiters", s.limiters.join(","));   // หลายค่าคั่นด้วยจุลภาค
  if (scope === "book" && code) p.set("facetFilter", BOOKS_FACET);  // หมวดเลขหมู่: เฉพาะหนังสือ
  p.set("searchMode", "all");      // ต้องเป็น all ให้ NOT/OR ทำงาน
  p.set("sort", "date:desc");      // ปีพิมพ์ใหม่ล่าสุดก่อน
  return `${BASE}?${p.toString()}`;
}

module.exports = { researchLink, callNoQuery, GENRE };

if (require.main === module) {
  const [term = "มังงะ", scope = "book"] = process.argv.slice(2);
  console.log(researchLink(term, scope));
}
