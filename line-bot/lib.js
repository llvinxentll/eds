// EDS × LINE OA — Book search webhook (prototype)
// Node.js 18+ (ใช้ fetch ในตัว ไม่ต้องติดตั้ง package เพิ่ม) — โค้ดหลัก ใช้ร่วมกันทั้ง server.js และ api/webhook.js (Vercel)
//
// Flow: ผู้ใช้พิมพ์คำค้นใน LINE OA → LINE ส่ง webhook มาที่ /webhook
//       → ตรวจลายเซ็น X-Line-Signature → เรียก EDS API (UIDAuth → CreateSession → Search)
//       → แปลงผลเป็น Flex Message → ตอบกลับด้วย Reply API

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

// ---------- Config (อ่านจาก environment variables) ----------
const CFG = {
  port: Number(process.env.PORT || 3000),
  lineSecret: process.env.LINE_CHANNEL_SECRET || "",
  lineToken: process.env.LINE_CHANNEL_ACCESS_TOKEN || "",
  edsBase: process.env.EDS_BASE_URL || "https://eds-api.ebscohost.com",
  edsUser: process.env.EDS_USER_ID || "",
  edsPass: process.env.EDS_PASSWORD || "",
  edsProfile: process.env.EDS_PROFILE || "",
  edsInterface: process.env.EDS_INTERFACE_ID || "line-oa-bot",
  edsLimiter: process.env.EDS_LIMITER ?? "FC:y", // FC:y = Catalog Only (หนังสือในห้องสมุด) — ตั้งเป็นค่าว่างเพื่อค้นทุกฐาน
  maxResults: Number(process.env.MAX_RESULTS || 10), // การ์ดหนังสือสูงสุด (Flex carousel รับได้ 12 ใบ รวมการ์ดดูเพิ่มเติม)
  // ลิงก์ "ดูเพิ่มเติม" ไปหน้าค้นหารวม — {q} จะถูกแทนด้วยคำค้น (ใส่ custid/profile ของห้องสมุดได้ทาง env)
  // รหัสลูกค้า EBSCO ของ มธ. + authtype=shib → นอกเครือข่ายจะเข้าผ่าน OpenAthens ของ มธ.
  custid: process.env.EDS_CUSTID ?? "s4775581",
  authtype: process.env.EDS_AUTHTYPE ?? "shib",
  // หน้าค้นหารวม EDS ({q} = คำค้น รูปแบบ EDS เช่น "AU ชื่อผู้แต่ง")
  uiSearchUrl: process.env.EDS_UI_SEARCH_URL || "",
  // URL ของบอทเอง ใช้ทำลิงก์หน้ารายการหนังสือตามหมวด (/api/browse)
  baseUrl: process.env.PUBLIC_BASE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "https://eds-line-bot.vercel.app"),
  dryRun: process.env.DRY_RUN === "1", // 1 = ไม่ส่งไป LINE จริง แค่ log payload
  // เรียงผล: date = ปีพิมพ์ใหม่ล่าสุดก่อน (ค่าเริ่มต้น), relevance = ตามความเกี่ยวข้อง, date2 = เก่าก่อน
  sort: process.env.EDS_SORT || "date",
  mockEds: process.env.MOCK_EDS === "1", // 1 = ใช้ไฟล์ fixtures/ แทนการเรียก EDS จริง
};

function authParams() {
  return (CFG.custid ? `&custid=${CFG.custid}` : "") + (CFG.authtype ? `&authtype=${CFG.authtype}` : "");
}
// ลิงก์รายละเอียดหนังสือ: เติม custid + authtype ให้ PLink (เดิมจะไปหน้า Login กลางของ EBSCO)
function detailLink(plink) {
  if (!plink || /[?&]custid=/.test(plink)) return plink;
  return plink + authParams();
}
// ลิงก์หน้าค้นหารวมของ EDS
function edsUiLink(bquery, scope = "book") {
  if (CFG.uiSearchUrl) return CFG.uiSearchUrl.replace("{q}", encodeURIComponent(bquery));
  // ใช้ตัวกรองเดียวกับขอบเขตในบอท (FC = แคตตาล็อก, FC1 = TUDC, RV = peer reviewed)
  const ui = scope === "book" ? (/FC:y/i.test(CFG.edsLimiter || "") ? "FC" : "") : (SCOPES[scope]?.ui || "");
  const lim = ui ? `&cli0=${ui}&clv0=Y` : "";
  return `https://search.ebscohost.com/login.aspx?direct=true&site=eds-live&scope=site&type=0${authParams()}${lim}&bquery=${encodeURIComponent(bquery)}`;
}

// ---------- EDS client (cache token) ----------
const eds = { authToken: null, authExpires: 0, sessionToken: null };
const TOKEN_ERRORS = new Set(["104", "105", "108", "109", "113"]); // auth/session หมดอายุหรือไม่ถูกต้อง

async function edsAuth() {
  const res = await fetch(`${CFG.edsBase}/authservice/rest/uidauth`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ UserId: CFG.edsUser, Password: CFG.edsPass, InterfaceId: CFG.edsInterface }),
  });
  const j = await res.json();
  if (!res.ok || !j.AuthToken) throw new Error(`EDS auth failed: ${JSON.stringify(j)}`);
  eds.authToken = j.AuthToken;
  eds.authExpires = Date.now() + (Number(j.AuthTimeout || 1800) - 60) * 1000; // เผื่อ 60 วินาที
  eds.sessionToken = null;
}

async function edsSession() {
  if (!eds.authToken || Date.now() > eds.authExpires) await edsAuth();
  const u = `${CFG.edsBase}/edsapi/rest/CreateSession?profile=${encodeURIComponent(CFG.edsProfile)}&guest=n`;
  const res = await fetch(u, { headers: { Accept: "application/json", "x-authenticationToken": eds.authToken } });
  const j = await res.json();
  if (!res.ok || !j.SessionToken) throw new Error(`EDS session failed: ${JSON.stringify(j)}`);
  eds.sessionToken = j.SessionToken;
}

async function edsSearch(query, opts = {}, retry = true) {
  if (CFG.mockEds) {
    return JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "eds_search_sample.json"), "utf8"));
  }
  if (!eds.sessionToken || Date.now() > eds.authExpires) await edsSession();
  const p = new URLSearchParams({
    query,
    resultsperpage: String(opts.rpp || Math.min(CFG.maxResults * 2, 100)), // ดึงเผื่อไว้ เพราะมีระเบียนซ้ำ
    pagenumber: String(opts.page || 1),
    view: "brief", // brief ก็มี Holdings (เลขหมู่) แล้ว ไม่ต้อง Retrieve ทีละเล่ม
    includefacets: "n",
    highlight: "n",
    searchmode: opts.mode || "all",
    sort: opts.sort || CFG.sort,
    // ให้ EDS แก้คำสะกด / แนะนำคำ (Did You Mean) — ปิดตอนสแกนหมวดเลขหมู่ ไม่ให้ "กต" ถูกแก้เป็นคำอื่น
    autosuggest: opts.spell ? "y" : "n",
    autocorrect: opts.spell ? "y" : "n",
  });
  const lim = opts.limiter !== undefined ? opts.limiter : CFG.edsLimiter;
  if (lim) p.append("limiter", lim);
  const res = await fetch(`${CFG.edsBase}/edsapi/rest/Search?${p}`, {
    headers: { Accept: "application/json", "x-authenticationToken": eds.authToken, "x-sessionToken": eds.sessionToken },
  });
  const j = await res.json();
  if (!res.ok) {
    if (retry && TOKEN_ERRORS.has(String(j.ErrorNumber))) {
      eds.authToken = null; // บังคับขอ token ใหม่ แล้วลองอีกครั้ง
      return edsSearch(query, opts, false);
    }
    throw new Error(`EDS search failed: ${JSON.stringify(j)}`);
  }
  return j;
}

// ---------- แปลงผล EDS เป็นข้อมูลที่ใช้แสดง ----------
function clean(s = "") {
  return s
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&")
    .replace(/<relatesTo>.*?<\/relatesTo>/g, "")
    .split(/<br\s*\/?>/i)[0] // บรรทัดแรก (ตัดบรรทัดถอดอักษรโรมันออก)
    .replace(/<[^>]+>/g, "")
    .trim();
}

// ---------- ขอบเขตการค้น ----------
// book = หนังสือในห้องสมุด (แคตตาล็อก TULIP) · tudc = คลังดิจิทัล มธ. (TUDC) · article = บทความวิชาการจากฐานข้อมูล · all = ทุกแหล่ง
const SCOPES = {
  book: { label: "หนังสือ", button: "📚 หนังสือในห้องสมุด", limiter: undefined, ui: "FC" },
  tudc: { label: "TUDC", button: "🗂 คลังดิจิทัล TUDC", limiter: "FC1:y", ui: "FC1" },
  article: { label: "บทความ", button: "📄 บทความวิชาการ", limiter: "RV:y", ui: "RV" },
  all: { label: "ทั้งหมด", button: "🔎 ทุกแหล่ง", limiter: "", ui: "" },
};
const SCOPE_WORDS = [
  [/^(?:หนังสือ|book)\s*[:：]\s*/i, "book"],
  [/^(?:tudc|คลังดิจิทัล|digital collections?)(?:\s*[:：]\s*|\s+)/i, "tudc"],
  [/^(?:บทความ|article|journal|วารสาร)\s*[:：]\s*/i, "article"],
  [/^(?:ทั้งหมด|ฐานข้อมูล|all|database)(?:\s*[:：]\s*|\s+)/i, "all"],
];

// อ่านขอบเขตจากข้อความ (คำนำ เช่น "TUDC การตลาด", "บทความ: AI" หรือคำในประโยค)
function detectScope(text) {
  let s = text.trim();
  for (const [re, scope] of SCOPE_WORDS) {
    if (re.test(s)) return { scope, text: s.replace(re, "") };
  }
  if (/tudc|คลังดิจิทัล|วิทยานิพนธ์|สารนิพนธ์|ดุษฎีนิพนธ์/i.test(s)) return { scope: "tudc", text: s.replace(/tudc|คลังดิจิทัล/ig, " ").trim() };
  if (/บทความ|วารสาร|article|journal|งานวิจัย/i.test(s)) return { scope: "article", text: s };
  if (/ฐานข้อมูล/.test(s)) return { scope: "all", text: s.replace(/(จาก|ใน)?ฐานข้อมูล/g, " ").trim() };
  return { scope: "book", text: s };
}

const TUDC_BASE = "https://digital.library.tu.ac.th/tu_dc/frontend/Info/item/dc:";

function parseRecord(r) {
  const item = (n) => (r.Items || []).find((i) => i.Name === n)?.Data;
  const copies = r.Holdings?.[0]?.HoldingSimple?.CopyInformationList || [];
  return {
    title: clean(item("Title") || r.RecordInfo?.BibRecord?.BibEntity?.Titles?.[0]?.TitleFull || "(ไม่มีชื่อเรื่อง)"),
    author: clean(item("Author") || ""),
    year: r.RecordInfo?.BibRecord?.BibRelationships?.IsPartOfRelationships?.[0]?.BibEntity?.Dates?.[0]?.Y || "",
    callNo: copies[0]?.ShelfLocator || "",
    location: copies[0]?.Sublocation || r.Header?.DbLabel || "",
    type: r.Header?.PubType || "",
    link: detailLink(r.PLink),
    an: r.Header?.An,
    db: r.Header?.DbId || "",
    dbLabel: r.Header?.DbLabel || "",
    source: (r.Header?.PubType || "") !== "Book"
      ? clean(r.RecordInfo?.BibRecord?.BibRelationships?.IsPartOfRelationships?.[0]?.BibEntity?.Titles?.[0]?.TitleFull || "") : "",
    doi: (r.RecordInfo?.BibRecord?.BibEntity?.Identifiers || []).find((i) => i.Type === "doi")?.Value || "",
    fullText: r.FullText?.Text?.Availability === "1",
    // TUDC มีหน้าฉบับเต็มบนเว็บคลังดิจิทัล: tldc.341085 → dc:341085
    tudcUrl: r.Header?.DbId === "ir01518a" && /^tldc\.\d+$/.test(r.Header?.An || "") ? TUDC_BASE + r.Header.An.split(".")[1] : "",
  };
}

function toBooks(result, filter = null, limit = CFG.maxResults, seen = new Set()) {
  const recs = result?.SearchResult?.Data?.Records || [];
  const books = [];
  for (const r of recs) {
    const b = parseRecord(r);
    if (filter && !filter(b)) continue;
    const key = `${b.title}|${b.year}|${b.callNo}`;
    if (seen.has(key)) continue; // ตัดระเบียนซ้ำ (พบในการทดสอบจริง)
    seen.add(key);
    books.push(b);
    if (books.length >= limit) break;
  }
  return { total: result?.SearchResult?.Statistics?.TotalHits || 0, books };
}

// ---------- ค้นตามช่อง (ชื่อเรื่อง ผู้แต่ง หัวเรื่อง คำสำคัญ ISBN) ----------
const FIELDS = [
  { re: /^(?:ชื่อเรื่อง|ชื่อหนังสือ|title|ti)\s*[:：]?\s+|^(?:ชื่อเรื่อง|ชื่อหนังสือ)/i, code: "TI", label: "ชื่อเรื่อง" },
  { re: /^(?:ชื่อผู้แต่ง|ผู้แต่ง|ผู้เขียน|author|au)\s*[:：]?\s+|^(?:ชื่อผู้แต่ง|ผู้แต่ง|ผู้เขียน)/i, code: "AU", label: "ผู้แต่ง" },
  { re: /^(?:หัวเรื่อง|subject|su)\s*[:：]?\s+|^หัวเรื่อง/i, code: "SU", label: "หัวเรื่อง" },
  { re: /^(?:คำสำคัญ|keyword|kw)\s*[:：]?\s+|^คำสำคัญ/i, code: "TX", label: "คำสำคัญ" },
  { re: /^(?:isbn)\s*[:：]?\s*/i, code: "IB", label: "ISBN" },
];

function parseField(q) {
  for (const f of FIELDS) {
    const m = q.match(f.re);
    let term = q.slice(m?.[0].length ?? 0).trim();
    if (f.code === "IB") term = term.replace(/[-\s]/g, "");
    if (m && term) return { ...f, term };
  }
  const digits = q.replace(/[-\s]/g, "");
  if (/^(97[89])?\d{9}[\dXx]$/.test(digits)) return { ...FIELDS[4], term: digits }; // ISBN 10/13 หลัก
  return null;
}

// ---------- ค้นตามหมวดเลขหมู่ / Call No. ----------
// รูปแบบ: นำด้วย หมวด / หมวดหมู่ / เลขหมู่ / call no. / callno / cn, หรือรหัสล้วน เช่น นว, กต, QA76, HF5415.1265
// ใส่เลขหมู่เต็มได้ เช่น "นว .ม736" หรือ "QA76.73 .P98"
// ส่วนท้าย (cutter) ต้องเป็น ". + ตัวอักษร + ตัวเลข" เช่น .ม736, .P98 — กัน "ว.วินิจฉัยกุล" ถูกมองเป็นเลขหมู่
const CLASS_RE = /^([ก-ฮ]{1,3}|[A-Z]{1,3}\d{0,5}(?:\.\d+)?)(\s*\.\s*[ก-ฮA-Za-z]\d.*)?$/;

function detectCallNo(q) {
  let s = q.trim(), explicit = false;
  const m = s.match(/^(?:หมวดหมู่|หมวด|เลขหมู่|call\s*no\.?|call\s*number|callno|cn)\s*[:：]?\s*(.+)$/i);
  if (m) { s = m[1].trim(); explicit = true; }
  const t = explicit ? s.replace(/^[a-z]+/, (x) => x.toUpperCase()) : s;
  const c = t.match(CLASS_RE);
  if (!c) return explicit ? { code: s, full: null, explicit } : null;
  // ตัวอักษรอังกฤษล้วน (AI, ESG, HR) มักเป็นคำย่อ ไม่ใช่หมวด → ต้องพิมพ์ "หมวด Q" ถ้าตั้งใจค้นหมวด
  if (!explicit && /^[A-Z]+$/.test(c[1])) return null;
  return { code: c[1], full: c[2] ? t : null, explicit };
}

const normCall = (s) => s.replace(/\s+/g, "").toUpperCase();

function callNoMatcher(code, full) {
  if (full) {
    const want = normCall(full);
    return (b) => normCall(b.callNo).startsWith(want);
  }
  const esc = code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // รหัสลงท้ายด้วยตัวเลข (QA76) ห้ามตามด้วยตัวเลขอีก (QA765 คนละหมวด) / รหัสตัวอักษร (Q, นว) ตามด้วยตัวเลขได้
  const next = /\d$/.test(code) ? "[\\s.]" : "[\\s.\\d]";
  const re = new RegExp(`^${esc}(?=${next}|$)`, "i");
  return (b) => re.test(b.callNo.trim());
}

const CALLNO_MAX_PAGES = Number(process.env.CALLNO_MAX_PAGES || 3); // หน้าละ 100 ระเบียน

// EDS ไม่มีฟิลด์ค้นเลขหมู่ (ทดสอบ CN: แล้วได้ 0) จึงค้นด้วยคำ แล้วกรองเลขหมู่จาก Holdings อีกชั้น
// หมวดไทยบางหมวดค้นด้วยรหัสตรง ๆ แล้วได้ชื่อเรื่องปน จึงแปลงเป็นหัวเรื่องก่อน — เพิ่มได้ทาง env CALLNO_QUERY_MAP (JSON)
// เลขหมู่ LC เช่น HF5415.1265, QA76 ค้นด้วยตัวเลขหมู่ได้ตรง (EDS ทำดัชนีเลขหมู่ LC ไว้)
const CALLNO_QUERY = Object.assign({ "นว": "SU นวนิยาย" }, JSON.parse(process.env.CALLNO_QUERY_MAP || "{}"));

// คำประเภทหนังสือที่ผู้ใช้พิมพ์ → หมวดเลขหมู่ (ใช้เมื่อพิมพ์มาแค่คำนี้คำเดียว เช่น "หานิยาย", "หาหนังสือมังงะ")
// เพิ่ม/แก้ได้ทาง env GENRE_MAP (JSON) เช่น {"เรื่องสั้น":"รส"}
const GENRE = Object.assign({
  "มังงะ": "กต", "manga": "กต", "การ์ตูน": "กต", "การ์ตูนญี่ปุ่น": "กต", "comic": "กต", "comics": "กต",
  "นิยาย": "นว", "นวนิยาย": "นว", "novel": "นว", "novels": "นว",
}, JSON.parse(process.env.GENRE_MAP || "{}"));
const GENRE_WORDS = Object.keys(GENRE).sort((a, b) => b.length - a.length)
  .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");

// EDS ไม่มีช่องเลขหมู่ แต่เลขหมู่ถูกทำดัชนีในคำค้นทั่วไป จึงค้นรหัสหมวด แล้วตัดเล่มที่มีรหัสนี้ในชื่อเรื่อง/ผู้แต่ง/หัวเรื่องออก
// ทดสอบจริง: "กต" เฉย ๆ 20 อันดับแรกไม่ใช่หมวด กต เลย / แบบนี้ได้ 870 รายการ 400 อันดับแรกเป็นหมวด กต ทั้งหมด
// ใช้คำค้นเดียวกันทั้งตอนสแกนในบอทและในลิงก์ "ดูเพิ่มเติม" บนหน้า EDS
function callNoQuery(code) {
  return CALLNO_QUERY[code] || `${code} NOT (TI ${code} OR AU ${code} OR SU ${code})`;
}

async function searchByCallNo(code, full = null, { startPage = 1, maxPages = CALLNO_MAX_PAGES, limit = CFG.maxResults } = {}) {
  const match = callNoMatcher(code, full);
  const query = callNoQuery(code);
  const seen = new Set();
  const books = [];
  let scanned = 0, page = startPage, more = true;
  for (; page < startPage + maxPages && books.length < limit; page++) {
    const res = await edsSearch(query, { rpp: 100, page });
    const recs = res?.SearchResult?.Data?.Records || [];
    scanned += recs.length;
    books.push(...toBooks(res, match, limit - books.length, seen).books);
    if (recs.length < 100) { more = false; page++; break; }
  }
  return { books, scanned, query, nextPage: more ? page : null };
}

// คำที่ผู้ใช้สะกดผิดบ่อย (แก้ก่อนส่ง EDS) — เพิ่มได้ทาง env TYPO_MAP (JSON)
const TYPO = Object.assign({
  "กาตูน": "การ์ตูน", "การตูน": "การ์ตูน",
  "คอมพิวเตอ ": "คอมพิวเตอร์ ", "อีบุ้ค": "อีบุ๊ก", "ecomonic": "economic", "econimic": "economic",
  "managment": "management", "marketting": "marketing", "psycology": "psychology",
}, JSON.parse(process.env.TYPO_MAP || "{}"));

function fixTypos(q) {
  let s = q;
  for (const [bad, good] of Object.entries(TYPO)) s = s.split(bad).join(good);
  return s;
}

const termsOf = (x) => (Array.isArray(x) ? x : x ? [x] : [])
  .map((t) => (typeof t === "string" ? t : t?.Term || t?.Value || "")).filter(Boolean);

// ค้นแบบคำค้น/ช่อง พร้อมขั้นตอนสำรองเมื่อไม่พบ: แก้คำสะกด → คำแนะนำจาก EDS → ค้นแบบตรงบางคำ
async function searchWithFallback(fieldCode, term, scope = "book") {
  const q = (t) => (fieldCode ? `${fieldCode} ${t}` : t);
  const limiter = SCOPES[scope]?.limiter;
  let note = null;
  let used = fixTypos(term);
  if (used !== term) note = `แก้คำสะกดเป็น "${used}"`;
  let res = await edsSearch(q(used), { spell: true, limiter });
  const corrected = termsOf(res?.SearchResult?.AutoCorrectedTerms)[0];
  if (corrected) { used = corrected; note = `ค้นหาแทนด้วย "${corrected}"`; }
  let parsed = toBooks(res);
  if (!parsed.books.length) {
    const sug = termsOf(res?.SearchResult?.AutoSuggestedTerms)[0];
    if (sug && sug.toLowerCase() !== used.toLowerCase()) {
      const r2 = toBooks(await edsSearch(q(sug), { limiter }));
      if (r2.books.length) { parsed = r2; used = sug; note = `ไม่พบ "${term}" แสดงผลของ "${sug}" แทน`; }
    }
  }
  let mode = "all";
  if (!parsed.books.length && /\s/.test(used.trim())) {
    const r3 = toBooks(await edsSearch(q(used), { mode: "any", limiter }));
    if (r3.books.length) { parsed = r3; mode = "any"; note = `ไม่พบผลที่ตรงทุกคำของ "${used}" แสดงผลที่ตรงบางคำ`; }
  }
  return { ...parsed, used, note, searchQuery: q(used), searchMode: mode };
}

async function search(q, scope = "book") {
  const f = parseField(q);
  if (f) {
    const r = await searchWithFallback(f.code, f.term, scope);
    return { mode: "field", scope, field: f.label, term: r.used, query: q, ...r };
  }
  // หมวดเลขหมู่มีเฉพาะหนังสือในห้องสมุด / คำประเภท (มังงะ, นิยาย) แปลงเป็นหมวดก่อน
  const genre = scope === "book" ? GENRE[q.trim().toLowerCase()] : null;
  const cn = genre ? { code: genre, full: null, explicit: true } : scope === "book" ? detectCallNo(q) : null;
  if (cn) {
    const r = await searchByCallNo(cn.code, cn.full);
    if (r.books.length || cn.explicit) {
      return { mode: "callno", scope, code: cn.full || cn.code, cls: cn.code, full: cn.full, genre: genre ? q.trim() : null, query: q, searchQuery: r.query, total: r.books.length, scanned: r.scanned, books: r.books };
    }
  }
  const r = await searchWithFallback(null, q, scope);
  return { mode: "keyword", scope, query: r.used, ...r };
}

// ---------- Flex Message ----------
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

function bookBubble(b) {
  const row = (label, value) => ({
    type: "box", layout: "baseline", spacing: "sm",
    contents: [
      { type: "text", text: label, size: "xs", color: "#8C8C8C", flex: 2 },
      { type: "text", text: value || "-", size: "xs", color: "#333333", flex: 5, wrap: true },
    ],
  });
  const btn = (label, uri, primary = true) => ({ type: "button", style: primary ? "primary" : "secondary", height: "sm",
    ...(primary ? { color: "#8B0000" } : {}), action: { type: "uri", label, uri } });
  let tag = b.type || "Book", rows, buttons;
  if (b.tudcUrl) {
    // คลังดิจิทัล มธ. — เปิดฉบับเต็มบนเว็บ TUDC ได้ทันที
    tag = `TUDC · ${b.type || "Digital"}`;
    rows = [row("ผู้แต่ง", cut(b.author, 60)), row("ปี", b.year), row("แหล่ง", "TU Digital Collections")];
    buttons = [btn("เปิดฉบับเต็ม (TUDC)", b.tudcUrl), btn("ดูใน EDS", b.link, false)];
  } else if (b.db !== "cat09466a" && b.source) {
    // บทความจากฐานข้อมูล
    rows = [row("ผู้แต่ง", cut(b.author, 60)), row("ปี", b.year), row("วารสาร", cut(b.source, 60)),
      row("ฐานข้อมูล", cut(b.dbLabel, 40)), row("ฉบับเต็ม", b.fullText ? "มีใน EBSCO" : "ตรวจสอบในหน้ารายละเอียด")];
    buttons = [btn("ดูรายละเอียด", b.link)];
    if (b.doi) buttons.push(btn("DOI", `https://doi.org/${b.doi}`, false));
  } else {
    rows = [row("ผู้แต่ง", cut(b.author, 60)), row("ปีพิมพ์", b.year), row("เลขหมู่", b.callNo), row("ที่อยู่", b.location)];
    buttons = [btn("ดูรายละเอียด", b.link)];
  }
  return {
    type: "bubble", size: "kilo",
    body: {
      type: "box", layout: "vertical", spacing: "sm",
      contents: [
        { type: "text", text: tag, size: "xxs", color: "#B8860B", weight: "bold" },
        { type: "text", text: cut(b.title, 120), weight: "bold", size: "sm", wrap: true, maxLines: 4 },
        ...rows,
      ],
    },
    footer: { type: "box", layout: "vertical", spacing: "sm", contents: buttons },
  };
}

function labelOf(r) {
  if (r.mode === "callno") return `หมวดเลขหมู่ "${r.code}"` + (r.genre ? ` (${r.genre})` : "");
  if (r.mode === "field") return `${r.field} "${r.term}"`;
  return `"${r.query}"`;
}

function moreLink(r) {
  // ทุกโหมดเปิดหน้าค้นหารวมของ EDS ด้วยคำค้นและขอบเขตเดียวกับบอท
  // หมวดเลขหมู่: กต → "กต NOT (TI กต OR AU กต OR SU กต)", นว → "SU นวนิยาย"
  return edsUiLink(r.searchQuery || r.query, r.scope);
}

function moreBubble(r) {
  return {
    type: "bubble", size: "kilo",
    body: {
      type: "box", layout: "vertical", spacing: "md", justifyContent: "center",
      contents: [
        { type: "text", text: "ดูผลทั้งหมด", weight: "bold", size: "lg", align: "center", color: "#8B0000" },
        { type: "text", text: labelOf(r), size: "sm", align: "center", wrap: true },
        { type: "text", text: r.mode === "callno" ? "เปิดรายการหนังสือในหมวดนี้บน EDS" : "เปิดหน้าค้นหารวมของห้องสมุด (EDS)",
          size: "xs", color: "#8C8C8C", align: "center", wrap: true },
      ],
    },
    footer: {
      type: "box", layout: "vertical",
      contents: [{ type: "button", style: "secondary", height: "sm",
        action: { type: "uri", label: "ดูเพิ่มเติม", uri: moreLink(r) } }],
    },
  };
}

const HELP_TEXT = [
  "ค้นหนังสือได้หลายแบบ:",
  "• คำสำคัญ: พิมพ์คำค้นได้เลย เช่น การตลาดดิจิทัล",
  "• ชื่อเรื่อง: ชื่อเรื่อง นววิถี",
  "• ผู้แต่ง: ผู้แต่ง ว.วินิจฉัยกุล",
  "• หัวเรื่อง: หัวเรื่อง นวนิยายไทย",
  "• หมวด: หมวด นว หรือพิมพ์ นว, กต, QA76",
  "• Call No.: เลขหมู่ HF5415.1265 หรือ นว .ม736",
  "• ISBN: พิมพ์เลข ISBN 10/13 หลัก",
  "",
  "เลือกแหล่งที่ค้น (ค่าเริ่มต้น = หนังสือในห้องสมุด):",
  "• TUDC: TUDC การตลาดดิจิทัล หรือ วิทยานิพนธ์ การตลาด",
  "• บทความวิชาการ: บทความ: digital marketing",
  "• ทุกแหล่ง/ฐานข้อมูล: ทั้งหมด: AI",
  "หรือกดปุ่มด้านล่างผลค้นเพื่อสลับแหล่ง",
].join("\n");

// ปุ่มลัดสลับแหล่งค้นด้วยคำค้นเดิม (ส่งเป็นข้อความ "TUDC: คำค้น")
function scopeQuickReply(r) {
  const term = r.mode === "field" ? `${r.field} ${r.term}` : r.mode === "callno" ? r.query : r.query;
  const items = Object.entries(SCOPES).filter(([k]) => k !== r.scope).map(([, v]) => ({
    type: "action",
    action: { type: "message", label: cut(v.button, 20), text: cut(`${v.label}: ${term}`, 300) },
  }));
  return { items };
}

function buildReply(r) {
  const label = labelOf(r);
  const where = SCOPES[r.scope]?.label || "หนังสือ";
  const qr = r.mode === "callno" ? undefined : scopeQuickReply(r);
  if (!r.books.length) {
    return [{ type: "text", text: `ไม่พบ${where}สำหรับ ${label} ลองค้นในแหล่งอื่นด้านล่าง หรือพิมพ์ "วิธีค้น"`, ...(qr ? { quickReply: qr } : {}) }];
  }
  let head = r.mode === "callno"
    ? `หนังสือใน${label} ${r.books.length} รายการ (ใหม่ล่าสุดก่อน)`
    : `[${where}] พบ ${r.total.toLocaleString()} รายการสำหรับ ${label} แสดง ${r.books.length} รายการแรก`;
  if (r.note) head = `${r.note}\n${head}`;
  return [
    { type: "text", text: head },
    { type: "flex", altText: cut(`ผลค้นหา: ${label}`, 400),
      contents: { type: "carousel", contents: [...r.books.map(bookBubble), moreBubble(r)] },
      ...(qr ? { quickReply: qr } : {}) },
  ];
}

// ---------- LINE ----------
function verifySignature(rawBody, signature) {
  if (!CFG.lineSecret || !signature) return false;
  const digest = crypto.createHmac("sha256", CFG.lineSecret).update(rawBody).digest("base64");
  const a = Buffer.from(digest), b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function lineReply(replyToken, messages) {
  const payload = { replyToken, messages };
  if (CFG.dryRun) {
    console.log("[DRY_RUN] reply payload:\n" + JSON.stringify(payload, null, 2));
    try { fs.writeFileSync(path.join(__dirname, "last_reply.json"), JSON.stringify(payload, null, 2)); } catch {} // บน Vercel เขียนไฟล์ไม่ได้ ไม่เป็นไร
    return;
  }
  const res = await fetch("https://api.line.me/v2/bot/message/reply", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${CFG.lineToken}` },
    body: JSON.stringify(payload),
  });
  if (!res.ok) console.error("LINE reply error", res.status, await res.text());
  else console.log("LINE reply ok");
}

// ตัดคำขึ้นต้น/ลงท้ายที่ผู้ใช้พิมพ์แบบภาษาพูด เช่น "หาหนังสือ ai", "มีหนังสือเรื่องการตลาดไหมครับ"
// (EDS ใช้ searchmode=all ถ้าไม่ตัด คำว่า "หาหนังสือ" จะทำให้ไม่พบผลเลย — พบจากการทดสอบจริง)
function cleanQuery(text) {
  const orig = text.trim().replace(/\s+/g, " ");
  let s = orig;
  const NOUN = "(หนังสือ|บทความ|e-?books?|อีบุ๊ก|อีบุ๊ค|ตำรา|วิทยานิพนธ์|งานวิจัย)";
  const PREFIX = [
    new RegExp(`^(ช่วย\\s*)?(ค้นหา|ค้น|หา|ขอ|อยากได้|อยากหา|อยากอ่าน|มี)\\s*(?=${NOUN}|${GENRE_WORDS})`, "i"),
    /^(ช่วย\s*)?(ค้นหา|ค้น|หา|ขอ|อยากได้|อยากหา|ต้องการ)\s+/,
    /^(ที่|ใน)?\s*(หอสมุด|ห้องสมุด)\s*(มี|ของ)?\s*/,
    /^มี\s+/,
    new RegExp(`^${NOUN}\\s*(เรื่อง|เกี่ยวกับ|ด้าน|ของ|หมวด)?\\s*`, "i"),
    // คำนำหน้าตำแหน่ง/คำเรียกผู้แต่ง ไม่อยู่ในชื่อผู้แต่งในระเบียน
    /^(อาจารย์|ศาสตราจารย์|รองศาสตราจารย์|ผู้ช่วยศาสตราจารย์|ศ\.|รศ\.|ผศ\.)\s*(ดร\.)?\s*(?=\S)/,
    /^ดร\.\s*(?=\S)/,
  ];
  let prev;
  do {
    prev = s;
    for (const re of PREFIX) s = s.replace(re, "");
    s = s.replace(/\s*(ไหม|มั้ย|มั๊ย|บ้าง|หน่อย|ให้หน่อย|ให้|ด้วย|ครับ|ค่ะ|คะ|นะ|จ้า|ที)\s*[?？!]*$/, "");
  } while (s !== prev && s);
  return s.trim() || orig;
}

async function handleEvent(ev) {
  if (ev.type !== "message" || ev.message?.type !== "text") return;
  const raw = ev.message.text;
  const { scope, text } = detectScope(raw);
  const q = cleanQuery(text);
  if (!q) return;
  if (/^(วิธีค้น|วิธีใช้|ช่วยเหลือ|help|\?)$/i.test(q)) return lineReply(ev.replyToken, [{ type: "text", text: HELP_TEXT }]);
  const t0 = Date.now();
  try {
    const r = await search(q, scope);
    console.log(`"${raw}" → ${scope}/${r.mode} "${r.code || r.query}" → ${r.books.length} shown` +
      (r.mode === "callno" ? ` (scanned ${r.scanned})` : ` of ${r.total}`) + (r.note ? ` [${r.note}]` : "") + `, ${Date.now() - t0} ms`);
    await lineReply(ev.replyToken, buildReply(r));
  } catch (e) {
    console.error(e);
    await lineReply(ev.replyToken, [{ type: "text", text: "ขออภัย ระบบค้นหาขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง" }]);
  }
}

// ---------- ใช้ร่วมกันระหว่าง server.js และ Vercel ----------
async function processWebhook(rawBody, signature) {
  if (!verifySignature(rawBody, signature)) return { status: 401, text: "invalid signature" };
  let body;
  try { body = JSON.parse(rawBody.toString("utf8")); } catch { return { status: 400, text: "bad json" }; }
  await Promise.all((body.events || []).map(handleEvent));
  return { status: 200, text: "OK" };
}

// ---------- หน้ารายการหนังสือตามหมวด (/api/browse?cn=กต&p=1) ----------
const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function browseCallNo(cnText, startPage = 1, limit = 100) {
  const cn = detectCallNo(`หมวด ${cnText}`);
  const r = await searchByCallNo(cn.code, cn.full, { startPage, maxPages: 5, limit });
  return { code: cn.full || cn.code, ...r };
}

function renderBrowsePage({ code, books, nextPage, scanned, startPage }) {
  const item = (b) => `<li><div class="t">${esc(b.title)}</div>
<div class="m">${esc(b.author || "-")} · ${esc(b.year || "-")}</div>
<div class="c">${esc(b.callNo)} <span>${esc(b.location)}</span></div>
<a class="btn" href="${esc(b.link)}">ดูรายละเอียด</a></li>`;
  const next = nextPage ? `<a class="more" href="?cn=${encodeURIComponent(code)}&p=${nextPage}">หน้าถัดไป →</a>` : "";
  return `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>หมวดเลขหมู่ ${esc(code)} — หอสมุด มธ.</title>
<style>body{font-family:system-ui,-apple-system,"Noto Sans Thai",sans-serif;margin:0;background:#f6f4f1;color:#222}
header{background:#8B0000;color:#fff;padding:16px}h1{font-size:18px;margin:0}header p{margin:4px 0 0;font-size:13px;opacity:.85}
ul{list-style:none;margin:0;padding:12px}li{background:#fff;border-radius:10px;padding:12px 14px;margin-bottom:10px;box-shadow:0 1px 2px rgba(0,0,0,.06)}
.t{font-weight:600;line-height:1.4}.m{font-size:13px;color:#666;margin-top:4px}.c{font-size:13px;margin-top:4px;color:#B8860B;font-weight:600}.c span{color:#888;font-weight:400}
.btn{display:inline-block;margin-top:8px;background:#8B0000;color:#fff;text-decoration:none;padding:6px 12px;border-radius:6px;font-size:13px}
.more{display:block;text-align:center;margin:4px 12px 24px;padding:12px;background:#fff;border-radius:10px;color:#8B0000;text-decoration:none;font-weight:600}
.empty{padding:24px;text-align:center;color:#666}</style></head><body>
<header><h1>หนังสือในหมวดเลขหมู่ ${esc(code)}</h1><p>${books.length} รายการในชุดนี้ (ตรวจ ${scanned} ระเบียน เริ่มที่หน้า ${startPage})</p></header>
${books.length ? `<ul>${books.map(item).join("")}</ul>` : `<div class="empty">ไม่พบหนังสือในหมวดนี้</div>`}
${next}</body></html>`;
}

module.exports = { detectScope, SCOPES, CFG, processWebhook, toBooks, buildReply, verifySignature, edsSearch, cleanQuery, detectCallNo, parseField, search, detailLink, edsUiLink, browseCallNo, renderBrowsePage, moreLink, callNoQuery };
