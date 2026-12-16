# TEST-REPORT · CoolerCheck (แทร็ก A ข้อ 10)

ผลรันชุดทดสอบ Playwright ทุก Test Case ใน [TEST-PLAN.md](TEST-PLAN.md) กับเว็บโหมดจำลอง (`AI_MODE=mock` · `BUG_MODE=0`)

| เรื่อง | ค่า |
|---|---|
| วันเวลา (UTC) | 2026-12-16T15:09:34.723Z |
| โค้ดที่ทดสอบ | commit `c1c8fca` (stack สร้างจากโค้ดนี้ · `build-stamp` ใน GIF แสดง commit ของ repository ขณะรัน) |
| สภาพแวดล้อม | Windows 11 · Docker Desktop 28.4 · Node 22.16 · `@playwright/test` 1.65.1 (Chromium) · `hw/app` ด้วย `cp .env.example .env && docker compose up -d --build` |
| คำสั่ง | `cd hw/test/e2e && npm ci && npx playwright install chromium && npx playwright test` · GIF: `node scripts/make-gifs.mjs` · unit test: `cd hw/app/web && npm run test:unit` |
| ผลดิบ | [evidence/run-mock/results.json](evidence/run-mock/results.json) (Playwright JSON reporter) · [evidence/run-mock/summary.md](evidence/run-mock/summary.md) |
| ใช้เวลา | 271 วินาที · รันทีละข้อ (workers 1) · ทุกข้อที่ใช้ข้อมูลรายการเริ่มด้วย `POST /api/test/reset` |

## สรุป

**รวม 50 ข้อ · ผ่าน 50 · ไม่ผ่าน 0 · เริ่มรัน 2026-12-16T15:09:34.723Z · ใช้เวลา 271 วินาที**

- Test Case ทั้งหมด 50 ข้อ ผ่าน 50 ข้อ · Test Case ขั้นต่ำของไฟล์โจทย์ (หัวข้อ 9) 20 ข้อ ผ่านครบ
- **ผ่านทุกข้อ** จึงไม่มีข้อที่ต้องจัดสาเหตุเป็น เว็บผิด / แผนผิด / สคริปต์ผิด ในรอบนี้ (ข้อที่ไม่ผ่านระหว่างพัฒนาอยู่ในหัวข้อ "ประวัติ")
- GIF ครบทุก Test Case: 50 ไฟล์ใน [`hw/evidence/gif/`](../evidence/gif/) · 10 fps · กว้าง 960 px · ยาวไม่เกิน 20 วินาที (ข้อที่ยาวกว่าถูกเร่งให้พอดี 20 วินาที) · ใหญ่สุด 2.34 MB (TC-DASH-1) (เพดาน 3 MB) · รวม 28.6 MB (เพดาน 90 MB รวม GIF ฉาก GPU 3 ไฟล์ของระยะ C · เหลือ 61.4 MB)
- ทุก GIF มีป้ายสีเหลืองมุมขวาล่างบอกรหัส Test Case และ `build-stamp` ท้ายหน้า

## ผลรายข้อ

| TC | ชื่อ | ผล | วินาที | GIF | ข้อความเมื่อไม่ผ่าน |
|---|---|---|---|---|---|
| TC-ENV-1 | /api/health ตอบ ok และ build-stamp ครบ | ผ่าน | 2.7 | [TC-ENV-1.gif](../evidence/gif/TC-ENV-1.gif) |  |
| TC-AUTH-1 | เข้าสู่ระบบได้ครบ 4 บัญชีและไปหน้าตามบทบาท | ผ่าน | 3.8 | [TC-AUTH-1.gif](../evidence/gif/TC-AUTH-1.gif) |  |
| TC-AUTH-2 | รหัสผ่านผิดเข้าไม่ได้ | ผ่าน | 1.8 | [TC-AUTH-2.gif](../evidence/gif/TC-AUTH-2.gif) |  |
| TC-G1-1 | ชุด 30 ภาพรับ และได้สถานะสุดท้ายครบใน 60 วินาที | ผ่าน | 4.4 | [TC-G1-1.gif](../evidence/gif/TC-G1-1.gif) |  |
| TC-G1-2 | ชุด 31 ภาพถูกปฏิเสธทั้งชุด | ผ่าน | 4.8 | [TC-G1-2.gif](../evidence/gif/TC-G1-2.gif) |  |
| TC-G1-3 | ชุดว่าง (0 ภาพ) ถูกปฏิเสธ | ผ่าน | 3.6 | [TC-G1-3.gif](../evidence/gif/TC-G1-3.gif) |  |
| TC-G2-1 | ภาพขนาด 5,242,880 ไบต์พอดีรับ | ผ่าน | 5.4 | [TC-G2-1.gif](../evidence/gif/TC-G2-1.gif) |  |
| TC-G2-2 | มีภาพ 5,242,881 ไบต์ 1 ภาพ ปฏิเสธทั้งชุด | ผ่าน | 4.4 | [TC-G2-2.gif](../evidence/gif/TC-G2-2.gif) |  |
| TC-G2-3 | มีไฟล์ชนิด GIF 1 ไฟล์ ปฏิเสธทั้งชุด | ผ่าน | 3.6 | [TC-G2-3.gif](../evidence/gif/TC-G2-3.gif) |  |
| TC-G3-1 | ชุดด่วน 5 ภาพรับ และ data-urgent=true | ผ่าน | 4.1 | [TC-G3-1.gif](../evidence/gif/TC-G3-1.gif) |  |
| TC-G3-2 | ชุดด่วน 6 ภาพถูกปฏิเสธทั้งชุด | ผ่าน | 3.6 | [TC-G3-2.gif](../evidence/gif/TC-G3-2.gif) |  |
| TC-G4-1 | ลำดับ 4:1 ด่วนติดกันไม่เกิน 4 ขณะมีงานปกติรอ | ผ่าน | 4.6 | [TC-G4-1.gif](../evidence/gif/TC-G4-1.gif) |  |
| TC-G5-1 | fail1 ล้ม 1 ครั้ง · fail2 ล้ม 2 ครั้ง แล้วสำเร็จ data-attempts=2 และ 3 | ผ่าน | 5.1 | [TC-G5-1.gif](../evidence/gif/TC-G5-1.gif) |  |
| TC-G5-2 | poison ล้มครบ 3 ครั้งเป็น ERROR รายการอื่นได้ผลครบ | ผ่าน | 5.1 | [TC-G5-2.gif](../evidence/gif/TC-G5-2.gif) |  |
| TC-G6-1 | งานปกติค้าง 199/200 รับ · 201 ได้ 429 Retry-After 60 · ชุดด่วนยังรับ | ผ่าน | 3.5 | [TC-G6-1.gif](../evidence/gif/TC-G6-1.gif) |  |
| TC-G6-2 | P นับทั้งระบบ (2 เขต + PROCESSING) · P + n = 208/209/216/217 ได้ Retry-After 60/120/120/180 | ผ่าน | 3.9 | [TC-G6-2.gif](../evidence/gif/TC-G6-2.gif) |  |
| TC-G8-1 | เหตุผล 9 ตัวอักษรถูกปฏิเสธ สถานะไม่เปลี่ยน | ผ่าน | 5.2 | [TC-G8-1.gif](../evidence/gif/TC-G8-1.gif) |  |
| TC-G8-2 | เหตุผล 10 และ 11 ตัวอักษรรับ สถานะเดิมยังอยู่ · แก้ซ้ำได้ประวัติครบ 2 แถว | ผ่าน | 5.7 | [TC-G8-2.gif](../evidence/gif/TC-G8-2.gif) |  |
| TC-G8-3 | staff ไม่เห็นปุ่มแก้ผล และ staff/admin เรียก API แก้ผลได้ 403 | ผ่าน | 4.1 | [TC-G8-3.gif](../evidence/gif/TC-G8-3.gif) |  |
| TC-G9-1 | อัตราปกติไม่นับ INVALID/ERROR · NA เมื่อไม่มีข้อมูล · เปลี่ยนตามการแก้ผล | ผ่าน | 6.6 | [TC-G9-1.gif](../evidence/gif/TC-G9-1.gif) |  |
| TC-G10-1 | สีแดงที่ 59.9 · ไม่แดงที่ 60.0 และ 60.1 | ผ่าน | 11.3 | [TC-G10-1.gif](../evidence/gif/TC-G10-1.gif) |  |
| TC-G11-1 | ปุ่มดาวน์โหลด CSV คอลัมน์และตัวเลขตรงกับ report-row | ผ่าน | 6.9 | [TC-G11-1.gif](../evidence/gif/TC-G11-1.gif) |  |
| TC-G12-1 | staff2 ไม่เห็นรายการของ U1 | ผ่าน | 6.0 | [TC-G12-1.gif](../evidence/gif/TC-G12-1.gif) |  |
| TC-G12-2 | admin1 ส่งงาน ดูผล ดูรายงานไม่ได้ | ผ่าน | 3.6 | [TC-G12-2.gif](../evidence/gif/TC-G12-2.gif) |  |
| TC-G12-3 | staff1 เปิด /telemetry และ /report ไม่ได้ | ผ่าน | 3.0 | [TC-G12-3.gif](../evidence/gif/TC-G12-3.gif) |  |
| TC-TEL-1 | ส่ง 30 ภาพ upstream 2 กลุ่ม GPU ได้งานทั้งคู่ และ request id อยู่ใน nginx_access.log | ผ่าน | 4.2 | [TC-TEL-1.gif](../evidence/gif/TC-TEL-1.gif) |  |
| TC-FO-1 | หยุด mock-ai-1 แล้วส่ง 20 ภาพ ได้ผลครบไม่มี ERROR | ผ่าน | 15.1 | [TC-FO-1.gif](../evidence/gif/TC-FO-1.gif) |  |
| TC-ITEM-1 | หน้ารายละเอียดแสดงจำนวน 3 ยี่ห้อ กรอบ และสถานะ · staff เขตอื่นเปิดไม่ได้ | ผ่าน | 5.8 | [TC-ITEM-1.gif](../evidence/gif/TC-ITEM-1.gif) |  |
| TC-AI-1 | ซ้อมสคริปต์ฝั่ง GPU แบบออฟไลน์ (เทรน · serving · วัดผล · loadgen · failover) ผ่านทุกข้อ | ผ่าน | 42.5 | [TC-AI-1.gif](../evidence/gif/TC-AI-1.gif) |  |
| TC-DASH-1 | Live Training Dashboard โหมด demo มี 4 ช่องและมุมจอครบ | ผ่าน | 6.8 | [TC-DASH-1.gif](../evidence/gif/TC-DASH-1.gif) |  |
| TC-R1-1 | a3_f3_s3.jpg (T 9) → ALERT | ผ่าน | 4.0 | [TC-R1-1.gif](../evidence/gif/TC-R1-1.gif) |  |
| TC-R1-2 | a4_f3_s3.jpg (T 10) → WARN | ผ่าน | 3.9 | [TC-R1-2.gif](../evidence/gif/TC-R1-2.gif) |  |
| TC-R1-3 | a5_f3_s3.jpg (T 11) → WARN | ผ่าน | 3.8 | [TC-R1-3.gif](../evidence/gif/TC-R1-3.gif) |  |
| TC-R1-4 | a7_f6_s6.jpg (T 19) → WARN | ผ่าน | 3.8 | [TC-R1-4.gif](../evidence/gif/TC-R1-4.gif) |  |
| TC-R1-5 | a8_f6_s6.jpg (T 20) → OK | ผ่าน | 3.8 | [TC-R1-5.gif](../evidence/gif/TC-R1-5.gif) |  |
| TC-R1-6 | a9_f6_s6.jpg (T 21) → OK | ผ่าน | 3.9 | [TC-R1-6.gif](../evidence/gif/TC-R1-6.gif) |  |
| TC-R2-1 | a12_f12_s0.jpg (N 0) → ALERT | ผ่าน | 3.9 | [TC-R2-1.gif](../evidence/gif/TC-R2-1.gif) |  |
| TC-R3-1 | a12_f12_s1.jpg (N 1) → WARN | ผ่าน | 3.8 | [TC-R3-1.gif](../evidence/gif/TC-R3-1.gif) |  |
| TC-R3-2 | a12_f12_s2.jpg (N 2) → WARN | ผ่าน | 3.8 | [TC-R3-2.gif](../evidence/gif/TC-R3-2.gif) |  |
| TC-R3-3 | a12_f12_s3.jpg (N 3) → OK | ผ่าน | 3.8 | [TC-R3-3.gif](../evidence/gif/TC-R3-3.gif) |  |
| TC-R3-4 | a12_f12_s4.jpg (N 4) → OK | ผ่าน | 3.8 | [TC-R3-4.gif](../evidence/gif/TC-R3-4.gif) |  |
| TC-R4-1 | a0_f0_s0.jpg (T 0) → INVALID | ผ่าน | 3.9 | [TC-R4-1.gif](../evidence/gif/TC-R4-1.gif) |  |
| TC-R4-2 | a1_f0_s0.jpg (T 1 (R1 · R2)) → ALERT | ผ่าน | 3.9 | [TC-R4-2.gif](../evidence/gif/TC-R4-2.gif) |  |
| TC-R4-3 | a1_f1_s0.jpg (T 2 (R1 · R2)) → ALERT | ผ่าน | 3.8 | [TC-R4-3.gif](../evidence/gif/TC-R4-3.gif) |  |
| TC-R4-4 | a20_f18_s6.jpg (T 44) → OK | ผ่าน | 3.8 | [TC-R4-4.gif](../evidence/gif/TC-R4-4.gif) |  |
| TC-R4-5 | a20_f19_s6.jpg (T 45) → OK | ผ่าน | 3.9 | [TC-R4-5.gif](../evidence/gif/TC-R4-5.gif) |  |
| TC-R4-6 | a20_f20_s6.jpg (T 46) → INVALID | ผ่าน | 3.9 | [TC-R4-6.gif](../evidence/gif/TC-R4-6.gif) |  |
| TC-PRI-1 | a0_f0_s0.jpg (R2 + R4 → G7) → INVALID | ผ่าน | 3.9 | [TC-PRI-1.gif](../evidence/gif/TC-PRI-1.gif) |  |
| TC-PRI-2 | a30_f15_s1.jpg (T 46 · N 1 → G7) → INVALID | ผ่าน | 3.9 | [TC-PRI-2.gif](../evidence/gif/TC-PRI-2.gif) |  |
| TC-MOCK-1 | cooler.jpg (default a8_f8_s8) → OK | ผ่าน | 3.9 | [TC-MOCK-1.gif](../evidence/gif/TC-MOCK-1.gif) |  |

## Exit Criteria

| รหัส | เงื่อนไข | ผล | ผ่าน |
|---|---|---|---|
| EC-1 | Test Case ขั้นต่ำของโจทย์ผ่าน 100% | 20/20 | ✅ |
| EC-2 | ผ่าน ≥ 95% ของทั้งหมด · ทุกข้อ P1 ผ่าน · ไม่มีข้อ "เว็บผิด" | 50/50 = 100% (เกณฑ์ ≥ 48) · ไม่มีข้อไม่ผ่าน | ✅ |
| EC-3 | ทุก FR และ BR มี Test Case ≥ 1 ข้อ | 35/35 ตามตาราง 6.1 – 6.2 ใน [TEST-PLAN.md](TEST-PLAN.md) (ข้อที่ครอบบางส่วนระบุในคอลัมน์ "การครอบ") | ✅ |
| EC-4 | `BUG_MODE=1` จับได้ ≥ 3 กติกาที่ต่างกัน (TEST-PLAN หัวข้อ 6.6) | 3 กติกา: R1 (TC-R1-5) · R4 (TC-R4-5) · G3 (TC-G3-2) · ไม่ผ่านรวม 8 ข้อ ([BUG-HUNT.md](BUG-HUNT.md)) | ✅ |
| EC-5 | ชุด 30 รายการได้สถานะสุดท้าย ≤ 60 วินาที · `/api/health` ≤ 600 วินาทีจาก clone ใหม่ | TC-G1-1 ผ่าน · clone ใหม่ + build ไม่ใช้ cache ได้ health ใน 91 วินาที ([SMOKE.md](../app/SMOKE.md)) | ✅ |
| EC-6 | unit test ของเว็บผ่านทั้งหมด | 72/72 (เดิม 59 ข้อของ B07 + G5 13 ข้อหลังรีวิว D3) | ✅ |

## การทดสอบอื่นที่รันประกอบ

| ชุด | คำสั่ง | ผล |
|---|---|---|
| unit test ของเว็บ: `web/lib/rules.ts` (Codex เขียน · บล็อก B07) + G5 `web/lib/attempts.ts` (หลังรีวิว D3) | `cd hw/app/web && npm run test:unit` | 72/72 ผ่าน |
| ซ้อมสคริปต์ฝั่ง GPU แบบออฟไลน์ | `cd hw/app/ai && python -m pytest -q` | 27/27 ผ่าน (รันซ้ำใน TC-AI-1) |
| สำรวจเว็บตาม Charter (D1) | agent-browser | ดู [EXPLORATION.md](EXPLORATION.md) |

## ประวัติ (ข้อที่ไม่ผ่านระหว่างพัฒนาและการจัดสาเหตุ)

| เมื่อ | Test Case | อาการ | สาเหตุ | การแก้ |
|---|---|---|---|---|
| รอบแรก | TC-G4-1 | `POST /api/test/reset` ตอบ 500 (PostgreSQL deadlock `40P01`) | **เว็บผิด** (High) · reset TRUNCATE `items` ก่อน lock แถว `dispatcher_state` สวนทางกับ Dispatcher | reset lock `dispatcher_state` ก่อน และ TRUNCATE `items` ก่อน `overrides` · ตรวจซ้ำ reset 60/60 ครั้ง |
| หลังรีวิวไขว้ | ทุกข้อ | รันซ้ำทั้งชุดหลังแก้ตามรีวิวของ Codex 2 รอบ | — | ผ่านทั้งหมดก่อนรอบสุดท้ายนี้ |
| หลังรีวิว D3 (Test Plan) | ทุกข้อ | Codex ตรวจ Test Plan แล้วพบข้อรุนแรงสูง · เพิ่ม/ขยาย Test Case และ unit test ตาม [PLAN-REVIEW.md](PLAN-REVIEW.md) (49 → 50 ข้อ) | — (แผนครอบไม่พอ ไม่ใช่เว็บผิด) | รันใหม่ทั้งชุด 50/50 ผ่าน (รอบในรายงานนี้) · ล่าบั๊กซ้ำ · unit test 72/72 |
