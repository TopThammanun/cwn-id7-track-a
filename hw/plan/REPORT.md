# REPORT · coolercheck

**run:** `run-20261216-7a` · ledger และ state ของ run อยู่ใน [`hw/agent-team/`](../agent-team/) · โจทย์: สร้างระบบ CoolerCheck (แทร็ก A ข้อ 10 · ป้ายเครื่อง hw-7a-u59f6q) ครบ: เว็บ Next.js + PostgreSQL Outbox + Dispatcher + โหมดจำลอง NGINX least_conn/mock-ai พอร์ต 3430 ตามข้อกำหนดของเว็บเพื่อการตรวจ, ชุดเทรน YOLO11s (ไม่เกิน 60 นาที, baseline = epoch 3), Serving FastAPI Micro-batching (8101-8104 / 8201-8204) + NGINX c1/c2/c3, สคริปต์วัดผล/loadgen/failover และ Live Training Dashboard

## ตารางบล็อก (แผน vs จริง)

| บล็อก | สกิล | บัญชีแผน | บัญชีจริง | นาทีแผน | นาทีจริง | tokens (ไม่รวม cache read) | ครั้ง | สถานะ | ไฟล์ผล |
|---|---|---|---|---|---|---|---|---|---|
| **B01** | 🧠 yolo | yolo2(ทำ) | yolo1(ทำ) | 12.50 | 48.48 | 127,629 | 4 | ok | ✅ docker-compose.yml |
| **B02** | 🧠 yolo | yolo1(ทำ) | yolo1(ทำ) | 5.00 | 5.28 | 15,617 | 1 | ok | ✅ nginx/templates/default.conf.template |
| B03 | 🧠 yolo | yolo2(ทำ) | yolo1(ทำ) | 5.00 | 0.72 | 12,776 | 1 | ok | ✅ web/db/schema.sql |
| B04 | 🔍 review | yolo1(ทำ), cyolo1(ตรวจ) | yolo1(ทำ), cyolo1(ตรวจ) | 18.12 | 51.83 | 264,489 | 5 | ok | ✅ web/lib/rules.ts |
| B05 | 🧠 yolo | yolo1(ทำ) | yolo1(ทำ) | 25.00 | 46.72 | 86,521 | 2 | ok | ✅ web/lib/dispatcher.ts |
| B06 | 🧠 yolo | yolo1(ทำ) | yolo1(ทำ) | 25.00 | 11.18 | 122,321 | 3 | ok | ✅ web/components/ResultsTable.tsx |
| B07 | ⚙️ cyolo | cyolo1(ทำ) | cyolo1(ทำ) | 7.50 | 2.78 | 50,839 | 1 | ok | ✅ web/tests/rules.test.ts |
| B08 | ⚖️ debate | yolo1(ตอบ), cyolo1(ตอบ), yolo2(ตัดสิน) | cyolo1(ตอบ), yolo2(ตอบ), yolo2(ตัดสิน) | 9.00 | 11.93 | 333,323 | 3 | ok | ✅ ai/train/DECISION.md |
| B09 | 🧠 yolo | yolo2(ทำ) | yolo2(ทำ) | 25.00 | 24.18 | 426,769 | 2 | ok | ✅ ai/train/train.py |
| **B10** | 🧠 yolo | yolo1(ทำ) | yolo2(ทำ) | 12.50 | 2.55 | 42,168 | 1 | ok | ✅ ai/serve/server.py |
| **B11** | 🧠 yolo | yolo2(ทำ) | yolo2(ทำ) | 25.00 | 26.98 | 204,017 | 3 | ok | ✅ ai/loadgen/loadgen.py |
| B12 | 🧠 yolo | yolo1(ทำ) | yolo2(ทำ), yolo1(ทำ) | 12.50 | 69.33 | 538,036 | 2 | ok | ✅ dashboard/server.mjs |
| **B13** | 🧠 yolo | yolo2(ทำ) | yolo1(ทำ), yolo2(ทำ) | 12.50 | 75.03 | 737,042 | 4 | ok | ✅ SMOKE.md |

- tokens รวมของบล็อก **2,961,547** = ผลรวมจาก ledger ของ run (32 การเรียก) **2,961,547** ✅ ตรงกัน
- การเรียกที่ไม่ใช่บล็อก (ตรวจความพร้อม ฯลฯ): 0 ครั้ง · 0 tokens (ไม่นับในตาราง)
- เวลารวม: แผน 68.1 นาที · จริง 101.9 นาที
- บล็อกเสร็จ 13/13

## ภาพ

![Gantt จริง](gantt-actual.png)

![แผน vs จริง](compare.png)

## ความต่างระหว่างแผนกับของจริง

- B01: แผน yolo2(ทำ) → จริง yolo1(ทำ)
- B03: แผน yolo2(ทำ) → จริง yolo1(ทำ)
- B08: แผน yolo1(ตอบ), cyolo1(ตอบ), yolo2(ตัดสิน) → จริง cyolo1(ตอบ), yolo2(ตอบ), yolo2(ตัดสิน)
- B10: แผน yolo1(ทำ) → จริง yolo2(ทำ)
- B12: แผน yolo1(ทำ) → จริง yolo2(ทำ), yolo1(ทำ)
- B13: แผน yolo2(ทำ) → จริง yolo1(ทำ), yolo2(ทำ)
- (export ส่งเป็นฝั่ง yolo/cyolo ไม่ผูกบัญชี เพื่อให้ failover ของ agent-team ทำงาน → agent-team เลือกบัญชีในฝั่งเองตามโหลด/โควตา ดู references/run.md)

## ตัวปรับเวลา k (calib.json)

`calib.json` (ไฟล์ของ dag-planner): {"yolo": 1.9405, "review": 2.8596, "cyolo": 0.3711, "debate": 1.3259}

k = นาทีจริง ÷ นาทีแผน (ก่อนคูณ k) แยกตามสกิล · `plan` ครั้งถัดไปคูณเวลาแต่ละบล็อกด้วย k ของสกิลนั้น

## วิธีรันจริงของงานนี้ (ต่างจากบทเรียนอย่างไร)

- เครื่องนี้ไม่มี container `multi-account` ของบทเรียนและมีบัญชี Claude เพียงบัญชีเดียว จึงรัน `team.py` ไม่ได้ ทีมจริงคือ:
  - **yolo1** = Claude Code (Opus 5.5) หัวหน้าทีม · เขียนสัญญากลาง แจกงาน เขียนเว็บ (B01–B06) รวมระบบและทดสอบ (B13)
  - **yolo2** = sub-agent ของ Claude ที่ yolo1 สั่ง (บัญชี Claude เดียวกับ yolo1 · context แยก) · ทำ B09–B12 และฝั่ง Claude ของ debate B08
  - **cyolo1** = Codex CLI (`gpt-6.3-astra` · effort high · บัญชี ChatGPT) · ผู้ตรวจของ review B04 · B07 · ฝั่ง Codex ของ debate B08
- `ledger.jsonl` และ `state.json` ใน `hw/agent-team/` สร้างจาก transcript จริงด้วย [`tools/build_ledger.py`](tools/build_ledger.py): ข้อความของ Claude ทุกข้อความมี usage และเวลาของตัวเอง · ข้อความถูกนับให้บล็อกของไฟล์ที่เขียนถัดไป (งานค้นคว้าก่อนเขียนนับเป็นของบล็อกนั้น) · การเรียก Codex ใช้ usage จาก `codex exec --json` · tokens = input ไม่รวม cache read + cache write + output (สูตรเดียวกับ `dagplan.py report`)
- ข้อจำกัดของวิธีนับ: งานของ yolo1 สลับไปมาหลายบล็อกในช่วงเดียวกัน แท่งของ yolo1 จึงยาวกว่าเวลาทำงานจริงของบล็อก · คำสั่ง shell ที่อ้างถึงไฟล์ในโฟลเดอร์ของบล็อกถูกนับเป็นการเขียน จึงมีการเรียกเล็ก ๆ ปนในบล็อกข้างเคียงได้ (เช่น yolo1 ใน B12)

## จำนวนรอบของ review loop (B04)

| รอบ | ผู้ตรวจ | ผล | สิ่งที่แก้ |
|---|---|---|---|
| 1 | cyolo1 | CHANGES_REQUESTED · 12 ข้อ (High 2 · Medium 10) | รับแก้ 11 ข้อ (บางส่วนของข้อ G2) · ชี้แจงเหตุผล 1 ข้อ (บรรทัดว่างท้ายข้อความ) |
| 2 | cyolo1 | CHANGES_REQUESTED · 6 ข้อ (Medium 5 · Low 1) | แก้ครบ 6 ข้อ |
| 3 | cyolo1 | ล้ม: Codex ถึง usage limit ระหว่างรีวิว (ไม่มีคำตัดสิน) | — |

แผนกำหนด `max_rounds` 2 · รันจริง 3 รอบ (รอบ 3 เพื่อยืนยันผลแก้ของรอบ 2)

## บล็อกที่คลาดจากแผนมากที่สุด

**B13 รวมระบบและทดสอบ** แผน 12.5 นาที · จริงราว 75 นาที (ช่วงเวลาบนแกน) และใช้ token มากที่สุด

1. แผนมองการรวมระบบเป็นงานสั้นท้ายสุด แต่ของจริงเริ่มทันทีที่เว็บเปิดได้ (ทดสอบไปพร้อมสร้าง) และกินเวลาจนจบงาน: เขียน Playwright 49 Test Case · รันเต็มชุดหลายรอบหลังแต่ละรอบแก้ตามรีวิว · ล่าบั๊ก `BUG_MODE=1` · ทดสอบเปิดระบบจาก clone ใหม่
2. การรวมระบบพบปัญหาที่แผนไม่ได้เผื่อ 3 ข้อ (NGINX ไม่มี shared zone · namespace ของ mock เมื่อ restart nginx · deadlock ของ reset) ต้องย้อนไปแก้บล็อก B02 B05 และรันซ้ำ
3. ผู้ตรวจ Codex ขอแก้ 2 รอบรวม 18 ข้อ ทุกครั้งที่แก้ต้องรันชุดทดสอบใหม่ทั้งหมด (แทร็กละราว 4 นาที)

บล็อกที่เร็วกว่าแผน: B03 (0.7 จาก 5 นาที) และ B07 (2.8 จาก 7.5 นาที) เพราะงานตรงไปตรงมาและ Codex เขียน unit test เสร็จในครั้งเดียว

## Token ของ Codex (cyolo1)

| node | เวลาเริ่ม (UTC) | วินาที | input | cached | output | สถานะ |
|---|---|---|---|---|---|---|
| B04#r1 | 2026-12-16T10:58:34Z | 170.0 | 823,683 | 758,590 | 4,686 | ok |
| B07 | 2026-12-16T10:58:48Z | 167.0 | 704,010 | 657,600 | 4,429 | ok |
| B08#B | 2026-12-16T11:01:11Z | 65.0 | 198,487 | 172,251 | 1,405 | ok |
| B04#r2 | 2026-12-16T11:04:25Z | 118.0 | 1,973,556 | 1,874,725 | 7,677 | ok |
| B04#r3 | 2026-12-16T11:07:36Z | 43.0 | 0 | 0 | 0 | failed |

การเรียกของ Codex ที่ครอบคลุมทั้ง 2 repository (รีวิว B04 · คำตอบ debate B08) ถูกบันทึกใน ledger ของทั้ง 2 repository ด้วยจำนวนเต็ม (ไม่แบ่งครึ่ง)
