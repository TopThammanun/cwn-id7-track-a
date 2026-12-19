# DELIVERY · CoolerCheck (แทร็ก A ข้อ 10 · YOLO11s)

ป้ายเครื่อง `hw-7a-u59f6q` · เลขผู้สอบ 7 · ธรรมนูญ อ้ายคำแดง · สถานะ ณ 19 ธันวาคม 2569 (หลังรันบน GPU รอบที่ใช้ส่ง)

## 1. สรุปผู้บริหาร

- **ส่งมอบแล้ว (ทดสอบผ่าน):** เว็บโหมดจำลองครบตาม "ข้อกำหนดของเว็บเพื่อการตรวจ" · เปิดด้วย 3 คำสั่งจาก clone ใหม่ได้ `/api/health` ใน 91 วินาที · Playwright **50/50 ผ่าน** (รวม Test Case ขั้นต่ำของโจทย์ 20/20) พร้อม GIF ทุกข้อ · โหมด `BUG_MODE=1` ถูกชุดทดสอบจับได้ 3 กติกาจาก 3 (R1 · R4 · G3) · unit test ของเว็บ 72/72 (กติกา + G5 timeout) · ซ้อมสคริปต์ฝั่ง GPU แบบออฟไลน์ 27/27
- **รันบน GPU จริงแล้ว (19 ธ.ค. 2569 13:04–14:33 UTC · Vast.ai `66786329` · 2× RTX 3090 · Phanom Sarakham, Thailand):** เทรน YOLO11s 60 epoch ใน 25.5 นาที · validation `status_agreement` **97.3** (Baseline epoch 3 = 92.2 · +5.1) · ชุดวัดผลลับตอบครบ 200/200 ทั้ง 2 โมเดล ไม่มี error · ความจุ `c1` 64 · `c2` 64 · `c3` **192** คนพร้อมกันภายใต้ SLO · Failover **ผ่าน** (error ทุกช่วง = 0) · `selfcheck.py` PASS · ต่อเว็บโหมด GPU (ฐานข้อมูลใหม่ว่าง) ส่ง 10 รายการแรกของ `ORDER` ได้สถานะครบ · GIF ฉาก GPU 3 ไฟล์ · หลักฐานสดใน `evidence-live` 634 heartbeat · timelapse (train 77 ภาพ · eval 4 ภาพ) · วิดีโอย้อนตรวจอัดภายใน 1 นาทีหลังลบเครื่อง · sha256 ของไฟล์ผลและ weights ตรงกับ heartbeat ล่าสุด
- **รอบที่ใช้ส่งคือรอบที่ 3:** รอบ 1 (16 ธ.ค. · `66270016`) ใช้ได้แต่มีจุดที่ผู้ตรวจจำลองพบ (หัวข้อ 5 ตารางท้าย) จึงรันใหม่ · รอบ 2 (17 ธ.ค. · `66484431`) หยุดกลางช่วง `load` เพราะคำสั่งเริ่ม Failover ไม่ถึงเครื่อง (ssh `Connection reset`) และสคริปต์ไม่ได้ลองใหม่ เครื่องค้างจนเครดิตหมด หลักฐานขาดช่วงเกิน 15 นาทีจึงใช้ไม่ได้ · ก่อนรอบ 2 และรอบ 3 ลบ branch `evidence-live` แล้วสร้างใหม่จาก orphan (รอบก่อนเก็บเป็น git bundle นอก repository) จึงเห็นการลบ/สร้าง branch ใน activity ของ GitHub · ทุกไฟล์ใน `results/` และ asset ของ Release มาจากรอบ 3
- **ปิดงานแล้ว:** `vast_billing.csv` (ส่งออก 1 ชั่วโมง 4 นาทีหลังลบเครื่อง) · [`results/cost.md`](results/cost.md) ยอดรวมของเครื่องที่ใช้ทำงาน (รอบ 3) $0.621 · เครื่องของรอบ 1 และรอบ 2 แยกไว้ในตารางเดียวกัน (รวมทุกเครื่องของข้อนี้ $3.868) · tag และ Release `hw-final` (asset `best.pt` sha256 `b8dab57b…` · `baseline.pt` sha256 `37a16e66…`)
- **ข้อสรุป:** เว็บและชุดทดสอบ **ส่งมอบได้** ตาม Exit Criteria ทั้ง 6 ข้อของ Test Plan · NFR ด้านคุณภาพโมเดล (บน validation) และ Serving **ผ่านตามข้อมูลจริงบน GPU** (หัวข้อ 4) · ค่าบนชุดวัดผลลับรอ `hw_checker` · งานปิดครบตามขั้นที่ 7 ของระบบหลักฐาน **ส่งมอบทั้งระบบได้**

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
| US-20 ถูก ≥ 80.0 และดีกว่า Baseline ≥ 5.0 | Must | FR-06 · FR-16 · FR-18 · BR-R1 · BR-R2 · BR-R3 · BR-R4 · BR-G7 · NFR-02 · NFR-08 | TC-AI-1 (ซ้อมสูตร `status_agreement` แบบออฟไลน์) · ผลจริงระยะ M/C | ผ่าน 1/1 · GPU จริง: validation 97.3 (+5.1 จาก Baseline) · ชุดลับรอ `hw_checker` |
| US-21 เห็นผลแทบทันที | Should | FR-04 · FR-17 · FR-18 · BR-G5 · NFR-01 · NFR-04 | TC-G1-1 (30 ภาพ ≤ 60 วินาที) · TC-AI-1 (loadgen ออฟไลน์) | ผ่าน 2/2 · GPU จริง: `c3` p95 ≤ 1,000 ms ถึง N 192 · 10 ภาพผ่านเว็บเสร็จใน ~3.5 วินาที |
| US-22 ประวัติการแก้ผล | Should | FR-08 · FR-09 · BR-G8 · NFR-07 | TC-G8-2 (ประวัติการแก้ผลบนหน้ารายละเอียด) | ผ่าน 1/1 |
| US-23 กรอบขวดบนภาพ | Could | FR-08 · BR-G12 · NFR-09 | TC-ITEM-1 (กรอบขวดบนภาพ) | ผ่าน 1/1 |

US-20 และ US-21 มีทั้งผลของ Test Case ในโหมดจำลองและผลจริงจาก GPU · ตัวเลขจริงอยู่ใน [COMPARE.md](results/train/COMPARE.md) · [SERVING.md](results/serving/SERVING.md) · [E2E.md](results/deploy/E2E.md)

## 3. ผลทดสอบ

| ชุด | ผล | หลักฐาน |
|---|---|---|
| Playwright โหมดจำลอง | 50/50 ผ่าน | [TEST-REPORT](test/TEST-REPORT.md) · GIF ใน [evidence/gif/](evidence/gif/) |
| Playwright กับ `BUG_MODE=1` | ไม่ผ่าน 8 ข้อ · จับได้ 3 กติกาที่ต่างกัน (R1 · R4 · G3) | [BUG-HUNT](test/BUG-HUNT.md) |
| สำรวจตาม Charter | ทุก Charter มีผลที่คาดก่อนผลที่พบ | [CHARTERS](test/CHARTERS.md) · [EXPLORATION](test/EXPLORATION.md) |
| รีวิวโค้ดไขว้ (Codex) | 3 รอบ · รอบ 1 – 2 พบ 18 ข้อ (รับแก้ 17 ชี้แจง 1) · รอบ 3 **APPROVED** (Low 2 ข้อ) | [plan/REPORT.md](plan/REPORT.md) |
| รีวิว Test Plan ไขว้ค่าย (D3 · Codex `cyolo1`) | High 5 · Medium 15 · Low 5 · **High แก้ครบ 5/5** · Test Plan รุ่น 1.2 | [PLAN-REVIEW](test/PLAN-REVIEW.md) |
| unit test ของเว็บ | 72/72 ผ่าน (รวม G5 13 ข้อด้วยนาฬิกาปลอม) | `cd hw/app/web && npm run test:unit` |

## 4. ผลบน GPU จริง

### คุณภาพ (validation 486 ภาพ · `conf_threshold` 0.50 · [COMPARE.md](results/train/COMPARE.md))

| ตัวชี้วัด | Baseline (จบ epoch 3) | โมเดลที่เทรน | เกณฑ์ (ชุดลับ) |
|---|---:|---:|---|
| `status_agreement` | 92.2 | **97.3** | ≥ 80.0 และ +5.0 |
| `wape_total` | 7.9 | 5.0 | — |

ชุดวัดผลลับ 200 ภาพ: `baseline_predictions.jsonl` และ `predictions.jsonl` ครบ 200 บรรทัด ไม่มี error ตอบจากกลุ่ม GPU 0 / GPU 1 = 101 / 99 และ 99 / 101 · ค่าตัวชี้วัดคำนวณโดย `hw_checker` · พบ Overfitting หลัง epoch 30 ใน `val_loss` และ mAP50 แต่ `status_agreement` ของ epoch 60 ดีกว่า (รายละเอียดใน COMPARE หัวข้อ 3)

### Serving ([SERVING.md](results/serving/SERVING.md) · `summary.json`)

SLO: p95 `latency_ms` ≤ 1,000 ms · error < 1%

| แบบ | ความจุ | ที่ขั้นนั้น: p95 · throughput |
|---|---:|---|
| `c1` 1 process · `MAX_BATCH=1` | 64 | 1,000 ms · 65.6 ภาพ/วินาที |
| `c2` 1 process · Micro-batching 32 | 64 | 794 ms · 100.3 ภาพ/วินาที |
| `c3` 8 process บน 2 GPU หลัง NGINX `least_conn` | **192** | 726 ms · 302.3 ภาพ/วินาที |

Failover (96 ผู้ใช้ · หยุด `8201`–`8204` ที่วินาที 30.06): error [0, 30) · [30, 40) · [40, 90) = 0 · 0 · **0** → **ผ่าน** · `selfcheck.py` PASS (request_id 325,665 ตัวของ loadgen อยู่ใน `nginx_access.log` 1:1)

### ต่อเว็บ (C1 · [E2E.md](results/deploy/E2E.md))

10 ภาพแรกของ `ORDER` ผ่านเว็บโหมด GPU ได้สถานะครบ (ALERT 5 · WARN 5) · `request_id` ทั้ง 10 ตัวอยู่ใน `nginx_access.log` · ตอบจากทั้ง `81xx` และ `82xx` · GIF [gpu-e2e](evidence/gif/gpu-e2e.gif) · [gpu-load](evidence/gif/gpu-load.gif) · [gpu-failover](evidence/gif/gpu-failover.gif)

### ปัญหาที่พบบนเครื่องจริงและวิธีแก้

| อาการ | สาเหตุ | แก้ |
|---|---|---|
| `nginx -t`: `could not build map_hash, you should increase map_hash_bucket_size: 64` | key จาก `secrets.token_urlsafe(32)` ตามที่ runbook แนะนำยาว 43 ตัว ทำให้ `"Bearer <key>"` เกิน bucket 64 ไบต์ | `cluster.sh apikey` เขียน `map_hash_bucket_size 256;` ในไฟล์ key (แก้ในวันเช่า ซ้อมออฟไลน์ผ่าน 27/27 หลังแก้) |
| ข้อเสนอที่บอก "South Carolina, US" ได้ IP ของ China Mobile | ช่อง `geolocation` ของ Vast.ai มาจากผู้ให้เช่า | ลบเครื่องนั้นทันที (ใช้ไป $0.02) แล้วตรวจตำแหน่งของ IP ก่อนเช่าเครื่องถัดไป |
| ข้อเสนอแรกใน California เช่าไม่สำเร็จ (ค้างที่ `loading`) | เครื่องถูกคนอื่นเช่าไปก่อน | ลบแล้วเลือกเครื่องใหม่ (ใช้ไป $0.01) |
| คำสั่งเริ่ม recorder ผ่าน ssh ไม่จบ (session ค้างหลัง recorder เริ่มแล้ว) | process ลูกที่ `setsid nohup` ยังถือ session ของ ssh | ตัด ssh ฝั่งเราทิ้งหลัง recorder เขียน heartbeat แล้ว · ทุกคำสั่งรอบนี้มีเวลาจำกัดและลองใหม่เฉพาะตอนต่อไม่ติด (บทเรียนจากรอบ 2) |
| ภาพ timelapse `train_0078.jpg` (จับ 13:40:04.3Z) ถูกบันทึก sha256 ใน heartbeat ช่วง `eval` (seq 34 · phase-change) | สคริปต์เปลี่ยนเป็น `eval` เร็วไป: ตัวตรวจว่า "ภาพสุดท้ายอยู่ใน heartbeat แล้ว" รับข้อความ error ของ python เป็นผลลัพธ์ · ภาพถูกจับหลัง heartbeat สุดท้ายของช่วง `train` (13:39:58.4Z) 6 วินาที | ย้ายภาพนี้ออกจาก `timelapse/frames/` ก่อนสร้าง `train.mp4` (เก็บไว้นอก branch) · sha256 ของภาพยังอยู่ใน heartbeat seq 34 ตามจริง · ภาพ train 77 ภาพที่เหลือถูกบันทึกในช่วง `train` ห่างกัน 20 วินาที ช้าสุด 54.3 วินาทีหลังเวลาในภาพ · แก้ตัวตรวจแล้วก่อนรันแทร็ก B |

## 5. สิ่งที่ยังไม่ผ่านหรือยังไม่ได้ทำ

| เรื่อง | สถานะ | ผลต่อการส่งมอบ |
|---|---|---|
| ค่าตัวชี้วัดบนชุดวัดผลลับ | รอ `hw_checker` (เราไม่มีเฉลย) · validation ผ่านเกณฑ์ | ไม่ขวางการส่งมอบ |
| `vast_billing.csv` · `results/cost.md` | เสร็จ · ยอดรวมใน `cost.md` คือผลบวกของแถวของ instance ใน `vast_billing.csv` ($0.621) | — |
| tag และ Release `hw-final` (asset `best.pt` sha256 `b8dab57b…` · `baseline.pt` sha256 `37a16e66…`) | สร้างใหม่จากรอบ 3 · sha256 ของ asset ตรงกับ `model-card.json` และกับ heartbeat ก่อนช่วง `teardown` | — |
| `submission.json` ช่อง `hw_final_commit` | commit ใส่รหัสของตัวเองไม่ได้ จึงใส่รหัสของ commit ก่อนหน้า 1 ขั้น (commit ที่ติด tag ต่างจาก commit นั้นเฉพาะไฟล์ `submission.json`) · รหัสของ commit ที่ติด tag ส่งทาง Google Form | ผู้ตรวจยึด commit ของ tag `hw-final` |
| M4b (รายการของชุดลับที่อ้างว่าโมเดลตอบผิด) | เลือกด้วยการนับขวดในภาพด้วยตา (ไม่มีเฉลย) · หมายเหตุ: ผู้ทำเคยเห็นผลตรวจจำลองรอบ 1 ที่เทียบกับเฉลยแล้ว จึงไม่ใช่การเลือกแบบปิดตาโดยสมบูรณ์ | แจ้งไว้ให้ผู้ตรวจทราบ |

### จุดของรอบ 1 ที่แก้แล้วในรอบ 3

| จุดที่พบในรอบ 1 | รอบ 3 |
|---|---|
| `train-config.json` รายงาน `epochs: 61` (นับการวัดซ้ำหลังจบลูปของ Ultralytics เป็น epoch) | `train.py` ไม่นับ callback นั้นแล้ว · `epochs: 60` · ค่าที่วัดซ้ำเก็บใน `final_val_map50_best_pt` |
| `gpu-e2e.gif` มีแถวโหมดจำลองค้างเป็นแถวที่ 11 | ล้างฐานข้อมูลของเว็บ (`docker compose down -v`) ก่อนสลับเป็นโหมด GPU · หน้าผลมี 10 แถวของชุดเดียว |
| timelapse ภาพสุดท้ายของ `eval` เข้า heartbeat ช้า 61.4 วินาที · ช่อง Vast.ai ไม่มีภาพ | จับภาพตามจังหวะ heartbeat (วินาทีที่ 6 / 26 / 46 หลังแต่ละ heartbeat) และหยุดจับก่อนเปลี่ยนช่วง · ช้าสุด 54.3 วินาที · ล็อกอิน Vast.ai ก่อนเริ่ม ช่อง Instances มีภาพทุกภาพ |
| `nginx_access.log` มีบรรทัดที่ไม่มี upstream (คำขอที่ NGINX ตอบเอง) | แยกไป `nginx_local.log` (รอบนี้ 0 บรรทัด) ทุกบรรทัดของ `nginx_access.log` มี `$upstream_addr` |
| `cost.md` อ้างยอดในวิดีโอผิด (−$0.70 แต่วิดีโอแสดง −$0.68) · Billing ไม่เห็นรายละเอียด | วิดีโอกางแถวของ instance ให้เห็นชั่วโมง GPU × ราคา ค่า disk ค่ารับส่งข้อมูล · `cost.md` อ้างยอดตามที่วิดีโอแสดงจริง |

## 6. ข้อสรุปตาม Exit Criteria

| รหัส | เงื่อนไข | ผล |
|---|---|---|
| EC-1 | Test Case ขั้นต่ำของโจทย์ผ่าน 100% | ✅ 20/20 |
| EC-2 | ผ่าน ≥ 95% · ทุกข้อ P1 ผ่าน · ไม่มี "เว็บผิด" | ✅ 50/50 |
| EC-3 | ทุก FR และ BR มี Test Case | ✅ ตาราง 6.1–6.2 ใน TEST-PLAN |
| EC-4 | `BUG_MODE=1` จับได้ ≥ 3 กติกาที่ต่างกัน | ✅ 3 (R1 · R4 · G3) |
| EC-5 | 30 รายการ ≤ 60 วินาที · health ≤ 600 วินาทีจาก clone ใหม่ | ✅ TC-G1-1 · 91 วินาที |
| EC-6 | unit test ของเว็บผ่านทั้งหมด | ✅ 72/72 |

**ส่งมอบเว็บโหมดจำลองได้** (ผ่าน Exit Criteria ครบ ไม่ขัดกับผลใน TEST-REPORT) · ระยะ M และ C ทำบน GPU จริงครบและผ่านเกณฑ์ที่ตรวจเองได้ (หัวข้อ 4) · **ส่งมอบทั้งระบบได้** (สิ่งที่ยังรอคือค่าบนชุดวัดผลลับจาก `hw_checker` เท่านั้น)
