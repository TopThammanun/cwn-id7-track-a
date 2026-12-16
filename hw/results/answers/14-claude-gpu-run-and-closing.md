# 14 · Claude (yolo1) · ระยะ M · C · E บน GPU จริง และการตรวจจำลองก่อนส่ง · แทร็ก A

คำตอบของ AI ต่อคำสั่งในหัวข้อ 16 ของ [`PROMPTS.md`](../../PROMPTS.md) · สรุปจากรายงานที่ส่งให้พนักงานหลังงานแต่ละช่วง (ตัวเลขทั้งหมดอยู่ในไฟล์ผลดิบของ `results/` และ branch `evidence-live`)

## 1. เช่าเครื่องและรันตาม runbook (16 ธ.ค. 2569 · 18:53–20:14 UTC)

- เครื่อง: Vast.ai `66270016` · 2× RTX 3090 · Adelaide, Australia · ป้ายเครื่อง `hw-7a-u59f6q` · ก่อนหน้านี้ลบทิ้ง 2 เครื่อง: เครื่องที่ค้าง `loading` และเครื่องที่ระบุ South Carolina แต่ IP เป็นของ China Mobile (อาจารย์สั่งให้เลี่ยงเครื่องในจีน) · หลังจากนั้นตรวจตำแหน่งของ IP ก่อนเช่าทุกครั้ง
- เปิด `recorder.py` เป็นงานแรก (sha256 ตรงกับของผู้สอน) · heartbeat 652 บรรทัด · push ทุก ~10 นาที
- `setup`: ดาวน์โหลด soda-bottles รุ่น 4 (train 1,547 · val 486 · ลบ Test Set โดยไม่อ่าน · ไม่มีภาพซ้ำกับชุดลับ)
- `train`: YOLO11s · `imgsz` 960 · 60 epoch ใน 15.9 นาที · `baseline.pt` บันทึกเมื่อจบ epoch 3 · เลือก checkpoint และ `conf_threshold` 0.50 จาก validation: `status_agreement` 97.3 (Baseline 92.2)
- `eval`: validation 486 ภาพ × 2 โมเดล และชุดวัดผลลับ 200 ภาพ × 2 โมเดล ผ่าน NGINX แบบที่ 3 (8 process) · ไม่มี error
- `serve`: ต่อเว็บโหมด GPU ส่ง 10 ภาพแรกของ `ORDER` ได้สถานะครบ · อัด `gpu-e2e.gif`
- `load`: ความจุ `c1` 64 · `c2` 96 · `c3` 192 · อัด `gpu-load.gif`
- `failover`: 96 ผู้ใช้ · หยุด `8201`–`8204` ที่วินาที 30.03 · error ทุกช่วง = 0 → ผ่าน · `selfcheck.py` PASS · อัด `gpu-failover.gif`
- `teardown`: เก็บผลกลับ (sha256 ตรงกับ heartbeat ทุกไฟล์) · ปิด recorder ด้วย SIGTERM (`final_push=ok`) · ลบเครื่อง · `instances_empty.txt` · วิดีโอย้อนตรวจ 1 นาทีหลังลบเครื่อง

## 2. ปัญหาที่พบและการตัดสินใจ

| ปัญหา | ทำอย่างไร |
|---|---|
| `nginx -t` ล้ม `could not build map_hash` (key 43 ตัวจาก `token_urlsafe(32)` ที่ runbook แนะนำ) | `cluster.sh apikey` เขียน `map_hash_bucket_size 256;` · ซ้อมออฟไลน์ผ่าน 27/27 หลังแก้ |
| พนักงานยังไม่ได้ล็อกอิน Vast.ai ตอนเทรน | ช่อง 1 ของ timelapse ไม่มีภาพหน้า Instances (มีบรรทัด label · GPU · ราคาจาก CLI) · บันทึกไว้ใน DELIVERY ตามจริง |
| `gpu-failover.gif` เห็นกลุ่ม GPU 1 เป็น `down` เพียง 1 จาก 4 upstream | บันทึกเหตุผลใน SERVING.md หัวข้อ 5 · ไม่รัน Failover ซ้ำเพราะรอบแรกเป็นรอบที่ใช้ตัดสิน |
| `loadgen_raw.jsonl` 144 MB | commit เป็น `.gz` ตามข้อกำหนด (sha256 ก่อนบีบตรงกับ heartbeat) |

## 3. การตรวจจำลองก่อนส่ง

- คำนวณซ้ำจากข้อมูลดิบ: โซ่ hash ของ heartbeat · เวลา push ฝั่ง server · ช่วง `train` · ทุก `request_id` ใน `predictions.jsonl` `baseline_predictions.jsonl` `loadgen_raw.jsonl` (377,052 คำขอ) พบใน `nginx_access.log` 1 : 1 · `summary.json` ตรงกับที่คำนวณซ้ำทุกค่า · Failover สอดคล้องกับ `nginx_error.log` และ heartbeat
- เปิดเว็บจาก clone ใหม่ของ GitHub ด้วย 3 คำสั่ง: `/api/health` ตอบใน 46 วินาที (image มี cache) · Test Case ของเว็บผ่าน 47/47
- ผู้ตรวจจำลอง (Claude sub-agent ที่ไม่เห็นบทสนทนาเดิม) พบตัวเลขและคำที่ค้างจากรุ่นก่อนในเอกสาร: แก้ใน DELIVERY · REPORT · TEST-PLAN · BUG-HUNT · DESIGN แล้ว · จุดที่อยู่ในไฟล์ของ `results/` ซึ่ง sha256 ถูกบันทึกใน heartbeat ไม่แก้ไฟล์ แต่บันทึกค่าที่ถูกไว้ใน DELIVERY หัวข้อ 5
- สิ่งที่แก้ไม่ได้หลังลบเครื่อง (บอกไว้ใน DELIVERY): แถวที่ 11 ใน `gpu-e2e.gif` ที่ค้างจากโหมดจำลอง · ค่า `epochs: 61` ใน `train-config.json` · ช่อง 1 ของ timelapse
