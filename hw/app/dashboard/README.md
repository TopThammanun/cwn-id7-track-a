# Live Training Dashboard · timelapse · วิดีโอย้อนตรวจ Vast.ai

โค้ดชุดนี้รันบน **เครื่องเรา** (Windows หรือ Linux) ไม่ได้รันบนเครื่องที่เช่า และใช้กับ 2 ขั้นของ README กลางหัวข้อ "ระบบหลักฐาน"

- **ขั้นที่ 4**: หน้า Live Training Dashboard ขนาด 1280 × 720 มี 4 ช่อง จับภาพทุก 20 วินาทีตลอดช่วง `train` และ `eval` แล้วคัดลอกขึ้นเครื่องที่เช่าทันที จากนั้นรวมเป็น `train.mp4` และ `eval.mp4`
- **ขั้นที่ 7 ลำดับ 4–5**: วิดีโอ `vast_backcheck.mp4` (หน้า Billing → หน้า Instances ที่ว่าง) และ export `vast_billing.csv`

โฟลเดอร์นี้เหมือนกันทั้ง repository แทร็ก A และแทร็ก B ต่างกันแค่ค่าใน `.env.example`

![ตัวอย่างหน้า dashboard ในโหมด demo ช่วง eval: ซ้ายบนภาพการ์ดเครื่องจากหน้า Instances ที่เบลอแล้ว ขวาบน GPU 2 ใบ ซ้ายล่างกราฟ loss และ mAP50 ขวาล่างความคืบหน้า eval ต่อ upstream](demo/preview.jpg)
*ภาพจากโหมด `--demo` (ข้อมูลปลอม มีป้าย DEMO DATA)*

## ไฟล์

| ไฟล์ | หน้าที่ |
|---|---|
| `server.mjs` | เว็บ dashboard ที่ `http://127.0.0.1:3555/` (ฟังที่ 127.0.0.1 เท่านั้น) เปิด SSH ไปเครื่องที่เช่า 1 session ค้างไว้ แล้วรัน `probe.py` ผ่าน stdin |
| `probe.py` | สคริปต์อ่านอย่างเดียวที่รันบนเครื่องที่เช่า (ไม่ถูกเขียนลงดิสก์ของเครื่องนั้น): `nvidia-smi` ทุก 3 วินาที · `~/hw/PHASE` · `git -C ~/evidence rev-parse --short HEAD` · `train-log.csv` `val-log.csv` (อ่านเฉพาะส่วนที่เพิ่ม) ทุก 10 วินาที · `baseline_predictions.jsonl` `predictions.jsonl` `val_predictions.jsonl` · จำนวนแถวของ `manifest.csv` · ช่อง label/GPU/$ต่อชั่วโมง/เวลาเริ่ม จาก `vast_instance_start.json` |
| `public/` | หน้าเว็บ 1280 × 720 (HTML + CSS + JS ล้วน กราฟเป็น SVG ไม่ใช้ CDN) |
| `vast_snap.mjs` | Playwright เปิดหน้า Instances ของ Vast.ai ด้วย storage state ของเรา เบลออีเมล ยอดเงิน และ API key ตรวจซ้ำว่าไม่มีอะไรหลุด แล้วเขียน `shots/vast_latest.jpg` ทุก 30 วินาที |
| `capture.mjs` | จับภาพ dashboard ทุก 20 วินาที → `frames/<phase>_NNNN.jpg` → `scp` + `mv` ขึ้น `~/evidence/evidence/live/timelapse/frames/` และบันทึกเวลาอัปโหลดใน `frames/capture-log.csv` |
| `make_timelapse.sh` | รันบนเครื่องที่เช่าก่อน `teardown`: คำสั่ง ffmpeg 2 บรรทัดตาม README กลาง + ตรวจขนาดและความยาว |
| `backcheck.mjs` | อัด `vast_backcheck.mp4` · `--preview` ภาพตรวจการเบลอ · `--export-billing` ดาวน์โหลด CSV บิล |
| `lib/blur.mjs` | ตัวเบลอที่ฉีดเข้าทุกหน้าก่อนสคริปต์ของเว็บทำงาน (ใช้ร่วมกันใน `vast_snap` และ `backcheck`) |
| `lib/config.mjs` | อ่านค่าจาก CLI → ตัวแปรแวดล้อม → `.env` |
| `demo/` | ข้อมูลตัวอย่างของเครื่องปลอม (`sample-a/` `sample-b/`: `train-log.sample.csv` `val-log.sample.csv` `manifest.sample.csv` `*.sample.jsonl` · ชื่อมี `.sample` เพื่อไม่ให้ซ้ำกับไฟล์ผลจริงใน `hw/results/`) และตัวจำลองที่เพิ่มแถวทุกวินาที |
| `test/` | หน้า Vast.ai ปลอม (`fixtures/vast_fake.html`: อีเมลปลอม ยอด `$12.34` API key 64 ตัว) และ `blur_test.mjs` |

## ติดตั้ง (ครั้งเดียว)

ต้องมี Node 22 · OpenSSH client (`ssh` `scp` มีใน Windows 10/11 อยู่แล้ว) · ffmpeg · Python 3 (ใช้เฉพาะโหมด demo)

```bash
cd hw/app/dashboard
npm ci                                 # playwright 1.65.2 ตาม package-lock.json
npx playwright install chromium
ffmpeg -version                        # Windows: winget install Gyan.FFmpeg
cp .env.example .env                   # .env ถูก git-ignore
```

## สร้าง storage state ของ Vast.ai (ครั้งเดียว ก่อนวันเช่า)

storage state คือ session ที่ล็อกอินแล้ว **มีค่าเท่ากับรหัสผ่าน**: เก็บนอก repository เท่านั้น ห้าม commit ห้ามคัดลอกขึ้นเครื่องที่เช่า

```powershell
# PowerShell (Windows)
New-Item -ItemType Directory -Force $HOME\.vast | Out-Null
npx playwright codegen --save-storage="$HOME\.vast\vast-state.json" https://cloud.vast.ai/
```

```bash
# Linux
mkdir -p ~/.vast && npx playwright codegen --save-storage="$HOME/.vast/vast-state.json" https://cloud.vast.ai/
```

1. ล็อกอิน Vast.ai ในหน้าต่างที่เปิดขึ้นจนเห็นหน้า Instances
2. **ปิดหน้าต่างเบราว์เซอร์** (ไฟล์ถูกเขียนตอนปิด) แล้วปิดหน้าต่าง Inspector
3. ใส่พาธใน `.env`: `VAST_STATE=C:\Users\<ชื่อ>\.vast\vast-state.json`
4. ตรวจ: `node vast_snap.mjs --once` แล้วเปิดดู `shots/vast_latest.jpg` ว่าเห็นหน้า Instances และอีเมล/ยอดเงินถูกเบลอ

`vast_snap.mjs` และ `backcheck.mjs` จะไม่ยอมทำงานถ้าพาธอยู่ใน repository · ทั้งสองส่งพาธให้ Playwright อ่านเท่านั้น ไม่พิมพ์ ไม่คัดลอก ไม่เขียนไฟล์นี้ · ถ้าล็อกอินด้วย Google แล้วถูกบล็อก ใช้ `npx playwright codegen --channel=chrome ...` หรือล็อกอินด้วยอีเมลและรหัสผ่าน

## ค่าของแต่ละแทร็ก

| | แทร็ก A (repo `cwn-id7-track-a`) | แทร็ก B (repo `cwn-id7-track-b`) |
|---|---|---|
| `TRACK` | `A` | `B` |
| `TAG` (ป้ายเครื่อง) | `hw-7a-u59f6q` | `hw-7b-rt7t0a` |
| `NONCE` | `u59f6qdhnzm1` | `rt7t0axiapsj` |
| `METRIC_LABEL` (`val_metric` ใน `val-log.csv`) | `mAP50` | `macro_f1` |
| upstream ที่จะเห็นในช่อง 4 | `127.0.0.1:8101`–`8104` · `8201`–`8204` | `127.0.0.1:8001` · `8002` |

ค่าเหล่านี้อยู่ใน `.env.example` ของแต่ละ repository แล้ว · ช่องที่ต้องเติมในวันเช่าคือ `BOX_HOST` `BOX_PORT` `SSH_KEY` `VAST_STATE` (และ `VAST_INSTANCE_ID` สำหรับวิดีโอย้อนตรวจ)

## ลำดับในวันเช่าเครื่อง

ก่อนเริ่ม: เช่าเครื่องแล้ว · เปิด recorder แล้ว · วาง `vast_instance_start.json` ที่ `~/evidence/evidence/live/` แล้ว · `~/hw/PHASE` = `setup` (README กลาง ขั้นที่ 2)

1. เติม `.env`: `BOX_HOST` `BOX_PORT` (จากปุ่ม SSH ของ instance เช่น `ssh -p 41234 root@ssh5.vast.ai`) · `SSH_KEY` · `VAST_INSTANCE_ID`
2. ทดสอบ SSH แบบไม่ถามรหัส และปิด tmux อัตโนมัติของ Vast.ai: `ssh -p <BOX_PORT> -i <SSH_KEY> root@<BOX_HOST> "touch ~/.no_auto_tmux; cat ~/hw/PHASE; nvidia-smi -L"`
3. หน้าต่างที่ 1: `npm run dashboard` แล้วเปิด `http://127.0.0.1:3555/` ดูว่าช่อง 2 เห็น GPU 2 ใบ และมุมขวาบนมี nonce · sha ของ `~/evidence` · instance id
4. หน้าต่างที่ 2: `npm run snap` (เปิดค้างไว้ อัปเดตช่อง 1 ทุก 30 วินาที)
5. หน้าต่างที่ 3: `npm run capture` **ก่อน** `echo train > ~/hw/PHASE` · สคริปต์รอจนช่วงเป็น `train` แล้วจับภาพทุก 20 วินาที ต่อเนื่องไปช่วง `eval` (ชื่อไฟล์เปลี่ยนเป็น `eval_0001.jpg` เอง) และหยุดเองเมื่อช่วงเปลี่ยนเป็นอย่างอื่น เช่น `serve`
6. ระหว่างนั้นดูบรรทัด `uploaded train_0007.jpg in 0.6 s` ใน log · ถ้ามี `LATE` หรือ `UPLOAD FAILED` ดู[ปัญหาที่พบบ่อย](#ปัญหาที่พบบ่อย)
7. ก่อน `echo teardown > ~/hw/PHASE` สร้างวิดีโอบนเครื่องที่เช่า

   ```bash
   scp -P <BOX_PORT> -i <SSH_KEY> make_timelapse.sh root@<BOX_HOST>:hw/
   ssh -p <BOX_PORT> -i <SSH_KEY> root@<BOX_HOST> "bash hw/make_timelapse.sh"
   ```

   ได้ `~/evidence/evidence/live/timelapse/train.mp4` และ `eval.mp4` (1 fps · H.264 · 1280 × 720) recorder จะ hash และ push ให้เอง · สคริปต์บอกขนาดและความยาว ถ้าเกิน 10 MB จะลอง `-crf 32` แล้วกว้าง 960 ให้เอง
8. **ภายใน 60 นาทีหลังลบเครื่อง** (README กลาง ขั้นที่ 7 ลำดับ 4)

   ```bash
   npm run backcheck:preview      # out/preview_billing.jpg และ out/preview_instances.jpg: ดูว่าเห็นแถวของเครื่องและเบลอครบ
   npm run backcheck              # out/vast_backcheck.mp4
   ```

   log ต้องขึ้น `billing row: found` · `instances page lists label: no (empty)` · `blur check ok` · ดูวิดีโอเองอีกครั้ง แล้วคัดลอกไปที่ `evidence/live/vast_backcheck.mp4` ของ branch `evidence-live` · ถ้าหาแถวไม่เจออัตโนมัติ ใช้ `npm run backcheck -- --manual` (เปิดเบราว์เซอร์ให้เลื่อนหรือกรองหน้า Billing เอง แล้วกด Enter)
9. **1–24 ชั่วโมงหลังลบเครื่อง**: `npm run billing` → `out/vast_billing.csv` (ถ้าหาปุ่มไม่เจอ สคริปต์จะรอให้กดดาวน์โหลดเองในหน้าต่าง 3 นาที) · สคริปต์เตือนถ้าในไฟล์มีอีเมล

## SSH และพอร์ต

- ไม่ต้องเปิดพอร์ตใดเพิ่มบนเครื่องที่เช่า และไม่ต้องใช้ `ssh -L`: dashboard เปิด SSH session เดียวค้างไว้ (นี่คือ "tunnel" ของขั้นที่ 4 ข้อ 1) ส่ง `probe.py` ผ่าน stdin ให้ `python3` บนเครื่องนั้น ผลกลับมาเป็น JSON ทีละบรรทัด หลุดแล้วต่อใหม่เอง (รอ 2 → 30 วินาที)
- `capture.mjs` ใช้ SSH สั้นๆ 2 ครั้งต่อภาพ: `scp` ไปที่ `~/hw/.frames_incoming/` แล้ว `ssh mv` เข้า `~/evidence/evidence/live/timelapse/frames/` · ย้ายแบบ atomic เพื่อให้ recorder ไม่ hash ภาพที่ยังเขียนไม่เสร็จ (โฟลเดอร์พักอยู่นอก `~/evidence` และ `~/hw/results` จึงไม่ถูก commit)
- ใช้ได้ทั้ง SSH แบบตรง (`ssh -p <port> root@<ip>`) และผ่าน proxy ของ Vast.ai (`ssh -p <port> root@sshN.vast.ai`) · ทุกคำสั่งใช้ `BatchMode=yes` จึงต้องใช้ key ที่เพิ่มไว้ใน Vast.ai (Account → Keys) ก่อนเช่า
- หน้า dashboard ฟังที่ `127.0.0.1:3555` เท่านั้น ไม่เปิดออกเครือข่าย

## แต่ละช่องตรงกับข้อกำหนดอย่างไร

| ข้อกำหนด (README กลาง) | ทำอย่างไร |
|---|---|
| ช่อง 1 ภาพล่าสุดของหน้า Instances เห็นป้ายเครื่อง จำนวน GPU uptime ค่าเช่าต่อชั่วโมง | `vast_snap.mjs` ตัดภาพเฉพาะการ์ดของ instance ที่มีป้าย `TAG` (หาไม่เจอใช้ทั้งหน้า) · ใต้ภาพมีบรรทัดตัวใหญ่ label · `2× <GPU>` · uptime · `$/hr` จาก `vast_instance_start.json` บนเครื่องที่เช่า (หรือจาก `vastai show instance` ถ้าตั้ง `VASTAI_CLI`) · มุมขวาบอกเวลาที่จับภาพ เป็นสีแดงเมื่อเก่ากว่า 90 วินาที |
| ฉีด CSS เบลออีเมล ยอดเงิน และ API key ก่อนจับทุกภาพ | `lib/blur.mjs` ฉีดด้วย `addInitScript` ก่อนสคริปต์ของเว็บ · MutationObserver เบลอ DOM ใหม่ก่อนวาดเฟรมถัดไป · ก่อนบันทึกทุกภาพตรวจซ้ำ ถ้ายังมีข้อความที่ควรเบลอแต่ไม่เบลอ **ไม่บันทึกภาพนั้น** |
| ช่อง 2 `nvidia-smi` 2 GPU (util · หน่วยความจำ) ทุก ≤ 5 วินาที | ทุก 3 วินาที (`GPU_POLL_S`) ใช้คำสั่งและพาธเดียวกับ recorder (`/usr/bin/nvidia-smi --query-gpu=index,uuid,name,utilization.gpu,memory.used,memory.total,power.draw,temperature.gpu`) ตัวเลขจึงเทียบกับ heartbeat ได้ · แถบ util/mem · กราฟ 10 นาทีล่าสุด · uuid 12 ตัวแรก |
| ช่อง 3 กราฟ train loss · val loss · ตัวชี้วัดบน validation | ซ้าย: `train_loss` (ค่าเฉลี่ยต่อช่วง + แถบ min–max) และ `val_loss` ตาม step · ขวา: `val_metric` ตาม epoch · ใต้กราฟพิมพ์แถวล่าสุดของ `train-log.csv` **ตามตัวอักษรในไฟล์** (step · epoch · train_loss · lr · ts_utc) และ `val-log.csv` ให้ผู้ตรวจเทียบภาพกับล็อกได้ (K15) · มุมขวาบอกเวลาเทรนที่ใช้ไป / 60:00 |
| ช่อง 4 ช่วง `eval`: ตอบแล้ว ÷ ทั้งหมด · error · คำตอบต่อ upstream ของ 2 ไฟล์ | `baseline_predictions.jsonl` และ `predictions.jsonl`: id ที่ตอบแล้ว / จำนวนแถวของ `manifest.csv` · error = id ที่บรรทัดล่าสุดไม่ใช่ `status` 200 หรือมี `error` หรือ `answer` เป็น null · นับคำตอบที่สำเร็จแยกตาม `x_upstream` · อัตราต่อนาที · ถ้ามี `val_predictions.jsonl` แสดง 1 บรรทัด · ด้านล่างเป็น 5 บรรทัดท้ายของ `train-log.csv` |
| มุมจอ: นาฬิกา UTC (วินาที) · nonce · sha สั้นของ `~/evidence` · phase | ขวาบน: นาฬิกา UTC · `nonce` · `evidence <sha>` · `inst <id>` · ซ้ายบน: ป้ายเครื่องและ phase สีตามช่วง · แถบล่าง: ชื่อภาพ (`frame train_0042.jpg`) · สถานะ SSH · ความต่างของนาฬิกาเครื่องเรากับเครื่องที่เช่า |
| จับทุก 20 วินาที · JPEG quality 70 · กว้าง 1280 · ≤ 150 KB · ชื่อ `train_0001.jpg` | ตั้งเวลาเป็นตาราง 20 วินาทีคงที่ (ไม่สะสมความคลาด) · viewport 1280 × 720 scale 1 · ตรวจความกว้างจาก header ของ JPEG · ถ้าเกิน 150,000 ไบต์ลดเป็น 62 → 55 → 48 → 40 และบันทึกไว้ (ภาพในการทดสอบ 74–105 KB ที่ q70) · เลขภาพต่อจากเลขสูงสุดทั้งในเครื่องเราและบนเครื่องที่เช่า จึงต่อเนื่องเมื่อรันใหม่ · เตือนเมื่อรวมเกิน 85% ของ 30 MB |
| คัดลอกขึ้นเครื่องที่เช่าทันที · ช้ากว่า 60 วินาทีถือว่าไม่อยู่ในโซ่ | อัปโหลดทันทีแบบไม่บล็อกการจับภาพถัดไป ลองซ้ำ 3 ครั้งภายใน 50 วินาที แล้วลองต่อในรอบถัดไป · log และ `frames/capture-log.csv` เก็บเวลาที่ใช้ และติด `LATE` เมื่อเกิน 60 วินาที |
| วิดีโอ 1 fps · ≤ 10 MB · ≤ 3 นาที | `make_timelapse.sh` ใช้คำสั่ง README ตรงตัว (`-framerate 1 ... -crf 28 -preset slow -pix_fmt yuv420p`) ถ้าเลขภาพขาดช่วงจะเรียงตามชื่อแทน `%04d` · เกิน 10 MB ลอง `-crf 32` แล้วกว้าง 960 · เตือนเมื่อเกิน 180 ภาพ หรือ 2 ไฟล์รวมเกิน 20 MB |
| `vast_backcheck.mp4`: Playwright ต่อเนื่อง ≤ 60 วินาที · Billing เห็นแถวของ instance (เริ่ม จบ ยอด) → Instances ว่าง · มุมจอนาฬิกา UTC + nonce · เบลอ | context เดียว อัดวิดีโอเดียว 1280 × 720 · เวลาของหน้าเว็บตั้งเป็น UTC · หาแถวด้วย instance id แล้วป้ายเครื่อง (ลองช่องค้นหาด้วย) เลื่อนมากลางจอและตีกรอบเหลือง ค้าง ~16 วินาที → หน้า Instances ~10 วินาที · วางแผนให้จบใน 57 วินาที ถ้าหน้าโหลดช้าจนเกินจะตัดช่วงต้น (ตอนโหลด) ออก ไม่ตัดหน้า Instances · กล่องเวลา UTC + nonce + ป้ายเครื่องที่มุมขวาบนทุกเฟรม · หน้าจอถูกซ่อนจนกว่าการเบลอรอบแรกเสร็จ · แปลงเป็น H.264 `-crf 30` (เกิน 10 MB เพิ่ม crf) ตรวจด้วย ffprobe |

## โหมด demo และการทดสอบ (ไม่ต้องมี GPU ไม่เปิดหน้า Vast.ai จริง)

```bash
npm run snap:fixture                         # ภาพการ์ดจากหน้า Vast.ai ปลอมที่เบลอแล้ว → shots/
npm run demo                                 # http://127.0.0.1:3555/ ข้อมูลเพิ่มทุก 1 วินาที (train → eval → serve)
npm run demo -- --demo-phase eval            # เริ่มที่ช่วง eval
npm run capture:dry                          # 3 ภาพ → frames/ ไม่อัปโหลด
npm run test:blur                            # 15 ข้อ: เบลออีเมล ยอด $12.34 API key เลขท้ายบัตร / ไม่เบลอ $0.812/hr และยอดของ instance
npm run test:backcheck                       # วิดีโอจากหน้าปลอม → out/fixture/vast_backcheck.mp4
```

`--demo` คัดลอก `demo/sample-a` (หรือ `sample-b` เมื่อ `TRACK=B`) ไปไว้ในโฟลเดอร์ชั่วคราว เลื่อนเวลาในไฟล์ให้จบที่ "ตอนนี้" แล้วเพิ่มแถวทุกวินาที · GPU และ sha เป็นค่าปลอม · หน้าจอมีป้าย `DEMO DATA` สีแดง · `npm run demo:data` สร้าง `demo/sample-*` ใหม่

## ค่าที่ตั้งได้

ทุกค่าตั้งได้ใน `.env` หรือส่งเป็น flag (flag ชนะ) เช่น `npm run capture -- --interval 20 --count 5`

| ตัวแปร | flag | ค่าเริ่มต้น | ความหมาย |
|---|---|---|---|
| `TRACK` `TAG` `NONCE` `METRIC_LABEL` | `--track` `--tag` `--nonce` `--metric-label` | ตาม `.env.example` | ค่าของข้อ (ตารางด้านบน) |
| `BOX_HOST` `BOX_PORT` `BOX_USER` `SSH_KEY` | `--host` `--port` `--user` `--key` | — · 22 · root · — | SSH ไปเครื่องที่เช่า |
| `SSH_EXTRA_OPTS` | `--ssh-opts` | — | ตัวเลือก ssh เพิ่ม เช่น `-o UserKnownHostsFile=...` |
| `REMOTE_PYTHON` | `--remote-python` | `python3` (หาเองที่ `/opt/conda/bin` `/venv/main/bin` ด้วย) | python บนเครื่องที่เช่า |
| `MANIFEST` | `--manifest` | หาเองที่ `~/hw/results/quality/` `~/hidden_eval/` `~/hw/hidden_eval/` | พาธ `manifest.csv` บนเครื่องที่เช่า |
| `DASH_PORT` `GPU_POLL_S` `LOG_POLL_S` | `--dash-port` `--gpu-poll` `--log-poll` | 3555 · 3 · 10 | dashboard |
| `CAPTURE_INTERVAL_S` `FRAMES_DIR` | `--interval` `--frames-dir` | 20 · `frames` | timelapse |
| `REMOTE_FRAMES_DIR` `REMOTE_STAGE_DIR` | `--remote-frames` `--remote-stage` | `evidence/evidence/live/timelapse/frames` · `hw/.frames_incoming` | พาธบนเครื่องที่เช่า (นับจาก home) |
| — | `--no-upload` `--count N` `--phase train` `--keep-going` | — | `capture.mjs`: ไม่อัปโหลด · หยุดหลัง N ภาพ · บังคับชื่อช่วง · ไม่หยุดเมื่อช่วงเปลี่ยน |
| `VAST_STATE` | `--state` | — | storage state (นอก repository) |
| `VAST_INSTANCE_ID` `VASTAI_CLI` | `--instance-id` `--vastai` | — | id ของ instance (หาแถว Billing) · คำสั่ง `vastai` (ไม่บังคับ) |
| `SNAP_INTERVAL_S` `SNAP_VIEWPORT` | `--snap-interval` `--snap-viewport` | 30 · `1280x800` | `vast_snap.mjs` |
| `INSTANCES_URL` `BILLING_URL` | `--instances-url` `--billing-url` | `https://cloud.vast.ai/instances/` · `https://cloud.vast.ai/billing/` | ถ้า Vast.ai ย้ายหน้า แก้ที่นี่ |
| `BLUR_SELECTORS` `BLUR_RECTS` | `--blur-selectors` `--blur-rects` | — | เบลอเพิ่ม: CSS selector คั่นด้วย `,` · กรอบคงที่ `x,y,w,h;x,y,w,h` |
| `OUT_DIR` `FFMPEG` | `--out` `--ffmpeg` | `out` · `ffmpeg` | ไฟล์ผลของ `backcheck.mjs` |

## สิ่งที่ถูกเบลอ

- ข้อความที่เป็นอีเมล (รวมค่าใน `<input>`)
- ชื่อบัตรตามด้วยเลขท้าย 4 หลัก เช่น `MASTERCARD ...1234` ในตาราง Invoices ของหน้า Billing (เพิ่มหลังพบในวิดีโอย้อนตรวจจริง)
- ข้อความยาว ≥ 32 ตัวที่มีทั้งตัวอักษรและตัวเลข (API key ของ Vast.ai เป็น hex 64 ตัว) และ token ที่ขึ้นต้น `sk-` `ghp_` `github_pat_` `hf_`
- ยอดเงิน `$...` ที่อยู่ใกล้คำ balance / credit / funds / wallet / remaining หรืออยู่ใน header / nav / sidebar · **ไม่เบลอ** ราคาที่ตามด้วย `/hr` และยอดของ instance ในตาราง Billing (ต้องเห็นตามข้อกำหนด)
- `input[type=password]` `input[type=email]` และ element ที่ class มีคำว่า `balance` `email` `apikey` `api-key`
- ค่าใน `BLUR_SELECTORS` และกรอบใน `BLUR_RECTS`

ถ้าหน้าจริงของ Vast.ai มีจุดที่ไม่ถูกเบลอ `vast_snap` จะไม่บันทึกภาพ และ `backcheck` จะขึ้น `BLUR CHECK FAILED` · แก้โดยเปิด `node vast_snap.mjs --once --headed` ดูหน้าจริง แล้วเพิ่ม selector หรือกรอบ เช่น `BLUR_RECTS=1000,0,280,60` (มุมขวาบน) · **ไม่เบลอ = หัก 2 คะแนน** จึงดูภาพและวิดีโอด้วยตาก่อน commit ทุกครั้ง

## ปัญหาที่พบบ่อย

| อาการ | แก้ |
|---|---|
| แถบล่างสีแดง `source ssh down: Permission denied (publickey)` | `SSH_KEY` ผิด หรือยังไม่ได้เพิ่ม public key ใน Vast.ai ก่อนเช่า |
| `Host key verification failed` | Vast.ai ใช้ host:port เดิมซ้ำ: `ssh-keygen -R "[<host>]:<port>"` |
| ช่อง 2 ขึ้น `STALE` | SSH หลุด server ต่อใหม่เอง · ถ้าไม่กลับมาใน 1 นาที ตรวจ `ssh` ด้วยมือ |
| SSH ค้างหรือขึ้น `open terminal failed: not a terminal` | image ของ Vast.ai เปิด tmux เองตอนล็อกอิน: `touch ~/.no_auto_tmux` บนเครื่องที่เช่า แล้วเริ่ม dashboard ใหม่ |
| `python3` ไม่พบบนเครื่องที่เช่า | `REMOTE_PYTHON=/opt/conda/bin/python` |
| ช่อง 4 `manifest not found` | `MANIFEST=~/hw/hidden_eval/manifest.csv` (พาธจริงบนเครื่องที่เช่า) |
| ช่อง 1 `Vast.ai login expired` | storage state หมดอายุ: สร้างใหม่ตามหัวข้อด้านบน แล้วเริ่ม `npm run snap` ใหม่ |
| `vast_snap` ขึ้น `blur check failed` | เพิ่ม `BLUR_SELECTORS` / `BLUR_RECTS` (หัวข้อสิ่งที่ถูกเบลอ) |
| ช่อง 1 เป็นภาพทั้งหน้า ไม่ใช่การ์ด | หา `TAG` ในหน้าไม่เจอ ตรวจว่า label ของ instance ตรงกับ `TAG` |
| `UPLOAD FAILED` / `LATE` ใน log ของ capture | ตรวจ SSH · ภาพที่ช้ากว่า 60 วินาทียังถูกอัปโหลดแต่ไม่อยู่ในโซ่ (ดู `frames/capture-log.csv`) |
| `WARNING clock skew` หรือแถบล่างสีเหลือง | ตั้งเวลาเครื่องเราให้ตรง: Windows `w32tm /resync` (Administrator) · Linux `sudo timedatectl set-ntp true` |
| ภาพขาดช่วงเพราะเครื่องเราหลับ | ปิดการพักเครื่องระหว่างเช่า: `powercfg /change standby-timeout-ac 0` · capture จะเริ่มตาราง 20 วินาทีใหม่เองเมื่อตื่น |
| ภาพเกิน 150 KB | capture ลด quality เองและบันทึกไว้ · ถ้ายังเกิน ลดข้อมูลในหน้า (เช่น ภาพช่อง 1) |
| `backcheck` ขึ้น `billing row NOT found` | Billing ยังไม่แสดงรายการ หรือแสดงด้วยข้อความอื่น: `npm run backcheck -- --manual` |
| `backcheck` เปิดหน้า login | storage state หมดอายุ: สร้างใหม่แล้วอัดใหม่ (ยังอยู่ใน 60 นาทีหลังลบเครื่อง) |
| ffmpeg บนเครื่องที่เช่าไม่มี | `apt-get update && apt-get install -y ffmpeg` |

## ความปลอดภัย

- `.gitignore` ในโฟลเดอร์นี้กัน `.env` · storage state · `frames/` `shots/` `out/` · `node_modules/` · ไฟล์ที่ต้องส่ง (`train.mp4` `eval.mp4` `vast_backcheck.mp4` `vast_billing.csv`) คัดลอกเข้า branch `evidence-live` เอง
- `probe.py` อ่านอย่างเดียว ไม่เขียนไฟล์บนเครื่องที่เช่า · จาก `/proc/1/environ` อ่านเฉพาะ `CONTAINER_ID` · จาก `vast_instance_start.json` ส่งออกเฉพาะ `id label num_gpus gpu_name dph_total start_date actual_status`
- ผลของ `vastai show instance` เก็บเฉพาะ 8 ช่องที่แสดง ไม่พิมพ์ลง log
- รายงานการตรวจเบลอบอกเพียงชนิดและความยาว ไม่พิมพ์ข้อความที่พบ
