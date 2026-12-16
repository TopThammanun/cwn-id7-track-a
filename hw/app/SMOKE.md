# SMOKE · บล็อก B13 รวมระบบและทดสอบ (แทร็ก A · CoolerCheck)

บันทึกการรวมระบบโหมดจำลองบนเครื่องเรา (Windows 11 · Docker Desktop 28.4 · Node 22.16 · Python 3.13) วันที่ 16 ธันวาคม 2569 · เวลาเป็น UTC

## 1. เปิดระบบจาก clone ใหม่

```bash
git clone https://github.com/TopThammanun/cwn-id7-track-a.git && cd cwn-id7-track-a/hw/app
cp .env.example .env
docker compose build --no-cache && docker compose up -d     # ทดสอบด้วย -p fresh-a และ WEB_PORT=3450 เพื่อไม่ชนกับ stack หลัก
```

| ตรวจ | ผล |
|---|---|
| `GET /api/health` หลังเริ่มคำสั่ง build (clone ใหม่ · build ไม่ใช้ cache) | `{"status":"ok"}` ภายใน **91 วินาที** (เกณฑ์ ≤ 600 วินาที) |
| `GET /api/stamp` | `{"tag":"hw-7a-u59f6q","mode":"mock","commit":"5bf227d",…}` · อ่าน commit จาก `packed-refs` ของ clone ได้ |
| service | `web` · `db` · `nginx` · `mock-ai-0` · `mock-ai-1` ครบ 5 ชื่อ |

## 2. Smoke ผ่าน API (curl)

| สิ่งที่ส่ง | ผลที่ได้ |
|---|---|
| ชุด 9 ภาพ: `a8_f6_s6` `a7_f6_s6` `a3_f3_s3` `a12_f12_s0` `a20_f20_s6` `a0_f0_s0` `cooler` `fail2_x` `poison_x` | `OK` · `WARN` · `ALERT` · `ALERT` · `INVALID` · `INVALID` · `OK` · `OK` (ส่ง 3 ครั้ง) · `ERROR` (ส่ง 3 ครั้ง) · `data-seq` 1–9 |
| ชุด 30 ภาพ | สถานะสุดท้ายครบใน 1.6 วินาที · upstream `127.0.0.1:8101` 15 รายการ / `127.0.0.1:8201` 15 รายการ |
| `docker compose stop mock-ai-1` → รอ 10 วินาที → ส่ง 20 ภาพ | ได้ `OK` ครบ 20 · NGINX ลองซ้ำไป `8101` (`X-Upstream: 127.0.0.1:8201, 127.0.0.1:8101`) · `/telemetry` แสดง 8201 `down` |

## 3. ปัญหาที่พบระหว่างรวมระบบและการแก้

| # | อาการ | สาเหตุ | แก้ |
|---|---|---|---|
| 1 | 8 คำขอพร้อมกันไปที่ `8101` ทั้งหมด | NGINX หลาย worker นับ `least_conn` แยกกันเมื่อไม่มี shared zone | ใส่ `zone ai_backend 64k;` ใน upstream ทุกไฟล์ (โหมดจำลอง + `ai/serve/nginx*.conf`) |
| 2 | restart เฉพาะ `nginx` แล้วทุกรายการเป็น `ERROR` (`X-Upstream: ai_backend`) | mock-ai ใช้ network namespace ของ nginx ที่ถูกสร้างใหม่ | ระบุใน `docker-compose.yml`: restart nginx ต้อง recreate mock ด้วย · กรอง `X-Upstream` ให้รับเฉพาะ `host:port` |
| 3 | `POST /api/test/reset` ตอบ 500 (deadlock `40P01`) 5 จาก 40 ครั้ง | reset TRUNCATE `items` ก่อน lock แถว `dispatcher_state` สวนทางกับ picker | reset lock `dispatcher_state` ก่อน แล้ว TRUNCATE `items` ก่อน `overrides` (ลำดับเดียวกับ picker และ API แก้ผล) |
| 4 | รีวิวไขว้โดย Codex 2 รอบ 18 ข้อ | ดู `hw/plan/REPORT.md` และ `hw/agent-team/board.md` | รับแก้ 17 ข้อ · ชี้แจงเหตุผล 1 ข้อ |

## 4. ผลทดสอบอัตโนมัติ

| ชุด | ผล |
|---|---|
| Playwright โหมดจำลอง `hw/test/e2e` | **49/49 ผ่าน** (4.1 นาที) · GIF 49 ไฟล์ใน `hw/evidence/gif/` · รายละเอียด [TEST-REPORT](../test/TEST-REPORT.md) |
| Playwright กับ `BUG_MODE=1` | ไม่ผ่าน 8 ข้อ · จับบั๊กได้ 3 จาก 3 · รายละเอียด [BUG-HUNT](../test/BUG-HUNT.md) |
| unit test `web/tests/rules.test.ts` (`npm run test:unit`) | 59/59 ผ่าน |
| ซ้อมสคริปต์ฝั่ง GPU `ai/tests` (`python -m pytest`) | 27/27 ผ่าน (ไม่มี GPU: ใช้ server ปลอมและโมเดลจำลอง) |
