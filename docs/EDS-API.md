# การเรียกใช้ EBSCO EDS API (v0.5.5)

เอกสารนี้รวมรายละเอียดทั้งหมดเรื่อง EDS API ที่บอทใช้: ลำดับการเรียก พารามิเตอร์ ความสามารถของ profile หอสมุด มธ. โครงสร้างข้อมูลที่ได้กลับมา การค้นตามเลขหมู่ ลิงก์ที่สร้าง ข้อจำกัด และ error ที่พบจริง

ทุกตัวเลขและตัวอย่างมาจากการทดสอบกับ profile ของหอสมุด มธ. วันที่ 14 ธ.ค. 2569

| | |
|---|---|
| Base URL | `https://eds-api.ebscohost.com` |
| รูปแบบ | JSON (ส่ง header `Accept: application/json`) |
| ยืนยันตัวตน | UID (UserId + Password) → AuthToken → SessionToken |
| ค่าที่ต้องได้จาก EBSCO | `EDS_USER_ID`, `EDS_PASSWORD`, `EDS_PROFILE` (ห้าม commit) |
| custid ของ มธ. (ใช้ในลิงก์) | `s4775581` |

สารบัญ: [1. ภาพรวม](#1-ภาพรวม-endpoint) · [2. Auth/Session](#2-ยืนยันตัวตนและ-session) · [3. Info](#3-info--ความสามารถของ-profile-มธ) · [4. Search](#4-search) · [5. Retrieve](#5-retrieve) · [6. ข้อมูลที่บอทอ่าน](#6-ข้อมูลที่บอทอ่านจาก-response) · [7. ค้นตามเลขหมู่](#7-ค้นตามเลขหมู่) · [8. ลิงก์](#8-ลิงก์ที่บอทสร้าง) · [9. Error](#9-error) · [10. ข้อจำกัด](#10-ข้อจำกัดและเพดาน) · [11. เวลาตอบสนอง](#11-เวลาตอบสนอง)

---

## 1. ภาพรวม endpoint

| Endpoint | Method | บอทใช้ | ใช้ทำอะไร |
|---|---|---|---|
| `/authservice/rest/uidauth` | POST | ✓ | ขอ AuthToken |
| `/edsapi/rest/CreateSession` | GET | ✓ | ขอ SessionToken |
| `/edsapi/rest/Search` | GET | ✓ | ค้น (1–3 ครั้งต่อข้อความ) |
| `/edsapi/rest/Info` | GET | — | ดูช่องค้น ตัวกรอง sort ของ profile (ใช้ตอนพัฒนา) |
| `/edsapi/rest/Retrieve` | GET | — | ระเบียนเต็มทีละเล่ม (ไม่จำเป็น เพราะ brief มีเลขหมู่แล้ว) |
| `/edsapi/rest/EndSession` | GET | — | ปิด session (บอทปล่อยให้หมดอายุเอง) |

```
ผู้ใช้พิมพ์ใน LINE
   │
   ▼
มี token ที่ยังไม่หมดอายุ? ── ไม่มี ──► UIDAuth ──► CreateSession
   │ มี                                        │
   ▼                                           ▼
Search (หน้า 1) ◄─────────────────────────────┘
   │  ค้นหมวดเลขหมู่แล้วยังไม่ครบ 10 เล่ม → Search หน้า 2, 3
   ▼
แปลงผลเป็นการ์ด → LINE Reply API
```

---

## 2. ยืนยันตัวตนและ session

### 2.1 UIDAuth

```http
POST /authservice/rest/uidauth
Content-Type: application/json
Accept: application/json

{ "UserId": "<EDS_USER_ID>", "Password": "<EDS_PASSWORD>", "InterfaceId": "line-oa-bot" }
```

```json
{ "AuthToken": "AFkx…", "AuthTimeout": "1800" }
```

`AuthTimeout` = 1,800 วินาที (30 นาที) · `InterfaceId` เป็นชื่ออะไรก็ได้ ใช้ระบุแอปในสถิติของ EBSCO (ตั้งได้ที่ `EDS_INTERFACE_ID`)

### 2.2 CreateSession

```http
GET /edsapi/rest/CreateSession?profile=<EDS_PROFILE>&guest=n
x-authenticationToken: AFkx…
```

```json
{ "SessionToken": "c2a1…" }
```

| พารามิเตอร์ | ค่า | หมายเหตุ |
|---|---|---|
| `profile` | ชื่อ profile API ที่ EBSCO สร้างให้ | กำหนดฐานข้อมูล ตัวกรอง และสิทธิ์ทั้งหมด |
| `guest` | `n` | `y` = ผู้ใช้ทั่วไป ระเบียนบางฐานจะถูกซ่อน |

### 2.3 การเก็บ token ในบอท

- เก็บ AuthToken และ SessionToken ไว้ในหน่วยความจำ ใช้ซ้ำทุกการค้น
- ขอใหม่เมื่อเหลือเวลาน้อยกว่า 60 วินาที หรือเมื่อ EDS ตอบ error 104/105/108/109/113 (ลองซ้ำ 1 ครั้ง)
- บน Vercel แต่ละ instance มี token ของตัวเอง instance ที่เพิ่งเริ่ม (cold start) ต้องขอ token ใหม่ จึงช้ากว่าปกติ 1–2 วินาที
- ทุกคำขอ Search/Retrieve/Info ต้องส่ง header ทั้งสองตัว:

```http
x-authenticationToken: <AuthToken>
x-sessionToken: <SessionToken>
```

### 2.4 EndSession (ไม่ได้ใช้)

```http
GET /edsapi/rest/EndSession?sessiontoken=<SessionToken>
```

---

## 3. Info — ความสามารถของ profile มธ.

```http
GET /edsapi/rest/Info
```

ผลจริงของ profile หอสมุด มธ.:

### 3.1 ช่องค้น (AvailableSearchFields)

| Code | ช่อง | ตัวอย่าง query | บอทใช้เมื่อผู้ใช้พิมพ์ |
|---|---|---|---|
| `TX` | All Text | `TX การตลาดดิจิทัล` | `คำสำคัญ …` |
| `AU` | Author | `AU ว.วินิจฉัยกุล` | `ผู้แต่ง …` |
| `TI` | Title | `TI นววิถี` | `ชื่อเรื่อง …` |
| `SU` | Subject Terms | `SU นวนิยาย` | `หัวเรื่อง …`, หมวด `นว` |
| `SO` | Source (ชื่อวารสาร) | `SO Journal of African Business` | — |
| `AB` | Abstract | `AB FoMO` | — |
| `IS` | ISSN | `IS 15229076` | — |
| `IB` | ISBN | `IB 9786161849092` | `ISBN …` หรือตัวเลข 10/13 หลัก |
| `AN` | Accession Number (ไม่อยู่ในรายการ แต่ใช้ได้) | `AN tur.000000428624` | — |

ไม่มีช่องเลขหมู่: `CN:นว` และ `CN:Q335` ได้ 0 รายการ (วิธีค้นเลขหมู่ดูข้อ 7)

### 3.2 ตัวกรอง (AvailableLimiters)

| Id | ชื่อ | ชนิด | ตัวอย่างค่า | บอทใช้ |
|---|---|---|---|---|
| `FC` | Catalog Only | select | `FC:y` | ✓ แหล่ง "หนังสือ" (ค่าเริ่มต้น) |
| `FC1` | Institutional Repository Only | select | `FC1:y` | ✓ แหล่ง "TUDC" |
| `RV` | Peer Reviewed | select | `RV:y` | ✓ แหล่ง "บทความ" |
| `FT` | Full Text | select | `FT:y` | |
| `FT1` | Available in Library Collection | select | `FT1:y` | |
| `FR` | References Available | select | `FR:y` | |
| `FM10` | HTML Full Text | select | `FM10:y` | |
| `FM` | PDF Full Text | select | `FM:y` | |
| `FM20` | eBooks | select | `FM20:y` | |
| `FM30` | EPUB eBooks | select | `FM30:y` | |
| `DT1` | Published Date | ymrange | `DT1:2020-01/2026-12` | |
| `LA99` | Language | multiselect | `LA99:Thai`, `LA99:English` | |
| `GZ` | Collection | multiselect | `GZ:Thammasat University Theses` | |
| `SO` | Journal Name | text | `SO:Journal of African Business` | |
| `AU` | Author | text | `AU:Russell` | |
| `TI` | Title | text | `TI:นววิถี` | |

ค่าของ `GZ` (Collection) ใน profile มธ.: Book Delivery, Boonchoo Treethong Library Collection, E-book Collection, E-Reference, ETDA, ETDA Publications, ISEAS (Institute of Southeast Asian Studies), Prof. Puey Ungphakorn, Rare books, Sanya Dharmasakti Library Collection, Somdet Phra Nyanasamvara, Special project (Bachelor of Arts Program in Journalism and Mass Communication), Thailand Research Fund (TRF), Thammasat History Collection, Thammasat University Research, Thammasat University Textbooks, Thammasat University Theses, The 2011 Flood at TU, The Foundation for the Promotion of Social Sciences and Humanities, The Thai Democratization Center, Wat Bowonniwet Vihara Cremation Collection, ฐานข้อมูลคณะกรรมการอิสระตรวจสอบและค้นหาความจริงเพื่อการปรองดองแห่งชาติ, เอกสารส่วนบุคคลศาสตราจารย์ ดร.อดุล วิเชียรเจริญ

ค่าที่มีวงเล็บหรือจุลภาคต้อง escape ด้วย `\` เช่น `GZ:ISEAS \(Institute of Southeast Asian Studies\)` หลายตัวกรองส่งได้ด้วย `limiter` หลายตัว (`&limiter=FC:y&limiter=LA99:Thai`)

### 3.3 ค่าอื่น ๆ ของ profile

| หัวข้อ | ค่า |
|---|---|
| Sort | `relevance` (ค่าเริ่มต้น), `date` (ใหม่→เก่า), `date2` (เก่า→ใหม่) |
| Search mode | `all` (ค่าเริ่มต้น), `any`, `bool`, `smart` |
| Expander | `fulltext` (เปิดเป็นค่าเริ่มต้น), `thesaurus`, `relatedsubjects` |
| Related content | `emp` Exact Match Publication (เปิด), `rs` Research Starters |
| Did You Mean | AutoSuggest (เปิด), AutoCorrect (ปิด) — ส่ง `autosuggest`/`autocorrect` ใน Search เพื่อเปิด/ปิดเอง |
| ViewResultSettings | ResultsPerPage 20, ResultListView `brief` |
| ApplicationSettings.SessionTimeout | 480 |
| ApiSettings.MaxRecordJumpAhead | 250 |
| Export | RIS |
| Citation styles | abnt, ama, apa (APA 7th), chicago, harvard, harvardaustralian, mla, turabian, vancouver |

---

## 4. Search

### 4.1 พารามิเตอร์

```http
GET /edsapi/rest/Search?query=<q>&resultsperpage=<n>&pagenumber=<p>&view=brief&includefacets=n
    &highlight=n&searchmode=<all|any>&sort=date&autosuggest=<y|n>&autocorrect=<y|n>[&limiter=<limiter>]
x-authenticationToken: <AuthToken>
x-sessionToken: <SessionToken>
```

| พารามิเตอร์ | ค่าที่บอทส่ง | ค่าที่เป็นไปได้ / หมายเหตุ |
|---|---|---|
| `query` | คำค้น หรือ `<ช่อง> <คำค้น>` | รองรับ `AND` `OR` `NOT` วงเล็บ และ `"วลี"` (ข้อ 4.2) |
| `resultsperpage` | 20 (ค้นปกติ = 2 × `MAX_RESULTS`), 100 (สแกนเลขหมู่) | สูงสุด 100 |
| `pagenumber` | 1 (ค้นปกติ), 1–3 (สแกนเลขหมู่) | เริ่มที่ระเบียนลำดับเกิน 351 ไม่ได้ (ข้อ 10) |
| `view` | `brief` | `title`, `brief`, `detailed` — brief มี Holdings (เลขหมู่) แล้ว |
| `searchmode` | `all` แล้ว fallback เป็น `any` | `all`, `any`, `bool`, `smart` |
| `autosuggest`, `autocorrect` | `y` เฉพาะค้นคำสำคัญ/ตามช่อง, `n` ตอนสแกนเลขหมู่ | ปิดตอนสแกน ไม่ให้ `กต` ถูกแก้เป็นคำอื่น |
| `limiter` | ตามแหล่ง: `FC:y` / `FC1:y` / `RV:y` / ไม่ส่ง | ข้อ 3.2 |
| `includefacets` | `n` | `y` = ได้ facet (หัวเรื่อง, ประเภท, ปี ฯลฯ) response ใหญ่ขึ้นมาก |
| `highlight` | `n` | `y` = ครอบคำที่ตรงด้วย `<highlight>` |
| `sort` | `date` (ปีพิมพ์ใหม่ล่าสุดก่อน ทุกโหมด, ตั้งได้ที่ `EDS_SORT`) | `relevance`, `date`, `date2` |
| `expander` | (ไม่ส่ง) | `fulltext`, `thesaurus`, `relatedsubjects` |
| `facetfilter` | (ไม่ใช้) | เช่น `1,SubjectEDS:นวนิยาย` |
| `includeimagequickview` | (ไม่ใช้) | `y`/`n` |

### 4.2 รูปแบบ query

| ต้องการ | query | หมายเหตุ |
|---|---|---|
| คำสำคัญ (ทุกช่อง) | `การตลาดดิจิทัล` | |
| ตามช่อง | `AU ว.วินิจฉัยกุล` | ช่อง + เว้นวรรค + คำ |
| วลีตรงตัว | `TI "artificial intelligence"` | |
| Boolean | `กต NOT (TI กต OR AU กต OR SU กต)` | ใช้ได้กับ `searchmode=all` |
| เลข AN | `AN tur.000000428624 OR AN tur.000000545225` | ใส่ได้ราว 50 เลขต่อคำค้น (ข้อ 10) |

EDS ตอบคำค้นที่ใช้จริงกลับมาใน `SearchRequestGet.QueryString` เช่น `query-1=AND,กต+NOT+(TI+กต+…)&limiter=FC%3ay&sort=relevance&…`

### 4.3 คำขอจริงของแต่ละโหมดในบอท

| ผู้ใช้พิมพ์ | query | rpp | page | searchmode | autocorrect | limiter |
|---|---|---|---|---|---|---|
| `การตลาดดิจิทัล` | `การตลาดดิจิทัล` | 20 | 1 | all | y | `FC:y` |
| `ผู้แต่ง ว.วินิจฉัยกุล` | `AU ว.วินิจฉัยกุล` | 20 | 1 | all | y | `FC:y` |
| `หัวเรื่อง นวนิยายไทย` | `SU นวนิยายไทย` | 20 | 1 | all | y | `FC:y` |
| `9786161849092` | `IB 9786161849092` | 20 | 1 | all | y | `FC:y` |
| `หาหนังสือ กต` | `กต NOT (TI กต OR AU กต OR SU กต)` | 100 | 1–3 | all | n | `FC:y` |
| `หมวด นว` | `SU นวนิยาย` | 100 | 1–3 | all | n | `FC:y` |
| `หานิยาย` (คำประเภท → นว) | `SU นวนิยาย` | 100 | 1–3 | all | n | `FC:y` |
| `หาหนังสือมังงะ` (คำประเภท → กต) | `กต NOT (TI กต OR AU กต OR SU กต)` | 100 | 1–3 | all | n | `FC:y` |
| `QA76` | `QA76 NOT (TI QA76 OR AU QA76 OR SU QA76)` | 100 | 1–3 | all | n | `FC:y` |
| `TUDC การตลาดดิจิทัล` | `การตลาดดิจิทัล` | 20 | 1 | all | y | `FC1:y` |
| `บทความ: digital marketing` | `digital marketing` | 20 | 1 | all | y | `RV:y` |
| `ทั้งหมด: AI` | `AI` | 20 | 1 | all | y | (ไม่ส่ง) |
| ค้นหลายคำแล้วได้ 0 | คำเดิม | 20 | 1 | **any** | n | ตามแหล่ง |

### 4.4 โครงสร้าง response

```
SearchRequestGet
  QueryString                     คำค้นที่ EDS ใช้จริง
  SearchCriteriaWithActions       คำค้น/ตัวกรองที่ใช้ พร้อม action สำหรับเอาออก
SearchResult
  Statistics
    TotalHits                     จำนวนผลทั้งหมด
    TotalSearchTime               เวลาค้นฝั่ง EBSCO (ms)
    Databases[]                   { Id, Label, Status, Hits } แยกตามฐาน
  Data
    RecordFormat                  "EP Display"
    Records[]                     ระเบียน (ข้อ 6)
  AutoCorrectedTerms / AutoSuggestedTerms   คำที่ EDS แก้/แนะนำ (ทดสอบแล้วยังไม่เคยได้กลับมา)
```

ฐานข้อมูลหลักที่พบใน `Databases[]`:

| DbId | ชื่อ | หมายเหตุ |
|---|---|---|
| `cat09466a` | TU resource (TULIP) | แคตตาล็อกหนังสือ = แหล่ง "หนังสือ" (`FC:y`) |
| `ir01518a` | TU Library Digital Collections | TUDC = แหล่ง "TUDC" (`FC1:y`) |
| `edselc`, `bsu`, `eoh` | Scopus®, Business Source Ultimate, EconLit with Full Text | พบในผลทดสอบแหล่ง "บทความ" (`RV:y`) |
| `edsemr`, `edselp`, `edssjs`, `edssjb` | Emerald Insight, ScienceDirect, Springer Nature Journals/eBooks | |
| `nlebk`, `edsebk` | eBook Collection (EBSCOhost), eBook Index | |
| `edsdoj`, `edsdob`, `edsoap` | DOAJ, DOAB, OAPEN Library | open access |
| `asx`, `edb`, `edo` | Academic Search Index, Complementary Index, Supplemental Index | |
| `psyh`, `eric`, `cmedm`, `ccm` | APA PsycInfo, ERIC, MEDLINE, CINAHL Complete | |

---

## 5. Retrieve

```http
GET /edsapi/rest/Retrieve?dbid=cat09466a&an=tur.000001026817
```

บอทไม่เรียก เพราะข้อมูลที่แสดงบนการ์ดมีใน Search แบบ brief แล้ว ถ้าระบบของบริษัทต้องการหน้ารายละเอียดเต็ม ใช้ Retrieve ได้ ตัวอย่างระเบียนหนังสือหมวด กต:

| Item (`Name`) | Label | ตัวอย่าง |
|---|---|---|
| `Title` | Title | Shugo-chara! jewel joker คาแรคเตอร์ผู้พิทักษ์! จิวเวล โจ๊กเกอร์ / ภาพและเรื่องโดย Peach-Pit … |
| `Language` | Language | Thai |
| `PubInfo` | Publication Information | กรุงเทพฯ : บริษัท บงกช พับลิชชิ่ง จำกัด, [2569] [2026]. |
| `DatePub` | Publication Date | 2026 |
| `PhysDesc` | Physical Description | เล่ม : ภาพประกอบ. |
| `TypePub` / `TypeDocument` | Publication / Document Type | Book / Fiction |
| `Abstract` | Abstract | Summary: ฮินาโมริ อามุ … |
| `Note` | Notes | แปลจาก: Shugo kyara. … **กต กต** |
| `Author` | Other Authors | ปนัดดา (นักแปล) (อยู่ใน `<searchLink>`) |
| `TitleAlt` | Other Titles | Shugo kyara. |
| `ISBN` | ISBN | 9786160952502 … (คั่นด้วย `<br />`) |
| `NumberOther` | OCLC | 1591807904 |
| `AN` | Accession Number | tur.000001026817 |

`Holdings[0].HoldingSimple.CopyInformationList[0]` = `{ "Sublocation": "TU Library", "ShelfLocator": "กต .ช785" }`

ข้อสังเกต: รหัสหมวด (กต) อยู่ในช่อง Note ด้วย จึงค้นด้วยคำค้นทั่วไปเจอ (ข้อ 7) ระเบียน TUDC ใน Retrieve มี Access URL ไปฉบับเต็ม (ตรงกับลิงก์ที่บอทสร้างจาก AN ในข้อ 8.4)

---

## 6. ข้อมูลที่บอทอ่านจาก response

| ข้อมูลบนการ์ด | ตำแหน่งใน JSON (ต่อ 1 ระเบียน) | การล้างข้อมูล |
|---|---|---|
| ชื่อเรื่อง | `Items[Name=Title].Data` | ถอด HTML entity, ตัดหลัง `<br />` (บรรทัดถอดอักษรโรมัน), ลบแท็ก |
| ผู้แต่ง | `Items[Name=Author].Data` | ลบ `<searchLink>` และ `<relatesTo>n</relatesTo>` |
| ปี | `RecordInfo.BibRecord.BibRelationships.IsPartOfRelationships[0].BibEntity.Dates[0].Y` | |
| เลขหมู่ | `Holdings[0].HoldingSimple.CopyInformationList[0].ShelfLocator` | เช่น `HF5415.1265 .ศ645 2565` |
| ที่อยู่ | `Holdings[0].HoldingSimple.CopyInformationList[0].Sublocation` | เช่น `TU Library`; ไม่มีใช้ `Header.DbLabel` |
| ประเภท | `Header.PubType` | Book, Academic Journal, Thesis ฯลฯ |
| ฐานข้อมูล | `Header.DbId`, `Header.DbLabel` | ใช้เลือกรูปแบบการ์ด |
| เลข AN | `Header.An` | `tur.…` (TULIP), `tldc.…` (TUDC) |
| วารสาร (บทความ) | `IsPartOfRelationships[0].BibEntity.Titles[0].TitleFull` | ใช้เมื่อ PubType ไม่ใช่ Book |
| DOI | `RecordInfo.BibRecord.BibEntity.Identifiers[Type=doi].Value` | |
| ฉบับเต็มใน EBSCO | `FullText.Text.Availability == "1"` | |
| ลิงก์รายละเอียด | `PLink` | เติม custid/authtype (ข้อ 8.1) |

ระเบียนซ้ำ: ชื่อเรื่องเดียวกันอาจมีหลาย AN (เช่น tur.000000939339 และ tur.000000939342) บอทตัดซ้ำด้วย ชื่อเรื่อง + ปี + เลขหมู่

ไม่มีในผลค้น: **สถานะการยืม** (ว่าง/ถูกยืม/วันกำหนดส่ง) ต้องให้ EBSCO เปิด RTAC หรือดึงจาก ILS ของห้องสมุดเอง

---

## 7. ค้นตามเลขหมู่

EDS ไม่มีช่องค้นเลขหมู่ แต่รหัสหมวดถูกทำดัชนีในคำค้นทั่วไป (อยู่ในช่อง Note และ Holdings) ปัญหาคือคำในชื่อเรื่อง/ผู้แต่งที่มีรหัสหมวดเป็นส่วนหนึ่ง (เช่น "กตปุญฺโญ", "นววิถี") ติดมาด้วยและขึ้นก่อน

### 7.1 คำค้นที่บอทใช้ (v0.5.4)

```
หมวดที่ตั้งไว้ใน CALLNO_QUERY_MAP  →  ใช้ค่านั้น          เช่น นว → SU นวนิยาย
หมวดอื่น                            →  <รหัส> NOT (TI <รหัส> OR AU <รหัส> OR SU <รหัส>)
```

คำค้นเดียวกันนี้ใช้ทั้ง (1) สแกนหา 10 เล่มแรกบนการ์ด และ (2) ลิงก์ "ดูเพิ่มเติม" ไปหน้า EDS (ข้อ 8.2) ลำดับบนการ์ดจึงตรงกับหน้า EDS

### 7.2 การกรองในบอท

ดึงหน้าละ 100 ระเบียน สูงสุด 3 หน้า (`CALLNO_MAX_PAGES`) เก็บเฉพาะระเบียนที่ `ShelfLocator` ขึ้นต้นด้วยรหัส จนครบ 10 เล่ม:

| รหัส | ตัวถัดไปต้องเป็น | ผ่าน | ไม่ผ่าน |
|---|---|---|---|
| ลงท้ายด้วยตัวอักษร (`นว`, `กต`, `Q`) | ช่องว่าง จุด หรือตัวเลข | `กต .ช785`, `Q335` | `กตญ 1`, `QA76` |
| ลงท้ายด้วยตัวเลข (`QA76`) | ช่องว่างหรือจุด | `QA76 .C27`, `QA76.73` | `QA765` |
| Call No. เต็ม (`นว .ม736`) | เทียบแบบไม่สนช่องว่าง/ตัวพิมพ์ | `นว .ม736น65อ43 2555` | |

### 7.3 ผลทดสอบ

| คำค้น (limiter `FC:y`) | จำนวนผล | ความแม่นยำ |
|---|---|---|
| `CN:นว`, `CN:Q335` | 0 | ไม่มีช่อง CN |
| `นว` | 24,004 | ชื่อเรื่องที่มีคำว่า นว (นววิถี, สำนวน, นวด) ปนมามาก |
| `SU นวนิยาย` | 21,502 | หน้าแรกเป็นหมวด นว ทั้งหมด เรียงเล่มใหม่ก่อน |
| `กต` | 906 | 20 อันดับแรกไม่ใช่หมวด กต เลย (เช่น กตปุญฺโญนุสรณ์ BQ954) |
| `กต NOT (TI กต OR AU กต OR SU กต)` เรียงตามความเกี่ยวข้อง | 870 | หน้า 1 และหน้า 4 (100 รายการ/หน้า) เป็นหมวด กต 100/100 |
| เดียวกัน เรียงใหม่→เก่า (`sort=date`, ค่าที่บอทใช้) | 870 | 100/100 ปี 2026 → 2024 |
| เดียวกัน เรียงเก่า→ใหม่ (`sort=date2`) | 870 | 88/100 (ระเบียนเก่าที่มี "กต" ในช่องอื่น) |
| `SU นวนิยาย` เรียงใหม่→เก่า | 21,502 | 97/100 ปี 2026 → 2025 |
| `HF5415.1265` | 437 | EDS ทำดัชนีเลขหมู่ LC (class number) |
| cutter `ม736น65อ43` | 0 | cutter ไม่ได้ทำดัชนี |

### 7.4 วิธีที่ลองแล้วไม่ใช้

| วิธี | ผล | เหตุที่ไม่ใช้ |
|---|---|---|
| ลิงก์ด้วยรายการเลข AN (`AN tur.x OR AN tur.y …`) | ตรง 100% (50 เลข → 50 รายการ) | ใส่ได้ราว 50 เลข (100 เลข EDS ไม่ตอบ) แสดงทั้งหมวดไม่ได้ และลิงก์ยาวเกินปุ่ม LINE ต้องผ่าน redirect |
| หน้ารายการของบอทเอง (`/api/browse?cn=กต`) | ตรง 100% ครั้งละ 100 เล่ม | ไม่ใช่หน้า EDS (ยังเปิดใช้ได้ แต่ไม่อยู่ในปุ่ม LINE) |
| ส่ง `bquery=กต` ตรง ๆ | เล่มนอกหมวดขึ้นก่อน | ใช้ใน v0.3.2–v0.5.1 แก้แล้วใน v0.5.4 |

---

## 8. ลิงก์ที่บอทสร้าง

### 8.1 ดูรายละเอียด (PLink + OpenAthens)

```
<PLink>&custid=s4775581&authtype=shib

https://search.ebscohost.com/login.aspx?direct=true&site=eds-live&db=cat09466a&AN=tur.000001026817&custid=s4775581&authtype=shib
```

ไม่มี `custid` + `authtype=shib` → ผู้ใช้นอกเครือข่ายเจอหน้า Login กลางของ EBSCO
มี → ไปหน้า OpenAthens ของ มธ. (บัญชีเดียวกับ TU WiFi) แล้วเข้าหน้ารายละเอียด

### 8.2 ดูเพิ่มเติม (หน้าค้นหารวม EDS)

```
https://search.ebscohost.com/login.aspx?direct=true&site=eds-live&scope=site&type=0
  &custid=s4775581&authtype=shib[&cli0=<ตัวกรอง>&clv0=Y]&bquery=<query เดียวกับที่ส่ง API, เข้ารหัส URL>
```

| พารามิเตอร์ | ความหมาย |
|---|---|
| `direct=true&site=eds-live&scope=site` | เปิดหน้าผลค้น EDS ทันที |
| `type=0` | ค่าที่หน้า EDS ใช้กับลิงก์ค้นตรง (bquery แบบ Boolean ใช้ได้) |
| `custid`, `authtype=shib` | เข้าผ่าน OpenAthens ของ มธ. |
| `cli0` / `clv0` | ตัวกรองหน้า EDS: `FC` หนังสือ, `FC1` TUDC, `RV` บทความ, ไม่ใส่ = ทุกแหล่ง |
| `bquery` | คำค้น ใช้ค่าเดียวกับ `query` ของ API |

| ตัวอย่าง | bquery |
|---|---|
| `การตลาดดิจิทัล` (หนังสือ) | `การตลาดดิจิทัล` |
| `ผู้แต่ง ว.วินิจฉัยกุล` | `AU ว.วินิจฉัยกุล` |
| `หมวด นว` | `SU นวนิยาย` |
| `หา กต` | `กต NOT (TI กต OR AU กต OR SU กต)` |

ลิงก์ หา กต แบบเต็ม (250 ตัวอักษร ไม่เกินขีดจำกัดปุ่ม LINE 1,000):

```
https://search.ebscohost.com/login.aspx?direct=true&site=eds-live&scope=site&type=0&custid=s4775581&authtype=shib&cli0=FC&clv0=Y&bquery=%E0%B8%81%E0%B8%95%20NOT%20(TI%20%E0%B8%81%E0%B8%95%20OR%20AU%20%E0%B8%81%E0%B8%95%20OR%20SU%20%E0%B8%81%E0%B8%95)
```

ตั้ง `EDS_UI_SEARCH_URL` (มี `{q}` แทนคำค้น) เพื่อใช้ลิงก์รูปแบบอื่นแทนได้ เช่น EBSCO Research (`https://research.ebsco.com/c/<code>/search/results?q={q}`)

### 8.2.1 ลิงก์หน้า EBSCO Research (research.ebsco.com) — ทดสอบ 16 ธ.ค. 2569

หน้าใหม่ของ EDS สั่งเรียงปีใหม่ล่าสุดก่อนได้ทาง URL ตัวอย่างโค้ดสร้างลิงก์: [`line-bot/examples/research-link.js`](../line-bot/examples/research-link.js)

```
https://research.ebsco.com/c/gaopen/search/results?q=<คำค้น>&limiters=FC%3AY&facetFilter=sourceTypes%3ANDMwQks%3D&searchMode=all&sort=date%3Adesc
```

| พารามิเตอร์ | ค่า | หมายเหตุ |
|---|---|---|
| `q` | คำค้นเดียวกับ API เช่น `กต NOT (TI กต OR AU กต OR SU กต)` | |
| `limiters` | `FC%3AY` หนังสือ, `FC1%3AY` TUDC, `RV%3AY` บทความ | **ห้ามมี `+` หรือช่องว่างต่อท้าย** (`FC%3AY+` = `"FC:Y "` ตัวกรองไม่ทำงาน ได้บทความ ThaiJo ปนมา); หลายค่าคั่นด้วย `%2C` |
| `facetFilter` | `sourceTypes%3ANDMwQks%3D` | Source Type = Books — `FC:Y` บนหน้านี้รวมดัชนีวารสาร (TUIDX) มาด้วย |
| `searchMode` | `all` | ให้ NOT/OR ทำงาน |
| `sort` | `date%3Adesc` | ใหม่ล่าสุดก่อน (`relevance` = ค่าเริ่มต้น) |

| ทดสอบ | ผล |
|---|---|
| `กต NOT (…)` + `limiters=FC%3AY+` (มี + เกิน) | 901 รายการ อันดับ 1 เป็นบทความ ThaiJo, เรียง Relevance |
| `กต NOT (…)` + ลิงก์ที่ถูกต้อง | 873 รายการ หมวด กต ทั้ง 10 อันดับแรก ปี 2026 ก่อน |
| `SU นวนิยาย` + ลิงก์ที่ถูกต้อง | 22,654 รายการ ปี 2026 ทั้ง 10 อันดับแรก เลขหมู่ นว (มี `Fic` นิยายภาษาอังกฤษปน) |
| `การตลาดดิจิทัล` + `limiters=FC1%3AY` | 54 รายการ TUDC เรียงใหม่ก่อน |

### 8.3 DOI

```
https://doi.org/<Identifiers[Type=doi].Value>
```

### 8.4 TUDC ฉบับเต็ม

AN ของ TUDC แปลงเป็นลิงก์ได้ตรง ๆ (ตรงกับ Access URL ในระเบียนเต็ม):

```
tldc.341085 → https://digital.library.tu.ac.th/tu_dc/frontend/Info/item/dc:341085
```

---

## 9. Error

EDS ตอบ HTTP 400 พร้อม JSON `{ "ErrorNumber", "ErrorDescription", "DetailedErrorDescription" }`

| ErrorNumber | ความหมาย | พบเมื่อ | บอททำอะไร |
|---|---|---|---|
| 104 | Auth Token Invalid | token หมดอายุ | ขอ token ใหม่ ลองซ้ำ 1 ครั้ง |
| 105 | Auth Token Missing | ไม่ส่ง header | เหมือน 104 |
| 108 | Session Token Missing | ไม่ส่ง header | ขอ token ใหม่ ลองซ้ำ 1 ครั้ง |
| 109 | Session Token Invalid | session หมดอายุ (พบบ่อยหลังไม่ได้ใช้ระยะหนึ่ง) | เหมือน 108 |
| 113 | Session expired | | เหมือน 108 |
| 100 | Unknown Parameter | ส่งพารามิเตอร์ผิด เช่น `db=` ใน Search | — (ตรวจโค้ด) |
| 103 | Missing Parameter | | — |
| 138 | Max Record Retrieval Exceeded | ขอหน้าที่เริ่มเกินระเบียนลำดับ 351 | บอทสแกนแค่ 3 หน้า จึงไม่ถึง |
| (ไม่มี JSON) | response ว่าง | คำค้นยาวเกิน เช่น AN 100 เลข (≈2,300 ตัวอักษร) | — |

error อื่น: บอทตอบผู้ใช้ "ขออภัย ระบบค้นหาขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง" และ log รายละเอียดไว้

---

## 10. ข้อจำกัดและเพดาน

| เรื่อง | ค่า | ที่มา |
|---|---|---|
| การเรียงบนหน้า EDS (ปุ่มดูเพิ่มเติม) | ใช้ค่าเริ่มต้นของ profile (relevance) ลิงก์ `login.aspx` ยังไม่พบพารามิเตอร์ sort ที่ยืนยันได้ | ผู้ดูแลตั้งค่าเริ่มต้นใน EBSCOadmin |
| ระเบียนต่อหน้า | สูงสุด 100 | ทดสอบ |
| ดึงลึกสุด | เริ่มได้ไม่เกินระเบียนที่ 351 (rpp 100 → ถึงหน้า 4, ระเบียน 400) | Error 138 |
| `MaxRecordJumpAhead` | 250 | Info |
| อายุ AuthToken | 1,800 วินาที | UIDAuth |
| ความยาวคำค้น | AN 50 เลข (≈1,150 ตัวอักษร) ใช้ได้ / 100 เลข (≈2,300) ไม่ได้ | ทดสอบ |
| ช่องเลขหมู่ | ไม่มี | ข้อ 7 |
| สถานะการยืม | ไม่มีในผลค้น | ข้อ 6 |
| AutoCorrect / AutoSuggest | ส่ง `y` แล้วยังไม่เคยได้คำแนะนำกลับมา | ทดสอบ (บอทแก้คำสะกดเองด้วย `TYPO_MAP`) |
| ปุ่ม LINE (uri action) | ลิงก์ไม่เกิน 1,000 ตัวอักษร | ข้อจำกัดของ LINE |

---

## 11. เวลาตอบสนอง

| การเรียก | เวลา (วัดจริง) |
|---|---|
| Search (brief, 20 รายการ) | 0.2–0.8 วินาที |
| ข้อความ LINE → ตอบกลับ (instance ทำงานอยู่) | 0.4–2.4 วินาที |
| ข้อความ LINE → ตอบกลับ (cold start + ขอ token) | สูงสุดราว 8.5 วินาที |
| สแกนหมวดเลขหมู่ 1–3 หน้า | 1.3–2.4 วินาที |

LINE ให้ใช้ replyToken ภายในประมาณ 1 นาที จึงไม่มีปัญหา
