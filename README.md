# EDS × LINE OA — บอทค้นหนังสือหอสมุด มธ. (v0.5.5)

บอท LINE Official Account รับข้อความจากผู้ใช้ → ค้นผ่าน **EBSCO Discovery Service (EDS) API** → ตอบกลับเป็นการ์ด (Flex Message) พร้อมเลขหมู่ ที่อยู่ และลิงก์ที่เข้าผ่าน OpenAthens ของ มธ.

เอกสารนี้เป็นสเปกของเวอร์ชัน **0.5.5** ที่ทดสอบกับ LINE OA และ EDS API จริงแล้ว (14 ธ.ค. 2569) รายละเอียด EDS API ทั้งหมด (endpoint, พารามิเตอร์, ความสามารถของ profile, โครงสร้าง response, error, เพดาน) อยู่ที่ [docs/EDS-API.md](docs/EDS-API.md) ทุกตัวอย่างในเอกสารมาจากข้อมูลจริงของหอสมุด มธ.

> 📄 สรุปภาษาไทยแบบอ่านง่ายสำหรับบริษัท (Word): [docs/สรุปการค้นหาด้วย-EDS-API.docx](docs/%E0%B8%AA%E0%B8%A3%E0%B8%B8%E0%B8%9B%E0%B8%81%E0%B8%B2%E0%B8%A3%E0%B8%84%E0%B9%89%E0%B8%99%E0%B8%AB%E0%B8%B2%E0%B8%94%E0%B9%89%E0%B8%A7%E0%B8%A2-EDS-API.docx) · ตัวอย่างสร้างลิงก์ research.ebsco.com: [line-bot/examples/research-link.js](line-bot/examples/research-link.js)

| สารบัญ | |
|---|---|
| [0. สรุปสำหรับผู้พัฒนา](#0-สรุปสำหรับผู้พัฒนา-การเข้าใช้--การค้นหา--การจัดหมวดหมู่) | **การเข้าใช้ · การค้นหา · การจัดหมวดหมู่ · ลิงก์ · เช็กลิสต์** — อ่านส่วนนี้ก่อน |
| [1. ภาพรวมการทำงาน](#1-ภาพรวมการทำงาน) | ลำดับตั้งแต่ผู้ใช้พิมพ์จนได้การ์ด |
| [2. โหมดการค้นหา (Search mode)](#2-โหมดการค้นหา-search-mode) | ผู้ใช้พิมพ์อะไร → ค้นแบบไหน → ส่งอะไรให้ EDS |
| [3. การเรียก EDS API](#3-การเรียก-eds-api) | URL และพารามิเตอร์จริงของแต่ละโหมด |
| [4. การดึงข้อมูลจากผลค้น](#4-การดึงข้อมูลจากผลค้น) | JSON path → ข้อมูลบนการ์ด พร้อมตัวอย่างจริง |
| [5. การแสดงผลใน LINE](#5-การแสดงผลใน-line) | ข้อความ การ์ด 3 แบบ การ์ดดูเพิ่มเติม ปุ่มลัด |
| [6. การสร้างลิงก์](#6-การสร้างลิงก์) | สูตรและตัวอย่างลิงก์ทุกปุ่ม |
| [7. ตัวอย่างครบวงจร](#7-ตัวอย่างครบวงจร) | ข้อความจริง → ผลจริง |
| [8. ตั้งค่าและ deploy](#8-ตั้งค่าและ-deploy) | ตัวแปร environment |
| [9. ข้อจำกัดที่รู้แล้ว](#9-ข้อจำกัดที่รู้แล้ว) | |

เอกสารละเอียดเพิ่มเติม: [docs/SEARCH-MODES.md](docs/SEARCH-MODES.md) · [docs/EDS-API.md](docs/EDS-API.md) · [docs/SETUP.md](docs/SETUP.md) · [docs/TEST-RESULTS.md](docs/TEST-RESULTS.md)

---

## 0. สรุปสำหรับผู้พัฒนา: การเข้าใช้ · การค้นหา · การจัดหมวดหมู่

ส่วนนี้สรุปทุกอย่างที่ต้องทำให้ผลค้นออกมาเหมือนบอทของหอสมุด (ตรงกับไฟล์ Word สรุป) ส่วนที่ 1–9 ด้านล่างเป็นรายละเอียดเชิงลึก

> **5 ข้อหลัก**
> 1. **ล้างคำค้นก่อนส่ง** — ตัด "หา", "หนังสือ", "ให้หน่อย", "อาจารย์" ฯลฯ ออก
> 2. **ใช้ `searchmode=all` ก่อนเสมอ** — ใช้ `any` เฉพาะเมื่อ `all` ได้ 0 และคำค้นมีหลายคำ
> 3. **คำประเภทหนังสือต้องแปลงเป็นหมวดก่อนค้น** — `มังงะ` → `กต`, `นิยาย` → `นว`
> 4. **เรียงปีพิมพ์ใหม่ล่าสุดก่อน** — API ส่ง `sort=date`, ลิงก์ส่ง `sort=date%3Adesc`
> 5. **ลิงก์ดูเพิ่มเติม** — `limiters=FC%3AY` **ห้ามมี `+` ต่อท้าย** และลิงก์ต้องอยู่บรรทัดเดียว

### 0.1 การเข้าใช้ (Access)

มี 3 ชั้นที่ต้องตั้งค่า:

| ชั้น | ใครเข้า | ใช้อะไร | ได้จากไหน |
|---|---|---|---|
| ① บอท → EDS API | เซิร์ฟเวอร์ของบอท | `EDS_USER_ID`, `EDS_PASSWORD`, `EDS_PROFILE` | EBSCO / ผู้ดูแล EBSCOadmin ของหอสมุด |
| ② LINE → บอท | LINE Platform | `LINE_CHANNEL_SECRET`, `LINE_CHANNEL_ACCESS_TOKEN` | LINE Developers Console → Messaging API |
| ③ ผู้ใช้ → หน้า EDS | ผู้ใช้ที่กดลิงก์ในการ์ด | OpenAthens ของ มธ. (บัญชีเดียวกับ TU WiFi) | ลิงก์ที่มี `custid=s4775581&authtype=shib` หรือหน้า research.ebsco.com |

ค่าในชั้น ① และ ② เป็นความลับ เก็บใน environment variable ของเซิร์ฟเวอร์เท่านั้น **ห้ามใส่ในโค้ดหรือ commit ขึ้น Git** (ดู `line-bot/.env.example`)

#### ① บอทเข้าใช้ EDS API

ขอ token 2 ตัว แล้วแนบไปกับทุกคำขอค้น

```http
POST https://eds-api.ebscohost.com/authservice/rest/uidauth
Content-Type: application/json

{ "UserId": "<EDS_USER_ID>", "Password": "<EDS_PASSWORD>", "InterfaceId": "line-oa-bot" }
→ { "AuthToken": "AFkx…", "AuthTimeout": "1800" }          อายุ 30 นาที
```

```http
GET https://eds-api.ebscohost.com/edsapi/rest/CreateSession?profile=<EDS_PROFILE>&guest=n
x-authenticationToken: <AuthToken>
→ { "SessionToken": "c2a1…" }
```

ทุกคำขอ Search ต่อจากนี้แนบ header:

```http
x-authenticationToken: <AuthToken>
x-sessionToken: <SessionToken>
```

| เรื่อง | วิธีที่บอททำ |
|---|---|
| เก็บ token | เก็บในหน่วยความจำ ใช้ซ้ำทุกการค้น ไม่ขอใหม่ทุกข้อความ |
| ขอใหม่เมื่อไร | เหลืออายุน้อยกว่า 60 วินาที หรือ EDS ตอบ error `104` `105` `108` `109` `113` (token/session หมดอายุ) → ขอใหม่แล้วลองซ้ำ 1 ครั้ง |
| `guest=n` | ผู้ใช้ที่ยืนยันแล้ว เห็นระเบียนครบทุกฐาน |

#### ② LINE ส่งข้อความเข้าบอท

- ตั้ง Webhook URL ใน LINE Developers Console เป็น `https://<โดเมนบอท>/api/webhook` และเปิด "Use webhook"
- ทุกคำขอจาก LINE มี header `X-Line-Signature` บอทต้องตรวจด้วย HMAC-SHA256 ของ body ด้วย Channel secret (เข้ารหัส base64) ถ้าไม่ตรงตอบ `401`
- ตอบกลับด้วย Reply API ภายในประมาณ 1 นาที (`replyToken` หมดอายุ) และไม่นับโควตาข้อความ

```http
POST https://api.line.me/v2/bot/message/reply
Authorization: Bearer <LINE_CHANNEL_ACCESS_TOKEN>
{ "replyToken": "…", "messages": [ { "type": "text", … }, { "type": "flex", … } ] }
```

#### ③ ผู้ใช้เปิดลิงก์จากการ์ด

| ลิงก์ | การเข้าใช้ |
|---|---|
| ดูรายละเอียด: `<PLink>&custid=s4775581&authtype=shib` | นอกเครือข่าย มธ. → หน้า OpenAthens ของ มธ. → เข้าหน้ารายละเอียด · ไม่มี 2 ค่านี้ → ไปหน้า Login กลางของ EBSCO |
| ดูเพิ่มเติม: `search.ebscohost.com/login.aspx?…&custid=s4775581&authtype=shib` | เหมือนด้านบน |
| ดูเพิ่มเติม: `research.ebsco.com/c/gaopen/…` | เปิดดูผลค้นได้ทันที หน้าเว็บมีแถบให้ log in ผ่าน OpenAthens (บัญชี TU WiFi) เมื่อใช้งานนอกเครือข่าย |
| TUDC ฉบับเต็ม / DOI | เปิดได้ทันที ไม่ต้อง log in (ขึ้นกับสิทธิ์ของแต่ละแหล่ง) |

### 0.2 การค้นหา (Search)

#### ขั้นตอน

```
ข้อความผู้ใช้
  ① เลือกแหล่ง (หนังสือ / TUDC / บทความ / ทั้งหมด)       → limiter
  ② ล้างคำค้น                                            → คำค้นสะอาด
  ③ แยกรูปแบบ: ค้นตามช่อง / ค้นตามหมวด (ข้อ 0.3) / คำสำคัญ
  ④ เรียก Search ด้วย searchmode=all, sort=date
  ⑤ ได้ 0 → ลองคำที่ EDS แนะนำ → ถ้ามีหลายคำ ลอง searchmode=any
  ⑥ ตัดเล่มซ้ำ เลือก 10 เล่มแรก → การ์ด + ลิงก์ดูเพิ่มเติม
```

#### ① แหล่งที่ค้น

| ผู้ใช้พิมพ์ | แหล่ง | `limiter` (API) | `limiters` (ลิงก์ research) |
|---|---|---|---|
| (ไม่ระบุ) / `หนังสือ:` | หนังสือในห้องสมุด (TULIP) | `FC:y` | `FC%3AY` |
| `TUDC` / `วิทยานิพนธ์` / `คลังดิจิทัล` | TU Digital Collections | `FC1:y` | `FC1%3AY` |
| `บทความ:` / `วารสาร` / `งานวิจัย` | บทความ peer reviewed | `RV:y` | `RV%3AY` |
| `ทั้งหมด:` / `ฐานข้อมูล` | ทุกแหล่ง | ไม่ส่ง | ไม่ส่ง |

#### ② ล้างคำค้น

EDS ค้นทุกคำที่ส่งไป ถ้าส่งทั้งประโยค คำว่า "หา" "หนังสือ" จะถูกนับเป็นคำที่ต้องเจอด้วย ทำให้ได้ 0 รายการ

| ผู้ใช้พิมพ์ | ส่งให้ EDS |
|---|---|
| `หาหนังสือ ai ให้หน่อย` | `ai` |
| `หาหนังสือมังงะ` / `อยากได้มังงะ` / `หามังงะ` | `มังงะ` → แปลงเป็นหมวด กต (ข้อ 0.3) |
| `หานิยาย` | `นิยาย` → แปลงเป็นหมวด นว |
| `หาหนังสือของอาจารย์ ไผทชิต เอกจริยกร` | `ไผทชิต เอกจริยกร` |
| `หา กต  ให้ที` | `กต` |
| `ช่วยหาบทความ ESG ด้วยครับ` | `ESG` (แหล่ง = บทความ) |

คำที่ตัด — ต้นประโยค: `หา` `ค้น` `ค้นหา` `ขอ` `อยากได้` `อยากหา` `อยากอ่าน` `ต้องการ` `ช่วย` `ที่หอสมุดมี` `หนังสือ(เรื่อง/เกี่ยวกับ/ของ/หมวด)` `บทความ` `อีบุ๊ก` `อาจารย์` `ศ.` `รศ.` `ผศ.` `ดร.` · ท้ายประโยค: `ไหม` `มั้ย` `บ้าง` `หน่อย` `ให้หน่อย` `ให้` `ด้วย` `ครับ` `ค่ะ` `คะ` `นะ` `จ้า` `ที` และรวมช่องว่างซ้อนเป็นช่องเดียว

#### ③ ค้นตามช่อง

| ผู้ใช้พิมพ์ | query ที่ส่ง |
|---|---|
| `ชื่อเรื่อง นววิถี` | `TI นววิถี` |
| `ผู้แต่ง ว.วินิจฉัยกุล` | `AU ว.วินิจฉัยกุล` |
| `หัวเรื่อง นวนิยายไทย` | `SU นวนิยายไทย` |
| `คำสำคัญ FoMO` | `TX FoMO` |
| `ISBN 978-616-18-4909-2` หรือตัวเลข 10/13 หลัก | `IB 9786161849092` |

#### ④–⑤ searchmode: `all` กับ `any`

| searchmode | ความหมาย | ใช้เมื่อ |
|---|---|---|
| `all` | ต้องมี**ทุกคำ** ผลน้อยแต่ตรง | ค่าหลัก ทุกการค้นเริ่มที่นี่ |
| `any` | มี**คำใดคำหนึ่ง**ก็พอ ผลเยอะแต่ปน | แผนสำรอง เมื่อ `all` ได้ 0 **และ**คำค้นมีช่องว่าง |

```
Search (all, autocorrect=y, autosuggest=y)
  ├─ ได้ ≥ 1 → แสดงผล
  └─ ได้ 0
       ├─ EDS แนะนำคำสะกด (AutoSuggestedTerms) → Search คำนั้น (all)
       └─ ยังได้ 0 และมีหลายคำ → Search (any) + แจ้ง "ไม่พบผลที่ตรงทุกคำ แสดงผลที่ตรงบางคำ"
```

- ภาษาไทยที่พิมพ์ติดกัน เช่น `การตลาดดิจิทัล` EDS นับเป็น 1 คำ ใช้ all หรือ any ได้ผลเท่ากัน
- **ห้ามใช้ `any` กับคำค้นที่มี `NOT` / `OR`** (การค้นหมวดในข้อ 0.3) เพราะ any ไม่อ่านเป็นคำสั่ง
- ตัวอย่างจริง: `Community-led organizations` → `all` ได้ 0 → `any` ได้ 9,312 รายการ

```http
GET https://eds-api.ebscohost.com/edsapi/rest/Search?query=Community-led%20organizations&searchmode=all&sort=date&resultsperpage=20&pagenumber=1&view=brief&includefacets=n&highlight=n&autosuggest=y&autocorrect=y&limiter=FC:y
GET https://eds-api.ebscohost.com/edsapi/rest/Search?query=Community-led%20organizations&searchmode=any&sort=date&resultsperpage=20&pagenumber=1&view=brief&includefacets=n&highlight=n&autosuggest=n&autocorrect=n&limiter=FC:y
```

#### การเรียงผล

| ที่ไหน | ส่งค่า | ผลทดสอบ |
|---|---|---|
| EDS API (การ์ดในแชท) | `sort=date` (ตั้งได้ที่ `EDS_SORT`) | หมวด กต: ปี 2026 → 2024 ตรงหมวด 100/100 |
| ลิงก์ research.ebsco.com | `sort=date%3Adesc` | หน้าเว็บแสดง "Date newest" |

ค่าอื่น: `relevance` (ค่าเริ่มต้นของ EDS), `date2` (เก่าก่อน)

### 0.3 การจัดหมวดหมู่ (ค้นตามหมวดเลขหมู่)

#### ปัญหา

หนังสือมังงะลงเลขหมู่ไว้ที่ **กต** (เช่น `กต .ช785`) แต่ชื่อเรื่องส่วนใหญ่ไม่มีคำว่า "มังงะ" และ **EDS ไม่มีช่องค้นเลขหมู่** (`CN:กต` ได้ 0) ถ้าส่งคำว่า มังงะ ไปตรง ๆ จะได้แค่เล่มที่ชื่อเรื่องมีคำนี้

| คำค้นที่ส่ง (limiter `FC:y`) | จำนวนผล | ตรงหมวด กต ไหม |
|---|---|---|
| `มังงะ` | 47 | ไม่ — เป็นชื่อเรื่องที่มีคำว่ามังงะ |
| `กต` | 906 | 20 อันดับแรกไม่ใช่หมวด กต (เช่น *กตปุญฺโญนุสรณ์* เลขหมู่ BQ954) |
| `กต NOT (TI กต OR AU กต OR SU กต)` | 870 | **ใช่** — 100 เล่มแรกเป็นหมวด กต ทั้งหมด |

เหตุที่สูตรนี้ได้ผล: รหัสหมวด (เช่น "กต") อยู่ในช่องหมายเหตุ (Note) และเลขหมู่ของระเบียน จึงค้นเจอด้วยคำค้นทั่วไป ส่วน `NOT (TI … OR AU … OR SU …)` ตัดเล่มที่มีคำนี้เป็นส่วนหนึ่งของชื่อเรื่อง ผู้แต่ง หรือหัวเรื่องออก

#### ขั้นที่ 1 — แปลงคำที่ผู้ใช้พิมพ์เป็นรหัสหมวด

| ผู้ใช้พิมพ์ | ตีความเป็น |
|---|---|
| `มังงะ` `การ์ตูน` `การ์ตูนญี่ปุ่น` `manga` `comic` `comics` (คำเดียว) | หมวด `กต` |
| `นิยาย` `นวนิยาย` `novel` `novels` (คำเดียว) | หมวด `นว` |
| รหัสหมวดไทย 1–3 ตัว เช่น `กต`, `นว` | หมวดนั้น |
| เลขหมู่ LC ที่มีตัวเลข เช่น `QA76` · อักษรอังกฤษล้วนต้องมีคำนำหน้า เช่น `หมวด Q` (กันไม่ให้ `AI`, `ESG` ถูกตีเป็นหมวด) | หมวด `QA76` / `Q` |
| เลขหมู่ LC เช่น `HF5415.1265` | หมวด `HF5415.1265` |
| เลขหมู่เต็ม เช่น `นว .ม736` | ทั้งหมวด นว แล้วกรองเฉพาะเลขหมู่ที่ขึ้นต้นตรงกัน |
| คำประเภทที่มีคำอื่นต่อ เช่น `นิยายแฟนตาซี`, `มังงะโคนัน` | **ไม่ใช่หมวด** — ค้นเป็นคำสำคัญตามปกติ |

ตาราง คำ → หมวด แก้หรือเพิ่มได้ที่ `GENRE_MAP` (JSON) เช่น `{"เรื่องสั้น":"รส"}`

#### ขั้นที่ 2 — สร้างคำค้นของหมวด

```
หมวดที่ตั้งไว้ใน CALLNO_QUERY_MAP → ใช้ค่านั้น       นว → SU นวนิยาย
หมวดอื่น → <รหัส> NOT (TI <รหัส> OR AU <รหัส> OR SU <รหัส>)
                                                     กต → กต NOT (TI กต OR AU กต OR SU กต)
                                                     QA76 → QA76 NOT (TI QA76 OR AU QA76 OR SU QA76)
```

#### ขั้นที่ 3 — เรียก API แล้วกรองเลขหมู่อีกชั้น

```http
GET https://eds-api.ebscohost.com/edsapi/rest/Search
    ?query=กต NOT (TI กต OR AU กต OR SU กต)      ← เข้ารหัส URL ก่อนส่ง
    &searchmode=all                                ← ห้าม any
    &sort=date
    &resultsperpage=100&pagenumber=1               ← ไม่ครบ 10 เล่ม ดึงหน้า 2, 3 ต่อ
    &view=brief&includefacets=n&highlight=n
    &autosuggest=n&autocorrect=n                   ← ปิด ไม่ให้ EDS แก้คำ "กต"
    &limiter=FC:y
```

อ่านเลขหมู่จาก `Records[].Holdings[0].HoldingSimple.CopyInformationList[0].ShelfLocator` แล้วเก็บเฉพาะเล่มที่ตรง:

| รหัสหมวด | ตัวถัดไปต้องเป็น | เก็บ ✓ | ทิ้ง ✗ |
|---|---|---|---|
| ลงท้ายด้วยตัวอักษร (`กต`, `นว`, `Q`) | ช่องว่าง จุด หรือตัวเลข | `กต .ช785`, `กต.45`, `Q335` | `กตญ 10`, `QA76` |
| ลงท้ายด้วยตัวเลข (`QA76`) | ช่องว่างหรือจุด | `QA76 .C27`, `QA76.73` | `QA765` |
| เลขหมู่เต็ม (`นว .ม736`) | เทียบแบบไม่สนช่องว่าง/ตัวพิมพ์ | `นว .ม736น65อ43 2555` | — |

#### โค้ดตัวอย่าง

```js
const GENRE = {
  "มังงะ": "กต", "การ์ตูน": "กต", "การ์ตูนญี่ปุ่น": "กต", "manga": "กต", "comic": "กต", "comics": "กต",
  "นิยาย": "นว", "นวนิยาย": "นว", "novel": "นว", "novels": "นว",
};
const CLASS_QUERY = { "นว": "SU นวนิยาย" };
const callNoQuery = (code) => CLASS_QUERY[code] || `${code} NOT (TI ${code} OR AU ${code} OR SU ${code})`;

async function searchByClass(word) {                     // "มังงะ"
  const code = GENRE[word.trim().toLowerCase()];         // "กต"
  if (!code) return null;                                // ไม่ใช่คำประเภท → ค้นคำสำคัญตามปกติ
  const query = callNoQuery(code);
  const match = new RegExp(`^${code}(?=[\\s.\\d]|$)`);
  const books = [];
  for (let page = 1; page <= 3 && books.length < 10; page++) {
    const res = await edsSearch(query, { searchmode: "all", sort: "date", resultsperpage: 100, pagenumber: page,
      view: "brief", autocorrect: "n", autosuggest: "n", limiter: "FC:y" });
    for (const r of res.SearchResult.Data.Records || []) {
      const callNo = r.Holdings?.[0]?.HoldingSimple?.CopyInformationList?.[0]?.ShelfLocator || "";
      if (match.test(callNo.trim())) books.push(r);
      if (books.length >= 10) break;
    }
  }
  return { code, query, books };
}
```

โค้ดจริง: [`line-bot/lib.js`](line-bot/lib.js) — `GENRE`, `callNoQuery`, `searchByCallNo`, `callNoMatcher`

#### ผลทดสอบ (API, `sort=date`)

| ผู้ใช้พิมพ์ | query | ผล |
|---|---|---|
| `หาหนังสือมังงะ` | `กต NOT (TI กต OR AU กต OR SU กต)` | 870 รายการ · 10 เล่มแรกเป็น กต ปี 2026 ก่อน |
| `หานิยาย` | `SU นวนิยาย` | 21,502 รายการ · 97/100 เลขหมู่ นว ปี 2026 ก่อน |
| `หา กต` | `กต NOT (…)` | 10 เล่ม จากการสแกน 100 ระเบียน (≈1 วินาที) |

### 0.4 ลิงก์ "ดูเพิ่มเติม" ไปหน้า EDS

ใช้คำค้น**เดียวกับที่ส่ง API** หน้าเว็บจะได้ตรงกับการ์ดในแชท

#### แบบ research.ebsco.com (แนะนำ — สั่งเรียงปีใหม่ก่อนได้)

ลิงก์ต้อง**อยู่บรรทัดเดียว** ไม่มีช่องว่างหรือขึ้นบรรทัดใหม่ คลิกทดสอบได้:

- มังงะ (กต) — 873 รายการ หมวด กต ทั้งหมด ปี 2026 ก่อน
  `https://research.ebsco.com/c/gaopen/search/results?q=%E0%B8%81%E0%B8%95+NOT+%28TI+%E0%B8%81%E0%B8%95+OR+AU+%E0%B8%81%E0%B8%95+OR+SU+%E0%B8%81%E0%B8%95%29&limiters=FC%3AY&facetFilter=sourceTypes%3ANDMwQks%3D&searchMode=all&sort=date%3Adesc`
- นิยาย (นว) — 22,654 รายการ ปี 2026 ก่อน
  `https://research.ebsco.com/c/gaopen/search/results?q=SU+%E0%B8%99%E0%B8%A7%E0%B8%99%E0%B8%B4%E0%B8%A2%E0%B8%B2%E0%B8%A2&limiters=FC%3AY&facetFilter=sourceTypes%3ANDMwQks%3D&searchMode=all&sort=date%3Adesc`

| พารามิเตอร์ | ค่า | หมายเหตุ |
|---|---|---|
| `q` | คำค้นเดียวกับ API (เข้ารหัส URL: ช่องว่าง `+`, `(` `%28`, `)` `%29`) | |
| `limiters` | `FC%3AY` หนังสือ · `FC1%3AY` TUDC · `RV%3AY` บทความ | **ห้ามมี `+` หรือช่องว่างต่อท้าย** · หลายค่าคั่นด้วย `%2C` |
| `facetFilter` | `sourceTypes%3ANDMwQks%3D` | เฉพาะหนังสือ (ใส่เมื่อค้นหมวด) เพราะ `FC` บนหน้านี้รวมดัชนีวารสาร มธ. มาด้วย |
| `searchMode` | `all` | ให้ `NOT` / `OR` ทำงาน |
| `sort` | `date%3Adesc` | ปีใหม่ล่าสุดก่อน |

> ⚠️ **ข้อผิดพลาดที่พบ:** `limiters=FC%3AY+&q=…` — `+` ใน URL แปลว่าช่องว่าง ค่าจึงเป็น `"FC:Y "` ตัวกรองไม่ทำงาน ได้ 901 รายการ อันดับ 1 เป็นบทความวารสาร ThaiJo และเรียงแบบ Relevance
>
> ควรสร้างลิงก์ด้วยฟังก์ชันเข้ารหัส URL (เช่น `URLSearchParams`) แทนการต่อข้อความเอง — ตัวอย่าง: [`line-bot/examples/research-link.js`](line-bot/examples/research-link.js)

```bash
node line-bot/examples/research-link.js มังงะ
node line-bot/examples/research-link.js นิยาย
node line-bot/examples/research-link.js การตลาดดิจิทัล tudc
```

#### แบบ search.ebscohost.com (ที่บอทใช้อยู่ใน v0.5.5)

```
https://search.ebscohost.com/login.aspx?direct=true&site=eds-live&scope=site&type=0&custid=s4775581&authtype=shib&cli0=FC&clv0=Y&bquery=<คำค้นเดียวกับ API>
```

เข้าผ่าน OpenAthens ได้ แต่ยังไม่พบพารามิเตอร์สั่งเรียงปีใหม่ก่อน (หน้า EDS จะเรียงตามความเกี่ยวข้อง) รายละเอียดข้อ 6.4

### 0.5 เช็กลิสต์: ทำแล้วผลจะเหมือนของหอสมุด

- [ ] เก็บ `EDS_USER_ID` / `EDS_PASSWORD` / `EDS_PROFILE` / ค่าของ LINE ใน environment ไม่ใส่ในโค้ด
- [ ] cache token และขอใหม่เมื่อ error 104/105/108/109/113
- [ ] ตรวจ `X-Line-Signature` ทุกคำขอ
- [ ] ล้างคำค้น (ตัด หา / หนังสือ / ให้หน่อย / อาจารย์ ฯลฯ) ก่อนส่ง
- [ ] `searchmode=all` เป็นหลัก ใช้ `any` เฉพาะเมื่อ all ได้ 0 และมีหลายคำ
- [ ] แปลง มังงะ/การ์ตูน → กต และ นิยาย → นว ก่อนค้น
- [ ] หมวด กต ใช้ `กต NOT (TI กต OR AU กต OR SU กต)` · หมวด นว ใช้ `SU นวนิยาย`
- [ ] ค้นหมวด: ดึง 100/หน้า ปิด autocorrect แล้วกรองด้วย `ShelfLocator`
- [ ] ส่ง `sort=date` (API) และ `sort=date%3Adesc` (ลิงก์)
- [ ] ส่ง `limiter=FC:y` สำหรับหนังสือ (`FC1:y` TUDC, `RV:y` บทความ)
- [ ] ลิงก์รายละเอียดเติม `&custid=s4775581&authtype=shib`
- [ ] ลิงก์ดูเพิ่มเติม: บรรทัดเดียว `limiters=FC%3AY` ไม่มี `+` ต่อท้าย และใส่ `facetFilter` Books เมื่อค้นหมวด

---

## 1. ภาพรวมการทำงาน

```
ผู้ใช้พิมพ์ใน LINE
   │
   ▼
LINE Platform ──POST /api/webhook (+ X-Line-Signature)──► บอท (Vercel / server)
                                                            │
   1. ตรวจลายเซ็น HMAC-SHA256 ด้วย Channel secret (ผิด → 401)
   2. เลือกแหล่งที่ค้น (scope)          detectScope()
   3. ล้างคำภาษาพูด                      cleanQuery()
   4. คำสั่ง "วิธีค้น" → ตอบข้อความช่วยเหลือ แล้วจบ
   5. เลือกรูปแบบการค้น ตามลำดับ:
        5.1 ค้นตามช่อง (ชื่อเรื่อง/ผู้แต่ง/หัวเรื่อง/คำสำคัญ/ISBN)   parseField()
        5.2 ค้นตามหมวดเลขหมู่ / Call No. (เฉพาะแหล่งหนังสือ)       detectCallNo()
        5.3 ค้นด้วยคำสำคัญ (ค่าเริ่มต้น)
   6. เรียก EDS API  (UIDAuth → CreateSession → Search)  — token ถูก cache ไว้ใช้ซ้ำ
   7. ไม่พบ → แก้คำสะกด → ใช้คำแนะนำ EDS → ค้นแบบตรงบางคำ
   8. ดึงข้อมูลแต่ละระเบียน ตัดซ้ำ เหลือสูงสุด 10 รายการ
   9. สร้างข้อความสรุป + Flex carousel (10 การ์ด + การ์ดดูเพิ่มเติม) + ปุ่มลัดสลับแหล่ง
                                                            │
LINE Platform ◄──POST https://api.line.me/v2/bot/message/reply──┘
```

โค้ดทั้งหมดอยู่ใน [`line-bot/lib.js`](line-bot/lib.js) ไม่มี dependency ภายนอก (Node.js 18+)

---

## 2. โหมดการค้นหา (Search mode)

ทุกข้อความผ่าน 3 ขั้น: **แหล่งที่ค้น → ล้างคำ → รูปแบบการค้น** แต่ละขั้นเป็นอิสระต่อกัน ใช้ร่วมกันได้ เช่น `TUDC: ผู้แต่ง ภัทร` = ค้นช่องผู้แต่งในแหล่ง TUDC

### 2.1 แหล่งที่ค้น (scope)

| scope | แหล่ง | ผู้ใช้พิมพ์ (ตรวจตามลำดับ) | limiter ที่ส่ง EDS |
|---|---|---|---|
| `book` | 📚 หนังสือในห้องสมุด (TULIP) — **ค่าเริ่มต้น** | ขึ้นต้น `หนังสือ:` / `book:` หรือไม่ระบุอะไร | `FC:y` (Catalog Only) |
| `tudc` | 🗂 คลังดิจิทัล TUDC | ขึ้นต้น `TUDC` / `คลังดิจิทัล` / `digital collection` หรือมีคำ `วิทยานิพนธ์` `สารนิพนธ์` `ดุษฎีนิพนธ์` | `FC1:y` (Institutional Repository Only) |
| `article` | 📄 บทความวิชาการ | ขึ้นต้น `บทความ:` / `article:` / `journal:` / `วารสาร:` หรือมีคำ `บทความ` `วารสาร` `งานวิจัย` | `RV:y` (Peer Reviewed) |
| `all` | 🔎 ทุกแหล่ง | ขึ้นต้น `ทั้งหมด` / `ฐานข้อมูล` / `all` / `database` หรือมีคำ `ฐานข้อมูล` | ไม่ส่ง limiter |

กติกา:
- คำนำต้องตามด้วย `:` หรือเว้นวรรค — `all: AI` = ทุกแหล่ง แต่ `allergy` = คำค้นธรรมดา
- คำนำแหล่งถูกตัดออกก่อนค้น — `TUDC การตลาดดิจิทัล` ค้นคำว่า `การตลาดดิจิทัล`
- ผลค้นทุกครั้งมีปุ่มลัดให้สลับแหล่งด้วยคำค้นเดิม (ดูข้อ 5.5)

### 2.2 ล้างคำภาษาพูด (`cleanQuery`)

EDS ค้นแบบ "ต้องเจอทุกคำ" ถ้าไม่ตัดคำพูดออก จะไม่พบผล (เช่น `หาหนังสือ ai` ได้ 0 แต่ `ai` ได้ 1,434)

ตัดซ้ำจนไม่มีอะไรเปลี่ยน:

| ตำแหน่ง | คำที่ตัด | เงื่อนไข |
|---|---|---|
| ต้นข้อความ | `ช่วย` `ค้นหา` `ค้น` `หา` `ขอ` `อยากได้` `อยากหา` `มี` | เมื่อตามด้วยคำนามในแถวล่าง |
| ต้นข้อความ | `ค้นหา` `ค้น` `หา` `ขอ` `อยากได้` `อยากหา` `ต้องการ` | เมื่อตามด้วยช่องว่าง |
| ต้นข้อความ | `(ที่/ใน) หอสมุด/ห้องสมุด (มี/ของ)` | |
| ต้นข้อความ | `มี` | เมื่อตามด้วยช่องว่าง |
| ต้นข้อความ | `หนังสือ` `บทความ` `e-book` `อีบุ๊ก` `ตำรา` `วิทยานิพนธ์` `งานวิจัย` + `เรื่อง/เกี่ยวกับ/ด้าน/ของ/หมวด` | |
| ท้ายข้อความ | `ไหม` `มั้ย` `บ้าง` `หน่อย` `ให้หน่อย` `ให้` `ด้วย` `ครับ` `ค่ะ` `คะ` `นะ` `จ้า` `ที` และ `?` `!` | |

| ผู้ใช้พิมพ์ | หลังล้างคำ |
|---|---|
| หาหนังสือ ai | `ai` |
| มีหนังสือเรื่องการตลาดดิจิทัลไหมครับ | `การตลาดดิจิทัล` |
| ช่วยหาบทความเรื่อง ESG ให้หน่อยครับ | `ESG` (scope = article) |
| ที่หอสมุดมี นวไหม | `นว` |
| ห้องสมุดมีหนังสือหมวด นว ไหม | `นว` |
| หา กต  ให้ที | `กต` (ช่องว่างซ้อนรวมเป็นช่องเดียว) |
| หาดใหญ่ / มีเดียศึกษา | ไม่ตัด (ไม่มีช่องว่างตามหลัง `หา` / `มี`) |

คำสั่งพิเศษ: `วิธีค้น` `วิธีใช้` `ช่วยเหลือ` `help` `?` → ตอบข้อความสรุปวิธีค้น

### 2.3 รูปแบบการค้น (ตรวจตามลำดับ ข้อแรกที่ตรงจะถูกใช้)

#### ① ค้นตามช่อง (`parseField`)

| ผู้ใช้พิมพ์ (คำนำ) | ช่อง | query ที่ส่ง EDS |
|---|---|---|
| `ชื่อเรื่อง` `ชื่อหนังสือ` `title` `ti` | ชื่อเรื่อง | `TI <คำค้น>` |
| `ผู้แต่ง` `ชื่อผู้แต่ง` `ผู้เขียน` `author` `au` | ผู้แต่ง | `AU <คำค้น>` |
| `หัวเรื่อง` `subject` `su` | หัวเรื่อง | `SU <คำค้น>` |
| `คำสำคัญ` `keyword` `kw` | ทุกช่อง | `TX <คำค้น>` |
| `isbn` หรือพิมพ์เลข 10/13 หลักเฉย ๆ (มีขีดได้) | ISBN (ตัดขีด/ช่องว่างออก) | `IB 9786161849092` |

คำนำภาษาไทยไม่ต้องเว้นวรรค (`ผู้แต่งว.วินิจฉัยกุล` ได้) คำนำอังกฤษต้องเว้นวรรคหรือมี `:`

#### ② ค้นตามหมวดเลขหมู่ / Call No. (`detectCallNo`) — เฉพาะ scope `book`

| ผู้ใช้พิมพ์ | ตีความเป็น | ตัวอย่าง |
|---|---|---|
| คำประเภทหนังสือคำเดียว (`GENRE_MAP`) | หมวดตามตาราง | `มังงะ`, `การ์ตูน`, `manga`, `comic` → `กต` · `นิยาย`, `นวนิยาย`, `novel` → `นว` |
| นำด้วย `หมวด` `หมวดหมู่` `เลขหมู่` `call no` `callno` `cn` | หมวด (บังคับ) | `หมวด นว`, `หมวด Q` |
| อักษรไทยล้วน 1–3 ตัว | หมวดไทย | `นว`, `กต` |
| อักษรอังกฤษพิมพ์ใหญ่ 1–3 ตัว + ตัวเลข | หมวด LC | `QA76`, `HF5415.1265` |
| หมวด + `.` + อักษร + ตัวเลข | Call No. เต็ม | `นว .ม736`, `QA76.73 .P98` |
| อักษรอังกฤษล้วน (AI, ESG, HR) | **ไม่ใช่หมวด** → ค้นเป็นคำสำคัญ | |
| `ว.วินิจฉัยกุล` | **ไม่ใช่หมวด** (หลังจุดไม่ใช่ อักษร+ตัวเลข) | |

ขั้นตอน (EDS ไม่มีช่องค้นเลขหมู่ ต้องค้นแล้วกรองเอง):

1. แปลงหมวดเป็นคำค้น: ถ้ามีใน `CALLNO_QUERY_MAP` ใช้ค่านั้น (ค่าเริ่มต้น `นว` → `SU นวนิยาย`) ไม่มีก็ใช้ `<รหัส> NOT (TI <รหัส> OR AU <รหัส> OR SU <รหัส>)` เช่น `กต NOT (TI กต OR AU กต OR SU กต)` เพื่อตัดเล่มที่มีรหัสนี้ในชื่อเรื่อง/ผู้แต่ง/หัวเรื่อง
2. เรียก Search หน้าละ 100 ระเบียน สูงสุด 3 หน้า (`CALLNO_MAX_PAGES`) หยุดเมื่อได้ครบ 10
3. เก็บเฉพาะระเบียนที่ `ShelfLocator` ขึ้นต้นด้วยรหัส:
   - หมวดลงท้ายด้วยตัวอักษร (`นว`, `Q`) → ตามด้วยช่องว่าง จุด หรือตัวเลข: `นว .ม736` ✓ `นวก 1` ✗ `Q335` ✓ `QA76` ✗
   - หมวดลงท้ายด้วยตัวเลข (`QA76`) → ตามด้วยช่องว่างหรือจุด: `QA76 .C27` ✓ `QA76.73` ✓ `QA765` ✗
   - Call No. เต็ม → เทียบแบบไม่สนช่องว่าง/ตัวพิมพ์: `นว .ม736` ตรงกับ `นว .ม736น65อ43 2555`
4. ไม่พบเลย และไม่ได้พิมพ์ `หมวด` นำ → กลับไปค้นแบบ ③

#### ③ ค้นด้วยคำสำคัญ (ค่าเริ่มต้น)

ส่งคำค้นตรง ๆ (EDS ค้นทุกช่อง)

#### เมื่อ ① หรือ ③ ไม่พบผล (`searchWithFallback`)

| ลำดับ | ทำอะไร | ข้อความที่บอทแจ้งผู้ใช้ |
|---|---|---|
| ก่อนค้น | แก้คำสะกดผิดบ่อยจาก `TYPO_MAP` (กาตูน→การ์ตูน, การตูน→การ์ตูน, ecomonic/econimic→economic, managment→management, marketting→marketing, psycology→psychology, อีบุ้ค→อีบุ๊ก) | `แก้คำสะกดเป็น "macro economic"` |
| 1 | ค้นพร้อม `autocorrect=y&autosuggest=y` ถ้า EDS ส่ง `AutoCorrectedTerms` กลับมา ใช้คำนั้น | `ค้นหาแทนด้วย "…"` |
| 2 | ไม่พบ + EDS ส่ง `AutoSuggestedTerms` → ค้นใหม่ด้วยคำแนะนำ | `ไม่พบ "…" แสดงผลของ "…" แทน` |
| 3 | ยังไม่พบ + คำค้นมีหลายคำ → ค้นใหม่ `searchmode=any` | `ไม่พบผลที่ตรงทุกคำของ "…" แสดงผลที่ตรงบางคำ` |
| 4 | ยังไม่พบ | ข้อความไม่พบ + ปุ่มลัดแหล่งอื่น |

---

## 3. การเรียก EDS API

Base URL `https://eds-api.ebscohost.com` · ทุกคำขอส่ง `Accept: application/json`

### 3.1 ยืนยันตัวตน (ครั้งแรก / เมื่อ token หมดอายุ)

```http
POST /authservice/rest/uidauth
Content-Type: application/json

{"UserId":"<EDS_USER_ID>","Password":"<EDS_PASSWORD>","InterfaceId":"line-oa-bot"}
```
→ `{"AuthToken":"…","AuthTimeout":"1800"}` บอทเก็บไว้ 1,740 วินาที (เผื่อ 60)

```http
GET /edsapi/rest/CreateSession?profile=<EDS_PROFILE>&guest=n
x-authenticationToken: <AuthToken>
```
→ `{"SessionToken":"…"}`

### 3.2 Search — พารามิเตอร์ที่ใช้ทุกครั้ง

```http
GET /edsapi/rest/Search?query=<q>&resultsperpage=<n>&pagenumber=<p>&view=brief&includefacets=n
    &highlight=n&searchmode=<all|any>&sort=date&autosuggest=<y|n>&autocorrect=<y|n>[&limiter=<limiter>]
x-authenticationToken: <AuthToken>
x-sessionToken: <SessionToken>
```

ทุกคำขอส่ง `sort=date` (ปีพิมพ์ใหม่ล่าสุดก่อน) ตั้งเป็น `relevance` ได้ที่ `EDS_SORT`

`view=brief` ให้ Holdings (เลขหมู่/ที่อยู่) มาด้วย จึง **ไม่ต้องเรียก Retrieve** — 1 ข้อความ = Search 1 ครั้ง (ค้นหมวด 1–3 ครั้ง)

### 3.3 คำขอจริงของแต่ละโหมด

| ผู้ใช้พิมพ์ | query | resultsperpage | searchmode | autocorrect | limiter |
|---|---|---|---|---|---|
| `การตลาดดิจิทัล` | `การตลาดดิจิทัล` | 20 | all | y | `FC:y` |
| `ผู้แต่ง ว.วินิจฉัยกุล` | `AU ว.วินิจฉัยกุล` | 20 | all | y | `FC:y` |
| `9786161849092` | `IB 9786161849092` | 20 | all | y | `FC:y` |
| `หาหนังสือ กต` | `กต NOT (TI กต OR AU กต OR SU กต)` (หน้า 1, 2, 3 จนครบ) | 100 | all | n | `FC:y` |
| `หมวด นว` | `SU นวนิยาย` | 100 | all | n | `FC:y` |
| `หานิยาย` | `SU นวนิยาย` (คำประเภท → หมวด นว) | 100 | all | n | `FC:y` |
| `หาหนังสือมังงะ` | `กต NOT (TI กต OR AU กต OR SU กต)` (คำประเภท → หมวด กต) | 100 | all | n | `FC:y` |
| `TUDC การตลาดดิจิทัล` | `การตลาดดิจิทัล` | 20 | all | y | `FC1:y` |
| `บทความ: digital marketing` | `digital marketing` | 20 | all | y | `RV:y` |
| `ทั้งหมด: AI` | `AI` | 20 | all | y | (ไม่ส่ง) |
| `หนังสือกาตูน yourname` → ไม่พบ | `การ์ตูน yourname` | 20 | **any** | n | `FC:y` |

`resultsperpage` = 2 × `MAX_RESULTS` เพื่อเผื่อระเบียนซ้ำ

### 3.4 การจัดการ error

| ErrorNumber | ความหมาย | บอททำอะไร |
|---|---|---|
| 104, 105 | Auth token ไม่ถูกต้อง/ไม่มี | ขอ token ใหม่ ลองซ้ำ 1 ครั้ง |
| 108, 109, 113 | Session token ไม่มี/ไม่ถูกต้อง/หมดอายุ | ขอ token ใหม่ ลองซ้ำ 1 ครั้ง |
| 138 | ขอหน้าที่เริ่มเกินระเบียนลำดับ 351 | บอทสแกนแค่ 3 หน้า จึงไม่ถึง |
| อื่น ๆ | | ตอบผู้ใช้ "ขออภัย ระบบค้นหาขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง" + log |

---

## 4. การดึงข้อมูลจากผลค้น

### 4.1 ตารางจับคู่ JSON → ข้อมูลบนการ์ด

ทุกระเบียนอยู่ใน `SearchResult.Data.Records[]` จำนวนทั้งหมดอยู่ที่ `SearchResult.Statistics.TotalHits`

| ข้อมูล | JSON path | การล้างข้อมูล | ใช้กับการ์ด |
|---|---|---|---|
| ชื่อเรื่อง | `Items[Name="Title"].Data` | ถอด HTML entity → ตัดทุกอย่างหลัง `<br />` (บรรทัดถอดอักษรโรมัน) → ลบแท็ก → ตัดที่ 120 ตัวอักษร | ทุกแบบ |
| ผู้แต่ง | `Items[Name="Author"].Data` | ลบ `<relatesTo>…</relatesTo>` → ตัดหลัง `<br />` → ลบแท็ก `<searchLink>` → ตัดที่ 60 ตัว | ทุกแบบ |
| ปี | `RecordInfo.BibRecord.BibRelationships.IsPartOfRelationships[0].BibEntity.Dates[0].Y` | ปี ค.ศ. | ทุกแบบ |
| เลขหมู่ | `Holdings[0].HoldingSimple.CopyInformationList[0].ShelfLocator` | | หนังสือ |
| ที่อยู่ | `Holdings[0].HoldingSimple.CopyInformationList[0].Sublocation` (ไม่มี → `Header.DbLabel`) | | หนังสือ |
| ประเภท | `Header.PubType` | | ป้ายบนการ์ด |
| ฐานข้อมูล | `Header.DbId`, `Header.DbLabel` | `cat09466a` = TULIP, `ir01518a` = TUDC | เลือกแบบการ์ด |
| เลขระเบียน | `Header.An` | | ลิงก์ TUDC, ตัดซ้ำ |
| วารสาร | `IsPartOfRelationships[0].BibEntity.Titles[0].TitleFull` | ใช้เมื่อ PubType ≠ Book | บทความ |
| DOI | `RecordInfo.BibRecord.BibEntity.Identifiers[Type="doi"].Value` | | บทความ |
| ฉบับเต็มใน EBSCO | `FullText.Text.Availability == "1"` | | บทความ |
| ลิงก์ | `PLink` | เติม custid/authtype (ข้อ 6.1) | ทุกแบบ |

**ตัดระเบียนซ้ำ** ด้วย `ชื่อเรื่อง|ปี|เลขหมู่` — EDS มีระเบียนเดียวกันหลาย AN จริง เช่น `tur.000000939339` และ `tur.000000939342`

**เลือกแบบการ์ด**: มี AN แบบ `tldc.<เลข>` จาก `ir01518a` → การ์ด TUDC · ไม่ใช่ `cat09466a` และมีชื่อวารสาร → การ์ดบทความ · อื่น ๆ → การ์ดหนังสือ

### 4.2 ตัวอย่างจริง: หนังสือ (ค้น `การตลาดดิจิทัล`, scope book)

ข้อมูลจาก EDS (ตัดย่อ):

```json
{
  "Header": { "DbId": "cat09466a", "DbLabel": "TU resource (TULIP)", "An": "tur.000000939339", "PubType": "Book" },
  "PLink": "https://search.ebscohost.com/login.aspx?direct=true&site=eds-live&db=cat09466a&AN=tur.000000939339",
  "Items": [
    { "Name": "Title", "Data": "Digital marketing unlocked ปลดล็อกการตลาดดิจิทัล / ศิริพงศ์ เตียวพิพิธพร.&lt;br /&gt;Digital marketing unlocked plot lo̜k kāntalāt dičhithan / Siriphong Tīaophiphitphō̜n." },
    { "Name": "Author", "Data": "&lt;searchLink fieldCode=&quot;AR&quot; …&gt;ศิริพงศ์ เตียวพิพิธพร&lt;/searchLink&gt;&lt;br /&gt;…Siripong Teopipithporn…" }
  ],
  "RecordInfo": { "BibRecord": { "BibRelationships": { "IsPartOfRelationships": [ { "BibEntity": { "Dates": [ { "Y": "2022" } ] } } ] } } },
  "Holdings": [ { "HoldingSimple": { "CopyInformationList": [ { "Sublocation": "TU Library", "ShelfLocator": "HF5415.1265 .ศ645 2565" } ] } } ]
}
```

ผลหลังดึงข้อมูล:

| ช่องบนการ์ด | ค่า |
|---|---|
| ป้าย | Book |
| ชื่อเรื่อง | Digital marketing unlocked ปลดล็อกการตลาดดิจิทัล / ศิริพงศ์ เตียวพิพิธพร. |
| ผู้แต่ง | ศิริพงศ์ เตียวพิพิธพร |
| ปีพิมพ์ | 2022 |
| เลขหมู่ | HF5415.1265 .ศ645 2565 |
| ที่อยู่ | TU Library |
| ปุ่มดูรายละเอียด | `https://search.ebscohost.com/login.aspx?direct=true&site=eds-live&db=cat09466a&AN=tur.000000939339&custid=s4775581&authtype=shib` |

### 4.3 ตัวอย่างจริง: TUDC (ค้น `TUDC การตลาดดิจิทัล`)

| ข้อมูลจาก EDS | ค่า |
|---|---|
| `Header.DbId` / `Header.An` | `ir01518a` / `tldc.341085` |
| Title | การศึกษาการใช้แนวคิดความกลัวที่จะพลาด (FoMO) ในการทำการตลาดดิจิทัล: กรณีศึกษาเชิงเปรียบเทียบ… |
| Author | เตชสิทธิ์ ศิรสิทธิ์พงศ์พล |
| ปี | 2025 |
| ลิงก์ฉบับเต็ม (สร้างจาก AN) | `https://digital.library.tu.ac.th/tu_dc/frontend/Info/item/dc:341085` |

ลิงก์ฉบับเต็มตรงกับ `Items[Name="URL"]` (Access URL) ในระเบียนเต็มจาก Retrieve — บอทสร้างจาก AN เองจึงไม่ต้องเรียก Retrieve

### 4.4 ตัวอย่างจริง: บทความ (ค้น `บทความ: digital marketing`)

| ข้อมูลจาก EDS | ค่า |
|---|---|
| `Header.DbId` / `DbLabel` / `An` / `PubType` | `eoh` / EconLit with Full Text / `EP197282176` / Academic Journal |
| Title | Enhancing Digital Marketing Performance of Small Agro-Processing Enterprises: The Role of Absorptive Capacity, Branding Capability, and Brand Orientation. |
| Author (ดิบ) | `…Mensah, Isaac…<relatesTo>1</relatesTo>; …Narh, Linda…<relatesTo>2</relatesTo>` |
| Author (หลังล้าง) | Mensah, Isaac; Narh, Linda |
| ปี | 2026 |
| วารสาร | Journal of African Business |
| DOI | `10.1080/15228916.2025.2540698` |
| `FullText.Text.Availability` | `1` → "มีใน EBSCO" |

---

## 5. การแสดงผลใน LINE

ทุกการค้นตอบกลับ **2 ข้อความ** ใน Reply API ครั้งเดียว (ไม่พบ = 1 ข้อความ)

### 5.1 ข้อความแรก (สรุปผล)

| กรณี | รูปแบบ | ตัวอย่างจริง |
|---|---|---|
| คำสำคัญ | `[<แหล่ง>] พบ <TotalHits> รายการสำหรับ "<คำค้น>" แสดง <n> รายการแรก` | `[หนังสือ] พบ 38 รายการสำหรับ "การตลาดดิจิทัล" แสดง 10 รายการแรก` |
| ค้นตามช่อง | `[<แหล่ง>] พบ … สำหรับ <ช่อง> "<คำค้น>" …` | `[หนังสือ] พบ … สำหรับ ผู้แต่ง "ว.วินิจฉัยกุล" แสดง 10 รายการแรก` |
| หมวดเลขหมู่ | `หนังสือในหมวดเลขหมู่ "<รหัส>" <n> รายการ` | `หนังสือในหมวดเลขหมู่ "กต" 10 รายการ` |
| มีการแก้คำ | บรรทัดแจ้งเพิ่มด้านบน (ข้อ 2.3) | `แก้คำสะกดเป็น "macro economic"` ↵ `[หนังสือ] พบ …` |
| ไม่พบ | `ไม่พบ<แหล่ง>สำหรับ <คำค้น> ลองค้นในแหล่งอื่นด้านล่าง หรือพิมพ์ "วิธีค้น"` | `ไม่พบหนังสือสำหรับ "qwxzv123" ลองค้นในแหล่งอื่นด้านล่าง หรือพิมพ์ "วิธีค้น"` |

### 5.2 ข้อความที่สอง (Flex carousel)

- การ์ดผลค้นสูงสุด 10 ใบ (`MAX_RESULTS`) + การ์ด "ดูผลทั้งหมด" 1 ใบ (LINE รับได้สูงสุด 12 ใบ)
- `altText` = `ผลค้นหา: <คำค้น>` (แสดงในการแจ้งเตือน)
- การ์ดขนาด `kilo` · ชื่อเรื่องแสดงไม่เกิน 4 บรรทัด

### 5.3 การ์ด 3 แบบ

| | 📚 หนังสือ | 🗂 TUDC | 📄 บทความ |
|---|---|---|---|
| ป้ายบนสุด | `Book` | `TUDC · Book` | `Academic Journal` |
| แถวข้อมูล | ผู้แต่ง · ปีพิมพ์ · เลขหมู่ · ที่อยู่ | ผู้แต่ง · ปี · แหล่ง (TU Digital Collections) | ผู้แต่ง · ปี · วารสาร · ฐานข้อมูล · ฉบับเต็ม (`มีใน EBSCO` / `ตรวจสอบในหน้ารายละเอียด`) |
| ปุ่มหลัก (แดง) | ดูรายละเอียด → EDS | เปิดฉบับเต็ม (TUDC) → digital.library.tu.ac.th | ดูรายละเอียด → EDS |
| ปุ่มรอง (เทา) | — | ดูใน EDS | DOI → doi.org (เมื่อมี DOI) |

ค่าว่างแสดงเป็น `-`

ตัวอย่าง Flex JSON ของการ์ดหนังสือ (สร้างจากโค้ด v0.5.0 ด้วยข้อมูลในข้อ 4.2):

```json
{
  "type": "bubble", "size": "kilo",
  "body": { "type": "box", "layout": "vertical", "spacing": "sm", "contents": [
    { "type": "text", "text": "Book", "size": "xxs", "color": "#B8860B", "weight": "bold" },
    { "type": "text", "text": "Digital marketing unlocked ปลดล็อกการตลาดดิจิทัล / ศิริพงศ์ เตียวพิพิธพร.", "weight": "bold", "size": "sm", "wrap": true, "maxLines": 4 },
    { "type": "box", "layout": "baseline", "spacing": "sm", "contents": [
      { "type": "text", "text": "ผู้แต่ง", "size": "xs", "color": "#8C8C8C", "flex": 2 },
      { "type": "text", "text": "ศิริพงศ์ เตียวพิพิธพร", "size": "xs", "color": "#333333", "flex": 5, "wrap": true } ] },
    { "type": "box", "layout": "baseline", "spacing": "sm", "contents": [
      { "type": "text", "text": "ปีพิมพ์", "size": "xs", "color": "#8C8C8C", "flex": 2 },
      { "type": "text", "text": "2022", "size": "xs", "color": "#333333", "flex": 5, "wrap": true } ] },
    { "type": "box", "layout": "baseline", "spacing": "sm", "contents": [
      { "type": "text", "text": "เลขหมู่", "size": "xs", "color": "#8C8C8C", "flex": 2 },
      { "type": "text", "text": "HF5415.1265 .ศ645 2565", "size": "xs", "color": "#333333", "flex": 5, "wrap": true } ] },
    { "type": "box", "layout": "baseline", "spacing": "sm", "contents": [
      { "type": "text", "text": "ที่อยู่", "size": "xs", "color": "#8C8C8C", "flex": 2 },
      { "type": "text", "text": "TU Library", "size": "xs", "color": "#333333", "flex": 5, "wrap": true } ] }
  ] },
  "footer": { "type": "box", "layout": "vertical", "spacing": "sm", "contents": [
    { "type": "button", "style": "primary", "height": "sm", "color": "#8B0000",
      "action": { "type": "uri", "label": "ดูรายละเอียด",
        "uri": "https://search.ebscohost.com/login.aspx?direct=true&site=eds-live&db=cat09466a&AN=tur.000000939339&custid=s4775581&authtype=shib" } } ] }
}
```

ดูหน้าตาได้โดยวาง JSON นี้ใน [LINE Flex Message Simulator](https://developers.line.biz/flex-simulator/)

### 5.4 การ์ดสุดท้าย "ดูผลทั้งหมด"

| แถว | ข้อความ |
|---|---|
| หัว | ดูผลทั้งหมด |
| คำค้น | `"การตลาดดิจิทัล"` / `ผู้แต่ง "ว.วินิจฉัยกุล"` / `หมวดเลขหมู่ "กต"` |
| คำอธิบาย | เปิดหน้าค้นหารวมของห้องสมุด (EDS) |
| ปุ่ม | ดูเพิ่มเติม → ลิงก์ในข้อ 6.4 |

### 5.5 ปุ่มลัดสลับแหล่ง (Quick Reply)

ติดกับข้อความสุดท้าย แสดงแหล่งที่ยังไม่ได้ค้น 3 ปุ่ม กดแล้ว LINE ส่งข้อความในคอลัมน์ขวาเหมือนผู้ใช้พิมพ์เอง บอทจึงไม่ต้องจำสถานะ (ไม่มีในการค้นหมวดเลขหมู่)

| ปุ่ม | ข้อความที่ส่ง (ตัวอย่างคำค้น "การตลาดดิจิทัล") |
|---|---|
| 📚 หนังสือในห้องสมุด | `หนังสือ: การตลาดดิจิทัล` |
| 🗂 คลังดิจิทัล TUDC | `TUDC: การตลาดดิจิทัล` |
| 📄 บทความวิชาการ | `บทความ: การตลาดดิจิทัล` |
| 🔎 ทุกแหล่ง | `ทั้งหมด: การตลาดดิจิทัล` |

ค้นตามช่องจะส่งช่องไปด้วย เช่น `TUDC: ผู้แต่ง ว.วินิจฉัยกุล`

```json
{ "type": "action", "action": { "type": "message", "label": "🗂 คลังดิจิทัล TUDC", "text": "TUDC: การตลาดดิจิทัล" } }
```

---

## 6. การสร้างลิงก์

ค่า `custid=s4775581` และ `authtype=shib` ตั้งได้ที่ `EDS_CUSTID`, `EDS_AUTHTYPE`

### 6.1 ปุ่ม "ดูรายละเอียด" (หนังสือ / บทความ / ดูใน EDS)

```
สูตร:   <PLink จาก EDS> + "&custid=" + EDS_CUSTID + "&authtype=" + EDS_AUTHTYPE
ก่อน:   https://search.ebscohost.com/login.aspx?direct=true&site=eds-live&db=cat09466a&AN=tur.000000939339
หลัง:   https://search.ebscohost.com/login.aspx?direct=true&site=eds-live&db=cat09466a&AN=tur.000000939339&custid=s4775581&authtype=shib
```

| ลิงก์ | ผลเมื่อเปิดนอกเครือข่าย |
|---|---|
| PLink เดิม | ไปหน้า Login กลางของ EBSCO ✗ |
| เติม custid + authtype=shib | ไปหน้า OpenAthens ของ มธ. (บัญชีเดียวกับ TU WiFi) แล้วเข้าหน้ารายละเอียด ✓ |

ถ้า PLink มี `custid=` อยู่แล้ว จะไม่เติมซ้ำ

### 6.2 ปุ่ม "เปิดฉบับเต็ม (TUDC)"

```
สูตร:   https://digital.library.tu.ac.th/tu_dc/frontend/Info/item/dc:<ตัวเลขหลัง tldc.>
ตัวอย่าง: tldc.341085 → https://digital.library.tu.ac.th/tu_dc/frontend/Info/item/dc:341085
```

ใช้เฉพาะระเบียนที่ `Header.DbId = ir01518a` และ AN ตรงรูปแบบ `tldc.<ตัวเลข>`

### 6.3 ปุ่ม "DOI"

```
สูตร:   https://doi.org/<DOI>
ตัวอย่าง: https://doi.org/10.1080/15228916.2025.2540698
```

### 6.4 ปุ่ม "ดูเพิ่มเติม" (หน้าค้นหารวมของ EDS)

```
สูตร:   https://search.ebscohost.com/login.aspx?direct=true&site=eds-live&scope=site&type=0
          &custid=<EDS_CUSTID>&authtype=<EDS_AUTHTYPE>[&cli0=<ตัวกรอง>&clv0=Y]&bquery=<คำค้นที่บอทใช้ เข้ารหัส URL>
```

| แหล่ง | `cli0` |
|---|---|
| หนังสือ | `FC` |
| TUDC | `FC1` |
| บทความ | `RV` |
| ทุกแหล่ง | (ไม่ใส่ `cli0`/`clv0`) |

| ค้นแบบ | `bquery` (ก่อนเข้ารหัส) |
|---|---|
| คำสำคัญ | คำค้นหลังแก้คำ เช่น `การตลาดดิจิทัล` |
| ตามช่อง | `AU ว.วินิจฉัยกุล`, `TI นววิถี` |
| หมวดเลขหมู่ `นว` | `SU นวนิยาย` |
| หมวดเลขหมู่อื่น เช่น `กต` | `กต NOT (TI กต OR AU กต OR SU กต)` (ดูข้อ 6.4.1) |

ตัวอย่างจริง (`การตลาดดิจิทัล`, scope หนังสือ):

```
https://search.ebscohost.com/login.aspx?direct=true&site=eds-live&scope=site&type=0&custid=s4775581&authtype=shib&cli0=FC&clv0=Y&bquery=%E0%B8%81%E0%B8%B2%E0%B8%A3%E0%B8%95%E0%B8%A5%E0%B8%B2%E0%B8%94%E0%B8%94%E0%B8%B4%E0%B8%88%E0%B8%B4%E0%B8%97%E0%B8%B1%E0%B8%A5
```

ตั้ง `EDS_UI_SEARCH_URL` (มี `{q}` แทนคำค้น) เพื่อใช้ลิงก์รูปแบบอื่นแทนได้

#### 6.4.1 ลิงก์ดูเพิ่มเติมของหมวดเลขหมู่ (v0.5.4)

EDS ไม่มีช่องค้นเลขหมู่ แต่เลขหมู่ถูกทำดัชนีรวมในคำค้นทั่วไป ถ้าส่ง `bquery=กต` เฉย ๆ เล่มที่มีคำว่า "กต" ในชื่อเรื่อง/ผู้แต่ง (เช่น *กตปุญฺโญนุสรณ์* เลขหมู่ BQ954) จะขึ้นก่อน บอทจึงตัดช่องเหล่านั้นออก:

```
bquery = <หมวด> NOT (TI <หมวด> OR AU <หมวด> OR SU <หมวด>)

ตัวอย่าง กต:
https://search.ebscohost.com/login.aspx?direct=true&site=eds-live&scope=site&type=0&custid=s4775581&authtype=shib&cli0=FC&clv0=Y&bquery=%E0%B8%81%E0%B8%95%20NOT%20(TI%20%E0%B8%81%E0%B8%95%20OR%20AU%20%E0%B8%81%E0%B8%95%20OR%20SU%20%E0%B8%81%E0%B8%95)
```

ผลทดสอบจริงผ่าน EDS API (14 ธ.ค. 2569, limiter `FC:y`):

| คำค้น | จำนวนผล | เลขหมู่ขึ้นต้นด้วย กต |
|---|---|---|
| `กต` | 906 | 0 จาก 20 อันดับแรก |
| `กต NOT (TI กต OR AU กต OR SU กต)` เรียงตามความเกี่ยวข้อง หน้า 1 และหน้า 4 | 870 | 100/100 ทั้งสองหน้า |
| เดียวกัน เรียงเก่า→ใหม่ หน้า 1 | 870 | 88/100 (12 รายการเก่าที่มีคำว่า กต ในช่องอื่น) |

บอทใช้คำค้นเดียวกันนี้สแกนหาการ์ด 10 ใบด้วย ลำดับในการ์ดจึงตรงกับหน้า EDS ส่วน `นว` ใช้ `SU นวนิยาย` (ตั้งใน `CALLNO_QUERY_MAP`) และหมวดอื่นที่อยากกำหนดคำค้นเองก็เพิ่มในตัวแปรนี้ได้

#### 6.4.2 ลิงก์แบบ research.ebsco.com

สั่งเรียงปีใหม่ก่อนได้ และกรองเฉพาะหนังสือได้ ดูสูตร ตัวอย่างลิงก์ที่ทดสอบแล้ว และข้อผิดพลาด `+` ต่อท้ายที่ [ข้อ 0.4](#04-ลิงก์-ดูเพิ่มเติม-ไปหน้า-eds)

### 6.5 หน้ารายการตามหมวด (ทางเลือก)

```
https://<โดเมนบอท>/api/browse?cn=<หมวด>&p=<หน้า EDS เริ่มต้น>
ตัวอย่าง: https://eds-line-bot.vercel.app/api/browse?cn=กต
```

หน้า HTML ที่บอทสร้างเอง แสดงหนังสือที่เลขหมู่ขึ้นต้นด้วยหมวดนั้นครั้งละไม่เกิน 100 เล่ม (สแกน 5 หน้า EDS) มีปุ่ม "หน้าถัดไป" ไม่ได้ใช้ในปุ่ม LINE แต่ยังเปิดใช้ได้ (EDS ให้ดึงได้ถึงระเบียนที่ 450 ต่อคำค้น)

---

## 7. ตัวอย่างครบวงจร

| ผู้ใช้พิมพ์ | scope | หลังล้างคำ | รูปแบบ | query → EDS | ผลจริง (14 ธ.ค. 2569) |
|---|---|---|---|---|---|
| `การตลาดดิจิทัล` | book | การตลาดดิจิทัล | คำสำคัญ | `การตลาดดิจิทัล` + `FC:y` | 38 รายการ |
| `หาหนังสือ กต` | book | กต | หมวด | `กต` ×1 หน้า + กรอง | 10 เล่ม (กต .ช785, กต .อ6587อ65, …), 1,352 ms |
| `หมวด นว` | book | หมวด นว | หมวด | `SU นวนิยาย` + กรอง | 10 เล่ม (นว .ว652ร6 2569, …) |
| `QA76` | book | QA76 | หมวด LC | `QA76` + กรอง | 10 เล่ม (QA76 .C27 2022, …) |
| `มีหนังสือ hunter x hunter ไหม` | book | hunter x hunter | คำสำคัญ | `hunter x hunter` | 9 รายการ, 1,336 ms |
| `TUDC การตลาดดิจิทัล` | tudc | การตลาดดิจิทัล | คำสำคัญ | `การตลาดดิจิทัล` + `FC1:y` | 37 รายการ |
| `บทความ: digital marketing` | article | digital marketing | คำสำคัญ | `digital marketing` + `RV:y` | 114,439 รายการ |
| `หาหนังสือ macro ecomonic` | book | macro ecomonic | คำสำคัญ + แก้คำ | `macro economic` | แจ้ง "แก้คำสะกดเป็น…" |
| `qwxzv123` | book | qwxzv123 | คำสำคัญ | `qwxzv123` | ไม่พบ + ปุ่มลัด |
| `วิธีค้น` | — | — | คำสั่ง | (ไม่เรียก EDS) | ข้อความช่วยเหลือ |

ผลทดสอบทั้งหมดและประวัติเวอร์ชัน: [docs/TEST-RESULTS.md](docs/TEST-RESULTS.md)

---

## 8. ตั้งค่าและ deploy

| ตัวแปร | จำเป็น | ค่าเริ่มต้น | ใช้ทำอะไร |
|---|---|---|---|
| `LINE_CHANNEL_SECRET` | ✓ | | ตรวจลายเซ็น webhook |
| `LINE_CHANNEL_ACCESS_TOKEN` | ✓ | | Reply API |
| `EDS_USER_ID`, `EDS_PASSWORD`, `EDS_PROFILE` | ✓ | | เรียก EDS API |
| `EDS_INTERFACE_ID` | | `line-oa-bot` | InterfaceId ใน UIDAuth |
| `EDS_CUSTID` / `EDS_AUTHTYPE` | | `s4775581` / `shib` | ลิงก์ OpenAthens |
| `EDS_LIMITER` | | `FC:y` | ตัวกรองแหล่ง "หนังสือ" |
| `MAX_RESULTS` | | `10` | จำนวนการ์ด |
| `CALLNO_MAX_PAGES` | | `3` | หน้าที่สแกนเมื่อค้นหมวด |
| `CALLNO_QUERY_MAP` | | `{"นว":"SU นวนิยาย"}` | หมวด → คำค้น (JSON) |
| `GENRE_MAP` | | `{"มังงะ":"กต","นิยาย":"นว",…}` | คำประเภทหนังสือ → หมวด (JSON) |
| `EDS_SORT` | | `date` | การเรียงผล: `date` ใหม่ก่อน, `relevance`, `date2` เก่าก่อน |
| `TYPO_MAP` | | (ในโค้ด) | คำสะกดผิดเพิ่มเติม (JSON) |
| `EDS_UI_SEARCH_URL` | | | แม่แบบลิงก์ดูเพิ่มเติม (มี `{q}`) |
| `DRY_RUN` | | `0` | `1` = ไม่ส่งไป LINE |

```
line-bot/
├── lib.js            โค้ดหลักทั้งหมด (ข้อ 1–6)
├── api/webhook.js    Vercel: POST /api/webhook  (GET = ตรวจว่าตั้งค่าครบ แสดงแค่ true/false)
├── api/browse.js     Vercel: GET /api/browse?cn=…
├── server.js         รันเป็น server ปกติ: POST /webhook, GET /health
├── test_webhook.js   จำลอง LINE ส่ง webhook (ลายเซ็นถูก/ผิด)
├── fixtures/         ผลค้น EDS จริง (ตัดย่อ) สำหรับทดสอบ offline
└── .env.example
```

ขั้นตอน deploy และตั้งค่า LINE OA ทีละขั้น: [docs/SETUP.md](docs/SETUP.md)

**ห้าม commit** `LINE_CHANNEL_SECRET`, `LINE_CHANNEL_ACCESS_TOKEN`, `EDS_USER_ID`, `EDS_PASSWORD` — ใส่ใน environment variables เท่านั้น

---

## 9. ข้อจำกัดที่รู้แล้ว

| เรื่อง | รายละเอียด | ทางออก |
|---|---|---|
| สถานะการยืม | ผลค้น EDS ไม่มีว่าง/ถูกยืม | ขอ EBSCO เปิด RTAC หรือดึงจาก ILS |
| ค้นตามเลขหมู่ | EDS ไม่มีช่องเลขหมู่ (`CN:` ได้ 0), cutter ไม่ได้ทำดัชนี | ค้นแล้วกรองด้วย ShelfLocator (ข้อ 2.3 ②) |
| ลิงก์ดูเพิ่มเติมของหมวด | ใช้ `NOT (TI/AU/SU)` ตัดเล่มที่ชื่อเรื่องมีรหัสหมวด ระเบียนเก่าบางรายการ (≈1–2%) ยังปนท้ายผล | เพิ่มคำค้นเฉพาะหมวดใน `CALLNO_QUERY_MAP` |
| คำแนะนำคำสะกดจาก EDS | ทดสอบแล้วยังไม่เห็น EDS ส่ง `AutoSuggestedTerms` กลับมา | ใช้ `TYPO_MAP` และการค้นแบบตรงบางคำแทน |
| หมวดไทยที่แปลงคำค้นแล้ว | มีแค่ `นว` | เพิ่มใน `CALLNO_QUERY_MAP` |
| `/api/browse` | เปิดได้โดยไม่ล็อกอิน เรียก EDS ทุกครั้ง | ตั้ง cache / จำกัดอัตราก่อนใช้จริง |
| ข้อมูลส่วนบุคคล | LINE userId เป็นข้อมูลส่วนบุคคล (PDPA) | log เท่าที่จำเป็น |
