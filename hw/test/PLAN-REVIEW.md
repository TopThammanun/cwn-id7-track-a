# PLAN-REVIEW · ตรวจไขว้ Test Plan (D3) · CoolerCheck แทร็ก A

## ผู้เขียนและผู้ตรวจ (ต่างค่าย)

| บทบาท | บัญชี | CLI · โมเดล | ค่าย | งาน |
|---|---|---|---|---|
| ผู้เขียน Test Plan รุ่น 1.0 – 1.1 | `yolo2` (sub-agent ของ Claude Code ที่ `yolo1` สั่ง) | Claude Code · Opus 5.5 | Anthropic | D1 · D2 ([TEST-PLAN.md](TEST-PLAN.md)) |
| **ผู้ตรวจไขว้** | **`cyolo1`** | **Codex CLI** (`codex exec` · `gpt-6.3-astra` · effort high · sandbox `read-only`) | **OpenAI** | D3 (ไฟล์นี้) |
| ผู้แก้ตามผลตรวจ | `yolo1` | Claude Code · Opus 5.5 | Anthropic | Test Plan รุ่น 1.2 · ชุด Playwright · unit test |

- เวลาตรวจ: 2026-12-16 14:47:47Z – 14:51:49Z (UTC) · ใช้ token: input 1,219,289 (cached 1,123,237) · output 6,159 · ตรงกับแถว `D3#a` ของ `cyolo1` ใน [`hw/agent-team/ledger.jsonl`](../agent-team/ledger.jsonl)
- พรอมต์ที่ส่งจริงอยู่ใน [`hw/PROMPTS.md`](../PROMPTS.md) (หัวข้อ "D3 รีวิว Test Plan ไขว้ค่าย แทร็ก A") · คำตอบดิบอยู่ในภาคผนวกท้ายไฟล์นี้
- ผู้ตรวจอ่าน: `TEST-PLAN.md` รุ่น 1.1 · `docs/REQUIREMENTS.md` · ไฟล์โจทย์ `10_coolercheck.md` (หัวข้อ 5 · 9) · README กลาง (กติกากลาง · V1 – V17 · เกณฑ์ D2a – D2d) · และชุดทดสอบจริง `hw/test/e2e/tests/*.spec.ts` เพื่อเทียบว่าแผนเขียนตรงกับสิ่งที่ test ตรวจจริงหรือไม่ · ผู้ตรวจไม่แก้ไฟล์ใด
- ลำดับเวลาที่ต่างจาก README: D3 รันหลังรอบแรกของ D4 เพราะโควตา Codex หมดระหว่างวัน (รีเซ็ต 14:43Z) · หลังแก้ตามรีวิวจึงรัน D4 และ D5 ใหม่ทั้งชุด ผลใน [TEST-REPORT.md](TEST-REPORT.md) และ [BUG-HUNT.md](BUG-HUNT.md) เป็นรอบหลังแก้

## ผลรวม

| ระดับ | พบ | แก้ครบ | แก้บางส่วน | ยังไม่แก้ (บันทึกเหตุผล) |
|---|---|---|---|---|
| High | 5 | **5** | 0 | 0 |
| Medium | 15 | 2 | 4 | 9 |
| Low | 5 | 2 | 1 | 2 |

**ข้อรุนแรงสูงแก้ครบ 5 / 5** (Entry Criteria E6) · ผลหลังแก้: Playwright **50 / 50** ผ่าน (เดิม 49 ข้อ) · unit test ของเว็บ **72 / 72** (เดิม 59) · `BUG_MODE=1` จับได้ **3 กติกา** (R1 · R4 · G3) · commit ที่แก้: `c1c8fca` (โค้ดและ test) และ commit ถัดมาที่บันทึกแผน ผลรัน และไฟล์นี้

## ข้อรุนแรงสูง (High) และผลการแก้

| รหัส | ปัญหาที่ผู้ตรวจพบ | การแก้ | หลักฐานว่าแก้แล้ว |
|---|---|---|---|
| D3-a-01 | EC-4 / V17 / FR-15 อ้าง "ทั้งชุด" ไม่ระบุว่า Test Case ใดตัดสินกติกาใด · Test Case ล้ม 3 ข้ออาจมาจากกติกาเดียว | เพิ่ม **หัวข้อ 6.6** ใน Test Plan: ตาราง R1 – R4 · G3 – G6 → Test Case ที่ตัดสิน · กติกา "ถูกจับได้" เมื่อ Test Case ของกติกานั้นผ่านใน `BUG_MODE=0` และไม่ผ่านใน `BUG_MODE=1` · Test Case ที่ล้มเพราะข้อมูลบนเส้นของกติกาอื่นไม่นับ · EC-4 เปลี่ยนเป็น "≥ 3 กติกาที่ต่างกัน" และแยกผลของทีมออกจากผลของชุดทดสอบผู้สอน · BUG-HUNT มีตารางตัดสินต่อกติกา | [TEST-PLAN.md](TEST-PLAN.md) หัวข้อ 6.6 · 8 (EC-4) · [BUG-HUNT.md](BUG-HUNT.md) หัวข้อ "ตัดสินต่อกติกา": R1 (TC-R1-5) · R4 (TC-R4-5) · G3 (TC-G3-2) · TC-G5-2 ล้มเพราะ R1 จึงไม่นับเป็น G5 |
| D3-a-02 | แผนโยน "ล้ม 1 ครั้งแล้วสำเร็จ" และเส้น timeout 60 วินาทีของ G5 ไปให้ unit test แต่ `rules.test.ts` ไม่มี test นี้ | ① แยกตรรกะ G5 ของ Dispatcher เป็น `web/lib/attempts.ts` (`timedCall` ตัดที่ 60 วินาที · `runAttempts` ไม่เกิน 3 ครั้ง) ไม่มี import จึงทดสอบด้วย `node --test` ได้ · `detect()` และ `processItem()` ใช้ฟังก์ชันชุดนี้จริง ② เพิ่ม `web/tests/attempts.test.ts` 13 ข้อด้วยนาฬิกาปลอม: ตอบที่ 59 · 59.999 วินาที → สำเร็จ · 60 · 61 วินาที → ถูกตัดเป็นครั้งที่ล้ม · 500 → 200 สำเร็จครั้งที่ 2 · 500 ×3 → ไม่มีครั้งที่ 4 · ช้ากว่า 60 วินาที 3 ครั้ง → ล้มที่ครั้งที่ 3 ใช้ 180 วินาทีพอดี · timeout แล้วตอบที่ 59 วินาที → สำเร็จครั้งที่ 2 · งานที่กลับมาหลัง restart ใช้งบเดิม ③ mock รองรับ `fail1` และ TC-G5-1 ส่ง `fail1_a.jpg` คู่กับ `fail2_a.jpg` | `npm run test:unit` 72 / 72 · TC-G5-1 ผ่าน (`fail1` → `OK` `data-attempts="2"` · `fail2` → `OK` `3`) · [TEST-PLAN.md](TEST-PLAN.md) หัวข้อ 2.1 · 2.2 · 6.2 (BR-G5) · EC-6 |
| D3-a-03 | TC-G6-1 ตรวจ `Retry-After` แค่ 60 ที่ 201 (ระบบที่ตอบ 60 คงที่ก็ผ่าน) · ใช้บัญชีเดียวและงานหยุดนิ่ง ไม่ได้พิสูจน์ว่า P นับทั้งระบบและนับ `PROCESSING` | เพิ่ม **TC-G6-2**: `staff2` (U2) ส่ง `hold50_*` 10 ภาพ (mock ตอบหลัง ~50 วินาที → ค้าง `PROCESSING`) แล้วหยุด Dispatcher · U2 เติม 90 · `staff1` (U1) เติม 100 → P = 10 `PROCESSING` + 190 `QUEUED` = 200 จาก 2 เขต · ส่ง 8 · 9 · 16 (API) และ 17 (หน้าเว็บ) → `429` + `Retry-After` 60 · 120 · 120 · 180 · ตรวจซ้ำว่างาน 10 รายการยัง `PROCESSING` หลังตรวจ (จึงถูกนับ) และ `telemetry-pending` = 200 (ชุดที่ถูกปฏิเสธไม่ถูกบันทึก) · ย้าย P-A6 ออกจากข้อเสนอ | TC-G6-2 ผ่าน (3.9 วินาที) · GIF [TC-G6-2.gif](../evidence/gif/TC-G6-2.gif) · ถ้า `PROCESSING` ไม่ถูกนับ P จะเป็น 190 และชุด 8 รายการจะถูกรับ → test ล้ม |
| D3-a-04 | TC-G8-2 ตรวจแค่สถานะปัจจุบันกับสถานะเดิม ระบบที่ทิ้งชื่อผู้แก้ เหตุผล และเวลาก็ผ่าน | หน้า `/items/<id>` ใส่ `data-testid="override-entry"` พร้อม `data-from` `data-to` `data-user` `data-at` `data-reason` · TC-G8-2 แก้ `a8_f6_s6.jpg` ครั้งที่สอง (`WARN` → `ALERT`) แล้วเปิดหน้ารายละเอียด ตรวจประวัติ 2 แถวตามลำดับ · ผู้แก้ `reviewer1` · เหตุผลตรงที่กรอก · เวลารูปแบบ `YYYY-MM-DD HH:MM:SS` ไม่ย้อนกลับ · `data-original-status` ยังเป็น `OK` · ย้าย P-A1 ออกจากข้อเสนอ | TC-G8-2 ผ่าน · GIF [TC-G8-2.gif](../evidence/gif/TC-G8-2.gif) · FR-08 · BR-G8 · US-22 ในหัวข้อ 6 ของแผนชี้มาที่ TC-G8-2 |
| D3-a-05 | แผนบอกว่าการซ้อมฝั่ง GPU ใช้แค่ Python + pytest + standard library แต่ test import PyYAML · FastAPI · Uvicorn เครื่องที่ผ่าน E4 อาจล้ม | เพิ่ม `hw/app/ai/requirements-offline.txt` (pytest · pyyaml · fastapi · uvicorn · Python ≥ 3.10) · E4 ระบุคำสั่งติดตั้งและคำสั่งตรวจ import · TC-AI-1 ตรวจ import ก่อนรันและล้มพร้อมข้อความ "E4 not met" ถ้าไม่ครบ · หัวข้อ 3 · 7 · 10 ของแผนแก้ตาม | TC-AI-1 ผ่าน (27 passed · ไม่มี skipped) · [TEST-PLAN.md](TEST-PLAN.md) E4 |

## ข้อรุนแรงกลางและต่ำ

| รหัส | ระดับ | เรื่อง | ผล |
|---|---|---|---|
| D3-a-06 | Medium | ค่าขอบ G1 – G3 ที่ยังไม่รัน (29 ภาพ · 5,242,879 ไบต์ · ด่วน 4 ภาพ · PNG/.jpeg · 0 ไบต์ · MIME ขัดกัน) | **ยังไม่แก้** · unit test ครอบ G2 ตามนามสกุล/MIME/ขนาด 5 MiB แล้ว · ส่วนผ่านหน้าเว็บยังเป็นข้อเสนอ P-A4 · P-A5 |
| D3-a-07 | Medium | TC-G4-1 ไม่ตรวจสถานะ `QUEUED` ขณะหยุด · `data-seq` ว่าง · FIFO ในกลุ่มเดียวกัน · กรณีด่วนล้วน | **ยังไม่แก้** · P-A7 ยังเป็นข้อเสนอ |
| D3-a-08 | Medium | `data-attempts="3"` พิสูจน์ไม่ได้ว่าไม่มีครั้งที่ 4 · รายการอื่นไม่ได้ตรวจจำนวนครั้ง · ส่งใหม่หลัง `ERROR` | **แก้บางส่วน** · unit test นับการเรียกจริงว่าไม่มีครั้งที่ 4 (`calls` = [1, 2, 3]) · ยังไม่มี upstream ที่นับคำขอในชุด Playwright และยังไม่ทดสอบการส่งใหม่หลัง `ERROR` |
| D3-a-09 | Medium | 82 ÷ 137 ไม่ใช่จุดปัดครึ่งพอดี · ไม่มีหน่วยงานที่มีแต่ `INVALID`/`ERROR` | **แก้บางส่วน** · unit test (59.94 · 59.95 · 59.96 · 1/16 → 6.3) เข้าขั้นตอนรันและ Exit Criteria แล้ว (EC-6 · หัวข้อ 9) · กรณีรายงานที่มีแต่รายการถูกตัดออกยังไม่เพิ่ม |
| D3-a-10 | Medium | รายงานขึ้นกับวันปัจจุบัน · เส้นเที่ยงคืนไม่มี test ที่รันได้ | **ยังไม่แก้** · แผนเขียนตรงตามจริงแล้วว่าเป็นความเสี่ยงที่ยอมรับ (หัวข้อ 2.2 · 10) และเพิ่มข้อเสนอ P-A10 (เดิมแผนอ้างว่ามี unit test ซึ่งไม่จริง) |
| D3-a-11 | Medium | TC-G1-1 เริ่มจับเวลาก่อนเลือกไฟล์และใช้ `< 60000` · TC-ENV-1 ไม่วัดเวลาเปิดระบบ | **ยังไม่แก้** · การจับเวลาปัจจุบันเข้มกว่าที่กำหนด จึงล้มได้แต่ไม่ผ่านแบบผิด · เวลาเปิดจาก clone ใหม่วัดแยกใน E1 (91 วินาที · `app/SMOKE.md`) |
| D3-a-12 | Medium | TC-ITEM-1 ตรวจแค่ว่ามีเลข 9 และ 21 · TC-MOCK-1 ไม่ตรวจจำนวนตั้งต้น | **แก้บางส่วน** · TC-ITEM-1 ตรวจตัวเลข 4 ช่องตามลำดับ 9 · 7 · 5 · 21 · TC-MOCK-1 ยังตรวจเฉพาะสถานะ |
| D3-a-13 | Medium | ไม่มี test 300 แถวบนหน้าเดียว · เรียงใหม่ก่อน · ไม่แบ่งหน้า | **ยังไม่แก้** |
| D3-a-14 | Medium | G8: เหตุผลที่มีช่องว่างหัวท้ายผ่านหน้าเว็บ · body ผิดรูป · แก้รายการ `QUEUED`/`PROCESSING`/`ERROR` | **แก้บางส่วน** · unit test ครอบการตัดช่องว่าง (`"  นับขวดผิด  "` = 9 → ปฏิเสธ) · โค้ดตอบ `400`/`409` แล้วแต่ยังไม่มี Playwright |
| D3-a-15 | Medium | ยังไม่มีตารางบทบาท × endpoint ครบ (`401` ไม่มี session · reviewer ส่งงาน · API รายงาน) | **ยังไม่แก้** · แผนเขียนการครอบของ FR-12 ตามที่หมวด V14 ตรวจ |
| D3-a-16 | Medium | TC-TEL-1 ไม่เทียบ `data-upstream` ของแต่ละแถวกับล็อกทีละคำขอ · ไม่ตรวจ request id ซ้ำ · เส้น 30 วินาทีของ telemetry | **ยังไม่แก้** |
| D3-a-17 | Medium | TC-FO-1 เปิด `mock-ai-1` คืนโดยไม่รอพร้อม · TC-G4-1 ไม่มี `finally` คืน Dispatcher | **ยังไม่แก้** · TC-G6-2 ที่เพิ่มใหม่มี `finally` · ทุกข้อเริ่มด้วย reset ซึ่งเปิด Dispatcher คืนเสมอ |
| D3-a-18 | Medium | EC-2 ยอมให้ P1 ล้มได้ 2 ข้อ · EC-3 ไม่แยก "โยงถึง" กับ "ครอบจริง" · runner ไม่หยุดตาม Suspension | **แก้แล้ว** · EC-2 บังคับ P1 ผ่านทุกข้อ (ล้มได้เฉพาะ P2) · EC-3 ระบุว่าเป็นการโยงถึงและให้ดูคอลัมน์ "การครอบ" · Suspension เพิ่ม TC-ITEM-1 และเขียนขั้นตอนตรวจผลก่อนใช้รอบนั้น |
| D3-a-19 | Medium | แผนอ้างว่า loadgen ออฟไลน์รัน c1 c2 c3 แต่รันจริงเฉพาะ c3 · TC-AI-1 ยอมรับผลที่มี skipped | **แก้แล้ว** · แผนเขียนตามจริง (รัน c3 · c1 c2 ตรวจเฉพาะสูตร) · TC-AI-1 ไม่ยอมรับ `skipped` `xfail` `deselected` |
| D3-a-20 | Medium | TC-DASH-1 ไม่ตรวจเนื้อหาจริงของแต่ละช่อง และ server อื่นบนพอร์ต 3555 ทำให้ผ่านได้ | **ยังไม่แก้** |
| D3-a-21 | Low | แผนบอกว่าทุกข้อเริ่มด้วย reset แต่ 7 ข้อไม่ reset | **แก้แล้ว** · หัวข้อ 5 และ 7 ระบุข้อยกเว้น 7 ข้อและเหตุผล (ไม่แตะข้อมูลรายการ) |
| D3-a-22 | Low | ขั้นตอนที่เขียนต่างจาก test จริงหลายจุด (TC-G2-1 · TC-G8-2 · TC-G10-1 · TC-G9-1) | **แก้บางส่วน** · TC-G8-2 เขียนใหม่ตาม test · ข้ออื่นยังไม่ปรับ |
| D3-a-23 | Low | TC-G11-1 ใช้แถวแรกที่ตรง ไม่ตรวจว่ามีแถวเกิน | **ยังไม่แก้** |
| D3-a-24 | Low | ไม่มีกรณี `ALERT` ชนกับ `WARN` ตรง ๆ ใน Playwright | **ยังไม่แก้** · ระดับต่ำ ไม่กระทบค่าขอบในหัวข้อ 9 ของไฟล์โจทย์ |
| D3-a-25 | Low | งบ GIF 90 MB ต้องรวม GIF ฉาก GPU · `make-gifs.mjs` ข้ามวิดีโอที่หายหรือปล่อยไฟล์เกินขนาดได้ | **แก้แล้ว** · `make-gifs.mjs` จบด้วย exit 1 เมื่อไม่มีวิดีโอหรือ GIF เกิน 3 MB และพิมพ์ขนาดรวม · แผนกันงบ 9 MB ให้ฉาก GPU (Test Case ≤ 81 MB · ใช้จริง 28.6 MB) |

ข้อที่ "ยังไม่แก้" ทั้งหมดเป็นระดับกลางหรือต่ำ · ทีมเลือกแก้ข้อที่กระทบการตัดสินผลของหมวด V และกติกาที่มีตัวเลขก่อน ข้อที่เหลือเก็บไว้ในหัวข้อ 11 ของแผนหรือในตารางนี้

## ภาคผนวก · คำตอบดิบของผู้ตรวจ (Codex · ไม่แก้ไข)

````text
1. D3-a-01 · High · §6.1 FR-15 / §6.4 V17 / EC-4 · All 49 TC IDs match the suite, all 20 §9 cases have the correct expected statuses, and all 35 FR/BR rows exist. However, FR-15 references the entire suite without identifying specific detecting TCs. Three failed tests could represent one defective rule. · Map eligible TCs to R1–R4 and G3–G6 explicitly. Require three distinct defective rules confirmed by comparing normal and bug-mode results, with detecting TC IDs recorded separately.

2. D3-a-02 · High · §2.2 / TC-G5-1–2 / BR-G5 · The plan delegates retry-after-one-failure and the 60-second timeout boundary to unit tests, but `web/tests/rules.test.ts` contains neither. Both executable G5 cases finish after three attempts. · Add deterministic dispatcher tests for `500 → 200`, responses at 59 seconds, cancellation at 60 seconds and late responses at 61 seconds. Verify attempts and final status.

3. D3-a-03 · High · TC-G6-1 / §6.2 BR-G6 / P-A6 · The executable test verifies only `Retry-After: 60` at 201. A constant 60-second implementation would pass. It also uses one account and a paused dispatcher, leaving the global, cross-unit and `PROCESSING` counting requirements unverified. · Promote P-A6 into executable coverage. Verify 208/209/216/217 produce 60/120/120/180 seconds, distribute pending work across both units, and test controlled in-flight items.

4. D3-a-04 · High · TC-G8-2 / FR-08 / FR-09 / BR-G8 · Coverage is marked complete although the suite verifies only current and original statuses. A system that discards reviewer identity, reason and modification time would pass. These are explicit G8 requirements. · Implement P-A1 and perform two successive overrides on one item. Assert both history entries, reviewer, reasons, timestamps, transitions and unchanged original status.

5. D3-a-05 · High · §3 / E4 / TC-AI-1 / §7 · The plan claims the offline AI rehearsal needs only Python, pytest and the standard library. The invoked tests import PyYAML, FastAPI and Uvicorn. A clean environment satisfying E4 can still fail. · Document the offline dependencies and supported Python version, provide installation instructions, and verify imports before execution.

6. D3-a-06 · Medium · §6.2 BR-G1–G3 / P-A4 / P-A5 · The executable plan omits 29 normal images, a 5,242,879-byte image and four urgent images. Valid PNG/JPEG-extension cases, zero-byte files and conflicting MIME types are also absent. One- and two-image acceptance already occur elsewhere but are missing from the boundary mapping. · Promote P-A4/P-A5, add valid PNG and `.jpeg` fixtures, and trace existing one- and two-image cases explicitly.

7. D3-a-07 · Medium · TC-G4-1 / FR-03 / FR-04 / BR-G4 · The suite verifies the exact priority pattern and sequence numbers after dispatch. It never checks the claimed paused `QUEUED` state, empty `data-seq`, zero attempts or FIFO ordering within each priority group. The urgent-only exception remains P-A7. · Inspect all 20 rows before resuming, compare ordered filenames after dispatch, and execute the six-urgent-item scenario.

8. D3-a-08 · Medium · TC-G5-2 / FR-05 · `data-attempts="3"` cannot independently establish that a fourth request never occurred. Successful companion items have no attempt-count assertion, and resubmission after `ERROR` is untested. · Count actual calls with an instrumented upstream, assert one attempt for unaffected items, and resubmit the failed image to verify a new ID and independent retry budget.

9. D3-a-09 · Medium · TC-G9-1 / TC-G10-1 / BR-G9 · The G10 expected values are correct, but `82/137 × 100 ≈ 59.8540` is not an exact half-up tie. The Playwright suite cannot distinguish half-up from half-even rounding. It also tests an empty unit instead of a nonempty unit containing only `INVALID` and `ERROR`. · Include the existing web unit tests in the documented execution procedure, covering 59.94/59.95/59.96 and `1/16 → 6.3`. Add report cases for excluded-only records and a single `OK` record.

10. D3-a-10 · Medium · §2.2 / §7 / TC-G9-1–TC-G11-1 / NFR-06 · The report cases depend on the current day. The manual midnight exclusion is unenforced, the default Bangkok date is never independently asserted, and the claimed midnight unit test is absent. · Use controlled submission timestamps around `16:59:59.999Z` and `17:00:00.000Z`, assert the corresponding Bangkok dates, and select the intended report date explicitly.

11. D3-a-11 · Medium · TC-G1-1 / TC-ENV-1 / EC-5 · `common.spec.ts:58–62` starts timing before file selection and asserts `< 60,000 ms`, whereas the plan specifies `≤ 60,000 ms` from submission. TC-ENV-1 checks an already-running service without measuring the 600-second startup limit. · Start timing at submission, use the inclusive limit, account for polling delay, and record startup-to-health elapsed time in a reproducible preflight check.

12. D3-a-12 · Medium · TC-ITEM-1 / FR-08 / TC-MOCK-1 · `extra.spec.ts:18–20` checks only that `.counts` contains `9` and `21`, plus 21 boxes. Incorrect Fanta and Sprite counts could pass. TC-MOCK-1 checks `OK` without verifying the required default counts. · Assert exact labelled counts `(9,7,5)`, total 21, image availability and per-class box counts. Verify `(8,8,8)` for `cooler.jpg`.

13. D3-a-13 · Medium · §6.1 FR-07 / NFR-09 · The plan claims complete results-page coverage, but no executable case verifies 300 visible rows, absence of pagination, newest-first ordering or the complete required attribute set. The largest bulk setup uses API polling. · Submit 300 items in drained batches, then verify 300 distinct visible rows, descending IDs, required attributes and automatic refresh.

14. D3-a-14 · Medium · TC-G8-1–3 / FR-09 · The suite covers reasons of 9, 10 and 11 code points but omits whitespace trimming, non-string payloads and prohibited overrides of `QUEUED`, `PROCESSING` and `ERROR` items. · Add trimmed nine-character rejection, malformed payload `400` and ineligible-state `409` cases. Verify no status or history mutation.

15. D3-a-15 · Medium · TC-AUTH-1–2 / TC-G12-1–3 / FR-01 / FR-12 · The required V14 scenarios are represented, but the broader claim of complete authorization coverage is unsupported. Failed login is checked only through the UI, and unauthenticated APIs, reviewer submission, reverse cross-unit access and protected report APIs remain unchecked. · Add session-cookie assertions and a role-by-endpoint matrix with expected `401`, `403`, redirects and permitted responses.

16. D3-a-16 · Medium · TC-TEL-1 / FR-05 / FR-11 / NFR-07 · `common.spec.ts:404–413` confirms request IDs exist in the log and both upstream addresses occur collectively. It never compares each row’s `data-upstream` with its corresponding log entry. Duplicate request IDs or swapped upstream values could pass. The 30-second telemetry boundary is also untested. · Assert unique IDs, exact per-request upstream equality and controlled telemetry states immediately before, at and after the 30-second boundary.

17. D3-a-17 · Medium · TC-FO-1 / TC-G4-1 / §10 · TC-FO-1 relies on shared infrastructure and starts the stopped container in `finally` without waiting for readiness. TC-G4-1 lacks `finally` around dispatcher pausing. Failures or reordered execution can contaminate subsequent tests. · Restore dispatcher and container state in guaranteed cleanup, then poll both upstreams until healthy before releasing the environment.

18. D3-a-18 · Medium · §8 EC-2 / EC-3 / Suspension · The numeric minimums satisfy D2d, and 47/49 correctly implements 95%. However, EC-2 permits two failures, including P1 cases classified below High, while the plan claims complete normal-mode correctness. EC-3 measures trace links without distinguishing partial verification. The configured runner also continues after suspension-triggering failures. · Separate trace coverage from verified coverage, require all mandatory P1 cases to pass, define severity criteria and enforce the suspension policy through the runner or a documented supervisory procedure.

19. D3-a-19 · Medium · TC-AI-1 / §6.1 FR-18 · The traceability table claims offline load generation for c1, c2 and c3. `ai/tests/test_rehearsal.py:176,194` invokes the load generator only with c3. c1 and c2 appear in synthetic statistics tests. The wrapper also accepts a pytest summary containing skipped tests. · Execute all three configurations or narrow the coverage claim. Verify the expected collected test set and reject unexpected skips.

20. D3-a-20 · Medium · TC-DASH-1 / FR-19 · Four visible containers, a nonempty GPU element and an `HH:MM:SS` string do not establish that two GPUs, training graphs, evaluation progress, commit, phase and UTC time are displayed correctly. A pre-existing service on port 3555 could also satisfy the readiness check. · Assert each panel’s actual content, both GPU identities, commit, phase and UTC clock progression. Verify that the spawned server owns the test endpoint.

21. D3-a-21 · Low · §5 common preconditions / §6.1 FR-14 · The plan states that every test begins with reset. TC-ENV-1, TC-AUTH-1, TC-AUTH-2, TC-G12-2, TC-G12-3, TC-AI-1 and TC-DASH-1 do not call `reset()`. Reset success alone also does not establish its documented effects. · Document legitimate exceptions or centralize setup in a fixture. Add a reset-contract test for cleared records, preserved accounts, resumed dispatch and sequence restart at 1.

22. D3-a-22 · Low · §5.2 / §5.4 / §5.5 · Several written expectations differ from the executable assertions. TC-G2-1 allows any final status while the suite requires `OK`. TC-G8-2 describes first and second rows while the suite selects filenames. TC-G10-1 uses API submissions for both units and the additional image. TC-G9-1 checks U2 `NA` before the override only. · Align each step and expected result with the actual selectors, submission method, HTTP status and assertion point.

23. D3-a-23 · Low · TC-G11-1 / BR-G11 · The CSV test finds the first matching line for each unit. Duplicate or extra rows can pass, and the expected date is taken from the same UI being verified. · Require exactly three lines including the header, exactly one row per unit, an independently determined date and fixture-derived totals.

24. D3-a-24 · Low · §6.2 BR-G7 / V6 · All mandatory precedence cases have correct statuses, but the Playwright suite lacks a direct `ALERT` versus `WARN` conflict. TC-R4-2 and TC-R4-3 exercise two rules that both produce `ALERT`. · Add `a4_f4_s1.jpg` → `ALERT` and trace the existing equivalent web unit test.

25. D3-a-25 · Low · §9–10 / D4a · The plan budgets 90 MB for the 49 TC GIFs alone, while the README applies that combined limit to TC and GPU-scene GIFs. `make-gifs.mjs` can skip missing videos or retain oversized output after exhausting its palette reductions. · Validate the complete expected GIF inventory, final duration, width, frame rate, individual size and combined size including all three GPU scenes. Fail evidence generation when a limit is violated.

High: 5 · Medium: 15 · Low: 5
````
