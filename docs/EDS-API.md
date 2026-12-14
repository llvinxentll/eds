# การเรียกใช้ EBSCO EDS API

เอกสารนี้อธิบายว่าบอทเรียก EDS API อย่างไร ใช้พารามิเตอร์อะไร และอ่านข้อมูลส่วนไหนจาก response อ้างอิงจากการทดสอบจริงกับ profile ของหอสมุด มธ. (14 ธ.ค. 2569)

Base URL: `https://eds-api.ebscohost.com` · Response เป็น JSON (ส่ง header `Accept: application/json`)

---

## 1. ลำดับการเรียก

```
UIDAuth ──► AuthToken (อายุ 1,800 วินาที)
   │
CreateSession ──► SessionToken
   │
Search (หลายครั้ง ใช้ token เดิม) ──► ผลค้น + Holdings
   │
(ถ้าต้องการ) Retrieve ──► ระเบียนเต็ม
```

บอท cache ทั้งสอง token ไว้ในหน่วยความจำ และขอใหม่เมื่อหมดอายุ (เผื่อ 60 วินาที) หรือเมื่อเจอ error token

### 1.1 UIDAuth — ยืนยันตัวตน

```http
POST /authservice/rest/uidauth
Content-Type: application/json

{ "UserId": "<EDS_USER_ID>", "Password": "<EDS_PASSWORD>", "InterfaceId": "line-oa-bot" }
```

ตอบกลับ: `{ "AuthToken": "…", "AuthTimeout": "1800" }`

### 1.2 CreateSession

```http
GET /edsapi/rest/CreateSession?profile=<EDS_PROFILE>&guest=n
x-authenticationToken: <AuthToken>
```

ตอบกลับ: `{ "SessionToken": "…" }`

### 1.3 Search

```http
GET /edsapi/rest/Search?query=…&resultsperpage=20&pagenumber=1&view=brief
    &includefacets=n&highlight=n&searchmode=all&autosuggest=y&autocorrect=y&limiter=FC:y
x-authenticationToken: <AuthToken>
x-sessionToken: <SessionToken>
```

| พารามิเตอร์ | ค่าที่บอทใช้ | หมายเหตุ |
|---|---|---|
| `query` | คำค้น หรือ `<ช่อง> <คำค้น>` เช่น `AU ว.วินิจฉัยกุล`, `SU นวนิยาย` | ดูช่องในข้อ 2 |
| `resultsperpage` | 20 (ค้นปกติ), 100 (สแกนหมวดเลขหมู่) | สูงสุด 100 |
| `pagenumber` | 1–3 (หมวดเลขหมู่), 1–N (หน้า browse) | |
| `view` | `brief` | **brief มี Holdings (เลขหมู่) แล้ว** ไม่ต้อง Retrieve ทีละเล่ม |
| `searchmode` | `all` แล้ว fallback เป็น `any` | `bool`, `smart` ใช้ได้ด้วย |
| `autocorrect`, `autosuggest` | `y` เฉพาะการค้นคำสำคัญ/ช่อง | ปิดตอนสแกนหมวด ไม่ให้ `กต` ถูกแก้คำ |
| `limiter` | ตามแหล่ง (ข้อ 3) | |
| `includefacets`, `highlight` | `n` | ลดขนาด response |

### 1.4 Retrieve (ไม่จำเป็นสำหรับบอท)

```http
GET /edsapi/rest/Retrieve?dbid=cat09466a&an=tur.000000960234
```

ได้ ISBN, บทคัดย่อ, สารบัญ, Access URL (TUDC) — บอทไม่เรียก เพราะข้อมูลที่ใช้มีใน brief แล้ว

### 1.5 Info (ดูความสามารถของ profile)

```http
GET /edsapi/rest/Info
```

ใช้ตรวจช่องค้น ตัวกรอง sort และรูปแบบ citation ที่ profile เปิดไว้

---

## 2. ช่องค้น (field codes)

| Code | ช่อง | ตัวอย่าง query |
|---|---|---|
| TX | All Text | `TX การตลาดดิจิทัล` |
| AU | Author | `AU Russell` |
| TI | Title | `TI นววิถี` |
| SU | Subject Terms | `SU นวนิยาย` |
| SO | Source (ชื่อวารสาร) | `SO Journal of African Business` |
| AB | Abstract | `AB FoMO` |
| IS | ISSN | `IS 15229076` |
| IB | ISBN | `IB 9786161849092` |

ไม่มีช่องค้นเลขหมู่ — `CN:นว` และ `CN:Q335` ได้ 0 รายการ

## 3. ตัวกรอง (limiters) ที่ใช้

| แหล่งในบอท | limiter | ผลทดสอบ "การตลาดดิจิทัล" / "digital marketing" |
|---|---|---|
| หนังสือในห้องสมุด | `FC:y` (Catalog Only) | 38 รายการ ทั้งหมดจาก TU resource (TULIP) `cat09466a` |
| TUDC | `FC1:y` (Institutional Repository Only) | 37 รายการ จาก TU Library Digital Collections `ir01518a` |
| บทความวิชาการ | `RV:y` (Peer Reviewed) | 114,439 รายการ จาก Scopus, Business Source Ultimate, EconLit ฯลฯ |
| ทุกแหล่ง | (ไม่ส่ง) | 4,429,149 รายการ (คำว่า artificial intelligence) |

ตัวกรองอื่นที่ profile เปิดไว้: `FT` Full Text, `DT1` ช่วงปี (`DT1:2020-01/2026-12`), `LA99` ภาษา (`LA99:Thai`), `FM20` eBooks, `GZ` Collection (`GZ:Thammasat University Theses`), `FT1` Available in Library Collection

---

## 4. ข้อมูลที่บอทอ่านจาก response

`SearchResult.Statistics.TotalHits` = จำนวนผลทั้งหมด
`SearchResult.Data.Records[]` = รายการ แต่ละรายการ:

| ข้อมูลบนการ์ด | ตำแหน่งใน JSON | การล้างข้อมูล |
|---|---|---|
| ชื่อเรื่อง | `Items[Name=Title].Data` | ถอด HTML entity, ตัดหลัง `<br />` (อักษรโรมันถอดเสียง), ลบแท็ก |
| ผู้แต่ง | `Items[Name=Author].Data` | ลบ `<searchLink>`, `<relatesTo>n</relatesTo>` |
| ปี | `RecordInfo.BibRecord.BibRelationships.IsPartOfRelationships[0].BibEntity.Dates[0].Y` | |
| เลขหมู่ | `Holdings[0].HoldingSimple.CopyInformationList[0].ShelfLocator` | เช่น `HF5415.1265 .ศ645 2565` |
| ที่อยู่ | `Holdings[0].HoldingSimple.CopyInformationList[0].Sublocation` | เช่น `TU Library` |
| ประเภท | `Header.PubType` | Book, Academic Journal |
| ฐานข้อมูล | `Header.DbId`, `Header.DbLabel` | `cat09466a` = TULIP, `ir01518a` = TUDC |
| วารสาร (บทความ) | `IsPartOfRelationships[0].BibEntity.Titles[0].TitleFull` | ใช้เมื่อ PubType ไม่ใช่ Book |
| DOI | `RecordInfo.BibRecord.BibEntity.Identifiers[Type=doi].Value` | |
| ฉบับเต็มใน EBSCO | `FullText.Text.Availability == "1"` | |
| ลิงก์ | `PLink` | เติม custid/authtype (ข้อ 5) |

ระเบียนซ้ำ: ชื่อเรื่องเดียวกันอาจมีหลาย AN (เช่น tur.000000939339 และ tur.000000939342) — ตัดซ้ำด้วย ชื่อเรื่อง + ปี + เลขหมู่

ไม่มีในผลค้น: **สถานะการยืม** (ว่าง/ถูกยืม) — ต้องให้ EBSCO เปิด RTAC หรือดึงจาก ILS

---

## 5. ลิงก์ที่บอทสร้าง

### 5.1 ดูรายละเอียด (PLink + OpenAthens)

```
https://search.ebscohost.com/login.aspx?direct=true&site=eds-live&db=cat09466a&AN=tur.000001034834
  &custid=s4775581&authtype=shib
```

ไม่มี `custid` + `authtype=shib` → ผู้ใช้นอกเครือข่ายจะเจอหน้า Login กลางของ EBSCO
มี → ไปหน้า OpenAthens ของ มธ. (บัญชีเดียวกับ TU WiFi) แล้วเข้าหน้ารายละเอียด

### 5.2 ดูเพิ่มเติม (หน้าค้นหารวม EDS)

```
https://search.ebscohost.com/login.aspx?direct=true&site=eds-live&scope=site&type=0
  &custid=s4775581&authtype=shib&cli0=FC&clv0=Y&bquery=<คำค้นที่เข้ารหัส URL>
```

`cli0`/`clv0` = ตัวกรองตามแหล่ง (`FC` หนังสือ, `FC1` TUDC, `RV` บทความ, ไม่ใส่ = ทุกแหล่ง)
ตั้ง `EDS_UI_SEARCH_URL` (มี `{q}`) เพื่อใช้ลิงก์รูปแบบอื่นแทนได้

### 5.3 แสดงเฉพาะรายการที่บอทเจอ — ใช้แล้วใน v0.5.2 สำหรับหมวดเลขหมู่

หน้าค้น EDS กรองตามเลขหมู่ไม่ได้ จึงลองค้นด้วยเลข AN ของรายการที่บอทกรองได้แล้ว บน EBSCO Research:

```
https://research.ebsco.com/c/gaopen/search/results?limiters=&q=AN+tur.000000975731+OR+AN+tur.000000974428+OR+…
```

ได้หน้าที่แสดงเฉพาะหนังสือในหมวดนั้นตรงตามที่บอทกรอง

v0.5.2 ใช้วิธีเดียวกันบนหน้า EDS เดิม (search.ebscohost.com + OpenAthens) ผ่าน `GET /api/more?cn=<หมวด>`:

```
1. Search  query=กต  limiter=FC:y  resultsperpage=100  pagenumber=1…5
2. กรอง ShelfLocator ขึ้นต้นด้วย กต → เก็บ Header.An (สูงสุด 50)
3. 302 → https://search.ebscohost.com/login.aspx?direct=true&site=eds-live&scope=site&type=0
         &custid=s4775581&authtype=shib&cli0=FC&clv0=Y&bquery=AN tur.x OR AN tur.y OR …
```

| ทดสอบ (14 ธ.ค. 2569) | ผล |
|---|---|
| `AN tur.000000428624 OR AN tur.000000545225 OR AN tur.000000483359` | 3 รายการ ตรงทั้ง 3 |
| AN 50 รายการ (≈1,150 ตัวอักษร) | ใช้ได้ |
| AN 100 รายการ (≈2,300 ตัวอักษร) | EDS ตอบกลับว่างเปล่า (ปฏิเสธ) |
| หมวด กต ผ่าน `/api/more` | 50 เล่ม EDS พบ 50 รายการ |

ที่ไม่ใส่เลข AN ในปุ่ม LINE ตรง ๆ เพราะลิงก์ยาวเกินขีดจำกัดปุ่ม 1,000 ตัวอักษร

### 5.4 TUDC ฉบับเต็ม

AN ของ TUDC แปลงเป็นลิงก์ได้ตรง ๆ (ตรงกับ Access URL ในระเบียนเต็ม):

```
tldc.341085 → https://digital.library.tu.ac.th/tu_dc/frontend/Info/item/dc:341085
```

---

## 6. ค้นตามเลขหมู่

EDS ไม่มีช่องค้นเลขหมู่ บอทจึงค้นแล้วกรองเอง ผลทดสอบ:

| วิธีค้น | ผล |
|---|---|
| `CN:นว` | 0 รายการ (ไม่มีช่อง CN) |
| คำค้น `นว` | 24,004 รายการ — ตรงกับคำในชื่อเรื่อง (นววิถี, สำนวน, นวดราชสำนัก) ปนมามาก |
| `SU นวนิยาย` | 21,502 รายการ — เลขหมู่เป็น `นว` ทั้งหน้าแรก เรียงเล่มใหม่ก่อน |
| คำค้น `กต` | หน้าแรก 100 ระเบียน มีเลขหมู่ กต 10+ เล่ม (กรองแล้วได้ครบ 10) |
| คำค้น `HF5415.1265` | 437 รายการ — EDS ทำดัชนีเลขหมู่ LC (class number) ไว้ |
| cutter `ม736น65อ43` | 0 รายการ — cutter ไม่ได้ทำดัชนี |

จึงใช้: หมวดไทยที่ตั้งค่าไว้ → ค้นหัวเรื่อง, หมวดอื่น/LC → ค้นรหัส แล้วกรองด้วย ShelfLocator

---

## 7. Error ที่ต้องจัดการ

| ErrorNumber | ความหมาย | บอททำอะไร |
|---|---|---|
| 104 | Auth Token Invalid | ขอ AuthToken ใหม่ แล้วลองซ้ำ 1 ครั้ง |
| 105 | Auth Token Missing | เหมือน 104 |
| 108 | Session Token Missing | ขอ token ใหม่ แล้วลองซ้ำ |
| 109 | Session Token Invalid | เหมือน 108 |
| 113 | Session expired | เหมือน 108 |
| 100 | Unknown Parameter | ตรวจชื่อพารามิเตอร์ (เช่น `db=` ใช้ไม่ได้ใน Search) |
| 103 | Missing Parameter | |

ข้อผิดพลาดอื่น: บอทตอบผู้ใช้ "ระบบค้นหาขัดข้องชั่วคราว" และ log รายละเอียดไว้

## 8. เวลาตอบสนอง (วัดจริง)

| การเรียก | เวลา |
|---|---|
| Search (brief, 20 รายการ) | 0.2–0.8 วินาที |
| ข้อความ LINE → ตอบกลับ (รวม auth ครั้งแรก) | 0.4–2.4 วินาที |
| สแกนหมวดเลขหมู่ 1–3 หน้า | 1.3–2.4 วินาที |

LINE ให้ใช้ replyToken ภายในประมาณ 1 นาที จึงไม่มีปัญหา
