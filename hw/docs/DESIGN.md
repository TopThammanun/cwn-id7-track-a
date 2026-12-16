# System Design · CoolerCheck (โจทย์ 10 · แทร็ก A)

**ระบบ:** CoolerCheck — นับขวด 3 ยี่ห้อ (`cola` · `fanta` · `sprite`) จากภาพกล้องในตู้แช่ แล้วบอกว่าตู้ไหนต้องเติม  
**แทร็ก:** A · YOLO11s Fine-tune · FastAPI Micro-batching · NGINX `least_conn` + Passive Failover  
**เลขผู้สอบ:** 7 · **nonce:** `u59f6qdhnzm1` · **SEED:** `1561149612` · **ป้ายเครื่อง (`STUDENT_TAG`):** `hw-7a-u59f6q`  
**อ้างอิง:** [REQUIREMENTS.md](REQUIREMENTS.md) · [USER-STORIES.md](USER-STORIES.md) · [TEST-DATA.md](TEST-DATA.md) · [โจทย์ 10][p10] · [โจทย์กลาง][readme]

สารบัญ: 1 Architecture · 2 ER · 3 Sequence · 4 State · 5 API contract Dispatcher ↔ NGINX · 6 NGINX · 7 Outbox และ Dispatcher (G3–G6) · 8 การคิดสถานะและการแก้ผล · 9 Telemetry · 10 รายงาน · 11 โหมดจำลองกับโหมด GPU · 12 ความปลอดภัย · 13 ข้อกำหนดของเว็บเพื่อการตรวจ (5 ส่วน) · 14 โครงซอร์สโค้ด · 15 การตีความที่เลือก

---

## 1. สถาปัตยกรรม (Architecture · Mermaid 1/4)

ระบบมี 2 ฝั่งที่คุยกันด้วย HTTP โดยตรง **ไม่มีโบรกเกอร์ข้อความ**

1. **เครื่องเรา** (`hw/app/docker-compose.yml`): `web` (Next.js 15 พอร์ต `3430` และ Dispatcher ที่รันใน process เดียวกัน) · `db` (PostgreSQL 16 เป็นทั้งฐานข้อมูลและ Outbox) · โหมดจำลองมี `nginx` · `mock-ai-0` · `mock-ai-1` เพิ่ม
2. **เครื่องที่เช่า 1 โหนด × 2 GPU** (โหมด `AI_MODE=gpu`): NGINX พอร์ต `8080` (พอร์ตเดียวที่เปิดออกอินเทอร์เน็ต) กระจายงานด้วย `least_conn` ไป FastAPI Micro-batching บน GPU 0 (`8101`–`8104`) และ GPU 1 (`8201`–`8204`)

```mermaid
flowchart LR
    subgraph LOCAL["เครื่องเรา · docker compose · hw/app"]
        WEB["web · Next.js 15 · port 3430<br/>pages + API + lib/rules.ts"]
        DISP["Dispatcher · 16 async workers<br/>same Node process · instrumentation.ts"]
        DB[("db · PostgreSQL 16<br/>items = Outbox · pool 40")]
        subgraph MOCK["AI_MODE=mock"]
            MNGX["nginx · port 8080 · template<br/>API key + least_conn + failover"]
            M0["mock-ai-0 · 127.0.0.1:8101<br/>group GPU 0"]
            M1["mock-ai-1 · 127.0.0.1:8201<br/>group GPU 1"]
            MLOG["access log · hw/app/logs/nginx_access.log"]
        end
    end

    subgraph RENT["เครื่องที่เช่า · 1 node x 2 GPU · label hw-7a-u59f6q"]
        GNGX["NGINX · port 8080 · public<br/>API key + least_conn + failover"]
        G0["GPU 0 · FastAPI micro-batch<br/>127.0.0.1:8101-8104"]
        G1["GPU 1 · FastAPI micro-batch<br/>127.0.0.1:8201-8204"]
        GLOG["access log · results/serving/nginx_access.log"]
    end

    USER["Browser / Playwright"] -->|"HTTP 3430 · cookie hw_session"| WEB
    WEB ---|"same process"| DISP
    WEB -->|"INSERT QUEUED · advisory lock 42 (G6)"| DB
    DISP -->|"picker dispatcher_state FOR UPDATE + SKIP LOCKED (G4)"| DB
    DISP -->|"mock · POST /v1/detect · Bearer"| MNGX
    DISP -->|"gpu · POST /v1/detect · Bearer"| GNGX
    MNGX --> M0
    MNGX --> M1
    MNGX -.->|"log_format hw"| MLOG
    GNGX -->|"CUDA_VISIBLE_DEVICES=0"| G0
    GNGX -->|"CUDA_VISIBLE_DEVICES=1"| G1
    GNGX -.->|"log_format hw"| GLOG
```

**หลักการออกแบบ**

- เครื่องที่เช่าเรียกกลับมาหาเครื่องเราไม่ได้ → **Dispatcher เป็นฝ่ายเรียก NGINX เสมอ** (ดึงงานจาก Outbox ใน PostgreSQL แล้วส่ง HTTP ออกไป)
- **กติกาคิดที่เว็บ** ฝั่ง GPU และ mock ส่งกลับเฉพาะผลของโมเดล (`raw.boxes`) · `answer` และสถานะคิดใน `hw/app/web/lib/rules.ts` ชุดเดียวทั้ง 2 โหมด
- สลับโหมดด้วย `.env` เท่านั้น: `AI_MODE` · `AI_BASE_URL` · `AI_API_KEY` · `UPSTREAMS` · `VAST_INSTANCE_ID`
- container `mock-ai-0` และ `mock-ai-1` ใช้ `network_mode: "service:nginx"` จึงฟังที่ `127.0.0.1:8101` และ `127.0.0.1:8201` ใน network namespace ของ `nginx` → upstream ของโหมดจำลองเป็นที่อยู่เดียวกับบนเครื่องที่เช่า และ `X-Upstream` · `data-upstream` · ล็อก NGINX มีรูปแบบเดียวกันทั้ง 2 โหมด · ผลข้างเคียง: เมื่อ restart หรือ recreate `nginx` ต้อง recreate mock ทั้งคู่ด้วย (`docker compose up -d --force-recreate nginx mock-ai-0 mock-ai-1`) เพราะ network namespace เดิมหายไป

**ส่วนประกอบใน `docker-compose.yml`**

| service | image / build | พอร์ต | หน้าที่ |
|---|---|---|---|
| `web` | build `hw/app/web` (Next.js 15 `output: 'standalone'`) | `127.0.0.1:3430` | `start.mjs` ใช้ `db/schema.sql` (idempotent) → seed 4 บัญชี (scrypt) → เริ่ม `server.js` · `instrumentation.ts` เริ่ม Dispatcher เมื่อ `NEXT_RUNTIME === 'nodejs'` |
| `db` | `postgres:16-alpine` | ภายใน | ข้อมูลทั้งหมด + Outbox |
| `nginx` | `nginx:1.27-alpine` + mount `hw/app/nginx/templates/` | `8080` ภายใน | template `default.conf.template` (หัวข้อ 6) · ตรวจ API key · `least_conn` · Failover · `X-Request-Id` · `X-Upstream` · ล็อก `hw/app/logs/` |
| `mock-ai-0` | build `hw/app/mock-ai` · `PORT=8101` | `127.0.0.1:8101` | กลุ่ม GPU 0 ของโหมดจำลอง |
| `mock-ai-1` | build `hw/app/mock-ai` · `PORT=8201` | `127.0.0.1:8201` | กลุ่ม GPU 1 ของโหมดจำลอง |

---

## 2. แบบจำลองข้อมูล (ER Diagram · Mermaid 2/4)

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : "has"
    USERS ||--o{ BATCHES : "submits"
    BATCHES ||--|{ ITEMS : "contains"
    ITEMS ||--o| ITEM_BLOBS : "stores image"
    ITEMS ||--o{ OVERRIDES : "audited by"
    USERS ||--o{ OVERRIDES : "performs"

    USERS {
        int id PK
        text username UK
        text password_hash
        text role
        text unit
    }
    SESSIONS {
        text token PK
        int user_id FK
        timestamptz created_at
    }
    BATCHES {
        bigint id PK
        int user_id FK
        text unit
        boolean urgent
        int item_count
        timestamptz created_at
    }
    ITEMS {
        bigserial id PK
        bigint batch_id FK
        text unit
        boolean urgent
        text item_name
        int position
        text filename
        text content_text
        text status
        text original_status
        bigint seq
        int attempts
        text upstream
        text request_id
        jsonb raw
        jsonb answer
        text reasons
        text error
        text reply
        int ttft_ms
        timestamptz received_at
        date submit_date
        timestamptz picked_at
        timestamptz finished_at
        boolean overridden
    }
    ITEM_BLOBS {
        bigint item_id PK
        bytea data
        text mime
    }
    OVERRIDES {
        bigint id PK
        bigint item_id FK
        text from_status
        text to_status
        text reason
        int user_id FK
        text username
        timestamptz created_at
    }
    DISPATCHER_STATE {
        int id PK
        boolean paused
        bigint seq_counter
        int urgent_streak
    }
    UPSTREAM_STATS {
        text upstream PK
        bigint resp_count
        timestamptz last_resp_at
        timestamptz last_ok_at
        timestamptz last_fail_at
        text last_result
    }
```

| ตาราง | ความหมายของช่องสำคัญ |
|---|---|
| `users` | `role` ∈ `staff` · `reviewer` · `admin` · `unit` = `U1` (`staff1`) · `U2` (`staff2`) · `NULL` (`reviewer1` · `admin1`) |
| `sessions` | `token` สุ่ม 32 ไบต์ ตรงกับ cookie `hw_session` |
| `items` | 1 แถวต่อ 1 ภาพ · `item_name` = ชื่อไฟล์ (ค่า `data-item`) · `position` = ลำดับในชุดเริ่ม 1 · `status` ∈ `QUEUED` `PROCESSING` `OK` `WARN` `ALERT` `INVALID` `ERROR` · `original_status` = สถานะที่ระบบคิดครั้งแรก ไม่ถูกเขียนทับเมื่อแก้ผล · `seq` = ลำดับการหยิบครั้งแรก (`data-seq`) · `attempts` 0–3 · `upstream` / `request_id` = `X-Upstream` / `X-Request-Id` ของครั้งล่าสุดตามที่ได้รับ · `raw` = ก้อน `raw` จาก upstream · `answer` = `{"cola","fanta","sprite"}` หรือ `NULL` · `reasons` = กติกาที่ทำให้ได้สถานะนั้น (เช่น `R2 N=0`) แสดงที่ `/items/<id>` · `submit_date` = วันที่ของ `received_at` ตามเวลา Asia/Bangkok · `content_text` · `reply` · `ttft_ms` เป็นช่องของแทร็ก B (schema เดียวกัน 2 repository) ข้อนี้เป็น `NULL` เสมอ |
| `item_blobs` | ไบต์ของภาพต้นฉบับ (`bytea`) และ `mime` · `item_id` เป็นทั้ง PK และ FK ไป `items.id` |
| `overrides` | ประวัติการแก้ผล **เพิ่มอย่างเดียว** (ไม่มี UPDATE/DELETE จากแอป) |
| `dispatcher_state` | 1 แถว (`id = 1`) · `paused` · `seq_counter` (ค่าล่าสุดของ `seq`) · `urgent_streak` (จำนวนด่วนที่หยิบติดกันล่าสุด) |
| `upstream_stats` | 1 แถวต่อ upstream · `resp_count` = จำนวนคำตอบ HTTP ตั้งแต่ reset (`data-count`) · `last_resp_at` = เวลาที่ upstream นี้ให้คำตอบ HTTP ล่าสุด (สถานะใดก็ได้ ยกเว้น 502/504) · `last_ok_at` = เวลาที่ตอบ `200` ล่าสุด · `last_result` ∈ `ok` `fail` (กติกาในหัวข้อ 9) |

---

## 3. เส้นทางของ 1 ชุด (Sequence Diagram · Mermaid 3/4)

```mermaid
sequenceDiagram
    autonumber
    actor S as พนักงานขาย staff1
    participant W as web Next.js 3430
    participant DB as PostgreSQL Outbox
    participant D as Dispatcher worker
    participant N as NGINX 8080
    participant U as upstream GPU 0 or GPU 1
    actor R as หัวหน้าเขตขาย reviewer1

    S->>W: POST /api/batches (files, urgent)
    W->>W: ตรวจบทบาท staff · G1 1 ถึง 30 · G3 ด่วนไม่เกิน 5 · G2 JPG/PNG ไม่ว่าง ไม่เกิน 5242880 ไบต์
    alt ผิด G1 G2 หรือ G3
        W-->>S: 400 และข้อความใน submit-error (ไม่บันทึกแถวใด)
    else ผ่าน
        W->>DB: BEGIN · pg_advisory_xact_lock(42) · นับ P ถ้าเป็นชุดปกติ
        alt ชุดปกติ และ P + n เกิน 200
            W->>DB: ROLLBACK
            W-->>S: 429 และ Retry-After
        else รับได้
            W->>DB: INSERT batches, items QUEUED, item_blobs แล้ว COMMIT
            W-->>S: 201 และ submit-success
        end
    end
    loop ทุก worker วนจนไม่มีงาน QUEUED
        D->>DB: picker transaction G4 · seq_counter+1 เฉพาะการหยิบครั้งแรก · status PROCESSING
        loop attempt k = attempts+1 ถึง 3 จนกว่าจะสำเร็จ (G5)
            D->>DB: attempts = k ก่อนเรียกทุกครั้ง
            D->>N: POST /v1/detect · Bearer AI_API_KEY · X-Attempt k · timeout 60 s
            N->>U: least_conn (เชื่อมต่อไม่ได้ให้ลอง upstream ถัดไป)
            alt HTTP 200 และอ่าน JSON ได้
                U-->>N: raw.boxes ทุกกรอบ conf ≥ 0.10
                N-->>D: 200 พร้อม X-Request-Id และ X-Upstream
                D->>D: answer จากกรอบ conf ≥ conf_threshold แล้ว rules.ts R1-R4 และ G7
                D->>DB: status = original_status · raw · answer · upstream_stats
            else HTTP อื่น หรือ 502, 504 หรือครบ 60 s
                N-->>D: ไม่สำเร็จ (พร้อม X-Upstream ถ้ามี)
                D->>DB: บันทึก error · upstream_stats · รอ 300 ms ถ้า k น้อยกว่า 3
            end
        end
        opt ไม่สำเร็จครบ 3 ครั้ง
            D->>DB: status = original_status = ERROR · answer = null
        end
    end
    S->>W: GET /results (เฉพาะเขตของตัวเอง · poll ทุก 1 s)
    R->>W: แก้ผลในกล่อง override เฉพาะแถว OK WARN ALERT INVALID (เหตุผลอย่างน้อย 10 ตัวอักษร)
    W->>DB: INSERT overrides · UPDATE items.status (original_status คงเดิม · ERROR ได้ 409)
    R->>W: GET /report และดาวน์โหลด CSV
```

---

## 4. สถานะของ 1 รายการ (State Diagram · Mermaid 4/4)

```mermaid
stateDiagram-v2
    [*] --> QUEUED : รับชุดแล้ว ผ่าน G1 G2 G3 G6
    QUEUED --> PROCESSING : picker G4 ให้ seq เมื่อหยิบครั้งแรก
    PROCESSING --> QUEUED : web เริ่มใหม่ · seq และ attempts คงเดิม
    PROCESSING --> PROCESSING : ครั้งที่ k ไม่สำเร็จ และ k น้อยกว่า 3 · รอ 300 ms แล้วส่งครั้งที่ k+1
    PROCESSING --> ERROR : ไม่สำเร็จครบ 3 ครั้ง G5
    PROCESSING --> INVALID : T เท่ากับ 0 หรือ T มากกว่า 45 R4
    PROCESSING --> ALERT : ไม่เข้า R4 และ N เท่ากับ 0 หรือ T น้อยกว่า 10
    PROCESSING --> WARN : ไม่เข้า ALERT และ T 10 ถึง 19 หรือ N 1 ถึง 2
    PROCESSING --> OK : T 20 ถึง 45 และ N อย่างน้อย 3

    OK --> WARN : override G8
    OK --> ALERT : override G8
    OK --> INVALID : override G8
    WARN --> OK : override G8
    WARN --> ALERT : override G8
    WARN --> INVALID : override G8
    ALERT --> OK : override G8
    ALERT --> WARN : override G8
    ALERT --> INVALID : override G8
    INVALID --> OK : override G8
    INVALID --> WARN : override G8
    INVALID --> ALERT : override G8

    ERROR --> [*] : จบ แก้ผลไม่ได้ ผู้ส่งงานส่งรูปเดิมใหม่เป็นรายการใหม่
```

- ทุกลูกศร `override G8` เปลี่ยนเฉพาะ `items.status` และเพิ่มแถวใน `overrides` · `original_status` คงค่าที่ระบบคิดครั้งแรก
- ไม่มีลูกศร override ออกจาก `QUEUED` · `PROCESSING` · `ERROR`: API แก้ผลตอบ `409` และปุ่ม `override-open` ไม่แสดงในแถวเหล่านั้น
- `PROCESSING --> QUEUED` เกิดตอน Dispatcher เริ่มทำงาน (web เริ่มใหม่): รายการที่ค้าง `PROCESSING` กลับเข้า Outbox · `seq` เดิมคงอยู่ · `attempts` ที่เก็บไว้ก่อนเรียกแต่ละครั้งทำให้งบ 3 ครั้งของ G5 นับต่อจากเดิม
- `POST /api/test/reset` ลบรายการทั้งหมด (ไม่ใช่การเปลี่ยนสถานะ จึงไม่อยู่ในแผนภาพ)

---

## 5. API Contract · Dispatcher ↔ NGINX ↔ upstream

ใช้สัญญาเดียวกันทั้ง `AI_MODE=mock` (NGINX = container `nginx` · `AI_BASE_URL=http://nginx:8080`) และ `AI_MODE=gpu` (NGINX บนเครื่องที่เช่า · `AI_BASE_URL=http://<ip ของเครื่องที่เช่า>:<พอร์ตภายนอกที่ Vast.ai map ไป 8080>`)

### 5.1 Endpoints

| Method และ path | ผู้ตอบ | Auth | หน้าที่ |
|---|---|---|---|
| `POST /v1/detect` | NGINX → upstream ที่ `least_conn` เลือก | `Authorization: Bearer <AI_API_KEY>` | นับขวดของภาพ 1 ภาพ |
| `GET /health` | upstream (`8101`–`8104` · `8201`–`8204` หรือ mock) | — | `{"status": "ok", "model": "...", "gpu": 0}` (`gpu` = เลขกลุ่ม GPU ของ process นั้น) |

### 5.2 Request · `POST /v1/detect`

| ส่วน | ค่า |
|---|---|
| `Authorization` | `Bearer <AI_API_KEY>` · NGINX ตอบ `401` เมื่อไม่มีหรือไม่ตรง และไม่ส่งต่อ |
| `Content-Type` | `application/json` |
| `X-Attempt` | `1` · `2` · `3` = ครั้งที่ส่งของรายการนั้น (G5) · mock ใช้ตัดสินกรณี `fail2` จึงตอบเหมือนกันไม่ว่า `least_conn` จะส่งไป mock ตัวไหน |
| body | `{"id": "<items.id หรือ id ของชุดวัดผลลับ>", "filename": "a9_f7_s5.jpg", "image_b64": "<base64 ของไบต์ JPG/PNG ต้นฉบับ>"}` |
| ขนาด | ภาพ ≤ 5,242,880 ไบต์ → base64 ≈ 7 MB · NGINX `client_max_body_size 32m` |
| timeout | Dispatcher ยกเลิกคำขอด้วย `AbortController` เมื่อครบ **60 วินาที** (นับเป็นไม่สำเร็จตาม G5) |

### 5.3 Response · `200 OK` (`application/json`)

Header ที่ NGINX แนบทุกคำตอบ (`always`): `X-Request-Id: <$request_id 32 ตัวฐาน 16>` · `X-Upstream: <$upstream_addr>` เช่น `127.0.0.1:8201` (เมื่อ NGINX ลองหลายตัวจะเป็น `127.0.0.1:8201, 127.0.0.1:8101`)

```json
{"model": "trained",
 "raw": {"boxes": [{"cls": "coca-cola", "conf": 0.9134, "xyxy": [12, 40, 118, 96]},
                   {"cls": "sprite", "conf": 0.1820, "xyxy": [640, 210, 702, 388]}],
         "conf_threshold": 0.25, "imgsz": 640},
 "width": 1920, "height": 1080, "infer_ms": 11.2}
```

- `raw.boxes` = **ทุกกรอบที่ `conf` ≥ 0.10** · `conf` ทศนิยม 4 ตำแหน่ง · `xyxy` เป็นพิกเซลของภาพต้นฉบับ · `cls` ∈ `coca-cola` `fanta` `sprite`
- `raw.conf_threshold` = ค่าเดียวที่เลือกจาก Validation Set (0.10–0.90) ใช้ตลอดทั้ง Baseline และโมเดลที่เทรน · `raw.imgsz` = ขนาดที่ใช้ย่อภาพ (ฝั่ง AI ย่อเอง)
- upstream **ไม่ส่ง `answer`** · ผู้เรียก (Dispatcher · สคริปต์วัดผล · `loadgen`) คิดเองจาก `raw`

### 5.4 การคิด `answer` จาก `raw` (ใช้สูตรเดียวกันที่เว็บและสคริปต์วัดผล)

```text
answer = {"cola": 0, "fanta": 0, "sprite": 0}
for box in raw.boxes:
    if round(box.conf * 10000) >= round(raw.conf_threshold * 10000):     # เทียบเป็นจำนวนเต็ม
        answer[{"coca-cola": "cola", "fanta": "fanta", "sprite": "sprite"}[box.cls]] += 1
```

ตัวอย่างข้างบน: กรอบ `coca-cola` 0.9134 นับ · กรอบ `sprite` 0.1820 ต่ำกว่า 0.25 ไม่นับ → `{"cola": 1, "fanta": 0, "sprite": 0}` · `cls` อื่นถูกข้าม

### 5.5 รหัสสถานะ

| รหัส | เกิดเมื่อ | Dispatcher ทำอะไร |
|---|---|---|
| `200` + JSON ที่มี `raw.boxes` (array) และ `raw.conf_threshold` (number) | สำเร็จ | คิด `answer` และสถานะ จบรายการ |
| `200` แต่ JSON อ่านไม่ได้ | คำตอบเสีย | นับเป็นไม่สำเร็จ ลองซ้ำ |
| `400` | upstream อ่านภาพหรือ JSON ไม่ได้ | ไม่สำเร็จ ลองซ้ำ |
| `401` | NGINX: ไม่มี key หรือ key ผิด | ไม่สำเร็จ ลองซ้ำ (ครบ 3 ครั้ง → `ERROR`) |
| `413` | body เกิน `client_max_body_size` | ไม่สำเร็จ ลองซ้ำ |
| `500` | inference ล้มเหลว · mock `poison` ทุกครั้ง · mock `fail2` เมื่อ `X-Attempt` ≤ 2 | ไม่สำเร็จ ลองซ้ำ (NGINX ไม่ลอง upstream อื่นเมื่อได้ 500 เพราะ `proxy_next_upstream` ไม่มี `http_500`) |
| `502` · `504` | NGINX ติดต่อ upstream ไม่ได้ทุกตัว · upstream เกินเวลา | ไม่สำเร็จ ลองซ้ำ |
| ไม่มีคำตอบใน 60 วินาที · เชื่อมต่อ NGINX ไม่ได้ | timeout · network | ไม่สำเร็จ ลองซ้ำ |

---

## 6. NGINX

### 6.1 ค่าที่ใช้ (โหมดจำลองและโหมด GPU)

| เรื่อง | ค่า |
|---|---|
| ไฟล์ | โหมดจำลอง: `hw/app/nginx/templates/default.conf.template` (template ของ image `nginx:1.27-alpine` · upstream `ai_backend`) · โหมด GPU: `hw/app/ai/serve/nginx.conf` · `nginx_c1.conf` · `nginx_c2.conf` (upstream `hw_detect` · เริ่มด้วย `cluster.sh`) |
| พอร์ต | `listen 8080` |
| วิธีกระจายงาน | `least_conn` + `zone <ชื่อ upstream> 64k` (ตัวนับ `least_conn` และสถานะ failover ใช้ร่วมกันทุก worker process ของ NGINX) |
| Passive Failover | `proxy_next_upstream error timeout non_idempotent` · ทุก `server` ตั้ง `max_fails=1 fail_timeout=10s` · โหมด GPU เพิ่ม `proxy_next_upstream_tries 0` (ลองได้ทุกตัว) |
| upstream โหมดจำลอง | `127.0.0.1:8101` (`mock-ai-0` = กลุ่ม GPU 0) · `127.0.0.1:8201` (`mock-ai-1` = กลุ่ม GPU 1) |
| upstream โหมด GPU (แบบที่ 3) | `127.0.0.1:8101`–`8104` (GPU 0 · `CUDA_VISIBLE_DEVICES=0`) · `127.0.0.1:8201`–`8204` (GPU 1 · `CUDA_VISIBLE_DEVICES=1`) · จำนวนเท่ากันทั้ง 2 ใบ |
| ขนาด body | `client_max_body_size 32m` |
| header ตอบกลับ | `X-Request-Id $request_id always` · `X-Upstream $upstream_addr always` |
| API key · โหมดจำลอง | template มี `if ($http_authorization != "Bearer ${AI_API_KEY}") { return 401; }` ใน `location /` · image `nginx` แทนค่า `${AI_API_KEY}` จาก environment ของ container (มาจาก `.env`) ตอนเริ่ม container จึงไม่มี key ในไฟล์ที่ commit · `location = /nginx-health` ไม่ตรวจ key |
| API key · โหมด GPU | `nginx*.conf` มี `include /etc/nginx/hw_api_key.conf;` ในบล็อก `http` · ไฟล์นั้นสร้างด้วย `cluster.sh apikey` จาก `$AI_API_KEY` (`chmod 600` · **ไม่ commit** · ตัวอย่างโครงใน `serve/hw_api_key.conf.example`) และเป็น `map $http_authorization $hw_api_key_ok { default 0; "Bearer <key>" 1; }` · `location = /v1/detect` ตรวจ `if ($hw_api_key_ok != 1) { return 401 ...; }` · `cluster.sh` ไม่เริ่ม NGINX ถ้าไม่มีไฟล์นี้ |
| timeout · โหมดจำลอง | `proxy_connect_timeout 2s` (Failover ได้เร็วเมื่อพอร์ตปิด) · `proxy_send_timeout 65s` · `proxy_read_timeout 65s` (ยาวกว่า 60 วินาทีของ Dispatcher จึงไม่ตัดก่อน) |
| timeout · โหมด GPU | `proxy_connect_timeout 2s` · `proxy_send_timeout 60s` · `proxy_read_timeout 60s` |

### 6.2 รูปแบบล็อก (ช่องสุดท้ายเป็นป้ายเครื่องตายตัว)

```nginx
log_format hw '$request_id|$msec|$upstream_addr|$upstream_response_time|$request_time|$status|$request_method|$uri|hw-7a-u59f6q';
access_log /root/hw/results/serving/nginx_access.log hw;     # โหมด GPU
error_log  /root/hw/results/serving/nginx_error.log warn;
add_header X-Request-Id $request_id always;
add_header X-Upstream   $upstream_addr always;
client_max_body_size 32m;
```

โหมดจำลองใช้ `log_format` เดียวกัน แต่เขียนที่ `/var/log/hw/` ใน container ซึ่ง mount ออกมาเป็น `hw/app/logs/nginx_access.log` และ `hw/app/logs/nginx_error.log` · ไฟล์ล็อกเป็นไฟล์เดียวต่อเนื่อง ไม่ตัด ไม่หมุน

### 6.3 แบบการวัด Serving บนเครื่องที่เช่า

| แบบ | ไฟล์ NGINX | upstream | ค่าของ process |
|---|---|---|---|
| `c1` | `nginx_c1.conf` | `127.0.0.1:8101` ตัวเดียว (GPU 0) | `MAX_BATCH=1` (ทีละรูป) |
| `c2` | `nginx_c2.conf` | `127.0.0.1:8101` ตัวเดียว (GPU 0) | เปิด Micro-batching (`MAX_BATCH` > 1 · `MAX_WAIT_MS`) |
| `c3` | `nginx.conf` | `8101`–`8104` + `8201`–`8204` | Micro-batching ทุก process · ค่าเริ่มต้นของบทเรียน 4 process ต่อ GPU · `MAX_BATCH=32` · รอ 5 ms (ค่าที่ใช้จริงรายงานใน `SERVING.md`) |

FastAPI server 1 process ต่อ 1 พอร์ต อ่าน env `MODEL_PATH` · `CONF_THRESHOLD` · `IMGSZ` · `MAX_BATCH` · `MAX_WAIT_MS` · `PORT` · `CUDA_VISIBLE_DEVICES` · คำขอเข้าคิวในตัว process แล้วรวมเป็น batch เมื่อครบ `MAX_BATCH` หรือรอครบ `MAX_WAIT_MS` แล้วเรียก YOLO ครั้งเดียวต่อ batch · ทุกแบบยิงผ่าน `http://127.0.0.1:8080` เพื่อให้มี `request_id` ในล็อก

---

## 7. การออกแบบ Outbox และ Dispatcher (G3 · G4 · G5 · G6)

Outbox = แถวของ `items` ที่ `status = 'QUEUED'` · ไม่มีคิวอื่นนอกฐานข้อมูล · Dispatcher เริ่มใน `instrumentation.ts` (`register()` เมื่อ `NEXT_RUNTIME === 'nodejs'`) แล้วสร้าง worker แบบ async `DISPATCH_CONCURRENCY` ตัว (ค่าเริ่มต้น **16** ทั้งใน `lib/dispatcher.ts` · `docker-compose.yml` และ `.env.example`) ใน process ของ `web` จึงไม่มี service เพิ่มใน compose · pool ของ `pg` มีได้ 40 connection (`lib/db.ts`) พอให้ 16 worker กับคำขอของหน้าเว็บใช้พร้อมกัน

ก่อนเริ่ม worker ตัวแรก Dispatcher สั่ง `UPDATE items SET status = 'QUEUED' WHERE status = 'PROCESSING'` ครั้งเดียว: รายการที่ process เดิมค้างไว้กลับเข้า Outbox โดย `seq` และ `attempts` คงเดิม (หัวข้อ 7.2 · 7.3)

### 7.1 การรับชุดที่ `POST /api/batches` (G1 · G2 · G3 · G6)

ลำดับใน `hw/app/web/app/api/batches/route.ts`

1. ไม่มี session → `401` · บทบาทไม่ใช่ `staff` → `403`
2. อ่าน multipart: `files` (หลายไฟล์) · `urgent` (`true`/`false`)
3. **G1:** `n = files.length` ต้องอยู่ใน 1–30 → ไม่ใช่ `400`
4. **G3:** ถ้า `urgent` และ `n > 5` → `400` (เพดานด่วนอ่านจาก `lib/rules.ts` ไฟล์เดียวกับกติกาอื่น)
5. **G2** (`imageProblem()` ใน `lib/rules.ts`): ทุกไฟล์ต้อง (ก) มีนามสกุล `.jpg` · `.jpeg` · `.png` (ไม่สนตัวพิมพ์ · ไฟล์ไม่มีนามสกุลใช้ MIME แทน) **และ** MIME ที่เบราว์เซอร์ส่งมาต้องไม่ระบุชนิดอื่น (ว่าง · `application/octet-stream` · `image/jpeg` · `image/pjpeg` · `image/png` ผ่าน · เช่น `image/gif` หรือ `text/plain` ปฏิเสธแม้ชื่อลงท้าย `.jpg`) (ข) ไม่ว่าง (0 ไบต์ปฏิเสธ) (ค) `size ≤ 5,242,880` ไบต์ → มีไฟล์ใดผิด `400` ทั้งชุด
6. **G6** (เฉพาะชุดปกติ) ใน transaction เดียวกับการบันทึก:

```sql
BEGIN;
SELECT pg_advisory_xact_lock(42);              -- staff1 กับ staff2 ส่งพร้อมกันได้ทีละคน (ชุดด่วนก็ถือ lock นี้)
SELECT count(*) AS n FROM items
 WHERE NOT urgent AND status IN ('QUEUED', 'PROCESSING');     -- เฉพาะชุดปกติ = P
-- ชุดปกติ: ถ้า P + n > 200  -> ROLLBACK แล้วตอบ 429
--   Retry-After = max(60, ceil((P + n - 200) / 8) * 60)   (จำนวนเต็ม วินาที)
-- ชุดด่วน: ข้ามการนับ ไม่ถูกปฏิเสธด้วยกติกานี้
INSERT INTO batches (user_id, unit, urgent, item_count) VALUES (...) RETURNING id;
INSERT INTO items (batch_id, unit, urgent, item_name, position, filename)
VALUES (...) RETURNING id;      -- 1 แถวต่อไฟล์ ตามลำดับไฟล์ · status 'QUEUED' · attempts 0 · received_at clock_timestamp()
                                -- · submit_date (now() AT TIME ZONE 'Asia/Bangkok')::date มาจากค่า DEFAULT ของตาราง
INSERT INTO item_blobs (item_id, mime, data) VALUES (...);   -- mime จากนามสกุล: .png -> image/png · นอกนั้น image/jpeg
COMMIT;                                        -- 201 {batchId, items, urgent} แล้วปลุก Dispatcher
```

- ผิดข้อใดไม่มีแถวใดถูกบันทึก (ตรวจ G1–G3 ก่อนเปิด transaction · G6 ROLLBACK ทั้งก้อน)
- ข้อความเหตุผลส่งกลับเป็น JSON `{"error": "..."}` หน้า `/submit` แสดงใน `submit-error` · `429` ตั้ง header `Retry-After` และแสดงจำนวนวินาทีใน `submit-error`
- ตัวอย่าง `Retry-After`: P + n = 201 → 60 · 208 → 60 · 209 → 120 · 217 → 180

### 7.2 G4 · picker ลำดับด่วน 4 : ปกติ 1

worker ทุกตัวหยิบงานด้วย transaction นี้ (`pickNext()` ใน `lib/dispatcher.ts`) · `FOR UPDATE` ที่แถว `dispatcher_state` ทำให้ picker ทำทีละตัว จึงได้ `seq` และ `urgent_streak` ที่เรียงแน่นอนแม้มี 16 worker

```sql
BEGIN;
SELECT paused, urgent_streak
  FROM dispatcher_state WHERE id = 1 FOR UPDATE;           -- ถ้า paused -> COMMIT แล้วรอ (สูงสุด 250 ms หรือจนมีงานใหม่ปลุก)
SELECT DISTINCT ON (urgent) id, urgent
  FROM items WHERE status = 'QUEUED'
 ORDER BY urgent, id;                                       -- คำสั่งเดียว (snapshot เดียว): ด่วนที่เก่าที่สุด 1 แถว + ปกติที่เก่าที่สุด 1 แถว
-- ไม่มีทั้งคู่ -> COMMIT แล้วรอ
-- take_urgent = มีด่วน AND (urgent_streak < 4 OR ไม่มีปกติ) · $id = id ของหัวแถวกลุ่มที่เลือก
SELECT seq FROM items
 WHERE id = $id AND status = 'QUEUED'
   FOR UPDATE SKIP LOCKED;                                  -- ไม่ได้แถว -> COMMIT แล้ววนใหม่
-- เฉพาะเมื่อ seq IS NULL (หยิบครั้งแรก):
UPDATE dispatcher_state
   SET seq_counter = seq_counter + 1,
       urgent_streak = $take_urgent ? urgent_streak + 1 : 0
 WHERE id = 1 RETURNING seq_counter;                        -- = seq ใหม่
UPDATE items SET status = 'PROCESSING', seq = $seq, picked_at = now()
 WHERE id = $id RETURNING id, filename, urgent, seq, attempts;
COMMIT;                                                      -- ส่ง HTTP นอก transaction
```

- ด่วนติดกัน 3 (`urgent_streak = 3`) → ยังเลือกด่วนได้ · ด่วนติดกัน 4 และมีปกติรอ → ต้องเลือกปกติ แล้ว `urgent_streak` กลับเป็น 0 · ไม่มีปกติรอ → เลือกด่วนต่อได้ไม่จำกัด
- `seq_counter` และ `urgent_streak` เปลี่ยน **เฉพาะการหยิบครั้งแรก** ของรายการ (`seq IS NULL`) · รายการที่ถูกคืนเข้า Outbox ตอน web เริ่มใหม่ถูกหยิบอีกครั้งด้วย `seq` เดิม ไม่ได้เลขใหม่และไม่นับในลำดับด่วนติดกัน · การลองซ้ำของ G5 อยู่ใน worker เดิม ไม่หยิบใหม่
- เลข generation ในหน่วยความจำถูกอ่านขณะถือ lock ของ `dispatcher_state` แล้วติดไปกับงาน: reset (หัวข้อ 7.5) เพิ่มเลขนี้ภายใต้ lock เดียวกัน ผลของงานที่หยิบก่อน reset จึงไม่ถูกนับใน `upstream_stats`
- ตัวอย่าง V9 (หยุด → ปกติ 10 · ด่วน 5 + 5 → เปิด): `data-seq` 1–4 ด่วน · 5 ปกติ · 6–9 ด่วน · 10 ปกติ · 11–12 ด่วน · 13–20 ปกติ → ด่วนทุกรายการได้ `seq` ≤ 12 ก่อนปกติรายการที่ 3 (`seq` 13)

### 7.3 G5 · ลองซ้ำในตัว worker รวมไม่เกิน 3 ครั้ง

```text
for k in (attempts + 1) .. 3:                     # attempts = ค่าที่เก็บไว้ในแถว (0 สำหรับรายการใหม่)
    UPDATE items SET attempts = k WHERE id = $id  # เก็บก่อนเรียกทุกครั้ง
    res = POST AI_BASE_URL/v1/detect   headers: Authorization Bearer, X-Attempt: k   timeout 60 s
    อัปเดต upstream_stats จาก X-Upstream (หัวข้อ 9) · เก็บ X-Request-Id และ X-Upstream ลง items
    if res.status == 200 and JSON มี raw.boxes (array ของ {cls: string, conf: number}) และ raw.conf_threshold (number):
        answer = count(raw) · status, reasons = rules(answer)
        UPDATE items SET raw, answer, reasons, status = original_status = status, error = NULL, finished_at = now()
        return
    UPDATE items SET error = 'attempt k: <สาเหตุ>'
    if k < 3: sleep 300 ms
UPDATE items SET status = 'ERROR', original_status = 'ERROR', answer = NULL, finished_at = now()
```

- ไม่มีครั้งที่ 4 · `data-attempts` ไม่เกิน 3 · ล้มเหลวของรายการหนึ่งไม่ทำให้ worker หยุด รายการอื่นในชุดจึงได้ผลครบ
- งบ 3 ครั้งอยู่รอดการ restart ของ web: `attempts` ถูกเก็บก่อนเรียกทุกครั้ง และรายการที่ค้าง `PROCESSING` กลับเป็น `QUEUED` ตอนเริ่ม → เมื่อถูกหยิบอีกครั้ง loop เริ่มที่ `attempts + 1` · ถ้าใช้ครบ 3 ไปแล้ว loop ไม่เรียกอีกเลยและจบที่ `ERROR` ทันที
- `fail2` (mock ตอบ 500 เมื่อ `X-Attempt` ≤ 2) → สำเร็จที่ k = 3 → `data-attempts=3` · `poison` → `ERROR` `data-attempts=3`
- ผู้ส่งงานส่งรูปเดิมใหม่ได้ด้วยการอัปโหลดเป็นชุดใหม่ → ได้รายการใหม่ `attempts` เริ่ม 0

### 7.4 G6 · เพดาน 200 รายการปกติ

อยู่ในหัวข้อ 7.1 ขั้น 6 · P นับทั้ง `QUEUED` และ `PROCESSING` ของรายการปกติทั้ง 2 เขต · `pg_advisory_xact_lock(42)` ทำให้การนับ P กับการ INSERT เป็นก้อนเดียว 2 คำขอพร้อมกันจึงไม่ผ่านเพดานร่วมกันเกิน 200 · `telemetry-pending` แสดงค่า P เดียวกันนี้

### 7.5 API ทดสอบ

| API | ทำอะไร |
|---|---|
| `POST /api/test/dispatcher` `{"paused": true}` / `{"paused": false}` | `UPDATE dispatcher_state SET paused = $1 WHERE id = 1` · picker อ่านค่านี้ทุกรอบ |
| `POST /api/test/reset` | transaction เดียวตามลำดับ: ① `SELECT pg_advisory_xact_lock(42)` (กันการรับชุดพร้อมกัน) ② `SELECT 1 FROM dispatcher_state WHERE id = 1 FOR UPDATE` (picker ทุกตัวรอ · ลำดับ lock เดียวกับ picker และ API แก้ผล จึงไม่เกิด deadlock) ③ เพิ่มเลข generation ในหน่วยความจำ (งานที่หยิบก่อนหน้านี้ถือเลขเก่า ผลไม่ถูกนับใน `upstream_stats`) ④ `TRUNCATE items, batches, overrides, item_blobs, upstream_stats` (ไม่ restart ลำดับ `id` worker ที่ค้างอยู่จึงแตะแถวใหม่ไม่ได้) ⑤ `UPDATE dispatcher_state SET paused = false, seq_counter = 0, urgent_streak = 0` · คงตาราง `users` |

ทั้ง 2 API เปิดเมื่อ `ENABLE_TEST_API=1` (นอกนั้น `404`) และต้องมี header `X-Test-Key: hw-test-key` (ค่าจาก env `TEST_KEY`) ไม่ตรง → `403` · body ของ `/api/test/dispatcher` ต้องเป็น `{"paused": <boolean>}` ไม่เช่นนั้น `400`

---

## 8. การคิดสถานะและการแก้ผล

### 8.1 `hw/app/web/lib/rules.ts` (แหล่งเดียวของกติกา)

T = `cola` + `fanta` + `sprite` · N = min(`cola`, `fanta`, `sprite`)

| ขั้น | เงื่อนไข | สถานะ | กติกา |
|---|---|---|---|
| 1 | T = 0 หรือ T > 45 | `INVALID` | R4 |
| 2 | N = 0 หรือ T < 10 | `ALERT` | R2 · R1 |
| 3 | 10 ≤ T ≤ 19 หรือ N ∈ {1, 2} | `WARN` | R1 · R3 |
| 4 | นอกนั้น (20 ≤ T ≤ 45 และ N ≥ 3) | `OK` | R1 |

ลำดับขั้นคือ G7 (`INVALID` > `ALERT` > `WARN` > `OK`) · ไฟล์เดียวกันเก็บเพดานด่วนของ G3 และอ่าน `BUG_MODE` (รายละเอียดใน `BUGS-SECRET.md`) · หน้าเว็บไม่ฝังตัวเลขกติกาไว้ฝั่ง client

### 8.2 การแก้ผล (G8)

- ผู้มีสิทธิ์: `reviewer` เท่านั้น (ปุ่ม `override-open` แสดงเฉพาะ `reviewer1` · API ของบทบาทอื่นตอบ `403` · ไม่มี session `401`)
- แก้ได้เฉพาะรายการที่สถานะปัจจุบันเป็น `OK` `WARN` `ALERT` `INVALID`: ปุ่ม `override-open` แสดงเฉพาะแถวเหล่านี้ · API ตอบ `409` เมื่อรายการยัง `QUEUED`/`PROCESSING` และ **`409` เมื่อเป็น `ERROR`** (ไม่มีผลของโมเดลให้ตัดสิน ต้องส่งรูปใหม่) · ไม่พบรายการ `404`
- `POST /api/items/<id>/override` body `{"status": "...", "reason": "..."}`: body ไม่ใช่ JSON หรือ `status`/`reason` ไม่ใช่สตริง JSON → `400` · `status` ต้องเป็น `OK` `WARN` `ALERT` `INVALID` (ไม่เช่นนั้น `400`)
- กล่องโต้ตอบ: `override-dialog` · `override-status` (`<select>` ของ `OK` `WARN` `ALERT` `INVALID`) · `override-reason` · `override-submit` · `override-error`
- ตรวจ `[...reason.trim()].length >= 10` (นับ Unicode code point หลังตัดช่องว่างหัวท้าย) · ไม่ผ่าน → `400` และแสดงใน `override-error` ไม่เปลี่ยนอะไร
- ผ่าน → transaction เดียว: `SELECT status FROM items WHERE id = $1 FOR UPDATE` → `INSERT INTO overrides (item_id, from_status, to_status, reason, user_id, username)` (`reason` เก็บหลังตัดช่องว่าง · `created_at` = `now()`) แล้ว `UPDATE items SET status = $to, overridden = true` · ไม่แตะ `original_status`
- ประวัติแสดงที่ `/items/<id>` เรียงตามเวลา

---

## 9. Telemetry (`/telemetry`)

**ที่มาของข้อมูล:** `recordUpstream()` ใน `lib/telemetry.ts` อ่าน `X-Upstream` ของทุกคำตอบที่ Dispatcher ได้จาก NGINX · แยกค่าด้วยเครื่องหมายจุลภาค (และ ` : ` ที่ NGINX ใช้คั่นกลุ่ม) แล้ว **ใช้เฉพาะค่าที่เป็นรูป `host:port`** (ค่าอื่น เช่น ชื่อกลุ่ม upstream ที่ NGINX ใส่เมื่อไม่มีตัวใดให้ลอง ถูกข้าม)

- ทุกที่อยู่ **ยกเว้นตัวสุดท้าย** = NGINX ติดต่อไม่ได้แล้วข้ามไป → `last_fail_at = now()` · `last_result = 'fail'` (ไม่นับคำตอบ)
- ที่อยู่ **ตัวสุดท้าย**:
  - HTTP `200` → `resp_count + 1` · `last_resp_at = now()` · `last_ok_at = now()` · `last_result = 'ok'`
  - HTTP สถานะอื่นที่ไม่ใช่ `502`/`504` (เช่น `500` ของ `poison`/`fail2` · `400`) → upstream ตอบจริงจึง `resp_count + 1` · `last_resp_at = now()` แต่คำขอไม่สำเร็จ → `last_fail_at = now()` · `last_result = 'fail'`
  - `502` หรือ `504` (NGINX ติดต่อตัวนั้นไม่ได้หรือหมดเวลา) → `last_fail_at = now()` · `last_result = 'fail'` · **ไม่นับ** คำตอบและไม่แตะ `last_resp_at`
- คำตอบที่ไม่มี `X-Upstream` (เช่น `401` จาก NGINX เอง หรือเชื่อมต่อ NGINX ไม่ได้) และงานที่หยิบก่อน reset (generation เก่า) ไม่เปลี่ยน `upstream_stats`

**กติกา `up` / `down` ของ `upstream-row`**

| ช่อง | ค่า |
|---|---|
| แถวที่แสดง | ทุกที่อยู่ใน env `UPSTREAMS` (โหมดจำลอง `127.0.0.1:8101,127.0.0.1:8201` · โหมด GPU 8 ที่อยู่) แสดงเสมอแม้ยังไม่มีคำขอ · รวมกับที่อยู่อื่นที่มีใน `upstream_stats` · เรียงตามชื่อ |
| `data-upstream` | ค่าเดียวกับ `X-Upstream` เช่น `127.0.0.1:8101` |
| `data-count` | `resp_count` ตั้งแต่ reset ล่าสุด |
| `data-state` | `down` เมื่อ (ก) ผลล่าสุดเป็นความล้มเหลว (`last_result = 'fail'`) หรือ (ข) upstream นี้ไม่มีคำตอบ HTTP ใน 30 วินาทีล่าสุด (`last_resp_at` ว่างหรือเก่ากว่า now − 30 s) ขณะที่ upstream อื่นอย่างน้อย 1 ตัวมีคำตอบ HTTP ใน 30 วินาทีล่าสุด · นอกนั้น `up` |

`telemetry-pending` = `SELECT count(*) FROM items WHERE NOT urgent AND status IN ('QUEUED','PROCESSING')` (ค่า P ของ G6) · หน้า `/telemetry` เรียก `GET /api/telemetry` ใหม่ **ทุก 1 วินาที** (polling)

ตัวอย่าง V16: หยุด `mock-ai-1` → คำขอแรกที่ NGINX เลือก `8201` ได้ `X-Upstream: 127.0.0.1:8201, 127.0.0.1:8101` → `8201` เป็น `fail` (`down`) · `8101` นับคำตอบ +1 · NGINX พัก `8201` ไว้ 10 วินาที (`fail_timeout`) งานต่อจากนั้นไป `8101` ทั้งหมด จึงไม่มี `ERROR`

---

## 10. รายงานรายวัน (`/report` · G9–G11)

```sql
SELECT unit,
       count(*) FILTER (WHERE status IN ('OK','WARN','ALERT','INVALID','ERROR')) AS total,
       count(*) FILTER (WHERE status = 'OK')      AS ok,
       count(*) FILTER (WHERE status = 'WARN')    AS warn,
       count(*) FILTER (WHERE status = 'ALERT')   AS alert,
       count(*) FILTER (WHERE status = 'INVALID') AS invalid,
       count(*) FILTER (WHERE status = 'ERROR')   AS error
  FROM items WHERE submit_date = $report_date GROUP BY unit;     -- status = สถานะหลังการแก้ผล
```

- แสดง `U1` และ `U2` เสมอ (เขตที่ไม่มีรายการได้ 0 ทุกช่องและ `NA`) · `QUEUED` / `PROCESSING` ไม่นับใน `total`
- D = ok + warn + alert · D = 0 → `ok_rate = "NA"` · `data-alert = "none"`
- D > 0 → `tenths = floor((2 × 1000 × ok + D) / (2 × D))` (จำนวนเต็ม = ปัดครึ่งขึ้นของ ok ÷ D × 1000) · `ok_rate = tenths ÷ 10` แสดงทศนิยม 1 ตำแหน่ง (`600` → `60.0`)
- `data-alert = "red"` เมื่อ `tenths < 600` (เกณฑ์ 60.0 ของโจทย์ 10) · นอกนั้น `none`
- `report-date` เริ่มต้น = วันนี้ตามเวลา Asia/Bangkok · เปลี่ยนวันแล้วโหลดใหม่ · หน้า `/report` เรียก `GET /api/report?date=...` ใหม่ **ทุก 2 วินาที**
- `GET /api/report` และ `GET /api/report/csv` (เฉพาะ `reviewer`): ไม่มี `date` หรือว่าง → วันนี้ตามเวลา Asia/Bangkok · `date` ต้องเป็น `YYYY-MM-DD` ที่เป็นวันจริงในปฏิทิน ไม่เช่นนั้น `400` (เช่น `2026-02-30` · `abc`)
- `report-export-csv` ดาวน์โหลด `text/csv` ของวันที่เลือก ใช้ฟังก์ชันคำนวณเดียวกับหน้าเว็บ:

```csv
date,unit,total,ok,warn,alert,invalid,error,ok_rate
2026-12-17,U1,10,3,2,0,4,1,60.0
2026-12-17,U2,2,0,0,0,1,1,NA
```

---

## 11. โหมดจำลองกับโหมด GPU

| เรื่อง | โหมดจำลอง (`AI_MODE=mock`) | โหมด GPU (`AI_MODE=gpu`) |
|---|---|---|
| ใช้เมื่อ | พัฒนา · ระยะ D · ชุดทดสอบของผู้สอนใน GitHub Actions (หมวด V) | ระยะ M และ C (ขั้น C1 ส่ง 10 รายการแรกของ `ORDER` ผ่านเว็บ) |
| `AI_BASE_URL` | `http://nginx:8080` | `http://<ip ของเครื่องที่เช่า>:<พอร์ตที่ map ไป 8080>` |
| `AI_API_KEY` | ค่าจำลอง `mock-local-key` ใน `.env.example` · ส่งเข้า container `nginx` เป็น env แล้วแทนค่าใน template | key จริงใน `.env` ของเครื่องเรา และ `/etc/nginx/hw_api_key.conf` บนเครื่องที่เช่า (สร้างด้วย `cluster.sh apikey` · ไม่ commit) |
| NGINX | container `nginx` บนเครื่องเรา | NGINX บนเครื่องที่เช่า |
| upstream (`UPSTREAMS`) | `127.0.0.1:8101` (`mock-ai-0`) · `127.0.0.1:8201` (`mock-ai-1`) | `127.0.0.1:8101`–`8104` (GPU 0) · `127.0.0.1:8201`–`8204` (GPU 1) |
| ผลของโมเดล | จากชื่อไฟล์ `a<cola>_f<fanta>_s<sprite>` + กรอบ `conf` 0.1234 ยี่ห้อละ 1 กรอบ (ต่ำกว่า `conf_threshold` 0.25 จึงไม่ถูกนับ) · หน่วง `MOCK_DELAY_MS` | `best.pt` (YOLO11s ที่เทรน) · `CONF_THRESHOLD` และ `IMGSZ` จาก `train-config.json` |
| กติกาและสถานะ | `lib/rules.ts` | `lib/rules.ts` (โค้ดเดียวกัน) |
| ล็อก NGINX | `hw/app/logs/nginx_access.log` · `nginx_error.log` | `/root/hw/results/serving/nginx_access.log` · `nginx_error.log` |
| `build-stamp` | `hw-7a-u59f6q · mock · <commit> · <UTC>` | `hw-7a-u59f6q · gpu · <commit> · <UTC> · <VAST_INSTANCE_ID>` |
| API ทดสอบ | เปิด (`ENABLE_TEST_API=1`) | ปิด |
| ค่าใช้จ่าย | ไม่มี | ค่าเช่า GPU |

---

## 12. ความปลอดภัย

- **API key:** Dispatcher แนบ `Authorization: Bearer <AI_API_KEY>` ทุกคำขอ · ค่าอยู่ใน env ฝั่ง server ไม่ส่งถึงเบราว์เซอร์ ไม่อยู่ใน `build-stamp` หรือหน้าใด ไม่เขียนลง log ของเว็บ
- **ไม่มีความลับใน repository:** `.env` อยู่ใน `.gitignore` · `.env.example` มีแต่ค่าจำลอง · template ของ NGINX โหมดจำลองมีแค่ `${AI_API_KEY}` (แทนค่าตอนเริ่ม container) · `hw/app/ai/serve/nginx*.conf` ใช้ `include /etc/nginx/hw_api_key.conf` ที่สร้างบนเครื่องที่เช่าและไม่ commit (repository มีแค่ `hw_api_key.conf.example` ที่เป็นตัวยึด `<AI_API_KEY>`) · `vast_instance_*.json` ลบ `extra_env` `jupyter_token` `onstart` `ssh_key` ก่อนเก็บ · token ของ GitHub และ storage state ของ Playwright อยู่นอก repository
- **บัญชี:** รหัสผ่าน `Hw-test-pass` ใช้เฉพาะโหมดจำลอง เก็บเป็น scrypt hash · session เป็น token สุ่ม 32 ไบต์ใน cookie `HttpOnly` · `SameSite=Lax`
- **สิทธิ์:** ตรวจที่ server ทุกหน้าและทุก API (ไม่พึ่งการซ่อนปุ่ม) · `staff` ถูกกรองด้วย `unit` ทั้งรายการและ `/items/<id>` · รายการของเขตอื่น: หน้า `/items/<id>` → `redirect('/login?denied=1')` · `GET /api/items/<id>/image` → `403` · id ที่ไม่มีอยู่ → `404`
- **API ทดสอบ:** ปิดเมื่อ `ENABLE_TEST_API` ไม่ใช่ `1` · ต้องมี `X-Test-Key`
- **SQL:** ใช้ parameter ของ `pg` ทุกคำสั่ง ไม่ต่อสตริงจากข้อมูลผู้ใช้
- **ชุดวัดผลลับ:** แตก `hidden_eval/` บนเครื่องที่เช่าเท่านั้น ไม่ส่งภาพออกนอกเครื่อง · commit เฉพาะ `manifest.csv`
- **เครื่องที่เช่า:** เปิดสู่อินเทอร์เน็ตเฉพาะพอร์ต 8080 ของ NGINX · upstream ทุกตัวเป็น `127.0.0.1`

---

## 13. ข้อกำหนดของเว็บเพื่อการตรวจ (ครบ 5 ส่วน)

### ส่วนที่ 1 · การเปิดระบบ

```bash
cd hw/app
cp .env.example .env
docker compose up -d --build
```

- หลังคำสั่งที่ 3 จบ `GET http://127.0.0.1:3430/api/health` ตอบ `200` พร้อม `{"status":"ok"}` ภายใน **600 วินาที** โดยไม่ต้องแก้ไฟล์ใด (`start.mjs` สร้างตารางและ seed บัญชีเองเมื่อ `db` พร้อม)
- ค่าใน `hw/app/.env.example` เป็นโหมดจำลอง: `AI_MODE=mock` · `ENABLE_TEST_API=1` · `TEST_KEY=hw-test-key` · `BUG_MODE=0` · `MOCK_DELAY_MS=200` · `STUDENT_TAG=hw-7a-u59f6q` · และค่าของระบบเรา `AI_BASE_URL=http://nginx:8080` · `AI_API_KEY=mock-local-key` (ค่าจำลอง) · `DISPATCH_CONCURRENCY=16` · `POSTGRES_PASSWORD=hw-local-db` · `UPSTREAMS=127.0.0.1:8101,127.0.0.1:8201` · `VAST_INSTANCE_ID=` (ว่างในโหมดจำลอง)
- service ใน `docker-compose.yml`: `web` · `db` · `nginx` · `mock-ai-0` · `mock-ai-1` (Dispatcher อยู่ใน `web` จึงไม่มี service อื่น)
- NGINX โหมดจำลองใช้ `least_conn` + `zone ai_backend 64k` + Failover (`proxy_next_upstream error timeout non_idempotent` · `max_fails=1 fail_timeout=10s` · `proxy_connect_timeout 2s` · `proxy_read_timeout 65s`) และ `log_format hw` ที่ลงท้าย `hw-7a-u59f6q` เขียนล็อกที่ `hw/app/logs/nginx_access.log` (mount ออกนอก container) · ถ้า restart `nginx` ต้อง recreate `mock-ai-0` `mock-ai-1` ด้วย (หัวข้อ 1)
- ชุด 30 รายการได้สถานะสุดท้ายครบภายใน **60 วินาที** (`MOCK_DELAY_MS=200` · 16 worker → ราว 2 รอบ × 0.2 วินาที)

### ส่วนที่ 2 · บัญชีทดสอบ

รหัสผ่านทุกบัญชี `Hw-test-pass` (ใช้ได้เฉพาะโหมดจำลอง)

| ชื่อผู้ใช้ | บทบาท (`role`) | หน่วยงาน (`unit`) | ในเรื่องนี้ | หน้าที่เข้าได้ | หน้าแรกหลังล็อกอิน |
|---|---|---|---|---|---|
| `staff1` | ผู้ส่งงาน (`staff`) | `U1` | พนักงานขายเขตเหนือ | `/submit` · `/results` (เฉพาะ `U1`) · `/items/<id>` ของ `U1` | `/submit` |
| `staff2` | ผู้ส่งงาน (`staff`) | `U2` | พนักงานขายเขตใต้ | `/submit` · `/results` (เฉพาะ `U2`) · `/items/<id>` ของ `U2` | `/submit` |
| `reviewer1` | ผู้ตรวจทาน (`reviewer`) | ทุกหน่วยงาน | หัวหน้าเขตขาย | `/results` (ทุกเขต) · `/items/<id>` · แก้ผล · `/report` + CSV | `/results` |
| `admin1` | ผู้ดูแลระบบ (`admin`) | — | เจ้าหน้าที่ไอที | `/telemetry` เท่านั้น | `/telemetry` |

### ส่วนที่ 3 · ตัวประมวลผลจำลองและ API สำหรับทดสอบ

- `mock-ai-0` (`PORT=8101`) และ `mock-ai-1` (`PORT=8201`) ใช้ API contract เดียวกับฝั่ง GPU (หัวข้อ 5): `POST /v1/detect` · `GET /health` · ใช้เวลา `MOCK_DELAY_MS` มิลลิวินาทีต่อรายการ
- ผลของโมเดลมาจาก **ชื่อไฟล์** ในช่อง `filename` (ตัด path และนามสกุลออก) ตามรูปแบบจำลองของโจทย์ 10:
  1. มีคำว่า `poison` → HTTP 500 ทุกครั้ง
  2. มีคำว่า `fail2` → HTTP 500 เมื่อ `X-Attempt` ≤ 2 · ตอบปกติเมื่อ `X-Attempt` = 3 (ใช้ทดสอบ G5 · ไม่ขึ้นกับว่า NGINX ส่งไป mock ตัวไหน)
  3. ชื่อขึ้นต้นด้วย `a<cola>_f<fanta>_s<sprite>` (regex `^a(\d+)_f(\d+)_s(\d+)(?=[_.]|$)` ไม่สนตัวพิมพ์ · ต่อท้ายได้เมื่อคั่นด้วย `_` เช่น `a9_f7_s5_a.jpg` → 9, 7, 5) → ใช้ค่านั้น · ชื่อแบบอื่น (เช่น `cooler.jpg`) → `a8_f8_s8`
  4. สร้าง `raw.boxes` ของแต่ละยี่ห้อเท่ากับจำนวนในชื่อ (`conf` 0.871–0.900 ≥ `conf_threshold` 0.25 ของ mock) **และเพิ่มกรอบ `conf` 0.1234 ยี่ห้อละ 1 กรอบ** ซึ่งต่ำกว่า `conf_threshold` → เมื่อคิดตามหัวข้อ 5.4 `answer` ยังเท่ากับตัวเลขในชื่อไฟล์ และหน้า `/items/<id>` วาดเฉพาะกรอบที่ `conf` ≥ `conf_threshold` (T กรอบ)
- API ทดสอบ (เปิดเมื่อ `ENABLE_TEST_API=1` · ต้องมี header `X-Test-Key: hw-test-key` ไม่ตรง → `403`)

| API | ผล |
|---|---|
| `POST /api/test/reset` | ล้างรายการ ผล ประวัติการแก้ และสถิติ upstream ทั้งหมด (รายงานจึงว่าง) คงบัญชีผู้ใช้ · ตั้ง Dispatcher เป็นทำงาน · ตั้งเลข `data-seq` กลับเป็น 0 (รายการถัดไปได้ `data-seq=1`) |
| `POST /api/test/dispatcher` body `{"paused": true}` หรือ `{"paused": false}` | หยุดหรือเปิด Dispatcher (ใช้ทดสอบ G4 และ G6: หยุด → ส่งชุด → เปิด) |

### ส่วนที่ 4 · หน้าเว็บและ `data-testid`

| หน้า | เส้นทาง | `data-testid` ที่ต้องมี (ตามโจทย์กลาง) | ของเราเพิ่ม |
|---|---|---|---|
| เข้าสู่ระบบ | `/login` | `login-username` · `login-password` · `login-submit` · `login-error` | — |
| ส่งงาน | `/submit` | `submit-files` (`<input type="file" multiple>` รับ `.jpg` `.jpeg` `.png`) · `submit-urgent` (checkbox) · `submit-send` · `submit-error` | `submit-success` |
| ผล | `/results` | `result-row` (1 แถวต่อ 1 รายการ) · ปุ่ม `override-open` ในแถว (เฉพาะ `reviewer1` และเฉพาะแถว `OK` `WARN` `ALERT` `INVALID`) | `result-open` (ลิงก์ไป `/items/<id>`) · `data-id` |
| แก้ผล | กล่องโต้ตอบใน `/results` | `override-status` (`<select>`) · `override-reason` · `override-submit` · `override-error` | `override-dialog` |
| รายละเอียด | `/items/<id>` | — | `item-status` (`data-status`) · จำนวน 3 ยี่ห้อและผลรวม T · กรอบบนภาพเฉพาะ `conf` ≥ `conf_threshold` · ภาพจาก `GET /api/items/<id>/image` · ประวัติการแก้ผล |
| รายงานรายวัน | `/report` | `report-date` (`<input type="date">`) · `report-row` (1 แถวต่อ 1 หน่วยงาน) · `report-export-csv` | — |
| สถานะระบบ | `/telemetry` | `telemetry-pending` · `upstream-row` (1 แถวต่อ 1 upstream) | — |
| ทุกหน้า | ท้ายหน้า | `build-stamp`: `STUDENT_TAG` (`hw-7a-u59f6q`) · `AI_MODE` · รหัส commit แบบสั้น · เวลา UTC ของเซิร์ฟเวอร์ · instance id ของ Vast.ai (โหมด GPU) | — |

| องค์ประกอบ | แอตทริบิวต์ |
|---|---|
| `result-row` | `data-item` (ชื่อไฟล์) · `data-unit` (`U1`/`U2`) · `data-urgent` (`true`/`false`) · `data-status` · `data-original-status` (ว่างจนกว่าจะได้ผล) · `data-seq` (เริ่ม 1 เพิ่มทีละ 1 ทั้งระบบ · ว่างเมื่อยังไม่ถูกหยิบ) · `data-attempts` (`0`–`3`) · `data-upstream` · `data-request-id` · ของเรา `data-id` (= `items.id`) |
| `report-row` | `data-unit` · `data-ok-rate` (เช่น `60.0` หรือ `NA`) · `data-alert` (`red`/`none`) · `data-total` · `data-n-ok` · `data-n-warn` · `data-n-alert` · `data-n-invalid` · `data-n-error` |
| `upstream-row` | `data-upstream` (ค่าเดียวกับ `X-Upstream`) · `data-state` (`up`/`down` ตามหัวข้อ 9) · `data-count` (จำนวนคำตอบตั้งแต่ reset) |

- `/results` แสดงทุกรายการที่ผู้ใช้มีสิทธิ์เห็นในหน้าเดียว **ไม่แบ่งหน้า** (อย่างน้อย 300 แถว) เรียง `items.id` มากไปน้อย (รายการใหม่อยู่บน) · อ่านค่าใหม่ทุก 1 วินาที
- `/report` เปิดมาเป็นวันนี้ตามเวลา Asia/Bangkok · อ่านค่าใหม่ทุก 2 วินาที · `total` = `OK` + `WARN` + `ALERT` + `INVALID` + `ERROR`
- `/telemetry` อ่านค่าใหม่ทุก 1 วินาที
- คำขอที่ถูกปฏิเสธแสดงข้อความใน `submit-error` หรือ `override-error` และ **ไม่บันทึกรายการใดในชุดนั้น** · G6 ตอบ HTTP `429` พร้อม `Retry-After` ที่ `POST /api/batches`
- ผู้ใช้ที่ไม่มีสิทธิ์เข้าหน้า → `redirect('/login?denied=1')` · API → `401` (ไม่มี session) / `403` (บทบาทผิด) · `staff` เปิด `/items/<id>` ของอีกเขต → `redirect('/login?denied=1')` และ `GET /api/items/<id>/image` ของอีกเขต → `403`

### ส่วนที่ 5 · สิ่งที่ชุดทดสอบของผู้สอนตรวจ (หมวด V · 22 คะแนน · K14)

| รหัส | ทดสอบอะไร | กติกา | คะแนน | กลไกในระบบเรา | ข้อมูลใน TEST-DATA.md (`TD-…`) |
|---|---|---|---|---|---|
| **V1** | เปิดระบบได้ · `/api/health` · ล็อกอินครบ 4 บัญชี · รหัสผิดเข้าไม่ได้ · รายการปกติได้ `OK` | — | 1 | `start.mjs` สร้างตาราง + seed · `login-error` · ชื่อไฟล์ทั่วไปได้ `a8_f8_s8` (T 24 · N 8) → `OK` | หัวข้อ 3 G12 · TD-MOCK-1 |
| **V2** | R1 ค่าขอบ 3 จุด | R1 | 2 | `rules.ts` ขั้น 2–4 | TD-R1-1 ถึง TD-R1-6 |
| **V3** | R2 ค่าขอบ 3 จุด | R2 | 2 | `rules.ts` ขั้น 2 (N = 0) | TD-R2-1 · TD-R3-1 · TD-R3-2 |
| **V4** | R3 ค่าขอบ 3 จุด | R3 | 2 | `rules.ts` ขั้น 3 (N 1–2) | TD-R3-1 ถึง TD-R3-4 |
| **V5** | R4 ค่าขอบ 3 จุด | R4 | 2 | `rules.ts` ขั้น 1 (T = 0 หรือ T > 45) | TD-R4-1 ถึง TD-R4-6 |
| **V6** | เข้าหลายเงื่อนไขได้สถานะตามลำดับ | G7 | 1 | ลำดับขั้นใน `rules.ts` | TD-PRI-1 ถึง TD-PRI-5 |
| **V7** | ขนาดชุด 30 และ 31 · ขนาดรายการพอดีขีดจำกัดและเกิน | G1 · G2 | 1 | `route.ts` ขั้น 3 และ 5 (`n ≤ 30` · `size ≤ 5,242,880`) | TD-G1-* · TD-G2-* |
| **V8** | ชุดด่วน 5 รายการรับ · 6 ปฏิเสธ · `data-urgent` ถูก | G3 | 1 | `route.ts` ขั้น 4 · `items.urgent` | TD-G3-* |
| **V9** | หยุด → ปกติ 10 + ด่วน 5 + 5 → เปิด → `data-seq` ไม่มีด่วนติดกันเกิน 4 ขณะมีปกติรอ และด่วนทุกรายการถูกหยิบก่อนปกติรายการที่ 3 | G4 | 1 | picker หัวข้อ 7.2 · `POST /api/test/dispatcher` | TD-G4-1 (ลำดับที่คาด 4-1-4-1-2-8) |
| **V10** | `fail2` ได้ผลปกติ `data-attempts=3` · `poison` ได้ `ERROR` `data-attempts=3` · รายการอื่นในชุดได้ผลครบ | G5 | 1 | ลองซ้ำในตัว worker + `X-Attempt` | TD-G5-* |
| **V11** | หยุด → ค้าง 200 รับ · รายการที่ 201 ได้ 429 + `Retry-After: 60` · ชุดด่วนยังรับ | G6 | 1 | `pg_advisory_xact_lock(42)` + สูตร `max(60, ceil((P+n−200)/8)×60)` | TD-G6-* |
| **V12** | การแก้ผล: สิทธิ์ · เหตุผล 9 · 10 · 11 ตัวอักษร · สถานะเดิมยังอยู่ | G8 | 1 | `[...reason.trim()].length >= 10` · `overrides` append-only · `original_status` ไม่ถูกเขียนทับ | TD-G8-* |
| **V13** | อัตราปกติและสีแดงที่ค่าขอบ 3 จุด · ไม่นับ `INVALID` · เปลี่ยนตามการแก้ผล (1) · CSV คอลัมน์ถูกและตัวเลขตรงกับ `report-row` (1) | G9 · G10 · G11 | 2 | `tenths` จำนวนเต็ม · `tenths < 600` · CSV ใช้ฟังก์ชันเดียวกับหน้าเว็บ | TD-G9-* · TD-G10-* · TD-G11-1 |
| **V14** | `staff2` ไม่เห็น `U1` · `admin1` ส่งงานและแก้ผลไม่ได้ · `staff1` เปิด `/telemetry` ไม่ได้ | G12 | 1 | ตรวจบทบาทและ `unit` ที่ server ทุกหน้าและ API | TD-G12-* |
| **V15** | ส่ง 30 รายการ → `upstream-row` 2 แถว `data-count` > 0 ทั้งคู่ · `nginx_access.log` มี upstream 2 ที่อยู่ | — | 1 | `least_conn` + `zone` · 16 worker ส่งพร้อมกัน · `upstream_stats` | TD-LB-1 |
| **V16** | `docker compose stop mock-ai-1` → รอ 10 วินาที → ส่ง 20 รายการ → สถานะสุดท้ายไม่ใช่ `ERROR` ครบ 20 | — | 1 | `proxy_next_upstream error timeout non_idempotent` · `max_fails=1 fail_timeout=10s` · ลองซ้ำ G5 เป็นชั้นที่ 2 | TD-FO-1 |
| **V17** | เปิดด้วย `BUG_MODE=1` แล้วชุดทดสอบของผู้สอนไม่ผ่านอย่างน้อย 3 กติกา (ในกลุ่ม R1–R4 และ G3–G6) | — | 1 | `BUG_MODE` อ่านใน `lib/rules.ts` ทำให้ผิดที่ค่าขอบ 3 กติกา (ดู `BUGS-SECRET.md`) | — |

V2–V5: ถูกครบ 3 จุดได้ 2 · ผิด 1 จุดได้ 1 · ผิดตั้งแต่ 2 จุดได้ 0 · V13 ได้ส่วนละ 1 · ข้ออื่นได้คะแนนเมื่อผ่านทุกเงื่อนไขในแถว

---

## 14. โครงซอร์สโค้ดใต้ `hw/app/`

```text
hw/app/
├── docker-compose.yml     web (:3430) · db · nginx (:8080) · mock-ai-0 · mock-ai-1
├── .env.example           ค่าโหมดจำลอง (ไม่มีความลับ)
├── logs/                  nginx_access.log · nginx_error.log ของโหมดจำลอง (mount ไป /var/log/hw)
├── nginx/templates/       default.conf.template โหมดจำลอง (least_conn · zone · failover · log_format hw · ตรวจ API key ด้วย ${AI_API_KEY})
├── mock-ai/               mock ของ POST /v1/detect (ชื่อไฟล์ a<c>_f<f>_s<s> · กรอบ conf 0.1234 ยี่ห้อละ 1 · poison · fail2)
├── web/                   Next.js 15 App Router + TypeScript + pg
│   ├── start.mjs          ใช้ db/schema.sql + seed 4 บัญชี แล้วเริ่ม server.js
│   ├── instrumentation.ts เริ่ม Dispatcher ใน process เดียวกับเว็บ
│   ├── db/schema.sql      ตารางในหัวข้อ 2
│   ├── lib/rules.ts       R1–R4 · G7 · G2 (imageProblem) · เพดาน G3 · BUG_MODE
│   ├── lib/dispatcher.ts  picker G4 · ลองซ้ำ G5 · คืน PROCESSING เป็น QUEUED ตอนเริ่ม
│   ├── lib/telemetry.ts   upstream_stats จาก X-Upstream · กติกา up/down
│   └── app/               /login /submit /results /items/[id] /report /telemetry · api/batches · api/items/[id]/{image,override} · api/report(/csv) · api/telemetry · api/health · api/test/*
├── dashboard/             Live Training Dashboard 1280 × 720 (server.mjs · --demo ใช้ข้อมูลตัวอย่างใน demo/) + capture.mjs จับภาพทุก 20 วินาที
└── ai/                    รันบนเครื่องที่เช่า
    ├── train/             เตรียม split · เทรน yolo11s.pt · baseline.pt (epoch 3) · best.pt · val_predictions.jsonl
    ├── serve/             FastAPI micro-batch (server.py) · cluster.sh · nginx.conf · nginx_c1.conf · nginx_c2.conf · hw_api_key.conf.example
    ├── eval/              วัดชุดวัดผลลับ 200 ภาพผ่าน :8080 ตาม ORDER (คิด answer ด้วยสูตรหัวข้อ 5.4)
    ├── loadgen/           c1 · c2 · c3 · failover → loadgen_raw.jsonl · summary.json · failover_timeline.json
    └── tests/             python -m pytest: ซ้อมแบบออฟไลน์ (helper ของการเทรน · server.py กับ stub model · eval/loadgen/summary/failover กับ fake server)
```

---

## 15. การตีความที่เลือก (ให้โค้ดตรงกับเอกสาร)

| เรื่อง | สิ่งที่เลือก | เหตุผล |
|---|---|---|
| ชนิดไฟล์ของ G2 | ต้องผ่านทั้ง 2 ด่าน: นามสกุล `.jpg` `.jpeg` `.png` (ไม่สนตัวพิมพ์ · ไม่มีนามสกุลใช้ MIME) **และ** MIME ที่เบราว์เซอร์ส่งต้องไม่ระบุชนิดอื่น (ว่าง/`application/octet-stream`/`image/jpeg`/`image/pjpeg`/`image/png` ผ่าน · `image/gif` `text/plain` ฯลฯ ปฏิเสธแม้ชื่อเป็น `.jpg`) · ไฟล์ 0 ไบต์ปฏิเสธ · ไม่ตรวจ magic bytes | ชุดทดสอบอาจสร้างไฟล์ขนาดพอดี 5,242,880 ไบต์ที่ไม่ใช่ภาพจริง · MIME ของเบราว์เซอร์จับไฟล์ GIF/ข้อความที่เปลี่ยนชื่อเป็น `.jpg` ได้ (ผลสำรวจ A-2) · ภาพเสียในโหมด GPU ได้ `400` จาก upstream แล้วจบที่ `ERROR` |
| ลำดับการตรวจที่ `POST /api/batches` | บทบาท → G1 → G3 → G2 → G6 | ผลต่อผู้ใช้เหมือนกัน (ปฏิเสธทั้งชุด) ต่างแค่ข้อความ |
| เวลา 60 วินาทีของ G5 | `AbortController` ยกเลิกเมื่อครบ 60,000 ms | "เกิน 60 วินาที" = ยังไม่ได้คำตอบเมื่อครบ 60,000 ms (ตรงกับ BR-G5) · ทดสอบด้วย unit test นาฬิกาปลอม `web/tests/attempts.test.ts`: 59 และ 59.999 วินาที → สำเร็จ · 60 และ 61 วินาที → ล้มเหลว · ไม่ทดสอบผ่านหน้าเว็บเพราะ 1 รอบใช้ราว 3 นาที |
| งบ 3 ครั้งของ G5 เมื่อ web เริ่มใหม่ | เก็บ `attempts` ก่อนเรียกทุกครั้ง · ตอนเริ่ม Dispatcher คืน `PROCESSING` เป็น `QUEUED` · loop เริ่มที่ `attempts + 1` | ไม่มีรายการใดถูกส่งเกิน 3 ครั้งแม้ process ตายกลางคำขอ · รายการไม่ค้าง `PROCESSING` ตลอดไป |
| `data-seq` ของรายการที่ถูกหยิบซ้ำ | `seq_counter` และ `urgent_streak` เปลี่ยนเฉพาะการหยิบครั้งแรก · รายการที่ถูกคืนเข้า Outbox คง `seq` เดิม | `data-seq` = ลำดับการหยิบครั้งแรก ตามนิยามของโจทย์กลาง · ลำดับ 4 : 1 นับเฉพาะการหยิบครั้งแรก |
| การอ่านหัวคิวของ G4 | อ่านหัวแถวด่วนและปกติใน `SELECT DISTINCT ON (urgent)` คำสั่งเดียวขณะถือ lock ของ `dispatcher_state` แล้วล็อกแถวที่เลือกด้วย `SKIP LOCKED` | 2 คำสั่งแยกกันอาจเห็นข้อมูลคนละ snapshot ใน READ COMMITTED แล้วตัดสิน "มีปกติรอ" ผิด |
| จำนวน worker | `DISPATCH_CONCURRENCY` ค่าเริ่มต้น 16 · pool ฐานข้อมูล 40 | 30 ภาพจบใน ~2 รอบของ `MOCK_DELAY_MS` · NGINX เห็นคำขอพร้อมกันพอให้ `least_conn` กระจายไปทั้ง 2 กลุ่ม |
| `data-upstream` | ค่า `X-Upstream` ทั้งสตริงของครั้งล่าสุดตามที่ได้รับ (อาจมีหลายที่อยู่) | โจทย์กลางให้บันทึกตามที่ได้รับ ไม่สร้างเอง |
| สถิติ upstream | นับคำตอบเมื่อ upstream ตอบ HTTP จริง (ไม่ใช่ 502/504) · คำตอบที่ไม่ใช่ 200 เป็น `fail` · `down` เมื่อผลล่าสุดล้ม หรือไม่ตอบ HTTP ใน 30 วินาที (`last_resp_at`) ขณะที่ตัวอื่นตอบ · ใช้เฉพาะค่า `host:port` | `500` ของ `poison` แปลว่าเครื่องยังตอบได้แต่คำขอล้ม · ชื่อกลุ่ม upstream ที่ NGINX ใส่เมื่อไม่มีตัวให้ลองไม่ใช่ upstream จริง (ผลสำรวจ A-5) |
| การเทียบ `conf ≥ conf_threshold` | เทียบเป็นจำนวนเต็มหน่วย 1/10000 (`Math.round(x × 10000)`) | กติกาให้เทียบค่าทศนิยมด้วยจำนวนเต็ม · `conf` มี 4 ตำแหน่ง |
| เป้าหมายของการแก้ผล | `override-status` มี `OK` `WARN` `ALERT` `INVALID` · แก้ได้เฉพาะแถวที่เป็น 4 สถานะนี้ · `ERROR` แก้ไม่ได้ (API `409` · ไม่มีปุ่ม `override-open` · ส่งรูปใหม่แทน) · `status`/`reason` ต้องเป็นสตริง JSON | `ERROR` ไม่มีผลของโมเดลให้ตัดสิน และไม่นับในอัตราปกติ |
| วันที่ของรายงาน | ไม่ส่ง `date` → วันนี้ (Asia/Bangkok) · วันที่ไม่จริงหรือรูปแบบผิด → `400` | ไม่เดาวันแทนผู้ใช้ · `2026-02-30` ไม่ถูกเลื่อนเป็นวันอื่นเงียบ ๆ |
| ข้อความต่อท้ายของชื่อไฟล์จำลอง | regex `^a(\d+)_f(\d+)_s(\d+)(?=[_.]\|$)` (ไม่สนตัวพิมพ์) · ต่อท้ายได้เมื่อคั่นด้วย `_` · ส่วนที่เหลือของชื่อไม่สนใจ | โจทย์ให้ต่อท้ายได้ เช่น `_a` · ชุดทดสอบของเราใช้ `_` คั่นทุกครั้ง |
| กรอบความมั่นใจต่ำของ mock | mock เพิ่มกรอบ `conf` 0.1234 ยี่ห้อละ 1 กรอบ | แสดงว่าเว็บนับเฉพาะ `conf ≥ conf_threshold` จริง (ถ้านับทุกกรอบ ผลจะเกินชื่อไฟล์ 1 ต่อยี่ห้อ) |

[p10]: https://github.com/Tuchsanai/Teaching_CWN2026/blob/main/05_Final_Homework/problems/10_coolercheck.md
[readme]: https://github.com/Tuchsanai/Teaching_CWN2026/blob/main/05_Final_Homework/README.md
