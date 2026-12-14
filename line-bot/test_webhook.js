// ส่ง webhook event ปลอมที่ลงลายเซ็นถูกต้องไปยัง server (จำลองสิ่งที่ LINE ส่งมา)
// ใช้: LINE_CHANNEL_SECRET=xxx node test_webhook.js "การตลาดดิจิทัล" [url]
const crypto = require("crypto");
const q = process.argv[2] || "การตลาดดิจิทัล";
const url = process.argv[3] || "http://localhost:3000/webhook";
const secret = process.env.LINE_CHANNEL_SECRET || "";

const body = JSON.stringify({
  destination: "Uxxxxxxxx",
  events: [{
    type: "message", mode: "active", timestamp: Date.now(),
    source: { type: "user", userId: "Utest000000000000000000000000000" },
    replyToken: "test-reply-token", webhookEventId: "01TEST", deliveryContext: { isRedelivery: false },
    message: { id: "1", type: "text", text: q },
  }],
});
const sig = crypto.createHmac("sha256", secret).update(body).digest("base64");

(async () => {
  const ok = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "x-line-signature": sig }, body });
  console.log("signed request →", ok.status, await ok.text());
  const bad = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "x-line-signature": "wrong" }, body });
  console.log("bad signature  →", bad.status, await bad.text());
})();
