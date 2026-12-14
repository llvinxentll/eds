# ตั้งค่าและ deploy

## 1. สิ่งที่ต้องมี

| รายการ | ได้จาก |
|---|---|
| EDS UserId / Password / Profile | EBSCO หรือผู้ดูแล EBSCOadmin ของห้องสมุด |
| LINE Channel secret | LINE Developers Console → channel → Basic settings |
| LINE Channel access token (long-lived) | LINE Developers Console → channel → Messaging API → Issue |
| URL แบบ HTTPS ที่ LINE เรียกได้ | Vercel (ฟรี) หรือ server ของหน่วยงาน |

Server ต้องออกอินเทอร์เน็ตไปที่ `eds-api.ebscohost.com` และ `api.line.me` ได้

## 2. ตัวแปร environment

ดูทั้งหมดใน [`line-bot/.env.example`](../line-bot/.env.example)

| ตัวแปร | จำเป็น | ค่าเริ่มต้น | ใช้ทำอะไร |
|---|---|---|---|
| `LINE_CHANNEL_SECRET` | ✓ | | ตรวจลายเซ็น webhook |
| `LINE_CHANNEL_ACCESS_TOKEN` | ✓ | | ส่งข้อความตอบกลับ |
| `EDS_USER_ID`, `EDS_PASSWORD`, `EDS_PROFILE` | ✓ | | เรียก EDS API |
| `EDS_CUSTID` | | `s4775581` | เติมในลิงก์ EDS ให้เข้าผ่าน OpenAthens |
| `EDS_AUTHTYPE` | | `shib` | |
| `EDS_LIMITER` | | `FC:y` | ตัวกรองของแหล่ง "หนังสือ" |
| `MAX_RESULTS` | | `10` | จำนวนการ์ดต่อครั้ง |
| `CALLNO_MAX_PAGES` | | `3` | จำนวนหน้าที่สแกนเมื่อค้นหมวด |
| `CALLNO_QUERY_MAP` | | `{"นว":"SU นวนิยาย"}` | หมวดไทย → คำค้น (JSON) |
| `GENRE_MAP` | | `{"มังงะ":"กต","นิยาย":"นว",…}` | คำประเภทหนังสือ → หมวด (JSON) |
| `EDS_SORT` | | `date` | การเรียงผล (`date` = ใหม่ล่าสุดก่อน) |
| `TYPO_MAP` | | (ในโค้ด) | คำสะกดผิดเพิ่มเติม (JSON) |
| `EDS_UI_SEARCH_URL` | | | แม่แบบลิงก์ "ดูเพิ่มเติม" มี `{q}` |
| `DRY_RUN` | | `0` | `1` = ไม่ส่งไป LINE แค่ log |
| `MOCK_EDS` | | `0` | `1` = ใช้ไฟล์ fixtures แทน EDS (เฉพาะ `server.js`) |

## 3. ทดสอบในเครื่อง

```bash
cd line-bot

# ก. ไม่ต่ออะไรเลย (ข้อมูลจำลอง)
npm run test:mock
LINE_CHANNEL_SECRET=testsecret123 node test_webhook.js "การตลาดดิจิทัล"
# → signed 200 OK, bad signature 401; payload ที่จะส่ง LINE อยู่ใน last_reply.json
# วาง messages[1].contents ลงใน https://developers.line.biz/flex-simulator/ เพื่อดูหน้าตา

# ข. ต่อ EDS จริง แต่ยังไม่ส่งไป LINE
export EDS_USER_ID=… EDS_PASSWORD=… EDS_PROFILE=… LINE_CHANNEL_SECRET=testsecret123 DRY_RUN=1
node server.js
node test_webhook.js "TUDC การตลาดดิจิทัล"
```

## 4. Deploy บน Vercel

1. สร้างโปรเจกต์ใหม่ ชี้ Root Directory ไปที่ `line-bot/` (Framework: Other, ไม่มี build command)
2. Settings → Environment Variables → ใส่ตัวแปรในข้อ 2 (Production)
3. Deploy — ฟังก์ชันจะอยู่ที่ `https://<project>.vercel.app/api/webhook`
4. เปิด URL นี้ในเบราว์เซอร์ (GET) จะเห็นว่าตัวแปรครบหรือยัง (แสดงแค่ true/false)
5. ทุกครั้งที่แก้ตัวแปร ต้อง Redeploy

หน้าแรก `https://<project>.vercel.app/` ขึ้น 404 เป็นปกติ

## 5. ตั้งค่า LINE OA

1. LINE OA Manager → ตั้งค่า → Messaging API → เปิดใช้ (เลือก Provider)
2. LINE Developers Console → channel → แท็บ Messaging API
   - Webhook URL: `https://<project>.vercel.app/api/webhook`
   - กด **Verify** → ต้องขึ้น Success (ถ้าได้ 401 = secret ผิดหรือยังไม่ redeploy)
   - เปิด **Use webhook**
3. LINE OA Manager → การตอบกลับ → ปิดข้อความตอบกลับอัตโนมัติ
4. แอด OA เป็นเพื่อน แล้วพิมพ์ทดสอบตาม [SEARCH-MODES.md](SEARCH-MODES.md#5-ตัวอย่างข้อความทดสอบ)

## 6. ดู log

Vercel → โปรเจกต์ → Logs แต่ละข้อความมี log รูปแบบนี้ (ตัวอย่าง):

```
"หาหนังสือ กต" → book/callno "กต" → 10 shown (scanned 100), 1352 ms
"หาหนังสือ macro ecomonic" → book/keyword "macro economic" → 10 shown of 161 [แก้คำสะกดเป็น "macro economic"], 1508 ms
LINE reply ok
```

## 7. ข้อแนะนำก่อนใช้งานจริง

- ใช้ **Reply API** (ไม่นับโควตาข้อความ) ไม่ใช่ Push API
- เก็บ secret ใน environment / secret manager เท่านั้น
- LINE userId เป็นข้อมูลส่วนบุคคล (PDPA) — log เท่าที่จำเป็น
- หน้า `/api/browse` (ไม่ได้ใช้ในปุ่ม LINE) เปิดได้โดยไม่ต้องล็อกอินและเรียก EDS เมื่อ cache หมด (ตั้ง s-maxage 10 นาทีแล้ว) — ถ้าใช้จริงควรจำกัดอัตราเพิ่ม
- ยืนยันกับ EBSCO ว่าสัญญา EDS API อนุญาตใช้ผ่าน chatbot และขอเปิด RTAC ถ้าต้องการสถานะการยืม
