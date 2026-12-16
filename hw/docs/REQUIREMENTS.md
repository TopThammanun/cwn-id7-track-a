# Software Requirements Specification · CoolerCheck (โจทย์ 10 · แทร็ก A)

**ระบบ:** CoolerCheck — นับขวด 3 ยี่ห้อ (`cola` · `fanta` · `sprite`) จากภาพกล้องในตู้แช่ แล้วบอกว่าตู้ไหนต้องเติม  
**แทร็ก:** A (YOLO11s Fine-tune · FastAPI Micro-batching · NGINX `least_conn`)  
**เลขผู้สอบ:** 7 · **nonce:** `u59f6qdhnzm1` · **SEED:** `1561149612` · **ป้ายเครื่อง (`tag`):** `hw-7a-u59f6q`  
**อ้างอิง:** [USER-STORIES.md](USER-STORIES.md) · [DESIGN.md](DESIGN.md) · [โจทย์ 10][p10] · [โจทย์กลาง][readme]

---

## 1. Functional Requirements (FR)

| รหัส | ชื่อ | รายละเอียด |
|---|---|---|
| **FR-01** | เข้าสู่ระบบและ session | หน้า `/login` (`login-username` · `login-password` · `login-submit` · `login-error`) ตรวจชื่อผู้ใช้กับรหัสผ่าน (เก็บเป็น scrypt hash ในตาราง `users`) แล้วสร้าง token สุ่ม 32 ไบต์ใน cookie `hw_session` (`HttpOnly` · `SameSite=Lax`) บันทึกในตาราง `sessions` · พาไปหน้าแรกตามบทบาท: `staff` → `/submit` · `reviewer` → `/results` · `admin` → `/telemetry` · รหัสผิดแสดง `login-error` และไม่สร้าง session |
| **FR-02** | ส่งภาพเป็นชุด | หน้า `/submit` (`submit-files` แบบ `<input type="file" multiple>` · `submit-urgent` · `submit-send` · `submit-error` · `submit-success`) ส่ง multipart (`files` + `urgent`) ไป `POST /api/batches` · เฉพาะบทบาท `staff` · ตรวจ G1 · G3 · G2 แล้วตรวจ G6 ใน transaction เดียวกับการบันทึก · ผิดข้อใดปฏิเสธทั้งชุดและไม่บันทึกแถวใด · ตอบ `201` (รับ) · `400` (G1/G2/G3) · `401` (ไม่มี session) · `403` (บทบาทผิด) · `429` + `Retry-After` (G6) |
| **FR-03** | Outbox ใน PostgreSQL | ชุดที่ผ่านถูกบันทึกเป็น 1 แถวใน `batches` และ 1 แถวต่อ 1 ภาพใน `items` (`status='QUEUED'` · `attempts=0` · `seq=NULL` · `urgent` · `unit` ของผู้ส่ง · `item_name` = ชื่อไฟล์ · `position` เริ่มที่ 1 · `received_at` · `submit_date` = วันที่ตามเวลา Asia/Bangkok) · ไบต์ของภาพเก็บใน `item_blobs` · Outbox คือแถวของ `items` ที่ `status='QUEUED'` |
| **FR-04** | Dispatcher หยิบงานตาม G4 | Dispatcher ทำงานใน process เดียวกับเว็บ (เริ่มจาก `instrumentation.ts`) มี worker แบบ async `DISPATCH_CONCURRENCY` ตัว (ค่าเริ่มต้น 16 · pool ฐานข้อมูล 40) · หยิบงานใน transaction ที่ล็อกแถว `dispatcher_state` (`FOR UPDATE`) อ่านหัวคิวด่วนและปกติที่เก่าที่สุดในคำสั่งเดียว (`SELECT DISTINCT ON (urgent) id, urgent ... ORDER BY urgent, id`) แล้วล็อกรายการที่เลือกด้วย `FOR UPDATE SKIP LOCKED` ตามลำดับด่วน 4 : ปกติ 1 · ให้เลข `seq` (เริ่ม 1 เพิ่มทีละ 1 ทั้งระบบ) และนับ `urgent_streak` เฉพาะตอนหยิบครั้งแรก (รายการที่ถูกหยิบซ้ำคง `seq` เดิม) และตั้ง `PROCESSING` · เมื่อเริ่มทำงาน รายการที่ค้าง `PROCESSING` กลับเป็น `QUEUED` · หยุด/เปิดได้ด้วย `dispatcher_state.paused` |
| **FR-05** | เรียก NGINX และลองซ้ำตาม G5 | ส่ง `POST <AI_BASE_URL>/v1/detect` (JSON `id` · `filename` · `image_b64`) พร้อม `Authorization: Bearer <AI_API_KEY>` และ `X-Attempt: k` · timeout 60 วินาทีต่อครั้ง · ลองซ้ำในตัว worker เดิมรวมไม่เกิน 3 ครั้ง (รอ 300 ms ระหว่างครั้ง) · เก็บ `attempts` ก่อนเรียกทุกครั้งและเริ่มที่ `attempts + 1` งบ 3 ครั้งจึงนับต่อเนื่องแม้ web เริ่มใหม่ · ครบ 3 ครั้งไม่สำเร็จ → `ERROR` · บันทึก `X-Request-Id` และ `X-Upstream` ตามที่ได้รับ ไม่สร้างเอง |
| **FR-06** | แปลงผลของโมเดลเป็นสถานะ | `answer` = จำนวนกรอบใน `raw.boxes` ที่ `conf ≥ raw.conf_threshold` แยกคลาส (`coca-cola`→`cola` · `fanta`→`fanta` · `sprite`→`sprite`) · สถานะคิดที่เว็บด้วยโมดูลเดียว `hw/app/web/lib/rules.ts` ตาม R1–R4 และ G7 ใช้ทั้งโหมดจำลองและโหมด GPU · บันทึก `status = original_status` พร้อม `raw` · `answer` · `finished_at` |
| **FR-07** | หน้าผล `/results` | แสดงทุกรายการที่ผู้ใช้มีสิทธิ์เห็นในหน้าเดียว ไม่แบ่งหน้า (≥ 300 แถว) รายการใหม่อยู่บน · อ่านค่าใหม่ทุก 1 วินาที · 1 แถว `result-row` ต่อ 1 รายการ มีชื่อไฟล์ จำนวน `cola` `fanta` `sprite` สถานะ และแอตทริบิวต์ `data-item` `data-unit` `data-urgent` `data-status` `data-original-status` `data-seq` `data-attempts` `data-upstream` `data-request-id` `data-id` · มีลิงก์ `result-open` ไป `/items/<id>` · ปุ่ม `override-open` เห็นเฉพาะ `reviewer` และเฉพาะแถวที่เป็น `OK` `WARN` `ALERT` `INVALID` |
| **FR-08** | หน้ารายละเอียด `/items/<id>` | แสดงจำนวนขวด 3 ยี่ห้อและผลรวม T สถานะปัจจุบัน (`item-status` พร้อม `data-status`) สถานะเดิม (เมื่อถูกแก้) ภาพต้นฉบับ (`GET /api/items/<id>/image`) พร้อมกรอบจาก `raw.boxes` **เฉพาะกรอบที่ `conf` ≥ `conf_threshold`** และประวัติการแก้ผลจาก `overrides` · `staff` เปิดได้เฉพาะรายการของเขตตัวเอง: รายการของอีกเขต → หน้า `redirect('/login?denied=1')` · API ภาพ → `403` |
| **FR-09** | แก้ผล (G8) | กล่องโต้ตอบ (`override-status` · `override-reason` · `override-submit` · `override-error`) ของ `reviewer` เท่านั้น · สถานะใหม่ได้ `OK` `WARN` `ALERT` `INVALID` · แก้ได้เฉพาะรายการที่สถานะปัจจุบันเป็น 4 สถานะนี้: ยัง `QUEUED`/`PROCESSING` → `409` · **`ERROR` แก้ไม่ได้ → `409`** (ส่งรูปใหม่แทน) · `status` และ `reason` ต้องเป็นสตริง JSON ไม่เช่นนั้น `400` · เหตุผล ≥ 10 Unicode code point หลังตัดช่องว่างหัวท้าย · บันทึก 1 แถวใน `overrides` (append-only: `from_status` · `to_status` · `reason` · `user_id` · `username` · `created_at`) แล้วตั้ง `items.status` เป็นสถานะใหม่และ `overridden=true` โดย `items.original_status` ไม่เปลี่ยน · บทบาทอื่นได้ `403` |
| **FR-10** | รายงานรายวันและ CSV (G9–G11) | หน้า `/report` (`report-date` ค่าเริ่มต้น = วันนี้ตาม Asia/Bangkok · `report-row` 1 แถวต่อเขต `U1` `U2` · `report-export-csv` · อ่านค่าใหม่ทุก 2 วินาที) นับรายการตาม `submit_date` และสถานะปัจจุบัน · คิด `ok_rate` แบบจำนวนเต็ม · CSV คอลัมน์ `date,unit,total,ok,warn,alert,invalid,error,ok_rate` ตัวเลขเดียวกับหน้าเว็บ · `GET /api/report` และ `/api/report/csv`: ไม่ส่ง `date` → วันนี้ (Asia/Bangkok) · วันที่ไม่จริงหรือรูปแบบผิด (เช่น `2026-02-30` · `abc`) → `400` |
| **FR-11** | หน้าสถานะระบบ `/telemetry` | `telemetry-pending` = จำนวนรายการปกติ `QUEUED` + `PROCESSING` · `upstream-row` 1 แถวต่อ upstream ที่ตั้งไว้ใน env `UPSTREAMS` (แสดงเสมอแม้ยังไม่มีคำขอ) พร้อม `data-upstream` · `data-state` (`up`/`down`) · `data-count` · อ่านค่าใหม่ทุก 1 วินาที · ข้อมูลมาจากตาราง `upstream_stats` ที่ Dispatcher อัปเดตจาก header `X-Upstream` (ใช้เฉพาะค่า `host:port`): ทุกตัวยกเว้นตัวสุดท้าย = เชื่อมต่อไม่ได้ (ล้ม) · ตัวสุดท้ายได้ HTTP 200 → สำเร็จ + นับคำตอบ · HTTP อื่น → นับคำตอบ + ล้ม · `502`/`504` → ล้ม ไม่นับ · `down` เมื่อผลล่าสุดล้ม หรือ upstream นี้ไม่ตอบ HTTP ใน 30 วินาทีล่าสุดขณะที่ตัวอื่นตอบ |
| **FR-12** | สิทธิ์ตามบทบาท (G12) | ตรวจสิทธิ์ที่ฝั่ง server ทุกหน้าและทุก API · หน้าที่ไม่มีสิทธิ์ → `redirect('/login?denied=1')` · API: ไม่มี session → `401` · บทบาทผิด → `403` · `staff` เห็นเฉพาะ `unit` ของตัวเอง · `/items/<id>` ของอีกเขต → `redirect('/login?denied=1')` · `GET /api/items/<id>/image` ของอีกเขต → `403` |
| **FR-13** | `build-stamp` และ health | ท้ายทุกหน้ามี `build-stamp` แสดง `STUDENT_TAG` (`hw-7a-u59f6q`) · `AI_MODE` · รหัส commit แบบสั้น · เวลา UTC ของเซิร์ฟเวอร์ · instance id ของ Vast.ai (โหมด GPU) · `GET /api/health` ตอบ `200 {"status":"ok"}` เมื่อเว็บและฐานข้อมูลพร้อม |
| **FR-14** | โหมดจำลองและ API ทดสอบ | `docker compose` มี service `web` · `db` · `nginx` · `mock-ai-0` · `mock-ai-1` · mock อ่านจำนวนขวดจากชื่อไฟล์ `a<cola>_f<fanta>_s<sprite>` (ต่อท้ายได้ · ชื่อแบบอื่น = `a8_f8_s8`) และเพิ่มกรอบ `conf` 0.1234 ยี่ห้อละ 1 กรอบ (ต่ำกว่า `conf_threshold` 0.25 · `answer` จึงเท่ากับตัวเลขในชื่อไฟล์) · `poison` → HTTP 500 ทุกครั้ง · `fail2` → HTTP 500 เมื่อ `X-Attempt` ≤ 2 · เมื่อ `ENABLE_TEST_API=1` และ header `X-Test-Key: hw-test-key` เปิด `POST /api/test/reset` และ `POST /api/test/dispatcher {"paused": bool}` |
| **FR-15** | โหมดบั๊ก `BUG_MODE=1` | เมื่อตั้ง `BUG_MODE=1` กติกาผิดที่ค่าขอบ 3 ข้อในกลุ่ม R1–R4 และ G3–G6 ตาม `BUGS-SECRET.md` · `BUG_MODE=0` ทำงานถูกทุกข้อ · หน้าเว็บไม่บอกใบ้ |
| **FR-16** | เตรียมข้อมูลและเทรน (`hw/app/ai/train/`) | ดาวน์โหลด `soda-bottles` รุ่น 4 (Roboflow · YOLO) · ใช้ Training Set 1,547 ภาพเทรน และ Validation Set 486 ภาพเลือก checkpoint และ `conf_threshold` · **ไม่แตะ Test Set 216 ภาพ** · สร้าง `split.json` · `DATA-CARD.md` · สำเนา `data.yaml` · เทรน `yolo11s.pt` ด้วย seed `1561149612` อย่างน้อย 10 epoch ในช่วง `train` ไม่เกิน 60 นาที · เก็บ `baseline.pt` (จบ epoch ที่ 3) และ `best.pt` · เขียน `train-config.json` · `train-log.csv` · `val-log.csv` · `curves.png` · `model-card.json` · `val_predictions.jsonl` ขณะรัน |
| **FR-17** | Serving บน 2 GPU (`hw/app/ai/serve/`) | FastAPI + Micro-batching 1 process ต่อพอร์ต: GPU 0 `8101`–`8104` · GPU 1 `8201`–`8204` (จำนวนเท่ากันทั้ง 2 ใบ) · env `MODEL_PATH` `CONF_THRESHOLD` `IMGSZ` `MAX_BATCH` `MAX_WAIT_MS` `PORT` `CUDA_VISIBLE_DEVICES` · `POST /v1/detect` และ `GET /health` · NGINX `:8080` `least_conn` + Failover · ไฟล์ `nginx.conf` (แบบที่ 3) · `nginx_c1.conf` · `nginx_c2.conf` |
| **FR-18** | วัดคุณภาพ ยิงโหลด และ Failover (`hw/app/ai/eval/` · `hw/app/ai/loadgen/`) | วัดชุดวัดผลลับ 200 ภาพผ่าน `http://127.0.0.1:8080` ตาม `ORDER` 4 คำขอพร้อมกัน ได้ `baseline_predictions.jsonl` และ `predictions.jsonl` · `loadgen` แบบ closed-loop c1 · c2 · c3 ตามขั้น N ของแทร็ก A ได้ `loadgen_raw.jsonl` และ `summary.json` · ทดสอบ Failover ได้ `failover_timeline.json` |
| **FR-19** | Live Training Dashboard (`hw/app/dashboard/`) | หน้า 1280 × 720 มี 4 ช่อง (Vast.ai Instances · `nvidia-smi` 2 GPU · กราฟ loss/ตัวชี้วัด · ความคืบหน้าของ `eval`) และมุมจอแสดงนาฬิกา UTC · nonce · commit · `phase` · สคริปต์ Playwright จับภาพทุก 20 วินาทีในช่วง `train` และ `eval` |

---

## 2. Business Rules (BR) — G1–G12 และ R1–R4 ครบ 16 ข้อ

นิยามที่ใช้ทุกข้อ

- T = `cola` + `fanta` + `sprite` · N = ค่าน้อยที่สุดของ `cola` `fanta` `sprite` (คิดจาก `answer`)
- ค่าขอบที่เป็นทศนิยมหรือร้อยละเทียบด้วยจำนวนเต็ม (อัตราปกติเทียบเป็นหน่วย 0.1% เช่น 60.0 → 600)
- ความยาวข้อความนับเป็น Unicode code point หลังตัดช่องว่างหัวท้าย (สระและวรรณยุกต์ไทยนับ 1 ต่อ 1 ตัว)
- ชื่อไฟล์ในตารางเป็นรูปแบบจำลอง `a<cola>_f<fanta>_s<sprite>` · ค่าในวงเล็บคือ T หรือ N ของไฟล์นั้น

### 2.1 กติกากลาง G1–G12

| รหัส | เรื่อง | กติกา | ค่าขอบ 3 จุด (ต่ำกว่าเส้น · เท่ากับเส้น · สูงกว่าเส้น) |
|---|---|---|---|
| **BR-G1** | ขนาดชุด | ชุดละ 1–30 รายการ · นอกช่วงปฏิเสธทั้งชุด (`400`) | • **เส้นล่าง 1:** 0 รายการ → ปฏิเสธ · 1 → รับ · 2 → รับ<br>• **เส้นบน 30:** 29 → รับ · 30 → รับ · 31 → ปฏิเสธทั้งชุด |
| **BR-G2** | ขนาดและชนิดรายการ | ภาพ JPG หรือ PNG ไม่เกิน 5 MB = 5 × 1024 × 1024 = **5,242,880 ไบต์** ต่อภาพ · ชนิดตรวจจากนามสกุล `.jpg` `.jpeg` `.png` **และ** MIME ที่เบราว์เซอร์ส่งต้องไม่ระบุชนิดอื่น (เช่น ชื่อ `.jpg` แต่ MIME `image/gif` หรือ `text/plain` → ปฏิเสธ) · ไฟล์ 0 ไบต์ปฏิเสธ · มีรายการใดผิด ปฏิเสธทั้งชุด (`400`) · (กติกาข้อความ 1–500 ตัวอักษรของโจทย์กลางใช้กับแทร็กที่ส่งข้อความ ไม่ใช้กับข้อนี้เพราะรายการเป็นภาพ) | • **เส้นขนาด 5,242,880 ไบต์:** 5,242,879 ไบต์ → รับ · 5,242,880 ไบต์ → รับ · 5,242,881 ไบต์ (มากกว่า 1 ไบต์) → ปฏิเสธทั้งชุด<br>• **ชนิด:** `.jpg`/`.jpeg` → รับ · `.png` → รับ · `.gif` (หรือ `.pdf` `.txt`) ในชุด → ปฏิเสธทั้งชุด |
| **BR-G3** | งานด่วน | ติ๊ก "ด่วน" ได้ทั้งชุด · ชุดด่วนมีได้ไม่เกิน 5 รายการ (`400` เมื่อเกิน) | • **เส้น 5:** ชุดด่วน 4 รายการ → รับ · 5 → รับ · 6 → ปฏิเสธทั้งชุด |
| **BR-G4** | ลำดับ 4 : 1 | หยิบรายการด่วนก่อนปกติ · เมื่อมีรายการปกติรอ (`QUEUED`) หยิบด่วนติดกันได้ไม่เกิน 4 รายการ รายการถัดไปต้องเป็นปกติ · ในกลุ่มเดียวกันเรียงตามเวลาที่รับ (`items.id`) · วัดจาก `data-seq` | • **เส้น 4 (มีปกติรอ):** ด่วนติดกัน 3 → ถัดไปเป็นด่วนได้ · ด่วนติดกัน 4 → ถัดไปต้องเป็นปกติ · ด่วนติดกัน 5 → ห้ามเกิดขณะมีปกติรอ<br>• **ไม่มีปกติรอ:** ด่วนติดกันกี่รายการก็ได้ (เช่น ด่วน 6 รายการได้ `data-seq` 1–6 ติดกัน)<br>• **V9:** ปกติ 10 + ด่วน 5 + 5 → ด่วนทุกรายการได้ `data-seq` น้อยกว่าปกติรายการที่ 3 |
| **BR-G5** | ลองซ้ำ 3 ครั้ง | รายการที่ไม่สำเร็จ (HTTP ไม่ใช่ 200 · เกิน 60 วินาที · เชื่อมต่อไม่ได้ · คำตอบอ่านไม่ได้) ถูกส่งรวมไม่เกิน 3 ครั้ง · ไม่สำเร็จครบ 3 ครั้ง → `ERROR` ไม่มีครั้งที่ 4 · ผู้ส่งงานส่งรูปนั้นใหม่ได้เป็นรายการใหม่ | • **เส้น 3 ครั้ง:** ล้มเหลว 1 ครั้งแล้วครั้งที่ 2 สำเร็จ → ได้ผลตามปกติ `data-attempts=2` · ล้มเหลว 2 ครั้งแล้วครั้งที่ 3 สำเร็จ → ได้ผลตามปกติ `data-attempts=3` (`fail2`) · ล้มเหลว 3 ครั้ง → `ERROR` `data-attempts=3` (`poison`)<br>• **เส้นเวลา 60 วินาที:** ตอบ HTTP 200 ที่ 59 วินาที → สำเร็จ · ครบ 60 วินาทียังไม่ได้คำตอบ → ยกเลิกคำขอ (นับว่าเกินเวลา) · 61 วินาที → ไม่สำเร็จ |
| **BR-G6** | เพดาน 429 | P = จำนวนรายการ **ปกติ** ที่ `QUEUED` + `PROCESSING` ทั้งระบบ (ทั้ง 2 เขต) · ชุดปกติขนาด n ถูกรับเมื่อ P + n ≤ 200 · เกินแล้วปฏิเสธทั้งชุดด้วย `429` และ `Retry-After = max(60, ⌈(P + n − 200) ÷ 8⌉ × 60)` วินาที · ชุดด่วนไม่ถูกนับและไม่ถูกปฏิเสธด้วยกติกานี้ | • **เส้น 200:** P + n = 199 → รับ · 200 → รับ · 201 → `429` และ `Retry-After: 60`<br>• **เส้นกลุ่มของ `Retry-After`:** P + n = 208 (เกิน 8) → 60 · 209 (เกิน 9) → 120 · 216 → 120 · 217 → 180<br>• **ชุดด่วน:** P = 200 แล้วส่งด่วน 5 รายการ → รับ |
| **BR-G7** | ลำดับสถานะ | เข้าหลายเงื่อนไข ใช้สถานะที่สำคัญที่สุด `INVALID` > `ALERT` > `WARN` > `OK` | (ไม่มีตัวเลขของตัวเอง) ตัวอย่าง: `a0_f0_s0` (R4 + R2) → `INVALID` · `a30_f15_s1` (T 46 · N 1: R4 + R3) → `INVALID` · `a4_f4_s1` (T 9 · N 1: R1 `ALERT` + R3 `WARN`) → `ALERT` · `a12_f12_s1` (R1 `OK` + R3 `WARN`) → `WARN` |
| **BR-G8** | การแก้ผล | ผู้ตรวจทาน (`reviewer1`) เท่านั้น · เหตุผลยาว ≥ 10 ตัวอักษร · เก็บสถานะเดิม ผู้แก้ และเวลา · แก้ได้เฉพาะรายการที่ได้ `OK` `WARN` `ALERT` `INVALID` (`ERROR` และรายการที่ยังไม่เสร็จ → `409`) | • **เส้น 10 ตัวอักษร:** 9 ตัวอักษร (`นับขวดผิด`) → ปฏิเสธ (`override-error`) · 10 (`นับขวดพลาด`) → รับ · 11 (`นับขวดขาดไป`) → รับ<br>• ช่องว่างหัวท้ายไม่นับ: `"  นับขวดผิด  "` (13 ตัวก่อนตัด · 9 หลังตัด) → ปฏิเสธ |
| **BR-G9** | อัตราปกติรายวัน | `OK ÷ (OK + WARN + ALERT) × 100` ปัดครึ่งขึ้นทศนิยม 1 ตำแหน่ง · ใช้สถานะหลังการแก้ผล · ไม่นับ `INVALID` และ `ERROR` · ตัวหาร 0 แสดง `NA` · วันของรายการคือวันที่ส่งตามเวลา Asia/Bangkok · คิดแบบจำนวนเต็ม `tenths = ⌊(2 × 1000 × OK + D) ÷ (2 × D)⌋` เมื่อ D = OK + WARN + ALERT | • **เส้นการปัด (ตำแหน่งที่ 2 = 5):** D = 10,000 · OK 5,994 (59.94) → `59.9` · OK 5,995 (59.95) → `60.0` · OK 5,996 (59.96) → `60.0`<br>• **ตัวหาร:** D = 0 (มีแต่ `INVALID`/`ERROR`) → `NA` · D = 1 (OK 1) → `100.0`<br>• ตัวอย่างชุดเล็ก: 1 ÷ 16 = 6.25 → `6.3` (ปัดครึ่งขึ้น ไม่ใช่ปัดเลขคู่) · 1 ÷ 12 = 8.33… → `8.3` · 2 ÷ 3 = 66.66… → `66.7` |
| **BR-G10** | สีแดงในรายงาน | อัตราปกติ **ต่ำกว่า 60.0** (เกณฑ์ของโจทย์ 10) → `data-alert="red"` · เทียบ `tenths < 600` · `NA` ไม่แดง | • **เส้น 60.0:** 59.9 (OK 82 จาก D 137) → `red` · 60.0 (OK 3 จาก D 5) → `none` · 60.1 (OK 83 จาก D 138) → `none` |
| **BR-G11** | ไฟล์ CSV | ปุ่ม `report-export-csv` ดาวน์โหลดรายงานของวันที่เลือก · คอลัมน์ตามลำดับ `date,unit,total,ok,warn,alert,invalid,error,ok_rate` · 1 บรรทัดต่อเขต | (ไม่มีตัวเลขขอบ) ลำดับคอลัมน์ตรง 9 ช่อง · `total = ok + warn + alert + invalid + error` · ตัวเลขตรงกับ `report-row` |
| **BR-G12** | สิทธิ์ | พนักงานขาย (`staff1`/`U1` · `staff2`/`U2`): ส่งงานและดูผลของเขตตัวเอง · หัวหน้าเขตขาย (`reviewer1`): ดูทุกเขต แก้ผล ดูรายงานและ CSV · เจ้าหน้าที่ไอที (`admin1`): ดู `/telemetry` อย่างเดียว | (ไม่มีตัวเลขขอบ) `staff2` ไม่เห็นรายการ `U1` · `admin1` ส่งงานหรือแก้ผล → `403`/กลับ `/login` · `staff1` เปิด `/telemetry` → กลับ `/login`/`403` |

### 2.2 กติกาเฉพาะโจทย์ 10 (R1–R4) · ค่าขอบตามตารางของไฟล์โจทย์

| รหัส | เรื่อง | เงื่อนไข → สถานะ | ค่าขอบ 3 จุด (ต่ำกว่าเส้น · เท่ากับเส้น · สูงกว่าเส้น) |
|---|---|---|---|
| **BR-R1** | สต็อกรวม | T ≥ 20 → `OK` · 10 ≤ T ≤ 19 → `WARN` · T < 10 → `ALERT` | • **เส้น T = 20:** `a7_f6_s6` (T 19) → `WARN` · `a8_f6_s6` (T 20) → `OK` · `a9_f6_s6` (T 21) → `OK`<br>• **เส้น T = 10:** `a3_f3_s3` (T 9) → `ALERT` · `a4_f3_s3` (T 10) → `WARN` · `a5_f3_s3` (T 11) → `WARN` |
| **BR-R2** | ยี่ห้อหมด | N = 0 → `ALERT` | • **เส้น N = 1:** `a12_f12_s0` (N 0) → `ALERT` · `a12_f12_s1` (N 1) → `WARN` · `a12_f12_s2` (N 2) → `WARN` |
| **BR-R3** | ยี่ห้อใกล้หมด | N = 1 หรือ N = 2 → อย่างน้อย `WARN` | • **เส้น N = 3:** `a12_f12_s2` (N 2) → `WARN` · `a12_f12_s3` (N 3) → `OK` · `a12_f12_s4` (N 4) → `OK`<br>• จุดล่างของช่วง: `a12_f12_s1` (N 1) → `WARN` |
| **BR-R4** | ภาพใช้ไม่ได้ | T = 0 หรือ T > 45 → `INVALID` | • **เส้น T = 45:** `a20_f18_s6` (T 44) → `OK` · `a20_f19_s6` (T 45) → `OK` · `a20_f20_s6` (T 46) → `INVALID`<br>• **เส้น T = 1:** `a0_f0_s0` (T 0) → `INVALID` · `a1_f0_s0` (T 1) → `ALERT` (R1 · R2) · `a1_f1_s0` (T 2) → `ALERT` (R1 · R2) |

**ลำดับการคิดใน `lib/rules.ts`** (ผลเท่ากับการคิดทุกกติกาแล้วเลือกตาม G7)

1. T = 0 หรือ T > 45 → `INVALID` (R4)
2. N = 0 หรือ T < 10 → `ALERT` (R2 · R1)
3. T ≤ 19 หรือ N ≤ 2 → `WARN` (R1 · R3)
4. นอกนั้น → `OK`

---

## 3. Non-Functional Requirements (NFR · 9 ข้อ)

| รหัส | หมวด | ข้อกำหนดและตัวเลข |
|---|---|---|
| **NFR-01** | Serving SLO | ทุกขั้นผู้ใช้พร้อมกัน N (1, 2, 4, 8, 16, 32, 48, 64, 96, 128, 192, 256 · closed-loop think time 0 · warm-up 10 วินาที + วัด 60 วินาที · ยิงที่ `http://127.0.0.1:8080` · timeout 60 วินาทีต่อคำขอ) ผ่าน SLO เมื่อ **p95 ของ `latency_ms` ≤ 1,000 ms** (nearest-rank บนคำขอที่สำเร็จ · `latency_ms` = `t_end` − `t_start`) **และ error rate < 1%** · ภาพที่ยิงเป็น 1920 × 1080 จากชุดวัดผลลับโดยไม่ย่อก่อนส่ง |
| **NFR-02** | คุณภาพของโมเดล | บนชุดวัดผลลับ 200 ภาพ: `status_agreement` ของโมเดลที่เทรน **≥ 80.0** และ `status_agreement` ของโมเดลที่เทรน − ของ Baseline (checkpoint จบ epoch ที่ 3 ของการเทรนเดียวกัน) **≥ 5.0** · ปัดทศนิยม 1 ตำแหน่ง · `answer` เป็น `null` นับว่าสถานะไม่ตรง · ใช้ `conf_threshold` และ `imgsz` เดียวกันทั้ง 2 รุ่น |
| **NFR-03** | ความพร้อมใช้งานและ Failover | ระบบแบบที่ 3 (NGINX `least_conn` · `proxy_next_upstream error timeout non_idempotent` · `max_fails=1 fail_timeout=10s`) หยุด process ของกลุ่ม GPU 1 (พอร์ต `82xx`) ทั้งหมดที่วินาทีที่ 30 ของการทดสอบ 90 วินาที ด้วยผู้ใช้ N_f = max(1, ⌊ความจุของแบบที่ 3 × 0.5⌋) แล้ว **error ของช่วง [40, 90) = 0** · โหมดจำลอง: `docker compose stop mock-ai-1` → รอ 10 วินาที → ส่ง 20 รายการ → ไม่มี `ERROR` ครบ 20 |
| **NFR-04** | เวลาเปิดระบบและความเร็วโหมดจำลอง | `cd hw/app && cp .env.example .env && docker compose up -d --build` แล้ว `GET http://127.0.0.1:3430/api/health` ตอบ `200 {"status":"ok"}` **ภายใน 600 วินาที** โดยไม่แก้ไฟล์ใด · ชุด 30 รายการได้สถานะสุดท้ายครบ **ภายใน 60 วินาที** (`MOCK_DELAY_MS=200` · `DISPATCH_CONCURRENCY=16`) |
| **NFR-05** | ความปลอดภัย | ทุกคำขอจาก Dispatcher ไป NGINX มี `Authorization: Bearer <AI_API_KEY>` (NGINX ตอบ `401` เมื่อไม่ตรง) · key อยู่ใน `.env` ฝั่ง server เท่านั้น ไม่ส่งถึงเบราว์เซอร์ ไม่แสดงใน UI หรือ log · ไม่ commit `.env` · API key · token · รหัสผ่านจริง · storage state ลง repository ทุก branch (มีได้เฉพาะ `.env.example` ที่เป็นค่าจำลอง) · ไฟล์ NGINX ที่ commit ไม่มี key จริง (โหมดจำลอง: template มี `${AI_API_KEY}` ที่ image `nginx` แทนค่าจาก env ตอนเริ่ม container · โหมด GPU: `nginx*.conf` ใช้ `include /etc/nginx/hw_api_key.conf` ที่สร้างด้วย `cluster.sh apikey` และไม่ commit) · รหัสผ่านเก็บเป็น scrypt hash · cookie `HttpOnly` + `SameSite=Lax` · API ทดสอบเปิดเฉพาะ `ENABLE_TEST_API=1` และต้องมี `X-Test-Key` · ภาพของชุดวัดผลลับไม่ออกนอกเครื่องที่เช่า |
| **NFR-06** | เขตเวลาและรูปแบบเวลา | วันของรายการ (`submit_date`) และวันเริ่มต้นของ `/report` ใช้เวลา **Asia/Bangkok** · เวลาในไฟล์ผลและล็อกเป็น UTC ISO 8601 ละเอียดถึงมิลลิวินาทีและลงท้าย `Z` (เช่น `2026-12-20T08:15:30.123Z`) · `build-stamp` แสดงเวลา UTC ของเซิร์ฟเวอร์ |
| **NFR-07** | ความถูกต้องและร่องรอยตรวจสอบ | การหยิบงาน (G4) และการรับชุด (G6) ทำใน transaction ที่ล็อก (`FOR UPDATE` · `FOR UPDATE SKIP LOCKED` · `pg_advisory_xact_lock`) ไม่มี race ระหว่าง worker หรือระหว่าง 2 เขต · `overrides` เพิ่มอย่างเดียว · `original_status` ไม่ถูกเขียนทับ · `X-Request-Id` / `X-Upstream` บันทึกตามที่ NGINX ส่ง · ล็อก NGINX ใช้ `log_format hw` ที่ลงท้ายด้วย `hw-7a-u59f6q` เป็นไฟล์เดียวต่อเนื่อง ไม่ตัด ไม่หมุน |
| **NFR-08** | ทำซ้ำได้และไม่รั่ว | seed ทุกไลบรารี = `1561149612` (sha256 ของ nonce `u59f6qdhnzm1` 8 ตัวแรก) · ไม่ใช้ Test Set 216 ภาพหรือชุดวัดผลลับในการเทรน เลือก checkpoint หรือเลือก `conf_threshold` · ช่วง `train` ≤ 60 นาที และ ≥ 10 epoch · ไม่แก้ `recorder.py` · ไฟล์ผลเขียนลง `~/hw/results/` ขณะรัน |
| **NFR-09** | ทดสอบได้ | ทุกหน้ามี `data-testid` และ `data-*` ครบตาม DESIGN.md ส่วนที่ 4 · `/results` แสดง ≥ 300 แถวในหน้าเดียว · กติกาทั้งหมดรวมที่ `hw/app/web/lib/rules.ts` · ผลของ mock กำหนดได้จากชื่อไฟล์ (deterministic) · reset และหยุด/เปิด Dispatcher ได้ผ่าน API ทดสอบ |

---

## 4. ตาราง User Story → Requirement (Traceability)

ทุกเรื่องที่เป็น **Must** (US-01 ถึง US-20) มี Requirement อย่างน้อย 1 ข้อ

| User Story | ระดับ | FR | BR | NFR |
|---|---|---|---|---|
| **US-01** เข้าสู่ระบบแล้วไปหน้าตามบทบาท | Must | FR-01 · FR-12 | BR-G12 | NFR-05 · NFR-09 |
| **US-02** อัปโหลดเป็นชุด 1–30 รูป | Must | FR-02 · FR-03 | BR-G1 | NFR-04 · NFR-07 |
| **US-03** JPG/PNG ≤ 5 MB ผิดปฏิเสธทั้งชุด | Must | FR-02 | BR-G2 | NFR-07 |
| **US-04** ชุดด่วนไม่เกิน 5 รูป | Must | FR-02 · FR-03 | BR-G3 | NFR-07 |
| **US-05** ลำดับด่วน 4 : ปกติ 1 | Must | FR-04 | BR-G4 | NFR-07 · NFR-09 |
| **US-06** ลองซ้ำรวมไม่เกิน 3 ครั้ง | Must | FR-05 | BR-G5 | NFR-03 · NFR-07 |
| **US-07** เพดาน 200 และ HTTP 429 | Must | FR-02 · FR-11 | BR-G6 | NFR-07 |
| **US-08** สต็อกรวม (R1) | Must | FR-06 · FR-16 | BR-R1 · BR-G7 | NFR-02 |
| **US-09** ยี่ห้อหมด (R2) | Must | FR-06 | BR-R2 · BR-G7 | NFR-02 |
| **US-10** ยี่ห้อใกล้หมด (R3) | Must | FR-06 | BR-R3 · BR-G7 | NFR-02 |
| **US-11** ภาพใช้ไม่ได้ (R4) | Must | FR-06 | BR-R4 · BR-G7 | NFR-02 |
| **US-12** ลำดับสถานะ (G7) | Must | FR-06 | BR-G7 | NFR-09 |
| **US-13** ดูผลของเขตตัวเองพร้อมจำนวนขวด | Must | FR-07 · FR-08 · FR-12 | BR-G12 | NFR-09 |
| **US-14** หัวหน้าเขตเห็นทุกเขต | Must | FR-07 · FR-12 | BR-G12 | NFR-09 |
| **US-15** แก้ผลพร้อมเหตุผล | Must | FR-09 · FR-12 | BR-G8 · BR-G12 | NFR-07 |
| **US-16** รายงานรายวันและสีแดง | Must | FR-10 · FR-12 | BR-G9 · BR-G10 | NFR-06 |
| **US-17** CSV | Must | FR-10 | BR-G11 | NFR-09 |
| **US-18** `/telemetry` สำหรับไอทีเท่านั้น | Must | FR-11 · FR-12 | BR-G12 | NFR-05 |
| **US-19** API key และ GPU 2 ใบแทนกันได้ | Must | FR-05 · FR-11 · FR-14 · FR-17 | BR-G5 | NFR-03 · NFR-05 |
| **US-20** ถูก ≥ 80.0 และดีกว่า Baseline ≥ 5.0 | Must | FR-06 · FR-16 · FR-18 | BR-R1 · BR-R2 · BR-R3 · BR-R4 · BR-G7 | NFR-02 · NFR-08 |
| **US-21** เห็นผลแทบทันที | Should | FR-04 · FR-17 · FR-18 | BR-G5 | NFR-01 · NFR-04 |
| **US-22** ประวัติการแก้ผล | Should | FR-08 · FR-09 | BR-G8 | NFR-07 |
| **US-23** กรอบขวดบนภาพ | Could | FR-08 | BR-G12 | NFR-09 |

ความต้องการที่ไม่ได้มาจาก User Story โดยตรงแต่โจทย์กลางบังคับ: FR-13 (`build-stamp` · health) · FR-15 (`BUG_MODE`) · FR-19 (dashboard) · NFR-08 (seed · ห้ามรั่ว)

[p10]: https://github.com/Tuchsanai/Teaching_CWN2026/blob/main/05_Final_Homework/problems/10_coolercheck.md
[readme]: https://github.com/Tuchsanai/Teaching_CWN2026/blob/main/05_Final_Homework/README.md
