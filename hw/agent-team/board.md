# board.md · กระดานความรู้ของทีมระหว่างรัน

ข้อค้นพบที่ส่งต่อให้งานถัดไป (รูปแบบเดียวกับ `BOARD:` ของ agent-team · เวลา UTC)

- 2026-12-16T10:08:50Z **yolo1**: สัญญากลางของทีม (CONTRACT.md): ป้ายเครื่อง nonce SEED · API /v1/detect และ /v1/chat/completions · data-testid · บั๊ก BUG_MODE 3 ข้อต่อแทร็ก · ทุก agent อ่านก่อนเริ่ม
- 2026-12-16T10:25:50Z **yolo1**: พบระหว่างรวมระบบ: NGINX worker_processes auto นับ least_conn แยกต่อ worker → 8 คำขอพร้อมกันไป upstream แรกหมด · ทุก upstream ต้องมี `zone ai_backend 64k;` (ส่งข้อความถึง agent ฝั่ง GPU ทั้ง 2 แทร็กแล้ว)
- 2026-12-16T10:26:43Z **yolo1**: mock-ai ใช้ network_mode service:nginx: restart เฉพาะ nginx ทำให้ mock ค้างใน namespace เก่า → ต้อง recreate nginx กับ mock พร้อมกัน
- 2026-12-16T10:31:00Z **yolo2**: เอกสารระยะ A แทร็ก A เสร็จ: 23 User Story (Must 20) · BR 16 ข้อพร้อมค่าขอบ 3 จุด · Mermaid 4 ภาพ render ได้
- 2026-12-16T10:36:00Z **yolo2**: เอกสารระยะ A แทร็ก B เสร็จ: 24 User Story (Must 20) · ข้อความอ้างบทสัมภาษณ์ 54 จุดตรงตามไฟล์โจทย์
- 2026-12-16T10:42:28Z **yolo1**: Playwright ชุดแรก: reset ตอบ 500 เป็นครั้งคราว (deadlock 40P01) · แก้ลำดับ lock ของ reset ให้เหมือน picker
- 2026-12-16T10:52:00Z **yolo2**: สคริปต์ฝั่ง GPU แทร็ก B: เลือก LoRA บน bf16 (rank 16 · 2 epoch) แทน QLoRA เพราะเร็วกว่าและ vLLM เสิร์ฟบน bf16 · ซ้อมออฟไลน์ 64 ข้อผ่าน
- 2026-12-16T10:56:00Z **yolo2**: สคริปต์ฝั่ง GPU แทร็ก A: imgsz 960 · 60 epoch พร้อมตัวคุมเวลา 50 นาที (ไม่ใช้ time=) · ไฟล์ key ของ NGINX ต้องเป็น map ระดับ http · ซ้อมออฟไลน์ 27 ข้อผ่าน
- 2026-12-16T11:01:24Z **cyolo1**: รีวิว B04 รอบ 1: 12 ข้อ (High 2: G5 นับครั้งหายเมื่อรีสตาร์ต · G4 อ่านหัวคิว 2 snapshot) → CHANGES_REQUESTED
- 2026-12-16T11:02:16Z **cyolo1**: B07 unit test ของ rules.ts: A 59 ข้อ · B 100 ข้อ ผ่านทั้งหมด · คำสั่ง `node --test tests/` ใช้กับ Node 22.16 ไม่ได้ ต้องระบุไฟล์
- 2026-12-16T11:06:23Z **cyolo1**: รีวิว B04 รอบ 2: 6 ข้อ (Medium 5 · Low 1) → CHANGES_REQUESTED · yolo1 แก้ครบทั้ง 6
- 2026-12-16T11:08:19Z **cyolo1**: รีวิว B04 รอบ 3 ล้ม: Codex แจ้ง usage limit (รีเซ็ต 14:43Z)
- 2026-12-16T11:12:00Z **yolo2**: ผู้ตัดสิน B08: ไม่ต้องเปลี่ยนค่าในสคริปต์เทรนทั้ง 2 แทร็ก (A ผสมจาก 2 คำตอบ · B Claude ชนะ)
- 2026-12-16T11:16:00Z **yolo2**: สำรวจเว็บ (D1) พบ High 1 ข้อ (reset deadlock · แก้แล้ว) · Low 5 ข้อ → yolo1 แก้: วันที่ไม่ถูกต้อง 400 · รายการเขตอื่น redirect/403 · กรอง X-Upstream
- 2026-12-16T14:51:49Z **cyolo1**: D3 แทร็ก A: ตรวจ Test Plan ไขว้ค่าย → High 5 · Medium 15 · Low 5 (EC-4 ไม่ระบุ TC ต่อกติกา · ไม่มี test ของ timeout G5 · Retry-After ตรวจจุดเดียว · ไม่ตรวจประวัติการแก้ผล · dependency ของการซ้อมออฟไลน์)
- 2026-12-16T14:55:31Z **cyolo1**: D3 แทร็ก B: High 2 · Medium 22 · Low 4 (TC-SSE-1 นับการยาวขึ้นที่มาพร้อมสถานะสุดท้าย · admin1 กับหน้ารายละเอียดและ SSE ยังไม่ถูกรัน)
- 2026-12-16T14:56:49Z **cyolo1**: รีวิว B04 รอบ 3 (รันซ้ำหลังโควตารีเซ็ต): Low 2 ข้อ → APPROVED
- 2026-12-16T15:20:21Z **yolo1**: แก้ข้อ High ของ D3 ครบทั้ง 2 แทร็ก: lib/attempts.ts + unit test G5 ด้วยนาฬิกาปลอม · TC-G6-2 (2 หน่วยงาน + PROCESSING · Retry-After 4 จุด) · TC-G8-2 ตรวจประวัติ · TC-SSE-1 ใหม่ · TC-G12-2 admin1 · รันใหม่ทั้งชุดและล่าบั๊กซ้ำ
