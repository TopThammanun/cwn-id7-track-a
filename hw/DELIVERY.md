# DELIVERY · CoolerCheck (แทร็ก A ข้อ 10 · YOLO11s)

ป้ายเครื่อง `hw-7a-u59f6q` · เลขผู้สอบ 7 · ธรรมนูญ อ้ายคำแดง · สถานะ ณ 16 ธันวาคม 2569

## 1. สรุปผู้บริหาร

- **ส่งมอบแล้ว (ทดสอบผ่าน):** เว็บโหมดจำลองครบตาม "ข้อกำหนดของเว็บเพื่อการตรวจ" · เปิดด้วย 3 คำสั่งจาก clone ใหม่ได้ `/api/health` ใน 91 วินาที · Playwright **50/50 ผ่าน** (รวม Test Case ขั้นต่ำของโจทย์ 20/20) พร้อม GIF ทุกข้อ · โหมด `BUG_MODE=1` ถูกชุดทดสอบจับได้ 3 กติกาจาก 3 (R1 · R4 · G3) · unit test ของเว็บ 72/72 (กติกา + G5 timeout) · ซ้อมสคริปต์ฝั่ง GPU แบบออฟไลน์ 27/27
- **พร้อมใช้แต่ยังไม่ได้รันจริง:** สคริปต์ระยะ M และ C ใน `hw/app/ai/` (เทรน · serving 2 GPU หลัง NGINX · วัดผลชุดลับ · loadgen · failover) และ Live Training Dashboard ใน `hw/app/dashboard/` · ผ่านการซ้อมกับเซิร์ฟเวอร์ปลอมและ NGINX จริงใน Docker แล้ว แต่ยังไม่ได้รันบน GPU
- **ยังไม่ได้ทำ:** การเช่า GPU บน Vast.ai (ระยะ M · C · E1 และหลักฐานใน branch `evidence-live` นอกจากไฟล์ `TAG`) ตามที่ได้รับมอบหมายให้เว้นไว้ก่อน · ผลคุณภาพบนชุดวัดผลลับ ความจุ และ Failover บน GPU จึงยังไม่มี
- **ข้อสรุป:** เว็บและชุดทดสอบ **ส่งมอบได้** ตาม Exit Criteria ทั้ง 6 ข้อของ Test Plan · ระบบทั้งระบบ **ยังส่งมอบไม่ได้** จนกว่าจะเช่า GPU แล้วได้หลักฐานของ NFR ด้านคุณภาพโมเดลและ Serving (หัวข้อ 5)

## 2. ตาราง User Story → Requirement → Test Case → ผล

ผลจากรอบทดสอบสุดท้าย [test/TEST-REPORT.md](test/TEST-REPORT.md) (`results.json` ใน [test/evidence/run-mock/](test/evidence/run-mock/)) · ทุกเรื่องที่เป็น Must อยู่ในตาราง

| User Story | ระดับ | Requirement | Test Case | ผล |
|---|---|---|---|---|
| US-01 เข้าสู่ระบบแล้วไปหน้าตามบทบาท | Must | FR-01 · FR-12 · BR-G12 · NFR-05 · NFR-09 | TC-AUTH-1 · TC-AUTH-2 | ผ่าน 2/2 |
| US-02 อัปโหลดเป็นชุด 1–30 รูป | Must | FR-02 · FR-03 · BR-G1 · NFR-04 · NFR-07 | TC-G1-1 · TC-G1-2 · TC-G1-3 | ผ่าน 3/3 |
| US-03 JPG/PNG ≤ 5 MB ผิดปฏิเสธทั้งชุด | Must | FR-02 · BR-G2 · NFR-07 | TC-G2-1 · TC-G2-2 · TC-G2-3 | ผ่าน 3/3 |
| US-04 ชุดด่วนไม่เกิน 5 รูป | Must | FR-02 · FR-03 · BR-G3 · NFR-07 | TC-G3-1 · TC-G3-2 | ผ่าน 2/2 |
| US-05 ลำดับด่วน 4 : ปกติ 1 | Must | FR-04 · BR-G4 · NFR-07 · NFR-09 | TC-G4-1 | ผ่าน 1/1 |
| US-06 ลองซ้ำรวมไม่เกิน 3 ครั้ง | Must | FR-05 · BR-G5 · NFR-03 · NFR-07 | TC-G5-1 · TC-G5-2 · unit test G5 | ผ่าน 2/2 |
| US-07 เพดาน 200 และ HTTP 429 | Must | FR-02 · FR-11 · BR-G6 · NFR-07 | TC-G6-1 · TC-G6-2 | ผ่าน 2/2 |
| US-08 สต็อกรวม (R1) | Must | FR-06 · FR-16 · BR-R1 · BR-G7 · NFR-02 | TC-R1-1 – TC-R1-6 | ผ่าน 6/6 |
| US-09 ยี่ห้อหมด (R2) | Must | FR-06 · BR-R2 · BR-G7 · NFR-02 | TC-R2-1 | ผ่าน 1/1 |
| US-10 ยี่ห้อใกล้หมด (R3) | Must | FR-06 · BR-R3 · BR-G7 · NFR-02 | TC-R3-1 – TC-R3-4 | ผ่าน 4/4 |
| US-11 ภาพใช้ไม่ได้ (R4) | Must | FR-06 · BR-R4 · BR-G7 · NFR-02 | TC-R4-1 – TC-R4-6 | ผ่าน 6/6 |
| US-12 ลำดับสถานะ (G7) | Must | FR-06 · BR-G7 · NFR-09 | TC-PRI-1 · TC-PRI-2 | ผ่าน 2/2 |
| US-13 ดูผลของเขตตัวเองพร้อมจำนวนขวด | Must | FR-07 · FR-08 · FR-12 · BR-G12 · NFR-09 | TC-G1-1 · TC-G12-1 · TC-ITEM-1 | ผ่าน 3/3 |
| US-14 หัวหน้าเขตเห็นทุกเขต | Must | FR-07 · FR-12 · BR-G12 · NFR-09 | TC-AUTH-1 · TC-G10-1 · TC-G11-1 (เห็นทั้ง U1 และ U2 ในรายงาน) | ผ่าน 3/3 |
| US-15 แก้ผลพร้อมเหตุผล | Must | FR-09 · FR-12 · BR-G8 · BR-G12 · NFR-07 | TC-G8-1 · TC-G8-2 · TC-G8-3 | ผ่าน 3/3 |
| US-16 รายงานรายวันและสีแดง | Must | FR-10 · FR-12 · BR-G9 · BR-G10 · NFR-06 | TC-G9-1 · TC-G10-1 | ผ่าน 2/2 |
| US-17 CSV | Must | FR-10 · BR-G11 · NFR-09 | TC-G11-1 | ผ่าน 1/1 |
| US-18 `/telemetry` สำหรับไอทีเท่านั้น | Must | FR-11 · FR-12 · BR-G12 · NFR-05 | TC-AUTH-1 · TC-G12-2 · TC-G12-3 · TC-TEL-1 | ผ่าน 4/4 |
| US-19 API key และ GPU 2 ใบแทนกันได้ | Must | FR-05 · FR-11 · FR-14 · FR-17 · BR-G5 · NFR-03 · NFR-05 | TC-TEL-1 · TC-FO-1 | ผ่าน 2/2 |
| US-20 ถูก ≥ 80.0 และดีกว่า Baseline ≥ 5.0 | Must | FR-06 · FR-16 · FR-18 · BR-R1 · BR-R2 · BR-R3 · BR-R4 · BR-G7 · NFR-02 · NFR-08 | TC-AI-1 (ซ้อมสูตร `status_agreement` แบบออฟไลน์) · ผลจริงระยะ C | ผ่าน 1/1 · ผลจริงรอระยะ M/C |
| US-21 เห็นผลแทบทันที | Should | FR-04 · FR-17 · FR-18 · BR-G5 · NFR-01 · NFR-04 | TC-G1-1 (30 ภาพ ≤ 60 วินาที) · TC-AI-1 (loadgen ออฟไลน์) | ผ่าน 2/2 · ผลจริงรอระยะ M/C |
| US-22 ประวัติการแก้ผล | Should | FR-08 · FR-09 · BR-G8 · NFR-07 | TC-G8-2 (ประวัติการแก้ผลบนหน้ารายละเอียด) | ผ่าน 1/1 |
| US-23 กรอบขวดบนภาพ | Could | FR-08 · BR-G12 · NFR-09 | TC-ITEM-1 (กรอบขวดบนภาพ) | ผ่าน 1/1 |

เรื่องที่ระบุ "ผลจริงรอระยะ M/C": Test Case ที่ผ่านตอนนี้คือการซ้อมสูตรและสคริปต์แบบออฟไลน์ (`TC-AI-1`) ตัวเลขจริงต้องมาจากการเช่า GPU

## 3. ผลทดสอบ

| ชุด | ผล | หลักฐาน |
|---|---|---|
| Playwright โหมดจำลอง | 50/50 ผ่าน | [TEST-REPORT](test/TEST-REPORT.md) · GIF ใน [evidence/gif/](evidence/gif/) |
| Playwright กับ `BUG_MODE=1` | ไม่ผ่าน 8 ข้อ · จับได้ 3 กติกาที่ต่างกัน (R1 · R4 · G3) | [BUG-HUNT](test/BUG-HUNT.md) |
| สำรวจตาม Charter | ทุก Charter มีผลที่คาดก่อนผลที่พบ | [CHARTERS](test/CHARTERS.md) · [EXPLORATION](test/EXPLORATION.md) |
| รีวิวโค้ดไขว้ (Codex) | 3 รอบ · รอบ 1 – 2 พบ 18 ข้อ (รับแก้ 17 ชี้แจง 1) · รอบ 3 **APPROVED** (Low 2 ข้อ) | [plan/REPORT.md](plan/REPORT.md) |
| รีวิว Test Plan ไขว้ค่าย (D3 · Codex `cyolo1`) | High 5 · Medium 15 · Low 5 · **High แก้ครบ 5/5** · Test Plan รุ่น 1.2 | [PLAN-REVIEW](test/PLAN-REVIEW.md) |
| unit test ของเว็บ | 72/72 ผ่าน (รวม G5 13 ข้อด้วยนาฬิกาปลอม) | `cd hw/app/web && npm run test:unit` |

## 4. ผล Serving

ยังไม่มี · ระยะ C (เปิด 2 GPU หลัง NGINX · วัดความจุ c1/c2/c3 · Failover) ยังไม่ได้รันเพราะยังไม่เช่า GPU · เกณฑ์ที่จะใช้ตัดสินเมื่อมีข้อมูล: p95 ของ `latency_ms` ≤ 1,000 ms และ error rate < 1% ต่อขั้นผู้ใช้พร้อมกัน · Failover ผ่านเมื่อ error ช่วง [40, 90) วินาที = 0 · ไฟล์ที่จะได้: `hw/results/serving/summary.json` · `SERVING.md` · `failover_timeline.json`

สิ่งที่ยืนยันได้แล้วในโหมดจำลอง: NGINX `least_conn` กระจายงาน 2 กลุ่ม GPU เท่ากัน (TC-TEL-1) และหยุด upstream กลุ่ม GPU 1 แล้วรายการยังได้ผลครบไม่มี `ERROR` (TC-FO-1)

## 5. สิ่งที่ยังไม่ผ่านหรือยังไม่ได้ทำ

| เรื่อง | สถานะ | ผลต่อการส่งมอบ |
|---|---|---|
| NFR คุณภาพโมเดล (`status_agreement` ≥ 80.0 และสูงกว่า Baseline (checkpoint จบ epoch 3) ≥ 5.0) | ยังไม่ได้วัด (ต้องเช่า GPU) | ตัดสินไม่ได้ |
| NFR Serving SLO และ Failover บน GPU | ยังไม่ได้วัด | ตัดสินไม่ได้ |
| หลักฐานสด branch `evidence-live` (heartbeat · timelapse · วิดีโอย้อนตรวจ · บิล) | มีเฉพาะ `evidence/live/TAG` | ต้องทำในวันเช่า |
| `hw/results/train/` `quality/*predictions.jsonl` `serving/` `deploy/E2E.md` `cost.md` · GIF ฉาก GPU 3 ไฟล์ | ยังไม่มี | ต้องทำในวันเช่า |
| tag และ Release `hw-final` | ยังไม่ได้สร้าง (สร้างหลังได้ผล GPU และ weights) | ต้องทำก่อนส่ง |

## 6. ข้อสรุปตาม Exit Criteria

| รหัส | เงื่อนไข | ผล |
|---|---|---|
| EC-1 | Test Case ขั้นต่ำของโจทย์ผ่าน 100% | ✅ 20/20 |
| EC-2 | ผ่าน ≥ 95% · ทุกข้อ P1 ผ่าน · ไม่มี "เว็บผิด" | ✅ 50/50 |
| EC-3 | ทุก FR และ BR มี Test Case | ✅ ตาราง 6.1–6.2 ใน TEST-PLAN |
| EC-4 | `BUG_MODE=1` จับได้ ≥ 3 กติกาที่ต่างกัน | ✅ 3 (R1 · R4 · G3) |
| EC-5 | 30 รายการ ≤ 60 วินาที · health ≤ 600 วินาทีจาก clone ใหม่ | ✅ TC-G1-1 · 91 วินาที |
| EC-6 | unit test ของเว็บผ่านทั้งหมด | ✅ 72/72 |

**ส่งมอบเว็บโหมดจำลองได้** (ผ่าน Exit Criteria ครบ ไม่ขัดกับผลใน TEST-REPORT) · **ยังไม่ส่งมอบทั้งระบบ** เพราะ NFR ด้านคุณภาพโมเดลและ Serving ยังไม่มีข้อมูลจาก GPU (หัวข้อ 4–5) · ขั้นต่อไปตาม runbook [`hw/app/ai/README.md`](app/ai/README.md)
