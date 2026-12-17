// สร้างไฟล์ docs/สรุปการค้นหาด้วย-EDS-API.docx: npm i docx && node tools/build-summary-docx.js "docs/สรุปการค้นหาด้วย-EDS-API.docx"
const fs = require("fs");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, ShadingType,
  AlignmentType, LevelFormat, ExternalHyperlink, BorderStyle, HeadingLevel, Footer, PageNumber,
} = require("docx");

const FONT = { ascii: "Tahoma", hAnsi: "Tahoma", cs: "Tahoma", eastAsia: "Tahoma" };
const MONO = { ascii: "Consolas", hAnsi: "Consolas", cs: "Tahoma", eastAsia: "Tahoma" };
const RED = "8B0000";
const W = 9026; // A4 width minus 1" margins (DXA)

// inline markup: **bold** and `code`
function runs(text, base = {}) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(new TextRun({ text: text.slice(last, m.index), font: FONT, ...base }));
    const t = m[0];
    if (t.startsWith("**")) out.push(new TextRun({ text: t.slice(2, -2), bold: true, font: FONT, ...base }));
    else out.push(new TextRun({ text: t.slice(1, -1), font: MONO, color: "7A1F1F", ...base }));
    last = m.index + t.length;
  }
  if (last < text.length) out.push(new TextRun({ text: text.slice(last), font: FONT, ...base }));
  return out;
}
const P = (t, o = {}) => new Paragraph({ children: runs(t), spacing: { after: 120 }, ...o });
const H1 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: t, font: FONT })] });
const H2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: t, font: FONT })] });
const B = (t, level = 0) => new Paragraph({ numbering: { reference: "bullets", level }, children: runs(t), spacing: { after: 60 } });
const N = (t, ref = "steps") => new Paragraph({ numbering: { reference: ref, level: 0 }, children: runs(t), spacing: { after: 60 } });

// code block: shaded box, one paragraph per line
function CODE(lines) {
  const arr = Array.isArray(lines) ? lines : lines.split("\n");
  return arr.map((l, i) => new Paragraph({
    shading: { type: ShadingType.CLEAR, fill: "F3F1EE", color: "auto" },
    border: {
      left: { style: BorderStyle.SINGLE, size: 18, color: RED, space: 6 },
      ...(i === 0 ? { top: { style: BorderStyle.SINGLE, size: 2, color: "F3F1EE", space: 4 } } : {}),
      ...(i === arr.length - 1 ? { bottom: { style: BorderStyle.SINGLE, size: 2, color: "F3F1EE", space: 4 } } : {}),
    },
    spacing: { after: i === arr.length - 1 ? 160 : 0, line: 260 },
    keepNext: i < arr.length - 1, keepLines: true,
    indent: { left: 120 },
    children: [new TextRun({ text: l || " ", font: MONO, size: 17 })],
  }));
}


// ลิงก์เต็มบรรทัดเดียว คลิกได้
function LINK(url) {
  return new Paragraph({
    shading: { type: ShadingType.CLEAR, fill: "EAF3EA", color: "auto" },
    border: { left: { style: BorderStyle.SINGLE, size: 18, color: "2E7D32", space: 6 } },
    indent: { left: 120 }, spacing: { after: 160 },
    children: [new ExternalHyperlink({ link: url, children: [new TextRun({ text: url, font: MONO, size: 16, color: "0B57D0", underline: {} })] })],
  });
}

// note box
function NOTE(text, fill = "FFF4E0", bar = "B8860B") {
  return new Paragraph({
    shading: { type: ShadingType.CLEAR, fill, color: "auto" },
    border: { left: { style: BorderStyle.SINGLE, size: 24, color: bar, space: 8 } },
    indent: { left: 160 }, spacing: { before: 80, after: 160 },
    children: runs(text),
  });
}

const border = { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC" };
const borders = { top: border, bottom: border, left: border, right: border };
function TABLE(head, rows, widths) {
  const total = widths.reduce((a, b) => a + b, 0);
  const cell = (t, i, isHead) => new TableCell({
    width: { size: widths[i], type: WidthType.DXA }, borders,
    shading: isHead ? { type: ShadingType.CLEAR, fill: RED, color: "auto" } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: [new Paragraph({ children: isHead ? [new TextRun({ text: t, bold: true, color: "FFFFFF", font: FONT, size: 20 })] : runs(t, { size: 20 }) })],
  });
  return new Table({
    width: { size: total, type: WidthType.DXA }, columnWidths: widths,
    rows: [
      new TableRow({ tableHeader: true, children: head.map((h, i) => cell(h, i, true)) }),
      ...rows.map((r) => new TableRow({ children: r.map((c, i) => cell(c, i, false)) })),
    ],
  });
}
const GAP = () => new Paragraph({ spacing: { after: 120 }, children: [] });

const children = [
  // ---------- Title ----------
  new Paragraph({ alignment: AlignmentType.LEFT, spacing: { after: 60 },
    children: [new TextRun({ text: "สรุปการค้นหาหนังสือด้วย EBSCO EDS API", bold: true, size: 40, color: RED, font: FONT })] }),
  new Paragraph({ spacing: { after: 60 },
    children: [new TextRun({ text: "บอท LINE OA หอสมุดแห่งมหาวิทยาลัยธรรมศาสตร์ เวอร์ชัน 0.5.5", size: 24, font: FONT })] }),
  new Paragraph({ spacing: { after: 240 }, border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: RED, space: 6 } },
    children: [new TextRun({ text: "สำหรับบริษัทผู้พัฒนา · ทดสอบกับระบบจริง 14–16 ธันวาคม 2569", size: 20, color: "666666", font: FONT })] }),

  NOTE("**อ่านแค่หน้านี้ก็พอเข้าใจ:** (1) ล้างคำค้นก่อนส่ง (2) ใช้ `searchmode=all` ก่อนเสมอ ใช้ `any` เฉพาะตอน `all` ได้ 0 (3) คำว่า มังงะ/นิยาย ต้องแปลงเป็นหมวด กต/นว ก่อนค้น (4) ส่ง `sort=date` ให้เล่มใหม่ขึ้นก่อน (5) ลิงก์ดูเพิ่มเติมต้องเขียน `limiters=FC%3AY` โดย**ไม่มี + ต่อท้าย**", "FBEAEA", RED),

  // ---------- 1 ----------
  H1("1. ภาพรวม: ผู้ใช้พิมพ์ 1 ข้อความ ระบบทำอะไร"),
  N("**ล้างคำค้น** ตัดคำพูดทั่วไปออก เช่น `หาหนังสือมังงะให้หน่อย` → `มังงะ`"),
  N("**ดูว่าเป็นการค้นแบบไหน** หมวดหนังสือ (มังงะ, นิยาย, กต, นว) / ตามช่อง (ผู้แต่ง, ชื่อเรื่อง, ISBN) / คำสำคัญทั่วไป"),
  N("**สร้างคำค้นและเรียก EDS Search API** พร้อมตัวกรองแหล่ง และเรียงปีใหม่ล่าสุดก่อน"),
  N("**กรองและตัดเล่มซ้ำ** เลือก 10 เล่มแรก"),
  N("**ตอบกลับเป็นการ์ด** 10 ใบ + การ์ด “ดูเพิ่มเติม” ที่ลิงก์ไปหน้า EDS ด้วยคำค้นเดียวกัน"),

  // ---------- 2 ----------
  H1("2. ล้างคำค้นก่อนส่ง (สำคัญมาก)"),
  P("EDS ค้นทุกคำที่ส่งไป ถ้าส่งทั้งประโยค คำว่า “หา” “หนังสือ” “ให้หน่อย” จะถูกนับเป็นคำที่ต้องเจอด้วย ทำให้ได้ 0 รายการ"),
  TABLE(["ผู้ใช้พิมพ์", "ส่งให้ EDS"], [
    ["หาหนังสือ ai ให้หน่อย", "`ai`"],
    ["หาหนังสือมังงะ / อยากได้มังงะ", "`มังงะ` (แล้วแปลงเป็นหมวด กต ในข้อ 4)"],
    ["หานิยาย", "`นิยาย` (แล้วแปลงเป็นหมวด นว)"],
    ["หาหนังสือของอาจารย์ ไผทชิต เอกจริยกร", "`ไผทชิต เอกจริยกร`"],
    ["ช่วยหาบทความ ESG ด้วยครับ", "`ESG` (แหล่ง = บทความ)"],
  ], [4300, 4726]),
  GAP(),
  P("คำที่ตัด: ต้นประโยค `หา ค้นหา ขอ อยากได้ ต้องการ หนังสือ บทความ อาจารย์ ผศ. ดร.` · ท้ายประโยค `ไหม บ้าง หน่อย ให้ ด้วย ครับ ค่ะ นะ ที`"),

  // ---------- 3 ----------
  H1("3. searchmode: all กับ any ใช้อย่างไร"),
  TABLE(["searchmode", "ความหมาย", "ผล"], [
    ["`all`", "ต้องมี**ทุกคำ**", "ผลน้อยแต่ตรง (ใช้เป็นหลัก)"],
    ["`any`", "มี**คำใดคำหนึ่ง**ก็พอ", "ผลเยอะแต่ปน (ใช้เป็นแผนสำรอง)"],
  ], [1800, 3400, 3826]),
  GAP(),
  H2("กติกาที่บอทใช้"),
  N("ค้นด้วย `searchmode=all` ก่อนเสมอ", "rule"),
  N("ถ้าได้ 0 และ EDS แนะนำคำสะกดใหม่ → ลองคำนั้นด้วย `all`", "rule"),
  N("ถ้ายังได้ 0 **และคำค้นมีหลายคำ (มีช่องว่าง)** → ลองใหม่ด้วย `searchmode=any` และบอกผู้ใช้ว่า “ไม่พบผลที่ตรงทุกคำ แสดงผลที่ตรงบางคำ”", "rule"),
  NOTE("ภาษาไทยที่พิมพ์ติดกัน เช่น `การตลาดดิจิทัล` EDS นับเป็น 1 คำ ใช้ all หรือ any ได้ผลเท่ากัน · **ห้ามใช้ any กับคำค้นที่มี NOT / OR** (เช่น การค้นหมวดในข้อ 4) เพราะ any ไม่อ่านเป็นคำสั่ง"),
  P("ตัวอย่างจริง: `Community-led organizations` → `all` ได้ **0** → `any` ได้ **9,312** รายการ"),

  // ---------- 4 ----------
  H1("4. ค้น “มังงะ” “นิยาย” ให้ได้ตามหมวด"),
  H2("ปัญหา"),
  P("หนังสือมังงะลงเลขหมู่ไว้ที่ **กต** (เช่น `กต .ช785`) แต่ชื่อเรื่องส่วนใหญ่ไม่มีคำว่า “มังงะ” และ EDS **ไม่มีช่องค้นเลขหมู่** ถ้าส่งคำว่า มังงะ ไปตรง ๆ จะได้แค่เล่มที่ชื่อเรื่องมีคำนี้"),
  TABLE(["คำค้นที่ส่ง", "จำนวนผล", "ตรงหมวด กต ไหม"], [
    ["`มังงะ`", "47", "ไม่ — เป็นชื่อเรื่องที่มีคำว่ามังงะ"],
    ["`กต`", "906", "20 อันดับแรกไม่ใช่หมวด กต (เช่น กตปุญฺโญนุสรณ์)"],
    ["`กต NOT (TI กต OR AU กต OR SU กต)`", "870", "**ใช่ 100%** (100 เล่มแรก)"],
  ], [4200, 1300, 3526]),
  GAP(),
  H2("วิธีแก้ 3 ขั้น"),
  P("**ขั้นที่ 1 แปลงคำประเภทเป็นหมวด** (เฉพาะเมื่อพิมพ์มาคำเดียว ถ้ามีคำอื่นต่อ เช่น “นิยายแฟนตาซี” ให้ค้นเป็นคำสำคัญปกติ)"),
  TABLE(["คำที่ผู้ใช้พิมพ์", "หมวด"], [
    ["มังงะ · การ์ตูน · การ์ตูนญี่ปุ่น · manga · comic · comics", "`กต`"],
    ["นิยาย · นวนิยาย · novel · novels", "`นว`"],
  ], [6600, 2426]),
  GAP(),
  P("**ขั้นที่ 2 สร้างคำค้นของหมวด**"),
  ...CODE([
    "กต  →  กต NOT (TI กต OR AU กต OR SU กต)    ตัดเล่มที่มี “กต” ในชื่อเรื่อง/ผู้แต่ง/หัวเรื่อง",
    "นว  →  SU นวนิยาย                           ค้นจากหัวเรื่องแม่นกว่า",
  ]),
  P("**ขั้นที่ 3 เรียก API แล้วกรองเลขหมู่อีกชั้น** ดึงครั้งละ 100 (สูงสุด 3 หน้า) เก็บเฉพาะเล่มที่เลขหมู่ (`ShelfLocator`) ขึ้นต้นด้วย กต แล้วตามด้วยช่องว่าง จุด หรือตัวเลข: `กต .ช785` ✓ `กต.45` ✓ `กตญ 10` ✗"),

  // ---------- 5 ----------
  H1("5. เรียงปีพิมพ์ใหม่ล่าสุดก่อน"),
  TABLE(["ที่ไหน", "ส่งค่าอะไร", "ผลทดสอบ"], [
    ["EDS API (การ์ดในแชท)", "`sort=date`", "หมวด กต: ปี 2026 → 2024 ตรงหมวด 100/100"],
    ["ลิงก์ research.ebsco.com", "`sort=date%3Adesc`", "หน้าเว็บแสดง “Date newest”"],
  ], [2700, 2500, 3826]),
  GAP(),
  P("ค่าอื่น: `relevance` (ค่าเริ่มต้นของ EDS) · `date2` = เก่าก่อน"),

  // ---------- 6 ----------
  H1("6. ตัวอย่างคำขอ API ครบชุด"),
  H2("6.1 ขอสิทธิ์ (ทำครั้งแรก หรือเมื่อ token หมดอายุ 30 นาที)"),
  ...CODE([
    "POST https://eds-api.ebscohost.com/authservice/rest/uidauth",
    "{ \"UserId\": \"<EDS_USER_ID>\", \"Password\": \"<EDS_PASSWORD>\", \"InterfaceId\": \"line-oa-bot\" }",
    "→ { \"AuthToken\": \"…\", \"AuthTimeout\": \"1800\" }",
    "",
    "GET https://eds-api.ebscohost.com/edsapi/rest/CreateSession?profile=<EDS_PROFILE>&guest=n",
    "x-authenticationToken: <AuthToken>",
    "→ { \"SessionToken\": \"…\" }",
  ]),
  H2("6.2 ค้นคำสำคัญ (เช่น การตลาดดิจิทัล)"),
  ...CODE([
    "GET https://eds-api.ebscohost.com/edsapi/rest/Search",
    "    ?query=การตลาดดิจิทัล",
    "    &searchmode=all&sort=date",
    "    &resultsperpage=20&pagenumber=1",
    "    &view=brief&includefacets=n&highlight=n",
    "    &autosuggest=y&autocorrect=y",
    "    &limiter=FC:y",
    "x-authenticationToken: <AuthToken>",
    "x-sessionToken: <SessionToken>",
  ]),
  H2("6.3 ค้นมังงะ (หมวด กต)"),
  ...CODE([
    "GET https://eds-api.ebscohost.com/edsapi/rest/Search",
    "    ?query=กต NOT (TI กต OR AU กต OR SU กต)      ← เข้ารหัส URL ก่อนส่ง",
    "    &searchmode=all&sort=date",
    "    &resultsperpage=100&pagenumber=1              ← ไม่ครบ 10 เล่ม ดึงหน้า 2, 3 ต่อ",
    "    &view=brief&includefacets=n&highlight=n",
    "    &autosuggest=n&autocorrect=n                  ← ปิด ไม่ให้แก้คำ “กต”",
    "    &limiter=FC:y",
  ]),
  H2("6.4 อ่านข้อมูลจากผลค้น"),
  TABLE(["ข้อมูล", "ตำแหน่งใน JSON (ต่อ 1 รายการใน SearchResult.Data.Records[])"], [
    ["ชื่อเรื่อง", "`Items[Name=Title].Data` (ตัดหลัง <br /> ทิ้ง)"],
    ["ผู้แต่ง", "`Items[Name=Author].Data`"],
    ["ปีพิมพ์", "`RecordInfo.BibRecord.BibRelationships.IsPartOfRelationships[0].BibEntity.Dates[0].Y`"],
    ["เลขหมู่", "`Holdings[0].HoldingSimple.CopyInformationList[0].ShelfLocator`"],
    ["ที่อยู่", "`Holdings[0].HoldingSimple.CopyInformationList[0].Sublocation`"],
    ["ลิงก์รายละเอียด", "`PLink` + `&custid=s4775581&authtype=shib` (เข้าผ่าน OpenAthens)"],
    ["จำนวนผลทั้งหมด", "`SearchResult.Statistics.TotalHits`"],
  ], [2000, 7026]),
  GAP(),

  // ---------- 7 ----------
  H1("7. ลิงก์ “ดูเพิ่มเติม” ไปหน้า EBSCO Research"),
  H2("ทำไมลิงก์ที่บริษัททำไม่ตรง"),
  ...CODE(["…/search/results?limiters=FC%3AY+&q=กต+NOT+…"]),
  P("มีเครื่องหมาย `+` เกินหลัง `FC%3AY` ใน URL เครื่องหมาย + แปลว่า “ช่องว่าง” ค่าที่ส่งจึงเป็น `\"FC:Y \"` ระบบอ่านไม่ออก **ตัวกรองไม่ทำงาน** ผลคือได้ 901 รายการ อันดับ 1 เป็นบทความวารสาร ThaiJo และเรียงแบบ Relevance"),
  H2("ลิงก์ที่ถูกต้อง (ทดสอบแล้ว)"),
  P("**มังงะ (กต)** — ได้ 873 รายการ หมวด กต ทั้งหมด ปี 2026 ขึ้นก่อน (คลิกหรือคัดลอกทั้งบรรทัดไปใช้ได้เลย)"),
  LINK("https://research.ebsco.com/c/gaopen/search/results?q=%E0%B8%81%E0%B8%95+NOT+%28TI+%E0%B8%81%E0%B8%95+OR+AU+%E0%B8%81%E0%B8%95+OR+SU+%E0%B8%81%E0%B8%95%29&limiters=FC%3AY&facetFilter=sourceTypes%3ANDMwQks%3D&searchMode=all&sort=date%3Adesc"),
  P("**นิยาย (นว)** — ได้ 22,654 รายการ ปี 2026 ขึ้นก่อน"),
  LINK("https://research.ebsco.com/c/gaopen/search/results?q=SU+%E0%B8%99%E0%B8%A7%E0%B8%99%E0%B8%B4%E0%B8%A2%E0%B8%B2%E0%B8%A2&limiters=FC%3AY&facetFilter=sourceTypes%3ANDMwQks%3D&searchMode=all&sort=date%3Adesc"),
  P("ส่วนประกอบของลิงก์ (แยกบรรทัดเพื่อให้อ่านง่ายเท่านั้น **ห้ามคัดลอกแบบแยกบรรทัดนี้ไปเปิด** ลิงก์ต้องอยู่บรรทัดเดียว ไม่มีช่องว่างหรือขึ้นบรรทัดใหม่):"),
  ...CODE([
    "https://research.ebsco.com/c/gaopen/search/results",
    "  ?q=กต NOT (TI กต OR AU กต OR SU กต)      ← ต้องเข้ารหัส URL: ช่องว่าง = + หรือ %20, ( = %28, ) = %29",
    "  &limiters=FC%3AY",
    "  &facetFilter=sourceTypes%3ANDMwQks%3D",
    "  &searchMode=all",
    "  &sort=date%3Adesc",
  ]),
  TABLE(["พารามิเตอร์", "ค่า", "ทำอะไร"], [
    ["`q`", "คำค้นเดียวกับที่ส่ง API", "ให้หน้าเว็บตรงกับการ์ดในแชท"],
    ["`limiters`", "`FC%3AY` หนังสือ · `FC1%3AY` TUDC · `RV%3AY` บทความ", "**ห้ามมี + หรือช่องว่างต่อท้าย** · หลายค่าคั่นด้วย `%2C`"],
    ["`facetFilter`", "`sourceTypes%3ANDMwQks%3D`", "เฉพาะหนังสือ (FC บนหน้านี้รวมดัชนีวารสารมาด้วย)"],
    ["`searchMode`", "`all`", "ให้ NOT / OR ทำงาน"],
    ["`sort`", "`date%3Adesc`", "ปีใหม่ล่าสุดก่อน"],
  ], [1700, 3700, 3626]),
  GAP(),
  NOTE("แนะนำให้สร้างลิงก์ด้วยฟังก์ชันเข้ารหัส URL ของภาษาที่ใช้ (เช่น `URLSearchParams` ใน JavaScript) แทนการต่อข้อความเอง จะไม่เกิดปัญหา + เกิน · ตัวอย่างโค้ด: `line-bot/examples/research-link.js`"),

  // ---------- 8 ----------
  H1("8. เช็กลิสต์: ทำแล้วผลจะเหมือนของหอสมุด"),
  ...[
    "ล้างคำค้น (ตัด หา / หนังสือ / ให้หน่อย / อาจารย์ ฯลฯ) ก่อนส่ง",
    "`searchmode=all` เป็นหลัก ใช้ `any` เฉพาะเมื่อ all ได้ 0 และมีหลายคำ",
    "แปลง มังงะ/การ์ตูน → กต และ นิยาย → นว ก่อนค้น",
    "หมวด กต ใช้ `กต NOT (TI กต OR AU กต OR SU กต)` · หมวด นว ใช้ `SU นวนิยาย`",
    "หมวดเลขหมู่: ดึง 100/หน้า ปิด autocorrect แล้วกรองด้วย ShelfLocator",
    "ส่ง `sort=date` (API) และ `sort=date%3Adesc` (ลิงก์)",
    "ส่ง `limiter=FC:y` สำหรับหนังสือ (`FC1:y` TUDC, `RV:y` บทความ)",
    "ลิงก์ดูเพิ่มเติม: `limiters=FC%3AY` ไม่มี + ต่อท้าย และใส่ `facetFilter` Books",
  ].map((t) => new Paragraph({ numbering: { reference: "check", level: 0 }, children: runs(t), spacing: { after: 60 } })),

  // ---------- 9 ----------
  H1("9. ไฟล์อ้างอิง"),
  P("โค้ดและเอกสารทั้งหมดอยู่ที่ GitHub: https://github.com/llvinxentll/eds"),
  TABLE(["ไฟล์", "เนื้อหา"], [
    ["`line-bot/lib.js`", "โค้ดหลักของบอท: ล้างคำค้น (`cleanQuery`), all→any (`searchWithFallback`), คำประเภท→หมวด (`GENRE`), ค้นตามหมวด (`callNoQuery`, `searchByCallNo`)"],
    ["`line-bot/examples/research-link.js`", "ตัวอย่างสร้างลิงก์ research.ebsco.com ที่ถูกต้อง"],
    ["`docs/EDS-API.md`", "รายละเอียด EDS API ทั้งหมด พร้อมผลทดสอบ"],
    ["`docs/SEARCH-MODES.md`", "โหมดการค้นหาและตัวอย่างคำที่ผู้ใช้พิมพ์"],
  ], [3300, 5726]),
];

const doc = new Document({
  styles: {
    default: { document: { run: { font: FONT, size: 22 } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 30, bold: true, color: RED }, paragraph: { spacing: { before: 320, after: 140 }, keepNext: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 24, bold: true, color: "333333" }, paragraph: { spacing: { before: 200, after: 100 }, keepNext: true, outlineLevel: 1 } },
    ],
  },
  numbering: { config: [
    { reference: "bullets", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 270 } } } }] },
    { reference: "steps", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 360 } } } }] },
    { reference: "rule", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 360 } } } }] },
    { reference: "check", levels: [{ level: 0, format: LevelFormat.BULLET, text: "☐", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 360 } } } }] },
  ] },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [
      new TextRun({ text: "สรุปการค้นหาด้วย EDS API · หน้า ", size: 16, color: "888888", font: FONT }),
      new TextRun({ children: [PageNumber.CURRENT], size: 16, color: "888888", font: FONT }),
    ] })] }) },
    children,
  }],
});

Packer.toBuffer(doc).then((b) => { fs.writeFileSync(process.argv[2], b); console.log("ok"); });
