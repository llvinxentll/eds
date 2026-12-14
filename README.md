# EDS × LINE OA — บอทค้นหนังสือหอสมุด มธ.

บอท LINE Official Account ที่รับคำค้นจากผู้ใช้ แล้วค้นผ่าน **EBSCO Discovery Service (EDS) API** ตอบกลับเป็นการ์ดหนังสือ (Flex Message) พร้อมเลขหมู่ ที่อยู่ และลิงก์เข้า EDS ผ่าน OpenAthens ของ มธ.

- ค้นได้ 4 แหล่ง: หนังสือในห้องสมุด · คลังดิจิทัล TUDC · บทความวิชาการ · ทุกแหล่ง
- ค้นได้ตามช่อง: คำสำคัญ · ชื่อเรื่อง · ผู้แต่ง · หัวเรื่อง · หมวดเลขหมู่ · Call No. · ISBN
- ตัดคำภาษาพูด ("หาหนังสือ…ไหมครับ") แก้คำสะกดผิด และค้นต่อแบบตรงบางคำเมื่อไม่พบ

สถานะ: ต้นแบบ (prototype) ทดสอบเชื่อมต่อจริงกับ LINE OA ผ่าน Vercel แล้ว — เวอร์ชัน 0.5.0 (14 ธ.ค. 2569)

## เอกสาร

| ไฟล์ | เนื้อหา |
|---|---|
| [docs/SEARCH-MODES.md](docs/SEARCH-MODES.md) | วิธีใช้งาน: รูปแบบคำค้น แหล่งที่ค้น ปุ่มในการ์ด ตัวอย่างข้อความ |
| [docs/EDS-API.md](docs/EDS-API.md) | การเรียก EDS API: ขั้นตอน, พารามิเตอร์, ตัวกรอง, ฟิลด์ที่ใช้จาก response, ลิงก์, error |
| [docs/SETUP.md](docs/SETUP.md) | ตั้งค่า LINE OA, ตัวแปร environment, deploy บน Vercel, ทดสอบ |
| [docs/TEST-RESULTS.md](docs/TEST-RESULTS.md) | ผลทดสอบจริง ข้อสังเกต และประวัติเวอร์ชัน |

## โครงสร้าง

```
line-bot/
├── lib.js            โค้ดหลัก: ตรวจลายเซ็น LINE, เรียก EDS, แยกโหมดค้น, สร้าง Flex Message, Reply
├── server.js         รันเป็น server ปกติ  POST /webhook, GET /health
├── api/webhook.js    Vercel Serverless  POST /api/webhook (GET = ตรวจว่าตั้งค่าครบ)
├── api/browse.js     หน้ารายการหนังสือทั้งหมดในหมวดเลขหมู่  GET /api/browse?cn=กต
├── test_webhook.js   จำลอง LINE ส่ง webhook (ลายเซ็นถูก/ผิด)
├── fixtures/         ผลค้น EDS จริง (ตัดย่อ) สำหรับทดสอบแบบ offline
└── .env.example      ตัวแปรที่ต้องตั้ง
```

Node.js 18 ขึ้นไป ไม่มี dependency ภายนอก

## เริ่มเร็ว

```bash
cd line-bot
npm run test:mock                                        # terminal 1: ใช้ข้อมูลจำลอง ไม่ส่งไป LINE
LINE_CHANNEL_SECRET=testsecret123 node test_webhook.js "การตลาดดิจิทัล"   # terminal 2
```

ขั้นตอนเต็มสำหรับเชื่อม LINE OA จริง ดู [docs/SETUP.md](docs/SETUP.md)

## ความปลอดภัย

ห้าม commit `LINE_CHANNEL_SECRET`, `LINE_CHANNEL_ACCESS_TOKEN`, `EDS_USER_ID`, `EDS_PASSWORD` ใส่ใน environment variables ของ server หรือ Vercel เท่านั้น
