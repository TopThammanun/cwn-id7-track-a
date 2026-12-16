# Test Plan · CoolerCheck (โจทย์ 10 · แทร็ก A) · รุ่น 1.2

- ที่มา: `hw/docs/REQUIREMENTS.md` (FR-01 – FR-19 · BR-G1 – BR-G12 · BR-R1 – BR-R4 · NFR-01 – NFR-09) · `hw/docs/USER-STORIES.md` (US-01 – US-23) · `hw/docs/TEST-DATA.md` · `hw/docs/DESIGN.md` หัวข้อ 7 – 10 และ 13 · ไฟล์โจทย์ `problems/10_coolercheck.md` หัวข้อ 5 และ 9 · ข้อกำหนดของเว็บเพื่อการตรวจ V1 – V17 ใน README กลาง · ผลสำรวจ `hw/test/CHARTERS.md` + `hw/test/EXPLORATION.md`
- ผู้เขียน: สมาชิก QA ของทีม AI (บล็อก D1 · D2) · วันที่ 16 ธ.ค. 2569 · ผู้ตรวจไขว้ (D3) คือ Codex CLI บัญชี `cyolo1` (ค่าย OpenAI) · ผลและการแก้อยู่ใน `hw/test/PLAN-REVIEW.md` · รุ่น 1.2 = แผนหลังแก้ตามรีวิว
- หลักที่ใช้ทั้งแผน: **ผลที่คาดหวังคิดจาก Requirement และไฟล์โจทย์เท่านั้น** ไม่ใช้สิ่งที่เห็นบนเว็บตอนสำรวจเป็นเฉลย · รหัส Test Case ในแผนนี้ตรงกับชื่อ test ใน `hw/test/e2e/tests/*.spec.ts` ทุกข้อ (ชื่อ test ขึ้นต้นด้วยรหัส) และทุกข้อมี GIF `hw/evidence/gif/<รหัส>.gif`

---

## 1. ภาพรวม

| เรื่อง | รายละเอียด |
|---|---|
| ระบบที่ทดสอบ | CoolerCheck: พนักงานขายอัปโหลดภาพตู้แช่เป็นชุด → Outbox ใน PostgreSQL → Dispatcher ส่งผ่าน NGINX (`least_conn` + Failover) ไป AI 2 กลุ่ม GPU → นับขวด 3 ยี่ห้อ → สถานะตาม R1 – R4 · G7 → หัวหน้าเขตแก้ผล → รายงานรายวันและ CSV · ไอทีดู `/telemetry` |
| เป้าหมาย | กติกา 16 ข้อ (G1 – G12 · R1 – R4) ถูกที่เส้นแบ่ง · ทุกบทบาททำได้เฉพาะที่มีสิทธิ์ · ไม่มีรายการหายหรือถูกรับครึ่งชุด · ระบบรับงานต่อได้เมื่อ GPU 1 กลุ่มล่ม · ผ่านเกณฑ์หมวด V ของผู้สอน |
| สภาพแวดล้อม | เว็บโหมดจำลองบนเครื่องเรา `http://127.0.0.1:3430` (หัวข้อ 3) |
| เครื่องมือ | Playwright Test `@playwright/test` 1.65.1 (Chromium) ใน `hw/test/e2e` · unit test ของเว็บ `node --test` (`hw/app/web/tests/` · 72 ข้อ · รันคู่กันทุกรอบ ดู EC-6) · `python -m pytest` (TC-AI-1) · `node` ≥ 22 (TC-DASH-1) · การสำรวจ (D1) ใช้ `agent-browser` แทน `playwright-cli` |
| จำนวน Test Case | **50 ข้อ** = กติกากลางและระบบ 27 ข้อ (`common.spec.ts`) + Test Case ขั้นต่ำของโจทย์หัวข้อ 9 จำนวน 20 ข้อ (★ · `rules.spec.ts`) + FR ที่เหลือ 3 ข้อ (TC-ITEM-1 · TC-AI-1 · TC-DASH-1 · `extra.spec.ts`) · P1 = 46 · P2 = 4 |
| ผลที่ส่งมอบ | แผนนี้ · `hw/test/PLAN-REVIEW.md` (D3) · `hw/test/e2e/` + `hw/test/TEST-REPORT.md` + `hw/evidence/gif/TC-*.gif` (D4) · `hw/test/BUG-HUNT.md` + `hw/test/evidence/bughunt/` (D5) |

## 2. ขอบเขต

### 2.1 อยู่ในขอบเขต (รันตัดสินด้วย Playwright)

- FR-01 – FR-15 ทุกข้อของเว็บในโหมดจำลอง (FR-08 = TC-ITEM-1) · FR-17 ส่วน NGINX (`least_conn` · Failover · สัญญา `POST /v1/detect` ที่ mock ใช้แบบเดียวกับ GPU)
- FR-16 · FR-17 · FR-18 ส่วนสคริปต์ฝั่ง GPU **แบบออฟไลน์** (TC-AI-1 = `python -m pytest` ใน `hw/app/ai`: helper ของการเทรนกับ trainer ปลอม · `serve/server.py` ตัวจริงกับ stub model · eval / loadgen / summary / failover กับ fake server) · ผลการรันจริงบน GPU เป็นหลักฐานของระยะ M/C ไม่ใช่ของ Test Case นี้
- FR-19 Live Training Dashboard ในโหมดสาธิต (TC-DASH-1 = `node server.mjs --demo`)
- BR-G1 – BR-G12 และ BR-R1 – BR-R4 ครบ 16 ข้อ · ค่าขอบของ R1 – R4 ครบทั้ง 18 จุดของตารางค่าขอบในไฟล์โจทย์
- NFR-03 ส่วนโหมดจำลอง (TC-FO-1) · NFR-04 (TC-ENV-1 · TC-G1-1) · NFR-06 วันเริ่มต้นของรายงาน (TC-G9-1 · TC-G10-1) · NFR-07 ร่องรอย `X-Request-Id` ในล็อก NGINX และ `original_status` ไม่ถูกเขียนทับ (TC-TEL-1 · TC-G8-2) · NFR-09 (`data-testid` ครบ · ทุก TC)
- `BUG_MODE=1` (FR-15): รันชุดเดียวกันทั้งชุดซ้ำในระยะ D5 · ผู้ทดสอบไม่เปิด `BUGS-SECRET.md` ก่อนสรุปผล · ตัดสินตามหัวข้อ 6.6
- Unit test ของเว็บ (`cd hw/app/web && npm run test:unit`): ค่าขอบของ R1 – R4 · G2 · G3 · G6 (สูตร `Retry-After` 8 จุด) · G8 (นับ code point) · G9 · G10 (59.94 / 59.95 / 59.96) และ **G5 ด้วยนาฬิกาปลอม** (`tests/attempts.test.ts`: คำตอบที่ 59 · 59.999 วินาทีสำเร็จ · 60 · 61 วินาทีถูกตัดเป็นครั้งที่ล้ม · 500 → 200 สำเร็จครั้งที่ 2 · timeout 3 ครั้งจบที่ครั้งที่ 3 ไม่มีครั้งที่ 4 · งานที่กลับมาหลัง restart ใช้งบเดิม) · ใช้ฟังก์ชันจริงชุดเดียวกับ Dispatcher (`lib/attempts.ts` · `lib/rules.ts`)

### 2.2 นอกขอบเขต (รับรองด้วยหลักฐานระยะอื่น)

| เรื่อง | เหตุผล / หลักฐานที่ใช้แทน |
|---|---|
| FR-16 การเทรนจริง · NFR-02 คุณภาพโมเดล · NFR-08 seed และข้อห้าม | ทำบนเครื่องที่เช่าในระยะ M · ตรวจจาก `hw/results/train/` · `hw/results/quality/` (K-check ของผู้สอน) · ข้อเสนอ P-A3 ในหัวข้อ 11 (TC-AI-1 ซ้อมเฉพาะโค้ดแบบออฟไลน์) |
| FR-17 ส่วน FastAPI Micro-batching บน GPU จริง · FR-18 วัดผล ยิงโหลด Failover จริง · NFR-01 SLO | ระยะ C · `hw/results/serving/summary.json` · `failover_timeline.json` · `evidence/gif/gpu-*.gif` (TC-AI-1 ซ้อมเฉพาะโค้ดแบบออฟไลน์) |
| FR-19 กับข้อมูลจริงของเครื่องที่เช่า | ใช้เฉพาะช่วง `train`/`eval` · ภาพทุก 20 วินาทีเป็นหลักฐานระยะ M/C (TC-DASH-1 ตรวจหน้าในโหมดสาธิต) |
| NFR-05 ด้านความลับ (key ไม่อยู่ใน repository · ไม่อยู่ใน JS) | ตรวจด้วยการค้นในการสำรวจ C5 และ `git grep` ตอนปิดงาน (E2) ไม่ใช่ Test Case |
| เส้นวันที่ 23:59:59 / 00:00:00 เวลาไทย | ตั้งนาฬิกาของเซิร์ฟเวอร์ในชุดนี้ไม่ได้ และยังไม่มี unit test ของการแปลงเวลาเป็นวันไทย · ยอมรับเป็นความเสี่ยง (หัวข้อ 10) · ข้อเสนอ P-A10 · ส่วน timeout 60 วินาทีของ G5 ย้ายไปเป็น unit test ที่รันได้แล้ว และ "ล้ม 1 ครั้งแล้วสำเร็จ" อยู่ใน TC-G5-1 (`fail1`) |

## 3. สภาพแวดล้อม

| เรื่อง | ค่า |
|---|---|
| วิธีเปิด | `cd hw/app && cp .env.example .env && docker compose up -d --build` (project `coolercheck`) |
| ค่าใน `.env` | `AI_MODE=mock` · `ENABLE_TEST_API=1` · `TEST_KEY=hw-test-key` · `BUG_MODE=0` (D5 = `1`) · `MOCK_DELAY_MS=200` · `STUDENT_TAG=hw-7a-u59f6q` · `DISPATCH_CONCURRENCY=16` · `UPSTREAMS=127.0.0.1:8101,127.0.0.1:8201` |
| service | `web` (Next.js 15 + Dispatcher 16 worker ใน process เดียวกัน · พอร์ต 3430) · `db` (`postgres:16-alpine`) · `nginx` (`nginx:1.27-alpine` + template · 8080 ใน network · `least_conn` + `zone` · `max_fails=1 fail_timeout=10s`) · `mock-ai-0` (`127.0.0.1:8101` = กลุ่ม GPU 0) · `mock-ai-1` (`127.0.0.1:8201` = กลุ่ม GPU 1) · mock ทั้งคู่ใช้ network ของ `nginx` (restart `nginx` แล้วต้อง recreate mock) |
| เครื่องมือเสริม | Python ≥ 3.10 (ทดสอบกับ 3.13.7) + `pip install -r hw/app/ai/requirements-offline.txt` (`pytest` · `pyyaml` · `fastapi` · `uvicorn` · ไม่ต้องมี GPU · torch · ultralytics) สำหรับ TC-AI-1 · `node` ≥ 22 และ `npm ci` ใน `hw/app/dashboard` (TC-DASH-1 · พอร์ต 3555) และ `hw/app/web` (unit test) |
| ล็อก | `hw/app/logs/nginx_access.log` (`log_format hw` ช่องสุดท้าย `hw-7a-u59f6q`) |
| บัญชี | `staff1` (U1) · `staff2` (U2) · `reviewer1` · `admin1` · รหัสผ่าน `Hw-test-pass` |
| API ทดสอบ | `POST /api/test/reset` · `POST /api/test/dispatcher {"paused": true\|false}` · header `X-Test-Key: hw-test-key` |
| Playwright | `workers: 1` · `fullyParallel: false` (ชุดเดียวใช้ฐานข้อมูลเดียว) · `timeout` 180 วินาที · viewport และวิดีโอ 1280 × 720 · `locale: th-TH` · `timezoneId: Asia/Bangkok` · `BASE_URL` เริ่มต้น `http://127.0.0.1:3430` |

## 4. Entry Criteria (เริ่มรันได้เมื่อ)

| # | เงื่อนไข | ตรวจด้วย |
|---|---|---|
| E1 | เปิดระบบจาก clone ใหม่ตามหัวข้อ 3 แล้ว `GET /api/health` ตอบ `200 {"status":"ok"}` ภายใน 600 วินาที โดยไม่แก้ไฟล์ใด | จับเวลาจาก `docker compose up -d --build` |
| E2 | `build-stamp` แสดง `hw-7a-u59f6q` · `AI_MODE=mock` · commit ที่จะส่ง | เปิด `/login` |
| E3 | `POST /api/test/reset` ตอบ `200` 20 ครั้งติดต่อกัน (กันปัญหา A-1 ของการสำรวจ: reset ชนกับ Dispatcher เป็น deadlock) | `curl` วนซ้ำ |
| E4 | `cd hw/test/e2e && npm ci && npx playwright install chromium` สำเร็จ · มี `ffmpeg` และ `ffprobe` ใน PATH · `pip install -r hw/app/ai/requirements-offline.txt` แล้ว `python -c "import sys, pytest, yaml, fastapi, uvicorn; assert sys.version_info >= (3, 10)"` ผ่าน (TC-AI-1 ตรวจซ้ำก่อนรันและล้มพร้อมข้อความ E4 ถ้าไม่ครบ) · `cd hw/app/dashboard && npm ci` และ `cd hw/app/web && npm ci` สำเร็จ | `npx playwright --version` · คำสั่ง `python -c` ข้างต้น |
| E5 | ไม่มีชุดอื่นใช้พอร์ต 3430 และไม่มีใครรันชุดทดสอบอื่นกับฐานข้อมูลเดียวกัน (reset ล้างทุกตาราง) | `docker ps` |
| E6 | ข้อรุนแรงสูงจากการตรวจไขว้ (D3) แก้ครบ | `hw/test/PLAN-REVIEW.md` |

## 5. Test Case

**กติกาทุกข้อ:** ข้อที่สร้างหรืออ่านรายการเริ่มด้วย `POST /api/test/reset` (ต้องได้ `200`) · ข้อที่ไม่แตะข้อมูลรายการไม่ reset (TC-ENV-1 · TC-AUTH-1 · TC-AUTH-2 · TC-G12-2 · TC-G12-3 · TC-AI-1 · TC-DASH-1: อ่านเฉพาะ health · หน้า login · การพากลับของหน้าที่ไม่มีสิทธิ์ · สคริปต์นอกเว็บ) · ส่งงานผ่านหน้า `/submit` (`submit-files` · `submit-urgent` · `submit-send`) เว้นแต่เขียนว่า "ผ่าน API" (= `POST /api/batches` ด้วย cookie ของบัญชีเดียวกัน ใช้เฉพาะขั้นเตรียมข้อมูลจำนวนมาก) · "สถานะสุดท้าย" = `OK` `WARN` `ALERT` `INVALID` `ERROR` · ภาพทดสอบเป็น JPG 96 × 54 ที่สร้างในสคริปต์ (`jpg()` ใน `helpers.ts`) ตั้งชื่อตามรูปแบบจำลอง `a<cola>_f<fanta>_s<sprite>` · ★ = Test Case ขั้นต่ำของโจทย์หัวข้อ 9 · **ระดับ** P1 = กติกาที่หมวด V ตรวจ สิทธิ์ หรือข้อมูลหาย · P2 = ที่เหลือ

### 5.1 ระบบและการเข้าสู่ระบบ (3 ข้อ)

| รหัส | Requirement | เงื่อนไขก่อน · ข้อมูล | ขั้นตอน | ผลที่คาดหวัง | ระดับ | V |
|---|---|---|---|---|---|---|
| TC-ENV-1 | FR-13 · FR-14 · NFR-04 | ระบบเปิดตาม E1 | ① `GET /api/health` ② เปิด `/login` อ่าน `build-stamp` | ① `200` `{"status":"ok"}` ② `build-stamp` มี `hw-7a-u59f6q` · `AI_MODE=mock` · รหัส commit แบบสั้น · เวลา UTC ของเซิร์ฟเวอร์ | P1 | V1 |
| TC-AUTH-1 | FR-01 · FR-12 · BR-G12 | 4 บัญชี รหัส `Hw-test-pass` | เข้าสู่ระบบทีละบัญชี: `staff1` · `staff2` · `reviewer1` · `admin1` | ไปหน้าแรกตามบทบาท: staff → `/submit` · reviewer → `/results` · admin → `/telemetry` | P1 | V1 |
| TC-AUTH-2 | FR-01 | `staff1` รหัสผิด `wrong-pass` | กรอกแล้วกด `login-submit` | เห็น `login-error` · ยังอยู่ที่ `/login` | P1 | V1 |

### 5.2 ด่านรับชุด G1 · G2 · G3 (8 ข้อ)

| รหัส | Requirement | เงื่อนไขก่อน · ข้อมูล | ขั้นตอน | ผลที่คาดหวัง | ระดับ | V |
|---|---|---|---|---|---|---|
| TC-G1-1 | BR-G1 · FR-02 · FR-03 · FR-04 · FR-07 · NFR-04 | `staff1` · 30 ไฟล์ `a9_f9_s9_001.jpg` … `_030.jpg` (T 27 · N 9 → `OK`) | ส่งชุดปกติ 30 ไฟล์ · รอที่ `/results` | `201` · `result-row` 30 แถว · ทุกแถวเป็นสถานะสุดท้าย `OK` ภายใน 60 วินาทีนับจากกดส่ง | P1 | V7 · V1 |
| TC-G1-2 | BR-G1 · FR-02 | `staff1` · 31 ไฟล์ `a9_f9_s9_*` | ส่งชุดปกติ 31 ไฟล์ | `submit-error` · ไม่มีแถวใดถูกบันทึก (`result-row` 0) | P1 | V7 |
| TC-G1-3 | BR-G1 · FR-02 | `staff1` · ไม่เลือกไฟล์ | กด `submit-send` | `submit-error` · ไม่มีแถวใดถูกบันทึก | P2 | — |
| TC-G2-1 | BR-G2 · FR-02 | `staff1` · `a9_f9_s9_5mib.jpg` = JPG ที่เติมไบต์ท้ายไฟล์ให้ได้ **5,242,880 ไบต์** พอดี | ส่ง 1 ไฟล์ | รับ (`201`) · แถวได้สถานะสุดท้าย | P1 | V7 |
| TC-G2-2 | BR-G2 · FR-02 | `staff1` · `a9_f9_s9_ok.jpg` (เล็ก) + `a9_f9_s9_big.jpg` **5,242,881 ไบต์** | ส่ง 2 ไฟล์ในชุดเดียว | ปฏิเสธทั้งชุด (`submit-error`) · 0 แถว (ไฟล์ที่ถูกต้องก็ไม่ถูกบันทึก) | P1 | V7 |
| TC-G2-3 | BR-G2 · FR-02 | `staff1` · `a9_f9_s9_ok.jpg` + `a9_f9_s9_x.gif` (GIF 1 × 1) | ส่ง 2 ไฟล์ในชุดเดียว | ปฏิเสธทั้งชุด (`submit-error`) · 0 แถว | P2 | — |
| TC-G3-1 | BR-G3 · FR-02 · FR-07 | `staff1` · 5 ไฟล์ `a9_f9_s9_u_*` · ติ๊ก `submit-urgent` | ส่งชุดด่วน 5 ไฟล์ | รับ · ทุกแถว `data-urgent="true"` | P1 | V8 |
| TC-G3-2 | BR-G3 · FR-02 | `staff1` · 6 ไฟล์ `a9_f9_s9_u_*` · ติ๊ก `submit-urgent` | ส่งชุดด่วน 6 ไฟล์ | `submit-error` · 0 แถว | P1 | V8 |

### 5.3 Outbox และ Dispatcher G4 · G5 · G6 (5 ข้อ)

| รหัส | Requirement | เงื่อนไขก่อน · ข้อมูล | ขั้นตอน | ผลที่คาดหวัง | ระดับ | V |
|---|---|---|---|---|---|---|
| TC-G4-1 | BR-G4 · FR-03 · FR-04 · FR-14 | `staff1` · ปกติ 10 (`a9_f9_s9_n_001–010`) · ด่วน 5 (`a9_f9_s9_u_001–005`) · ด่วน 5 (`_006–010`) | ① `POST /api/test/dispatcher {"paused":true}` ② ส่งปกติ 10 ③ ส่งด่วน 5 ④ ส่งด่วน 5 ⑤ `{"paused":false}` ⑥ รอครบ 20 แล้วเรียงแถวตาม `data-seq` | ไม่มีด่วนติดกันเกิน 4 ขณะมีปกติรอ · ด่วนทุกรายการถูกหยิบก่อนปกติรายการที่ 3 · รูปแบบตาม `data-seq` 1 – 20 = `U U U U N U U U U N U U N N N N N N N N` | P1 | V9 |
| TC-G5-1 | BR-G5 · FR-05 · FR-14 | `staff1` · `fail1_a.jpg` (mock ตอบ 500 เมื่อ `X-Attempt` ≤ 1) + `fail2_a.jpg` (500 เมื่อ `X-Attempt` ≤ 2) · ชื่อนอกรูปแบบ = `a8_f8_s8` | ส่ง 2 ไฟล์ในชุดเดียว · รอสถานะสุดท้าย | `fail1_a.jpg` → `OK` · `data-attempts="2"` (ล้ม 1 ครั้งแล้วสำเร็จ) · `fail2_a.jpg` → `OK` · `data-attempts="3"` | P1 | V10 |
| TC-G5-2 | BR-G5 · FR-05 · FR-14 | `staff1` · ชุดเดียว `poison_a.jpg` + `a9_f9_s9_1.jpg` + `a8_f6_s6_2.jpg` | ส่ง 3 ไฟล์ · รอทั้ง 3 แถว | `poison_a.jpg` → `ERROR` · `data-attempts="3"` (ไม่มีครั้งที่ 4) · อีก 2 แถว → `OK` | P1 | V10 |
| TC-G6-1 | BR-G6 · FR-02 · FR-04 | หยุด Dispatcher · `staff1` เติมงานปกติผ่าน API 6 × 30 + 19 = **199** รายการค้าง (`a9_f9_s9_b0`–`b6`) | ① หยุด ② เติม 199 ผ่าน API ③ ส่งปกติ 1 ผ่านหน้าเว็บ (P + n = 200) ④ ส่งปกติอีก 1 (P + n = 201) ⑤ ส่งชุดด่วน 5 | ขั้นที่ ② ชุดสุดท้าย (P + n = 199) รับ · ③ 200 → รับ (`201`) · ④ 201 → HTTP `429` + header `Retry-After: 60` + `submit-error` มีข้อความ `Retry-After: 60` · ⑤ ชุดด่วนยังรับ (`201`) · ⑥ `admin1` เปิด `/telemetry` → `telemetry-pending` = `200` (ชุดด่วนไม่นับ) · เปิด Dispatcher คืนใน `finally` | P1 | V11 |
| TC-G6-2 | BR-G6 · FR-02 · FR-04 · FR-11 | `staff2` (U2) ส่ง `hold50_a9_f9_s9_*` 10 ไฟล์ (mock ตอบหลัง ~50 วินาที → ค้าง `PROCESSING`) · หยุด Dispatcher · U2 เติม 90 · `staff1` (U1) เติม 100 ผ่าน API → P = 10 `PROCESSING` + 190 `QUEUED` = **200** จาก 2 เขต | ① รอจน U2 มี `PROCESSING` 10 รายการ ② หยุด ③ เติมงาน ④ ส่งปกติ 8 · 9 · 16 ผ่าน API ⑤ ส่งปกติ 17 ผ่านหน้าเว็บ ⑥ `staff2` นับ `PROCESSING` อีกครั้ง ⑦ `admin1` เปิด `/telemetry` | ③ ทุกชุดรับ (`201`) · ④ P + n = 208 → `429` + `Retry-After: 60` · 209 → `120` · 216 → `120` · ⑤ 217 → `429` + `Retry-After: 180` + `submit-error` มี `Retry-After: 180` · ⑥ ยังเป็น `PROCESSING` 10 (จึงถูกนับตอนตรวจ) · ⑦ `telemetry-pending` = `200` (ชุดที่ถูกปฏิเสธไม่ถูกบันทึก) · เปิด Dispatcher คืนใน `finally` | P1 | V11 |

### 5.4 การแก้ผล G8 (3 ข้อ)

| รหัส | Requirement | เงื่อนไขก่อน · ข้อมูล | ขั้นตอน | ผลที่คาดหวัง | ระดับ | V |
|---|---|---|---|---|---|---|
| TC-G8-1 | BR-G8 · FR-09 | `staff1` ส่ง `a8_f6_s6.jpg` → `OK` · เหตุผล `ภาพไม่ชัด` = **9** code point | `reviewer1` เปิด `/results` → `override-open` ของแถวที่เป็นสถานะสุดท้าย → เลือกสถานะใหม่ → กรอกเหตุผล 9 ตัว → `override-submit` | เห็น `override-error` · `data-status` ของแถวไม่เปลี่ยน | P1 | V12 |
| TC-G8-2 | BR-G8 · FR-08 · FR-09 · NFR-07 | `staff1` ส่ง `a8_f6_s6.jpg` (`OK`) และ `a7_f6_s6.jpg` (`WARN`) · เหตุผล `นับขวดผิด1` = **10** code point (ภาษาไทย) · `นับขวดขาดไป` = **11** · `ตรวจซ้ำพบขวดไม่ครบ` | ① แถว `a8_f6_s6.jpg` `OK` → `WARN` ด้วยเหตุผล 10 ตัว ② แถว `a7_f6_s6.jpg` `WARN` → `OK` ด้วยเหตุผล 11 ตัว ③ แก้แถว `a8_f6_s6.jpg` ซ้ำ `WARN` → `ALERT` ④ เปิด `/items/<id>` ของแถวนั้น | ①② บันทึกได้ · `data-status` = สถานะใหม่ · `data-original-status` = สถานะเดิมของโมเดล (`OK` · `WARN`) ③ `data-status="ALERT"` · `data-original-status` ยังเป็น `OK` ④ `item-status` = `ALERT` · `override-entry` 2 แถวตามลำดับ: `OK → WARN` · `WARN → ALERT` ทั้งคู่ `data-user="reviewer1"` · `data-reason` ตรงข้อความที่กรอก · `data-at` รูปแบบ `YYYY-MM-DD HH:MM:SS` และไม่ย้อนเวลา | P1 | V12 |
| TC-G8-3 | BR-G8 · BR-G12 · FR-09 · FR-12 | `staff1` ส่ง `a8_f6_s6.jpg` | ① `staff1` เปิด `/results` ② `staff1` เรียก `POST /api/items/<id>/override` ③ `admin1` เรียก API เดียวกัน | ① ไม่มีปุ่ม `override-open` ② ③ ได้ `403` | P1 | V12 · V14 |

### 5.5 รายงานรายวัน G9 · G10 · G11 (3 ข้อ)

| รหัส | Requirement | เงื่อนไขก่อน · ข้อมูล | ขั้นตอน | ผลที่คาดหวัง | ระดับ | V |
|---|---|---|---|---|---|---|
| TC-G9-1 | BR-G9 · BR-G10 · BR-G8 · FR-10 · NFR-06 | `staff1` (U1) ส่ง 1 ชุด: `a8_f6_s6` `OK` · `a9_f6_s6` `OK` · `a7_f6_s6` `WARN` · `a3_f3_s3` `ALERT` · `a0_f0_s0` `INVALID` · `poison_x` `ERROR` · U2 ไม่มีรายการ | ① `reviewer1` เปิด `/report` (วันนี้ตามเวลาไทย) ② แก้แถว `WARN` เป็น `OK` (เหตุผล ≥ 10 ตัว) ③ เปิด `/report` ใหม่ | ① U1 `data-ok-rate="50.0"` (2 ÷ 4) · `data-alert="red"` · `INVALID` และ `ERROR` ไม่อยู่ในตัวหาร (`data-total="6"`) ③ U1 `75.0` (3 ÷ 4) · `none` · U2 `NA` | P1 | V13 |
| TC-G10-1 | BR-G10 · BR-G9 · FR-10 | U1 (`staff1` ผ่าน API): `a8_f6_s6_ok_*` 82 + `a7_f6_s6_warn_*` 55 · U2 (`staff2`): `OK` 3 + `WARN` 2 | ① `reviewer1` เปิด `/report` ② `staff1` ส่ง `OK` เพิ่ม 1 (`a8_f6_s6_extra.jpg`) ③ เปิด `/report` ใหม่ | ① U1 82 ÷ 137 = 59.85 → `59.9` `red` · U2 3 ÷ 5 → `60.0` `none` ③ U1 83 ÷ 138 = 60.14 → `60.1` `none` | P1 | V13 |
| TC-G11-1 | BR-G11 · FR-10 | U1: `OK` `WARN` `INVALID` (`a8_f6_s6` · `a7_f6_s6` · `a0_f0_s0`) · U2: `ALERT` (`a3_f3_s3`) | `reviewer1` เปิด `/report` → กด `report-export-csv` → อ่านไฟล์ที่ดาวน์โหลด | บรรทัดแรก `date,unit,total,ok,warn,alert,invalid,error,ok_rate` · ทุกค่าในแถว U1 และ U2 ตรงกับ `data-total` `data-n-ok` `data-n-warn` `data-n-alert` `data-n-invalid` `data-n-error` `data-ok-rate` ของ `report-row` เขตเดียวกัน | P1 | V13 |

### 5.6 สิทธิ์ G12 (3 ข้อ)

| รหัส | Requirement | เงื่อนไขก่อน · ข้อมูล | ขั้นตอน | ผลที่คาดหวัง | ระดับ | V |
|---|---|---|---|---|---|---|
| TC-G12-1 | BR-G12 · FR-07 · FR-12 | `staff1` ส่ง `a8_f6_s6` · `a9_f6_s6` (U1) · `staff2` ส่ง `a7_f6_s6` (U2) | `staff2` เปิด `/results` | ไม่มีแถว `data-unit="U1"` (เห็นเฉพาะแถว U2) | P1 | V14 |
| TC-G12-2 | BR-G12 · FR-02 · FR-12 | `admin1` เข้าสู่ระบบ | ① เปิด `/submit` · `/results` · `/report` ② `POST /api/batches` ด้วย session ของ `admin1` | ① ถูกพากลับ `/login` ทุกหน้า ② `403` | P1 | V14 |
| TC-G12-3 | BR-G12 · FR-12 · FR-11 | `staff1` เข้าสู่ระบบ | ① เปิด `/telemetry` และ `/report` ② `GET /api/telemetry` ด้วย session ของ `staff1` | ① ถูกพากลับ `/login` ทั้ง 2 หน้า ② `403` | P1 | V14 |

### 5.7 Telemetry และ Failover (2 ข้อ)

| รหัส | Requirement | เงื่อนไขก่อน · ข้อมูล | ขั้นตอน | ผลที่คาดหวัง | ระดับ | V |
|---|---|---|---|---|---|---|
| TC-TEL-1 | FR-11 · FR-05 · FR-07 · FR-17 (NGINX) · NFR-07 | `staff1` · 30 ไฟล์ `a9_f9_s9_*` | ส่ง 30 ไฟล์ · รอครบ · `admin1` เปิด `/telemetry` · อ่าน `hw/app/logs/nginx_access.log` | `upstream-row` 2 แถว (`127.0.0.1:8101` = GPU 0 · `127.0.0.1:8201` = GPU 1) `data-count` > 0 ทั้งคู่ · `telemetry-pending` = 0 · ล็อกมี `data-request-id` ของทุกแถว และมี upstream ทั้ง 2 ที่อยู่ | P1 | V15 |
| TC-FO-1 | FR-11 · FR-17 (Failover) · FR-18 (ฉากโหมดจำลอง) · NFR-03 | ระบบปกติ · ชุดทดสอบต้องคืน `mock-ai-1` แม้ข้อนี้ล้ม · เป็นข้อสุดท้ายของ `common.spec.ts` (หลัง TC-TEL-1) | ① `docker compose stop mock-ai-1` ② รอ 10 วินาที ③ `staff1` ส่ง 20 ไฟล์ `a9_f9_s9_fo_*` ④ `admin1` เปิด `/telemetry` ⑤ `docker compose start mock-ai-1` (ใน `finally`) | 20 แถวเป็น `OK` ไม่มี `ERROR` · `/telemetry` แถวของ GPU 1 (`127.0.0.1:8201`) `data-state="down"` · แถวของ GPU 0 (`127.0.0.1:8101`) `data-state="up"` | P1 | V16 |

### 5.8 กติกาเฉพาะโจทย์ 10 · Test Case ขั้นต่ำหัวข้อ 9 (20 ข้อ ★)

ทุกข้อ: reset → `staff1` ส่ง **1 ไฟล์ต่อ 1 test** ผ่านหน้าเว็บ → รอแถวเป็นสถานะสุดท้าย → ตรวจ `data-item` = ชื่อไฟล์ · `data-status` = `data-original-status` = ผลที่คาด · T = cola + fanta + sprite · N = ค่าน้อยสุดของ 3 ยี่ห้อ

| รหัส | Requirement | ไฟล์ | T · N · กติกาที่เข้า | ผลที่คาดหวัง | ระดับ | V |
|---|---|---|---|---|---|---|
| ★ TC-R1-1 | BR-R1 · FR-06 | `a3_f3_s3.jpg` | T 9 (ต่ำกว่าเส้น 10) · N 3 · R1 | `ALERT` | P1 | V2 |
| ★ TC-R1-2 | BR-R1 · FR-06 | `a4_f3_s3.jpg` | T 10 (เท่ากับเส้น) · R1 | `WARN` | P1 | V2 |
| ★ TC-R1-3 | BR-R1 · FR-06 | `a5_f3_s3.jpg` | T 11 (สูงกว่าเส้น) · R1 | `WARN` | P1 | V2 |
| ★ TC-R1-4 | BR-R1 · FR-06 | `a7_f6_s6.jpg` | T 19 (ต่ำกว่าเส้น 20) · R1 | `WARN` | P1 | V2 |
| ★ TC-R1-5 | BR-R1 · FR-06 | `a8_f6_s6.jpg` | T 20 (เท่ากับเส้น) · N 6 | `OK` | P1 | V2 |
| ★ TC-R1-6 | BR-R1 · FR-06 | `a9_f6_s6.jpg` | T 21 (สูงกว่าเส้น) · N 6 | `OK` | P1 | V2 |
| ★ TC-R2-1 | BR-R2 · FR-06 | `a12_f12_s0.jpg` | T 24 · N 0 (ต่ำกว่าเส้น N = 1) · R2 | `ALERT` | P1 | V3 |
| ★ TC-R3-1 | BR-R3 · BR-R2 · FR-06 | `a12_f12_s1.jpg` | N 1 (เท่ากับเส้น N = 1 ของ R2 · จุดล่างของ R3) | `WARN` | P1 | V3 · V4 |
| ★ TC-R3-2 | BR-R3 · BR-R2 · FR-06 | `a12_f12_s2.jpg` | N 2 (ต่ำกว่าเส้น N = 3) | `WARN` | P1 | V3 · V4 |
| ★ TC-R3-3 | BR-R3 · FR-06 | `a12_f12_s3.jpg` | N 3 (เท่ากับเส้น) · T 27 | `OK` | P1 | V4 |
| ★ TC-R3-4 | BR-R3 · FR-06 | `a12_f12_s4.jpg` | N 4 (สูงกว่าเส้น) · T 28 | `OK` | P1 | V4 |
| ★ TC-R4-1 | BR-R4 · BR-G7 · FR-06 | `a0_f0_s0.jpg` | T 0 (ต่ำกว่าเส้น T = 1) · R4 + R2 | `INVALID` | P1 | V5 |
| ★ TC-R4-2 | BR-R4 · BR-G7 · FR-06 | `a1_f0_s0.jpg` | T 1 (เท่ากับเส้น) · R1 + R2 | `ALERT` | P1 | V5 · V6 |
| ★ TC-R4-3 | BR-R4 · BR-G7 · FR-06 | `a1_f1_s0.jpg` | T 2 (สูงกว่าเส้น) · R1 + R2 | `ALERT` | P1 | V5 · V6 |
| ★ TC-R4-4 | BR-R4 · FR-06 | `a20_f18_s6.jpg` | T 44 (ต่ำกว่าเส้น T = 45) · N 6 | `OK` | P1 | V5 |
| ★ TC-R4-5 | BR-R4 · FR-06 | `a20_f19_s6.jpg` | T 45 (เท่ากับเส้น) | `OK` | P1 | V5 |
| ★ TC-R4-6 | BR-R4 · FR-06 | `a20_f20_s6.jpg` | T 46 (สูงกว่าเส้น) · R4 | `INVALID` | P1 | V5 |
| ★ TC-PRI-1 | BR-G7 · BR-R4 · BR-R2 · FR-06 | `a0_f0_s0.jpg` | R2 (`ALERT`) + R4 (`INVALID`) | `INVALID` (G7) | P1 | V6 |
| ★ TC-PRI-2 | BR-G7 · BR-R4 · BR-R3 · FR-06 | `a30_f15_s1.jpg` | T 46 · N 1: R4 (`INVALID`) + R3 (`WARN`) | `INVALID` (G7) | P1 | V6 |
| ★ TC-MOCK-1 | FR-14 · FR-06 | `cooler.jpg` | ชื่อไม่ตรงรูปแบบ → ค่าตั้งต้น `a8_f8_s8` (T 24 · N 8) | `OK` | P1 | — |

### 5.9 FR ที่เหลือ: หน้ารายละเอียด · สคริปต์ฝั่ง GPU · Dashboard (3 ข้อ · `extra.spec.ts`)

| รหัส | Requirement | เงื่อนไขก่อน · ข้อมูล | ขั้นตอน | ผลที่คาดหวัง | ระดับ | V |
|---|---|---|---|---|---|---|
| TC-ITEM-1 | FR-08 · FR-12 · BR-G12 · FR-14 | reset · `staff1` ส่ง `a9_f7_s5.jpg` (T 21 · N 5 → `OK` · mock ส่ง 21 กรอบ `conf` ≥ 0.25 + 3 กรอบ `conf` 0.1234) | ① รอแถวเป็นสถานะสุดท้าย แล้วกด `result-open` ② อ่านหน้า `/items/<id>` ③ เข้าสู่ระบบเป็น `staff2` แล้วเปิด `/items/<id>` เดิม ④ `staff2` เรียก `GET /api/items/<id>/image` | ② URL = `/items/<id>` · `item-status` `data-status="OK"` · ตัวเลขใน `.counts` ตามลำดับ = 9 · 7 · 5 · 21 (โค้ก · แฟนต้า · สไปรท์ · รวม) · กรอบบนภาพ 21 กรอบ (เฉพาะ `conf` ≥ `conf_threshold`) ③ ถูกพาไป `/login` ④ `403` | P1 | V14 |
| TC-AI-1 | FR-16 · FR-17 · FR-18 | E4: Python ≥ 3.10 + `requirements-offline.txt` (test ตรวจ import ก่อนรัน) · ไม่ต้องมี GPU หรือ torch | รัน `python -m pytest -q -p no:cacheprovider` ใน `hw/app/ai` (หน้าเว็บแสดงผล 25 บรรทัดท้ายเพื่อทำ GIF) | ทุกข้อผ่าน (บรรทัดสรุป `N passed` ไม่มี `failed` · `error` · `skipped` · `xfail` · `deselected`): helper ของการเทรน (`train.py` callback กับ trainer ปลอม · เลือก checkpoint และ `conf_threshold` · `prepare_data.py` กับชุดสังเคราะห์) · `serve/server.py` ตัวจริงกับ stub model (Micro-batching) · eval / loadgen (รันจริงแบบ c3 · c1 c2 ตรวจเฉพาะสูตรสถิติ) / summary / failover กับ fake server · สูตร R1–R4 และตัวชี้วัดของโจทย์ · **เป็นการซ้อมแบบออฟไลน์** ผลจริงบน GPU เป็นหลักฐานของระยะ M/C | P2 | — |
| TC-DASH-1 | FR-19 | `node` ≥ 22 · พอร์ต 3555 ว่าง | ① เริ่ม `node server.mjs --demo` ใน `hw/app/dashboard` (`TRACK=A` · `TAG=hw-7a-u59f6q` · `NONCE=u59f6qdhnzm1` · `DASH_PORT=3555`) ② เปิด `http://127.0.0.1:3555/` ที่ 1280 × 720 ③ หยุด server | ② เห็น 4 ช่อง `#p1` – `#p4` (Vast.ai Instances · `nvidia-smi` · กราฟ `train-log.csv`/`val-log.csv` · ความคืบหน้า eval) · `#tag` มี `hw-7a-u59f6q` · หน้ามี nonce `u59f6qdhnzm1` · `#clock` เป็นนาฬิกา UTC `HH:MM:SS` · `#gpus` ไม่ว่าง | P2 | — |

รวม 3 + 8 + 5 + 3 + 3 + 3 + 2 + 20 + 3 = **50 ข้อ** · P1 46 ข้อ · P2 4 ข้อ (TC-G1-3 · TC-G2-3 ไม่ได้อยู่ในแถว V7 โดยตรง · TC-AI-1 · TC-DASH-1 ไม่ได้อยู่ในหมวด V) · TC-MOCK-1 เป็น P1 เพราะเป็นข้อขั้นต่ำของโจทย์ · ลำดับไฟล์ที่ Playwright รัน: `common.spec.ts` → `extra.spec.ts` → `rules.spec.ts`

---

## 6. Traceability

### 6.1 FR → Test Case

| FR | ชื่อ | Test Case | การครอบ |
|---|---|---|---|
| FR-01 | เข้าสู่ระบบและ session | TC-AUTH-1 · TC-AUTH-2 | เต็ม |
| FR-02 | ส่งภาพเป็นชุด | TC-G1-1 · TC-G1-2 · TC-G1-3 · TC-G2-1 · TC-G2-2 · TC-G2-3 · TC-G3-1 · TC-G3-2 · TC-G6-1 · TC-G6-2 · TC-G12-2 | เต็มตามจุดในหัวข้อ 6.2 (`201` · `400` · `403` · `429`) · จุดที่ยังขาดดูข้อเสนอ P-A4 · P-A5 |
| FR-03 | Outbox ใน PostgreSQL | TC-G1-1 · TC-G4-1 (`QUEUED` ขณะหยุด · `data-seq` ว่างจนถูกหยิบ) · TC-G1-2 · TC-G2-2 (ปฏิเสธแล้วไม่มีแถว) | เต็ม |
| FR-04 | Dispatcher ตาม G4 | TC-G4-1 · TC-G6-1 · TC-G6-2 (หยุดหยิบขณะงาน `PROCESSING` ยังทำต่อ) · TC-G1-1 | เต็ม |
| FR-05 | เรียก NGINX และลองซ้ำ | TC-G5-1 (`fail1` · `fail2`) · TC-G5-2 · TC-TEL-1 (`X-Request-Id` / `X-Upstream` ที่บันทึกตรงกับล็อก) · TC-FO-1 · unit test G5 (timeout 60 วินาที · ไม่มีครั้งที่ 4) | เต็ม |
| FR-06 | แปลงผลเป็นสถานะ | TC-R1-1 – TC-R1-6 · TC-R2-1 · TC-R3-1 – TC-R3-4 · TC-R4-1 – TC-R4-6 · TC-PRI-1 · TC-PRI-2 · TC-MOCK-1 | เต็ม |
| FR-07 | หน้าผล `/results` | TC-G1-1 · TC-G3-1 (`data-urgent`) · TC-G4-1 (`data-seq`) · TC-G5-1 (`data-attempts`) · TC-G8-2 (`data-original-status`) · TC-G12-1 (`data-unit`) · TC-TEL-1 (`data-request-id`) · TC-ITEM-1 (`result-open`) | เต็ม |
| FR-08 | หน้ารายละเอียด `/items/<id>` | TC-ITEM-1 (จำนวน 3 ยี่ห้อ · ผลรวม · กรอบเฉพาะ `conf` ≥ `conf_threshold` · `item-status` · `staff2` เปิดของ U1 ไม่ได้) · TC-G8-2 (ประวัติการแก้ผล 2 แถว: ผู้แก้ · เวลา · เดิม → ใหม่ · เหตุผล) | เต็ม |
| FR-09 | แก้ผล (G8) | TC-G8-1 · TC-G8-2 (แก้ซ้ำ + ประวัติ) · TC-G8-3 · TC-G9-1 | เต็มสำหรับเหตุผล 9 / 10 / 11 ตัว · บทบาท · ประวัติ · ช่องว่างที่เหลือ (ตัดช่องว่างหัวท้ายผ่านหน้าเว็บ · body ผิดรูป · แก้รายการ `QUEUED`/`PROCESSING`/`ERROR` → `409`) อยู่ใน unit test (ตัดช่องว่าง) และ PLAN-REVIEW D3-a-14 |
| FR-10 | รายงานรายวันและ CSV | TC-G9-1 · TC-G10-1 · TC-G11-1 | เต็ม |
| FR-11 | หน้า `/telemetry` | TC-TEL-1 · TC-FO-1 · TC-G6-1 · TC-G6-2 (`telemetry-pending` = 200 รวม `PROCESSING`) · TC-G12-3 (`/api/telemetry` ของ staff → `403`) | เต็ม |
| FR-12 | สิทธิ์ตามบทบาท | TC-AUTH-1 · TC-G8-3 · TC-G12-1 · TC-G12-2 · TC-G12-3 · TC-ITEM-1 (`/items/<id>` ของอีกเขต → `/login` · API ภาพ `403`) | เต็ม |
| FR-13 | `build-stamp` และ health | TC-ENV-1 | เต็ม |
| FR-14 | โหมดจำลองและ API ทดสอบ | TC-ENV-1 · TC-MOCK-1 · TC-G5-1 (`fail1` · `fail2`) · TC-G5-2 (`poison`) · TC-G6-2 (`hold50`) · TC-ITEM-1 (กรอบ `conf` 0.1234 ไม่ถูกนับ) · TC-G4-1 · TC-G6-1 (`/api/test/dispatcher`) · ทุกข้อ (`/api/test/reset`) | เต็ม |
| FR-15 | `BUG_MODE=1` | ทั้ง 50 ข้อรันซ้ำด้วย `BUG_MODE=1` ในระยะ D5 · ตัดสินต่อกติกาด้วย Test Case ในหัวข้อ 6.6 (EC-4) · รอบปกติ `BUG_MODE=0` ทั้ง 50 ข้อ = "ทำงานถูกทุกข้อ" | เต็ม (ผ่านการรัน D5) |
| FR-16 | เตรียมข้อมูลและเทรน | TC-AI-1 (`prepare_data.py` กับชุดสังเคราะห์ · callback ของ `train.py` กับ trainer ปลอม · เลือก checkpoint และ `conf_threshold`) | บางส่วน: ซ้อมโค้ดแบบออฟไลน์ · การเทรนจริงเป็นหลักฐานระยะ M (`hw/results/train/` · ข้อเสนอ P-A3) |
| FR-17 | Serving บน 2 GPU | TC-TEL-1 (`least_conn` กระจายงานไป 2 กลุ่ม · สัญญา `POST /v1/detect`) · TC-FO-1 (`proxy_next_upstream` · `max_fails=1`) · TC-AI-1 (`serve/server.py` ตัวจริง + stub model: Micro-batching) | บางส่วน: ส่วน NGINX ในโหมดจำลอง + server แบบออฟไลน์ · บน GPU จริงรับรองในระยะ C |
| FR-18 | วัดคุณภาพ ยิงโหลด Failover | TC-AI-1 (eval · loadgen c1/c2/c3 · `summary.json` · failover กับ fake server) · TC-FO-1 (ฉาก Failover ของ NFR-03 ในโหมดจำลอง) | บางส่วน: ซ้อมแบบออฟไลน์ · ผลจริงเป็นหลักฐานระยะ C (ข้อเสนอ P-A3) |
| FR-19 | Live Training Dashboard | TC-DASH-1 (โหมดสาธิต: 4 ช่อง · ป้ายเครื่อง · nonce · นาฬิกา UTC) | เต็มสำหรับหน้า · ภาพจริงทุก 20 วินาทีเป็นหลักฐานระยะ M/C |

### 6.2 BR → Test Case (ค่าขอบ ต่ำกว่า · เท่ากับ · สูงกว่า)

| BR | Test Case และจุดที่ครอบ |
|---|---|
| BR-G1 | TC-G1-3 (0 → ปฏิเสธ) · TC-G1-1 (30 → รับ) · TC-G1-2 (31 → ปฏิเสธ) |
| BR-G2 | TC-G2-1 (5,242,880 → รับ) · TC-G2-2 (5,242,881 → ปฏิเสธทั้งชุด) · TC-G2-3 (ชนิดผิด → ปฏิเสธทั้งชุด) |
| BR-G3 | TC-G3-1 (ด่วน 5 → รับ) · TC-G3-2 (ด่วน 6 → ปฏิเสธ) |
| BR-G4 | TC-G4-1 (ด่วนติดกัน 3 → ด่วนได้ · ติดกัน 4 → ปกติ · ด่วนทุกรายการก่อนปกติรายการที่ 3) |
| BR-G5 | TC-G5-1 (ล้ม 1 แล้วสำเร็จ → `attempts` 2 · ล้ม 2 แล้วสำเร็จ → `attempts` 3) · TC-G5-2 (ล้ม 3 → `ERROR` · รายการอื่นไม่กระทบ) · TC-FO-1 (upstream เชื่อมต่อไม่ได้ → NGINX ข้ามไป ไม่เป็น `ERROR`) · unit test `tests/attempts.test.ts` (คำตอบที่ 59 / 59.999 วินาที → สำเร็จ · 60 / 61 วินาที → ถูกตัดเป็นครั้งที่ล้ม · timeout 3 ครั้ง → ล้มที่ครั้งที่ 3 ใช้เวลา 3 × 60 วินาที ไม่มีครั้งที่ 4 · timeout แล้วตอบที่ 59 วินาที → สำเร็จครั้งที่ 2) |
| BR-G6 | TC-G6-1 (P + n = 199 · 200 → รับ · 201 → `429` + `Retry-After: 60` · ชุดด่วนตอน P = 200 → รับ) · TC-G6-2 (P จาก 2 เขตและรวม `PROCESSING` · 208 → 60 · 209 → 120 · 216 → 120 · 217 → 180 วินาที = ค่าขอบทั้งสองฝั่งของขั้น ⌈· ÷ 8⌉) · unit test สูตร 8 จุด |
| BR-G7 | TC-PRI-1 · TC-PRI-2 · TC-R4-1 (`INVALID` ชนะ `ALERT`) · TC-R4-2 · TC-R4-3 (R1 + R2 → `ALERT`) |
| BR-G8 | TC-G8-1 (9 → ปฏิเสธ) · TC-G8-2 (10 · 11 → รับ · สถานะเดิมยังอยู่ · แก้ซ้ำได้ประวัติ 2 แถวพร้อมผู้แก้ เวลา เหตุผล) · TC-G8-3 (บทบาทอื่น `403`) · TC-G9-1 (ใช้สถานะหลังแก้ในรายงาน) · unit test (ตัดช่องว่างหัวท้ายแล้วเหลือ 9 → ปฏิเสธ) |
| BR-G9 | TC-G9-1 (ไม่นับ `INVALID` `ERROR` · `NA` · เปลี่ยนตามการแก้ผล) · TC-G10-1 (ปัด 59.85 → 59.9 · 60.14 → 60.1) · TC-G11-1 |
| BR-G10 | TC-G10-1 (59.9 `red` · 60.0 `none` · 60.1 `none`) · TC-G9-1 (50.0 `red` → 75.0 `none`) |
| BR-G11 | TC-G11-1 |
| BR-G12 | TC-AUTH-1 · TC-G8-3 · TC-G12-1 · TC-G12-2 · TC-G12-3 · TC-ITEM-1 (staff เขตอื่นเปิด `/items/<id>` → `/login` · API ภาพ `403`) |
| BR-R1 | TC-R1-1 · TC-R1-2 · TC-R1-3 (เส้น T = 10) · TC-R1-4 · TC-R1-5 · TC-R1-6 (เส้น T = 20) |
| BR-R2 | TC-R2-1 (N 0) · TC-R3-1 (N 1) · TC-R3-2 (N 2) = ตารางค่าขอบเส้น N = 1 ของไฟล์โจทย์ · TC-R4-2 · TC-R4-3 |
| BR-R3 | TC-R3-2 (N 2) · TC-R3-3 (N 3) · TC-R3-4 (N 4) = เส้น N = 3 · TC-R3-1 (จุดล่าง N 1) · TC-PRI-2 |
| BR-R4 | TC-R4-1 · TC-R4-2 · TC-R4-3 (เส้น T = 1) · TC-R4-4 · TC-R4-5 · TC-R4-6 (เส้น T = 45) · TC-PRI-2 (T 46) |

**สรุป:** BR 16 / 16 มี TC · FR 19 / 19 มี TC (FR-16 · FR-17 · FR-18 เป็นบางส่วน: โค้ดฝั่ง GPU ซ้อมแบบออฟไลน์ใน TC-AI-1 · การรันจริงเป็นหลักฐานระยะ M/C) · EC-3 = 35 / 35

### 6.3 Test Case ขั้นต่ำของโจทย์หัวข้อ 9 (20 / 20)

| หัวข้อ 9 | ผลที่โจทย์คาด | Test Case ในแผน |
|---|---|---|
| TC-R1-1 ถึง TC-R1-6 (T 9 · 10 · 11 · 19 · 20 · 21) | `ALERT` · `WARN` · `WARN` · `WARN` · `OK` · `OK` | TC-R1-1 – TC-R1-6 ✓ |
| TC-R2-1 (`a12_f12_s0`) | `ALERT` | TC-R2-1 ✓ |
| TC-R3-1 ถึง TC-R3-4 (N 1 · 2 · 3 · 4) | `WARN` · `WARN` · `OK` · `OK` | TC-R3-1 – TC-R3-4 ✓ |
| TC-R4-1 ถึง TC-R4-6 (T 0 · 1 · 2 · 44 · 45 · 46) | `INVALID` · `ALERT` · `ALERT` · `OK` · `OK` · `INVALID` | TC-R4-1 – TC-R4-6 ✓ |
| TC-PRI-1 (`a0_f0_s0`) | `INVALID` | TC-PRI-1 ✓ |
| TC-PRI-2 (`a30_f15_s1`) | `INVALID` | TC-PRI-2 ✓ |
| TC-MOCK-1 (`cooler.jpg`) | `OK` | TC-MOCK-1 ✓ |

### 6.4 หมวด V ของผู้สอน → Test Case

| V | Test Case | V | Test Case |
|---|---|---|---|
| V1 | TC-ENV-1 · TC-AUTH-1 · TC-AUTH-2 · TC-G1-1 | V10 | TC-G5-1 · TC-G5-2 |
| V2 (R1) | TC-R1-1 – TC-R1-6 | V11 | TC-G6-1 · TC-G6-2 |
| V3 (R2) | TC-R2-1 · TC-R3-1 · TC-R3-2 | V12 | TC-G8-1 · TC-G8-2 · TC-G8-3 |
| V4 (R3) | TC-R3-2 · TC-R3-3 · TC-R3-4 | V13 | TC-G9-1 · TC-G10-1 · TC-G11-1 |
| V5 (R4) | TC-R4-1 – TC-R4-6 | V14 | TC-G12-1 · TC-G12-2 · TC-G12-3 · TC-G8-3 · TC-ITEM-1 |
| V6 (G7) | TC-PRI-1 · TC-PRI-2 · TC-R4-2 · TC-R4-3 | V15 | TC-TEL-1 |
| V7 | TC-G1-1 · TC-G1-2 · TC-G2-1 · TC-G2-2 | V16 | TC-FO-1 |
| V8 | TC-G3-1 · TC-G3-2 | V17 | ทั้งชุดรันด้วย `BUG_MODE=1` · ตัดสินต่อกติกาตามหัวข้อ 6.6 (D5 · EC-4) |
| V9 | TC-G4-1 | | |

### 6.6 Test Case ที่ใช้ตัดสิน EC-4 / V17 (ต่อกติกา)

V17 นับ **จำนวนกติกา** (ในกลุ่ม R1 – R4 และ G3 – G6) ไม่ใช่จำนวน Test Case ที่ล้ม · กติกาหนึ่งข้อ "ถูกจับได้" เมื่อ Test Case ในแถวของกติกานั้นอย่างน้อย 1 ข้อ **ผ่านในรอบ `BUG_MODE=0` และไม่ผ่านในรอบ `BUG_MODE=1`** และข้อความ Expected/Received ชี้ไปที่กติกานั้น · Test Case ที่ล้มเพราะใช้ข้อมูลบนเส้นของกติกาอื่น (เช่น TC-G8-1 ใช้ภาพ T = 20) ไม่นับเป็นกติกาเพิ่ม · `BUG-HUNT.md` บันทึก Test Case ที่จับได้แยกต่อกติกา

| กติกา | Test Case ที่ตัดสิน (ข้อมูลอื่นในข้อเหล่านี้อยู่นอกเส้นของกติกาอื่น) |
|---|---|
| R1 | TC-R1-1 – TC-R1-6 |
| R2 | TC-R2-1 · TC-R3-1 · TC-R3-2 |
| R3 | TC-R3-2 – TC-R3-4 |
| R4 | TC-R4-1 – TC-R4-6 · TC-PRI-1 · TC-PRI-2 |
| G3 | TC-G3-1 · TC-G3-2 |
| G4 | TC-G4-1 |
| G5 | TC-G5-1 · TC-G5-2 (ภาพปกติ `a8_f6_s6_2.jpg` ใน TC-G5-2 อยู่บนเส้น T = 20 ของ R1 จึงใช้ตัดสิน G5 เฉพาะแถว `poison_a.jpg`) |
| G6 | TC-G6-1 · TC-G6-2 |

### 6.5 User Story → Test Case (ใช้ใน `hw/DELIVERY.md`)

| US | Test Case | US | Test Case |
|---|---|---|---|
| US-01 | TC-AUTH-1 · TC-AUTH-2 | US-13 | TC-G1-1 · TC-G12-1 · TC-ITEM-1 |
| US-02 | TC-G1-1 · TC-G1-2 · TC-G1-3 | US-14 | TC-AUTH-1 · TC-G10-1 · TC-G11-1 (เห็นทั้ง U1 และ U2 ในรายงาน) |
| US-03 | TC-G2-1 · TC-G2-2 · TC-G2-3 | US-15 | TC-G8-1 · TC-G8-2 · TC-G8-3 |
| US-04 | TC-G3-1 · TC-G3-2 | US-16 | TC-G9-1 · TC-G10-1 |
| US-05 | TC-G4-1 | US-17 | TC-G11-1 |
| US-06 | TC-G5-1 · TC-G5-2 · unit test G5 | US-18 | TC-AUTH-1 · TC-G12-2 · TC-G12-3 · TC-TEL-1 |
| US-07 | TC-G6-1 · TC-G6-2 | US-19 | TC-TEL-1 · TC-FO-1 |
| US-08 | TC-R1-1 – TC-R1-6 | US-20 | TC-AI-1 (ซ้อมสูตร `status_agreement` แบบออฟไลน์) · ผลจริงระยะ C |
| US-09 | TC-R2-1 | US-21 | TC-G1-1 (30 ภาพ ≤ 60 วินาที) · TC-AI-1 (loadgen ออฟไลน์) |
| US-10 | TC-R3-1 – TC-R3-4 | US-22 | TC-G8-2 (ประวัติการแก้ผลบนหน้ารายละเอียด) |
| US-11 | TC-R4-1 – TC-R4-6 | US-23 | TC-ITEM-1 (กรอบขวดบนภาพ) |
| US-12 | TC-PRI-1 · TC-PRI-2 | | |

---

## 7. ข้อมูลทดสอบ

| ชุด | ที่มา | ใช้ใน |
|---|---|---|
| บัญชี 4 บัญชี รหัส `Hw-test-pass` | README ข้อกำหนดเว็บส่วนที่ 2 | ทุกข้อ |
| ภาพ JPG 96 × 54 ชื่อตามรูปแบบจำลอง | สร้างในหน่วยความจำโดย `jpg(name)` / `many(prefix, n)` ใน `hw/test/e2e/tests/helpers.ts` · ไม่ commit ไฟล์ภาพ | ทุกข้อที่ส่งงาน · TC-ITEM-1 ใช้ `a9_f7_s5.jpg` |
| ชุดซ้อมฝั่ง GPU | `hw/app/ai/tests/` (fake NGINX/upstream `fake_server.py` · `stub_server.py` · export สังเคราะห์ของ Roboflow · trainer ปลอม) · ต้องมี `pytest` · `pyyaml` · `fastapi` · `uvicorn` (`requirements-offline.txt`) | TC-AI-1 |
| ข้อมูลสาธิตของ Dashboard | `hw/app/dashboard/demo/` (`simulate.mjs` · `sample-a/*.sample.*`) | TC-DASH-1 |
| ภาพขนาดพอดีไบต์ | `jpg(name, size)` = JPG เดิมแล้วเติม `0x00` ท้ายไฟล์ให้ได้ 5,242,880 / 5,242,881 ไบต์ (5 × 1024 × 1024 = 5,242,880) | TC-G2-1 · TC-G2-2 |
| GIF 1 × 1 | `gif(name)` | TC-G2-3 |
| ชื่อไฟล์ G5 · G6 | `fail1_a.jpg` · `fail2_a.jpg` · `poison_a.jpg` · `poison_x.jpg` · `hold50_a9_f9_s9_*` (mock ตอบหลัง ~50 วินาที ต่ำกว่า timeout 60 วินาที) · ชื่อนอกรูปแบบ = `a8_f8_s8` | TC-G5-1 · TC-G5-2 · TC-G9-1 · TC-G6-2 |
| เหตุผลการแก้ผล | `ภาพไม่ชัด` = ภ า พ ไ ม ่ ช ั ด = 9 · `นับขวดผิด1` = 10 · `นับขวดขาดไป` = น ั บ ข ว ด ข า ด ไ ป = 11 (Unicode code point หลังตัดช่องว่าง) | TC-G8-1 · TC-G8-2 |
| ชุดรายงาน | TC-G10-1: U1 `OK` 82 + `WARN` 55 (ผ่าน API ชุดละ ≤ 30) · U2 `OK` 3 + `WARN` 2 · ตรวจสูตร ⌊(2000 × 82 + 137) ÷ 274⌋ = 599 · ⌊(2000 × 3 + 5) ÷ 10⌋ = 600 · ⌊(2000 × 83 + 138) ÷ 276⌋ = 601 | TC-G9-1 · TC-G10-1 · TC-G11-1 |
| ค่าขอบ R1 – R4 | ไฟล์โจทย์หัวข้อ 5 และ TEST-DATA หัวข้อ 2 (ชื่อไฟล์เดียวกันทุกตัว) | TC-R* · TC-PRI-* · TC-MOCK-1 |

**รหัสใน TEST-DATA กับรหัสในแผน:** `hw/docs/TEST-DATA.md` ใช้รหัส `TD-…` สำหรับแถวข้อมูล · รหัส `TC-…` มีเฉพาะในแผนนี้และในชื่อ test · **รหัสที่ใช้ตัดสินผลคือรหัส TC ในแผนนี้** · ทุกแถวของ TEST-DATA มีคอลัมน์ "TC ที่รันได้" · การจับคู่หลัก: TD-G1-1 / TD-G1-5 / TD-G1-6 → TC-G1-3 / TC-G1-1 / TC-G1-2 · TD-G2-2 / TD-G2-3 / TD-G2-5 → TC-G2-1 / TC-G2-2 / TC-G2-3 · TD-G3-2 / TD-G3-3 → TC-G3-1 / TC-G3-2 · TD-G4-1 → TC-G4-1 · TD-G5-2 / TD-G5-3 → TC-G5-1 / TC-G5-2 · TD-G6-1 – 3 + TD-G6-8 → TC-G6-1 · TD-G8-1 / TD-G8-2 – 3 / TD-G8-8 → TC-G8-1 / TC-G8-2 / TC-G8-3 · TD-G9-1 · TD-G9-3 · TD-G9-7 · TD-G9-8 → TC-G9-1 · TD-G10-1 – 3 → TC-G10-1 · TD-G11-1 → TC-G11-1 · TD-G12-1 / 2 / 3 / 4 / 5 / 6 → TC-AUTH-1 / TC-AUTH-2 / TC-G12-1 / TC-ITEM-1 / TC-G12-3 / TC-G12-2 · TD-ITEM-1 → TC-ITEM-1 · TD-LB-1 → TC-TEL-1 · TD-FO-1 → TC-FO-1 · TD-R*/TD-PRI-1/TD-PRI-2/TD-MOCK-1 → ★ รหัสเดียวกันที่ขึ้นต้น `TC-`

**กติกาข้อมูล:** ทุกข้อที่ใช้ข้อมูลรายการเริ่มด้วย reset (ข้อยกเว้นในหัวข้อ 5) ไม่พึ่งผลของข้ออื่น · ห้ามรันข้อที่ต้องใช้รายงานรายวัน (TC-G9-1 · TC-G10-1 · TC-G11-1) ระหว่าง 23:55 – 00:05 เวลาไทย เพราะรายการจะแยกวัน · ไฟล์ทดสอบไม่มีข้อมูลจริงของลูกค้า

## 8. Exit Criteria (ตัวเลข)

| # | เงื่อนไข | ค่าของแทร็ก A |
|---|---|---|
| EC-1 | Test Case ขั้นต่ำของโจทย์ผ่าน 100% | ★ 20 / 20 ผ่าน |
| EC-2 | Test Case ทั้งหมดผ่าน ≥ 95% · **ทุกข้อ P1 ผ่าน** และไม่มีข้อที่ล้มซึ่งจัดเป็น "เว็บผิด" | ผ่าน ≥ 48 / 50 (50 × 0.95 = 47.5 → 48) · P1 46 / 46 · "เว็บผิด" = 0 · ข้อที่ยอมให้ล้มได้มีเฉพาะ P2 (TC-G1-3 · TC-G2-3 · TC-AI-1 · TC-DASH-1) และต้องจัดสาเหตุใน TEST-REPORT |
| EC-3 | ทุก FR และ BR ใน `REQUIREMENTS.md` มี Test Case ≥ 1 ข้อ | **35 / 35 = 100%** ของการโยงถึง Test Case (FR 19 / 19 + BR 16 / 16 · หัวข้อ 6.1 – 6.2) · ข้อที่ครอบเพียงบางส่วนระบุไว้ในคอลัมน์ "การครอบ" · FR-16 · FR-17 · FR-18 ครอบด้วยการซ้อมแบบออฟไลน์ (TC-AI-1) และส่วนที่รันจริงบน GPU เป็นหลักฐานระยะ M/C |
| EC-4 | เปิด `BUG_MODE=1` แล้วชุดทดสอบจับบั๊กที่ฝังไว้ได้ | ≥ 3 **กติกาที่ต่างกัน** ตามหัวข้อ 6.6 (ผ่านใน `BUG_MODE=0` และไม่ผ่านใน `BUG_MODE=1`) · รหัส Test Case ที่จับได้บันทึกต่อกติกาใน `BUG-HUNT.md` · ผลดิบ `hw/test/evidence/bughunt/` · ผลนี้คือการรันของทีมเอง ไม่ใช่ผลของชุดทดสอบผู้สอน (V17) |
| EC-5 | ความเร็วโหมดจำลอง | TC-G1-1: 30 ภาพเป็นสถานะสุดท้ายใน ≤ 60 วินาที · `/api/health` ตอบภายใน ≤ 600 วินาทีหลัง `docker compose up -d --build` จาก clone ใหม่ |
| EC-6 | unit test ของเว็บผ่านทั้งหมด | `cd hw/app/web && npm run test:unit` → 72 / 72 (รวม G5 13 ข้อ) |

**ระงับการรัน (Suspension):** TC-ENV-1 ล้ม · `POST /api/test/reset` ไม่ได้ `200` · TC-G12-* · TC-G8-3 หรือ TC-ITEM-1 ล้ม (สิทธิ์หรือข้อมูลข้ามเขตพัง) → หยุดทั้งรอบ แจ้งทีมพัฒนา แก้แล้วรันใหม่ทั้งชุด · Playwright รันต่อจนจบชุดเสมอ (`retries: 0`) ผู้รันจึงต้องอ่านผลของข้อเหล่านี้ใน `results.json` ก่อนนำผลรอบนั้นไปใช้ · ผลรอบที่เข้าเงื่อนไขระงับไม่นับเป็นผลส่งมอบ · **กลับมารันต่อ (Resumption)** เมื่อ E1 – E3 ผ่านอีกครั้ง และรันใหม่ทั้งชุด

## 9. วิธีรันและการเก็บผล

```bash
# 1) เปิดเว็บโหมดจำลอง (project coolercheck · พอร์ต 3430)
cd hw/app && cp .env.example .env && docker compose up -d --build
# 2) unit test ของเว็บ (EC-6) แล้วรันทุก Test Case (วิดีโอ 1280×720 ต่อ test · workers 1)
(cd web && npm ci && npm run test:unit)
pip install -r ai/requirements-offline.txt
cd ../test/e2e && npm ci && npx playwright install chromium
npx playwright test                 # ผลรวมที่ results/results.json
# 3) แปลงวิดีโอเป็น GIF ต่อรหัส → hw/evidence/gif/TC-*.gif
npm run gifs                        # 10 fps · กว้าง 960 px · ≤ 20 วินาที (ยาวกว่านี้เร่งความเร็ว) · ≤ 3 MB (ลดจำนวนสี 128→16) · ล้ม (exit 1) ถ้าข้อใดไม่มีวิดีโอหรือ GIF เกิน 3 MB
# 4) ตารางผลรายข้อสำหรับ hw/test/TEST-REPORT.md
npm run summary
# 5) D5: เปิด BUG_MODE=1 แล้วรันชุดเดียวกัน เก็บผลแยก
#    (แก้ .env เป็น BUG_MODE=1 → docker compose up -d --build)
RESULTS_FILE=../evidence/bughunt/results.json OUTPUT_DIR=../evidence/bughunt/test-results npx playwright test
```

- ชื่อ test ทุกตัวขึ้นต้นด้วยรหัส TC และหน้าเว็บในวิดีโอมีป้ายรหัส TC สีเหลืองที่มุมขวาล่าง (fixture `banner` ใน `helpers.ts`) ทำให้ GIF แต่ละไฟล์บอกตัวเองได้ว่าเป็นข้อใด
- ข้อที่ไม่ผ่านจัดเป็น 3 แบบใน `TEST-REPORT.md`: **เว็บผิด** (เว็บไม่ตรง Requirement) · **แผนผิด** (ผลที่คาดในแผนผิด → แก้แผนแล้วบันทึกในประวัติ) · **สคริปต์ผิด** (โค้ดทดสอบผิด → แก้สคริปต์แล้วรันใหม่) พร้อมความรุนแรง สูง / กลาง / ต่ำ

## 10. ความเสี่ยงของแผนและการรัน

| ระดับ | ความเสี่ยง | ผลกระทบ | การรับมือ |
|---|---|---|---|
| สูง | reset ชนกับ Dispatcher เป็น deadlock (พบในการสำรวจ A-1 บน commit `b2c029c` · 5 / 40 ครั้ง) | ทุกข้อเริ่มด้วย reset · ข้อมูลเก่าค้างทำให้ `data-seq` และรายงานเพี้ยน · ชุดทดสอบของผู้สอนก็เจอ | ตรวจว่าการแก้ใน `route.ts` ถูก commit · E3 · `reset()` ใน `helpers.ts` ตรวจ `200` ทุกครั้ง |
| สูง | TC-FO-1 หยุด `mock-ai-1` ของชุดที่ใช้ร่วมกัน | ถ้าข้อนี้ล้มกลางทางแล้วไม่เปิดคืน ข้อถัดไปทุกข้อได้ upstream เดียว · TC-TEL-1 ล้ม | เปิดคืนใน `finally` · TC-FO-1 เป็นข้อสุดท้ายของ `common.spec.ts` (หลัง TC-TEL-1) · ตรวจ `docker compose ps` หลังจบชุด · ห้าม restart `nginx` เดี่ยว ๆ (mock ใช้ network ของ `nginx` ต้อง recreate ทั้ง 3 ตัว) |
| กลาง | GIF ยาวเกิน 20 วินาที (TC-G6-1 · TC-G10-1 · TC-FO-1 · TC-AI-1 ใช้เวลานาน) | ถูกเร่งความเร็วจนอ่านยาก · เพดาน 90 MB รวม GIF ของ Test Case 50 ไฟล์ **และ** GIF ฉาก GPU 3 ไฟล์ (ระยะ C) → เผื่อ 3 × 3 MB ไว้ให้ฉาก GPU งบของ Test Case จึงเป็น ≤ 81 MB | เตรียมข้อมูลจำนวนมากผ่าน API (ไม่อัดภาพ) · TC-AI-1 แสดงเฉพาะผลสรุปบนหน้า · `make-gifs.mjs` ลดสีเมื่อเกิน 3 MB · ตรวจขนาดรวมก่อนส่ง |
| กลาง | TC-AI-1 ต้องมี Python ≥ 3.10 + `requirements-offline.txt` และใช้เวลา ~40 วินาที | เครื่องที่ขาด package ล้มข้อนี้ทั้งที่โค้ดถูก | ตรวจใน E4 · test ตรวจ import ก่อนและล้มพร้อมข้อความ E4 · timeout ของ test 300 วินาที |
| กลาง | TC-G6-2 ต้องเติมงาน 190 รายการก่อนงาน `hold50` ตอบ (~50 วินาที) | ถ้าเครื่องช้ามากจนเกิน ข้อนี้ **ล้ม** (ขั้น ⑥ นับ `PROCESSING` ได้น้อยกว่า 10) ไม่ผ่านแบบผิด ๆ | เติมผ่าน API · ปกติใช้ ~4 วินาที |
| กลาง | `hw/app/logs/nginx_access.log` เป็นไฟล์เดียวต่อเนื่อง ไม่ล้างตอน reset (NFR-07) | TC-TEL-1 อาจเจอบรรทัดของรอบก่อน | ตรวจด้วย `request_id` ของแถวในรอบนี้เท่านั้น ไม่นับจำนวนบรรทัดทั้งไฟล์ |
| กลาง | รายงานใช้วันที่เวลาไทยของเครื่อง | รันคร่อมเที่ยงคืนแล้วรายการแยกวัน | ห้ามรันกลุ่ม 5.5 ระหว่าง 23:55 – 00:05 |
| ต่ำ | ไฟล์เสียที่ชื่อ `.jpg` ผ่านด่าน (สำรวจ A-2) | แก้บางส่วนแล้ว: เว็บปฏิเสธเมื่อ MIME ของเบราว์เซอร์ระบุชนิดอื่นและเมื่อไฟล์ 0 ไบต์ · ไฟล์ที่ MIME ว่าง/`application/octet-stream` ยังผ่าน (ไม่ตรวจ magic bytes) แล้วจบที่ `ERROR` ในโหมด GPU | ข้อเสนอ P-A4 |
| ต่ำ | Playwright ทำงานกับฐานข้อมูลเดียว (`workers: 1`) | ชุดเต็มใช้เวลานาน (~10 – 15 นาที) | ยอมรับ · ห้ามเพิ่ม workers |

## 11. ข้อเสนอเพิ่ม (ยังไม่อยู่ในชุดรัน)

ข้อเหล่านี้ยัง **ไม่นับ** ใน 50 ข้อ และไม่มี GIF · ถ้าทีมรับข้อใด ต้องเพิ่ม test ใน `hw/test/e2e/tests/` และ GIF ก่อนย้ายเข้าหัวข้อ 5

**ย้ายเข้าชุดรันแล้ว (รุ่น 1.1):** P-A1 ส่วนหน้ารายละเอียดและสิทธิ์ข้ามเขต → **TC-ITEM-1** · P-A2 → **TC-DASH-1** · การซ้อมโค้ดของ FR-16 – FR-18 แบบออฟไลน์ → **TC-AI-1** (P-A3 ยังเหลือส่วนที่ตรวจไฟล์ผลจริงหลังระยะ M/C)

**ย้ายเข้าชุดรันแล้ว (รุ่น 1.2 · ตามรีวิว D3):** P-A1 ส่วนที่เหลือ (ประวัติการแก้ผล) → **TC-G8-2** · P-A6 (`Retry-After` 8 · 9 · 16 · 17) → **TC-G6-2** (เพิ่มงานจาก 2 เขตและงาน `PROCESSING`)

| รหัสข้อเสนอ | Requirement ที่ปิดช่องว่าง | ขั้นตอน | ผลที่คาดหวัง | เหตุผล |
|---|---|---|---|---|
| P-A3 | FR-16 · FR-18 (ผลจริง) | test อ่านไฟล์ผล (หลังระยะ M/C): `results/train/train-config.json` · `split.json` · `results/quality/*predictions.jsonl` · `results/serving/summary.json` · `failover_timeline.json` | `seed` = 1561149612 · epoch ≥ 10 · split 1,547 + 486 · predictions 200 บรรทัด × 2 รุ่น · มี c1 c2 c3 · error ช่วง [40, 90) = 0 | TC-AI-1 ซ้อมโค้ดแบบออฟไลน์เท่านั้น · ข้อนี้ตรวจหลักฐานการรันจริงซ้ำได้ |
| P-A4 | BR-G2 (ชนิดไฟล์และไฟล์ว่าง) | ส่ง `a8_f8_s8_fake.jpg` ที่เป็น GIF ด้วย MIME `image/gif` · ไฟล์ข้อความชื่อ `.jpg` ด้วย MIME `text/plain` · ไฟล์ 0 ไบต์ (TEST-DATA TD-G2-7 · TD-G2-8) | ปฏิเสธทั้งชุด · 0 แถว | โค้ดตรวจ MIME และ 0 ไบต์แล้ว (`imageProblem()`) แต่ยังไม่มี TC ที่รันได้ |
| P-A5 | BR-G1 · BR-G2 · BR-G3 (จุดที่ตาราง BR ระบุแต่ชุดรันไม่ครอบ) | ชุด 1 ภาพ · 29 ภาพ · ภาพ 5,242,879 ไบต์ · ชุดด่วน 4 ภาพ | รับทุกกรณี | ครบค่าขอบ 3 จุดของ BR ทุกข้อ |
| P-A7 | BR-G4 (ไม่มีปกติรอ) | หยุด → ด่วน 5 + ด่วน 1 → เปิด | `data-seq` 1 – 6 เป็นด่วนทั้งหมด | ครบกรณี "ไม่มีปกติรอ → ด่วนติดกันกี่รายการก็ได้" |
| P-A8 | FR-14 · NFR-07 (ความทนของ reset) | reset 20 ครั้งติดกันขณะ Dispatcher ว่าง และ 5 ครั้งระหว่างประมวลผลชุด 30 ภาพ | ทุกครั้ง `200` · หลัง reset ไม่มีแถวเหลือ · `data-seq` ใหม่เริ่มที่ 1 | กันการถดถอยของ A-1 |
| P-A10 | BR-G9 · NFR-06 (เส้นเที่ยงคืนเวลาไทย) | unit test ของฟังก์ชันแปลงเวลาที่ส่งเป็นวันไทย: `16:59:59.999Z` → วันเดิม · `17:00:00.000Z` → วันถัดไป · รายงานเลือกวันที่ชัดเจน | วันที่ตามเวลาไทย | ปิดช่องว่างที่ยอมรับไว้ในหัวข้อ 2.2 (D3-a-10) |
| P-A9 | FR-11 (upstream ล่มทั้งหมด) | หยุด `mock-ai-0` และ `mock-ai-1` → ส่ง 1 ภาพ → `/telemetry` | `ERROR` · `data-attempts="3"` · `upstream-row` ยังเป็น 2 แถว ทั้งคู่ `down` | ผลสำรวจ A-5 (เดิมมีแถวที่ 3 `ai_backend`) · โค้ดปัจจุบันใช้เฉพาะค่า `host:port` ของ `X-Upstream` แล้ว ข้อนี้กันการถดถอย |

## 12. ประวัติการแก้

| รุ่น | วันที่ | สิ่งที่เปลี่ยน |
|---|---|---|
| 1.0 | 16 ธ.ค. 2569 | ร่างแรก 46 ข้อ ตามรายการ Test Case ที่ทีมใช้รัน Playwright · Traceability FR/BR · ข้อเสนอ P-A1 – P-A9 จากผลสำรวจ C1 – C6 |
| 1.1 | 16 ธ.ค. 2569 | เพิ่ม TC-ITEM-1 · TC-AI-1 · TC-DASH-1 (`extra.spec.ts`) → 49 ข้อ · EC-3 = 35 / 35 · TC-G6-1 ตรวจ `telemetry-pending` และข้อความ `Retry-After` · TC-G12-3 ตรวจ `/api/telemetry` `403` · TC-FO-1 ตรวจแถว GPU 0 เป็น `up` · `DISPATCH_CONCURRENCY` 8 → 16 · รหัสของ TEST-DATA เปลี่ยนเป็น `TD-…` · ย้าย P-A1 (บางส่วน) P-A2 ออกจากข้อเสนอ |
| 1.2 | 16 ธ.ค. 2569 | แก้ตามรีวิวไขว้ D3 ของ Codex (`PLAN-REVIEW.md`): ข้อรุนแรงสูง 5 ข้อแก้ครบ → TC-G6-2 ใหม่ (50 ข้อ) · TC-G5-1 เพิ่ม `fail1` · TC-G8-2 แก้ซ้ำและตรวจประวัติ · unit test G5 ด้วยนาฬิกาปลอม (EC-6) · หัวข้อ 6.6 ตัดสิน EC-4 ต่อกติกา · E4 ระบุ Python และ `requirements-offline.txt` · ข้อกลาง/ต่ำที่แก้ไปด้วย: EC-2 บังคับ P1 ผ่านทั้งหมด · Suspension รวม TC-ITEM-1 · งบ GIF รวมฉาก GPU · TC-ITEM-1 ตรวจตัวเลขทุกยี่ห้อ · TC-AI-1 ไม่ยอมรับ `skipped` · ย้าย P-A1 · P-A6 เข้าชุดรัน · เพิ่ม P-A10 |
