# ฝั่ง GPU · CoolerCheck (แทร็ก A ข้อ 10) · `hw-7a-u59f6q`

โค้ดในโฟลเดอร์นี้รันบนเครื่องที่เช่าจาก Vast.ai (1 เครื่อง × 2 GPU) ในระยะ M และ C: เตรียมข้อมูล → เทรน YOLO11s → เลือก `conf_threshold` → เปิดบริการ FastAPI micro-batching หลัง NGINX → วัดคุณภาพ → วัดความจุ 3 แบบ → Failover

| ค่า | ข้อนี้ |
|---|---|
| ป้ายเครื่อง (label · tag) | `hw-7a-u59f6q` |
| nonce · `--examinee` ของ recorder | `u59f6qdhnzm1` · `7a` |
| SEED = `int(sha256(nonce)[:8], 16)` | `1561149612` |
| repository | `TopThammanun/cwn-id7-track-a` |

## 1. ไฟล์

| โฟลเดอร์ | ไฟล์ | ใช้ในช่วง | หน้าที่ |
|---|---|---|---|
| `common/` | `hw.py` `rules.py` `metrics.py` `detect.py` `httpc.py` | ทุกช่วง | tag · nonce · SEED · ORDER · เวลา UTC มิลลิวินาที · sha256 · กติกา R1–R4 + G7 · `status_agreement` และ `wape` ตามข้อ 6 ของโจทย์ · การนับ `answer` จาก `raw` · HTTP client ที่จับเวลา byte แรก |
| `train/` | `prepare_data.py` | `setup` | ดาวน์โหลด soda-bottles v4 · แบ่ง train 1,547 / val 486 · ลบ Test Set ทิ้งโดยไม่อ่าน · `split.json` `data.yaml` `DATA-CARD.md` |
| | `train.py` | `train` | เทรน + `train-log.csv` `val-log.csv` (เขียนสด) · `baseline.pt` (จบ epoch 3) · `best.pt` · `train-config.json` `model-card.json` `curves.png` แล้วเรียก `select_threshold.py` ต่อเอง |
| | `select_threshold.py` · `curves.py` | `train` | เลือก checkpoint และ `conf_threshold` จาก validation เท่านั้น · วาดกราฟใหม่ |
| `serve/` | `server.py` | `eval` → `failover` | FastAPI `/v1/detect` `/health` + micro-batching (1 process = 1 worker thread ถือโมเดล) |
| | `cluster.sh` | `eval` → `teardown` | เปิด/ปิดแบบ `c1` `c2` `c3` · สลับ `model baseline\|trained` · `stop-gpu1` `start-gpu1` · `status` · `apikey` |
| | `nginx.conf` (c3) · `nginx_c1.conf` · `nginx_c2.conf` · `hw_api_key.conf.example` | | NGINX :8080 `least_conn` + `zone` · `proxy_next_upstream error timeout non_idempotent` · `max_fails=1 fail_timeout=10s` · `client_max_body_size 32m` · log format `hw` · API key จากไฟล์ include ที่ไม่ commit |
| `eval/` | `eval_val.py` `eval_hidden.py` `score_val.py` `selfcheck.py` | `eval` | ยิง validation และชุดวัดผลลับผ่าน NGINX · คำนวณตัวเลขของ `COMPARE.md` · ตรวจไฟล์ผลแบบ K7/K8/K9/K10 |
| `loadgen/` | `loadgen.py` `summary.py` `failover.py` (+ `engine.py` `stats.py`) | `load` `failover` | วัดความจุตาม protocol ตายตัว · `summary.json` · Failover |
| `tests/` | `test_*.py` `run_all.py` `fake_server.py` `stub_server.py` `fake_ctl.py` | เครื่องเรา | ทดสอบและซ้อมแบบไม่มี GPU (หัวข้อ 9) |

## 2. ค่าที่เลือกและเหตุผล (บันทึกใน `train-config.json`)

| ค่า | เลือก | เหตุผล |
|---|---|---|
| `imgsz` | **960** | ภาพ 1920 × 1080 จากกล้องมุมกว้าง เฉลี่ย ~28 ขวด/ภาพ · ที่ 640 ขวดแถวหลังและขอบภาพเหลือกว้าง ~15–25 px · 960 ใหญ่ขึ้น 1.5 เท่า นับได้ครบกว่า แลกกับงานคำนวณ ~2.25 เท่า ซึ่งยังเข้างบเวลา |
| `epochs` | **60** (≥ 10) | 1,547 ภาพ · batch 16 = 97 iteration/epoch · RTX 3090 ราว 25–30 วินาที/epoch (4090 ~15 วินาที) เมื่อ cache ภาพใน RAM → 60 epoch ≈ 15–30 นาที เหลือเผื่อในช่วง `train` 60 นาทีมาก |
| `batch` | **16** (nominal 64 → accumulate 4) | ~10 GB ที่ 960 บนการ์ด 24 GB ไม่เสี่ยง OOM |
| optimizer | AdamW `lr0=0.001429` `warmup_bias_lr=0` | ค่าเดียวกับที่ Ultralytics `optimizer=auto` เลือกให้ 3 คลาสและ < 10,000 iteration แต่เขียนไว้ตรง ๆ ให้ทำซ้ำได้ |
| seed | `1561149612` + `deterministic=True` | ตามสูตรโจทย์กลาง |
| ตัวกันเวลา | งบ 50 นาทีนับจากเริ่ม `train.py` (เก็บ 6 นาทีให้ final val + เลือก threshold) | **ไม่ใช้ `time=`** (Ultralytics จะไม่สนใจ `epochs`) · หลังทุก epoch ประเมินเวลาที่เหลือ ถ้าไม่พอจะลดจำนวน epoch และปรับ LR schedule ใหม่ หรือหยุดหลัง epoch นั้นอย่างสะอาด |
| Baseline | `baseline.pt` = `last.pt` ที่ Ultralytics บันทึกตอนจบ epoch 3 | คัดลอกใน callback `on_model_save` หลังไฟล์ถูกเขียนแล้ว ตรวจเลข epoch ในไฟล์ แล้วตัด optimizer state ออก |
| checkpoint ที่ส่ง | ผู้ชนะระหว่าง Ultralytics `best.pt` กับ `last.pt` บน validation | วัด `status_agreement` จริงของโจทย์ ไม่ใช่ mAP · ได้ไฟล์ชื่อ `best.pt` เสมอ |
| `conf_threshold` | 1 ค่าจาก 0.10, 0.15 … 0.90 | ค่าที่ `status_agreement` บน validation สูงสุด · เสมอกันเลือกค่าต่ำกว่า · ใช้ค่าเดียวกันกับ Baseline, eval, เว็บ |
| `raw.boxes` | ทุกกรอบที่ `conf` (ปัด 4 ตำแหน่ง) ≥ 0.10 · NMS IoU 0.7 · `max_det` 300 | `answer` = จำนวนกรอบที่ `conf` ≥ `conf_threshold` ต่อคลาส (นับซ้ำจาก `raw` ได้ตรงทุกบรรทัด) |
| Serving | `c1` 1 process `MAX_BATCH=1` · `c2` 1 process `MAX_BATCH=32` `MAX_WAIT_MS=5` · `c3` 4 process/GPU × 2 GPU, `MAX_BATCH=32` `MAX_WAIT_MS=5`, `GPU_MEM_FRACTION=0.2125` | ค่าเริ่มต้นของบทเรียน · ใส่ใน `SERVING.md` |

## 3. ก่อนเช่าเครื่อง (บนเครื่องเรา)

1. ซ้อมให้ผ่านก่อน: `python -m pytest -q hw/app/ai/tests` (หรือ `python hw/app/ai/tests/run_all.py`) ต้องผ่านทุกข้อ
2. มี `recorder.py` (sha256 `954d3c36115e00a9f0d90f5f1024283e3d6addc6126e3ac0ead50517545d4f3a`) และ `hidden_eval_p10_coolercheck.zip` จาก `t0_kit/` · ตรวจกับ `SHA256SUMS.txt`
3. branch `evidence-live` (orphan, มี `evidence/live/TAG` = `hw-7a-u59f6q`) push แล้ว · fine-grained token `hw-evidence-7a` เขียนได้เฉพาะ repo นี้ (เก็บใน `.env` ของเครื่องเราเท่านั้น)
4. สุ่ม `AI_API_KEY` ครั้งเดียว ใส่ใน `hw/app/.env` ของเว็บ และใช้ค่าเดียวกันบนเครื่องเช่า: `python -c "import secrets; print(secrets.token_urlsafe(32))"`
5. เตรียม `ROBOFLOW_API_KEY` และหน้า Live Training Dashboard (`hw/app/dashboard/`) ให้พร้อมจับภาพทุก 20 วินาที
6. ตั้งเพดานราคา · งบรวมทั้งช่วงประมาณ 1.5–2.5 ชั่วโมง

## 4. เช่าเครื่อง

- GPU รุ่นเดียวกัน **2 ใบ** VRAM ≥ 24 GB (2× RTX 3090 หรือ 2× RTX 4090) · disk 80 GB · ต้องเปิดพอร์ต 8080
- image **`pytorch/pytorch:2.8.0-cuda12.8-cudnn9-runtime`** (ห้ามใช้ตระกูล `vastai/pytorch`: CUDA Error 804 บน GeForce)
- ใช้สกิล `vastai` หรือ CLI:

```bash
vastai search offers 'num_gpus=2 gpu_ram>=24 gpu_name in [RTX_3090,RTX_4090] reliability>0.98 inet_down>=200 disk_space>=80' -o 'dph_total'
vastai create instance <OFFER_ID> --image pytorch/pytorch:2.8.0-cuda12.8-cudnn9-runtime --disk 80 \
  --label hw-7a-u59f6q --ssh --direct --env '-p 8080:8080'
vastai show instance <ID> --raw > vast_instance_start.json   # ลบค่า extra_env jupyter_token onstart ssh_key ก่อนเก็บ
```

- ดูพอร์ตภายนอกของ 8080 ใน `vastai show instance <ID> --raw` (ช่อง `ports`) → ใช้เป็น `AI_BASE_URL=http://<ip>:<พอร์ต>` ของเว็บ
- ส่งไฟล์ขึ้นเครื่อง (จาก root ของ repo):

```bash
scp -P <SSH_PORT> t0_kit/recorder.py t0_kit/hidden_eval/hidden_eval_p10_coolercheck.zip root@<IP>:~/
scp -P <SSH_PORT> -r hw/app/ai root@<IP>:~/ai
ssh -p <SSH_PORT> root@<IP>
```

## 5. ช่วง `setup` (5–15 นาที)

ทุกคำสั่งต่อจากนี้รันบนเครื่องเช่า · แนะนำให้ทำใน `tmux` (SSH หลุดงานไม่ตาย)

```bash
# 5.1 recorder เป็นงานแรก (git จำเป็นสำหรับ recorder)
apt-get update -qq && apt-get install -y -qq git tmux
mkdir -p ~/hw/results && echo setup > ~/hw/PHASE
sha256sum ~/recorder.py                     # ต้องเป็น 954d3c36...4f3a
export GH_EVIDENCE_TOKEN=github_pat_...      # พิมพ์ใน shell เท่านั้น
git clone --branch evidence-live --single-branch \
  https://x-access-token:${GH_EVIDENCE_TOKEN}@github.com/TopThammanun/cwn-id7-track-a.git ~/evidence
nohup python3 ~/recorder.py --nonce u59f6qdhnzm1 --examinee 7a \
  --repo ~/evidence --watch ~/hw/results --phase-file ~/hw/PHASE > ~/recorder.log 2>&1 &
echo $! > ~/recorder.pid; sleep 5; head -5 ~/recorder.log      # instance_id ต้องไม่เป็น None
# วาง vast_instance_start.json (ลบค่าลับแล้ว) ที่ ~/evidence/evidence/live/ (scp จากเครื่องเรา)

# 5.2 แพ็กเกจ
apt-get install -y -qq nginx curl procps unzip libgl1 libglib2.0-0
service nginx stop 2>/dev/null || true       # เราเปิด nginx ด้วย config ของเราเอง
pip install -q -r ~/ai/requirements.txt
python3 -c "import torch;print(torch.cuda.is_available(), torch.cuda.device_count())"   # ต้องได้ True 2
python3 -c "import cv2, ultralytics; print(ultralytics.__version__)"                   # 8.4.216

# 5.3 ชุดวัดผลลับ (อยู่นอก results/ · commit เฉพาะ manifest.csv)
cd ~/hw && unzip -q ~/hidden_eval_p10_coolercheck.zip && ls hidden_eval | wc -l       # 201
mkdir -p ~/hw/results/quality && cp ~/hw/hidden_eval/manifest.csv ~/hw/results/quality/

# 5.4 dataset + split.json + DATA-CARD.md + โหลด yolo11s.pt/yolo11n.pt ไว้ก่อน
export ROBOFLOW_API_KEY=...                  # พิมพ์ใน shell เท่านั้น
cd ~/ai && python3 train/prepare_data.py --prefetch-weights
#   ต้องขึ้น: train=1547 val=486 ... OK · Test Set ถูกลบโดยไม่อ่าน · K6 overlap = no overlap

# 5.5 API key ของ NGINX (ไฟล์ไม่ commit) + สำเนา config ลง results/serving
export AI_API_KEY=<ค่าเดียวกับ .env ของเว็บ>
bash ~/ai/serve/cluster.sh apikey && bash ~/ai/serve/cluster.sh nginx-test
mkdir -p ~/hw/results/serving && cp ~/ai/serve/nginx.conf ~/ai/serve/nginx_c1.conf ~/ai/serve/nginx_c2.conf ~/hw/results/serving/
```

## 6. ช่วง `train` (≤ 60 นาที · คาด 20–45 นาที)

เปิดสคริปต์จับภาพ dashboard ทุก 20 วินาทีบนเครื่องเราก่อน แล้ว:

```bash
echo train > ~/hw/PHASE
cd ~/ai && python3 train/train.py 2>&1 | tee ~/hw/run/train-stdout.log && echo eval > ~/hw/PHASE
```

- `train.py` เขียน `train-log.csv` / `val-log.csv` สด, `baseline.pt` หลัง epoch 3, จบแล้วเรียก `select_threshold.py` เอง และ `&& echo eval` เปลี่ยนช่วงทันทีที่เสร็จ (เวลาช่วง `train` นับถึงบรรทัด heartbeat สุดท้ายของช่วงนี้)
- ดูความคืบหน้า: `tail -3 ~/hw/results/train/train-log.csv` · `cat ~/hw/results/train/val-log.csv`
- บรรทัด `[train] GUARD: ...` = ตัวกันเวลาทำงาน (ลด epoch หรือหยุด) ปกติไม่ควรขึ้นบน 3090/4090
- จบแล้วตรวจ: `grep -E '"(conf_threshold|epochs|best_epoch|selected_from)"' ~/hw/results/train/train-config.json` และ `ls -la ~/hw/results/train/weights/` (มี `best.pt` `baseline.pt`)
- ถ้า `select_threshold.py` ล้ม (เทรนเสร็จแล้ว): `python3 train/select_threshold.py && echo eval > ~/hw/PHASE` (ยังอยู่ในช่วง `train`)

## 7. ช่วง `eval` (คาด 10–15 นาที · ≤ 60 นาที)

NGINX เปิดตั้งแต่ช่วงนี้ (log เป็นไฟล์เดียวต่อเนื่องจนจบ `failover`) · ทุกคำขอผ่าน `http://127.0.0.1:8080` แบบที่ 3 · 4 คำขอพร้อมกัน · ไม่ส่งซ้ำ

```bash
cd ~/ai
bash serve/cluster.sh model baseline && bash serve/cluster.sh c3       # 8 process, รอ READY
python3 eval/eval_val.py --model baseline                               # 486 ภาพ validation
python3 eval/eval_hidden.py --model baseline                            # 200 ภาพ -> quality/baseline_predictions.jsonl
bash serve/cluster.sh model trained                                     # รีสตาร์ต server, nginx ไม่ดับ
python3 eval/eval_val.py --model trained
python3 eval/eval_hidden.py --model trained                             # -> quality/predictions.jsonl
python3 eval/score_val.py                                               # ตัวเลขของ COMPARE.md + train/val_summary.json
```

- สคริปต์ eval ตรวจ `/health` ผ่าน NGINX ก่อนเสมอ: ทุก upstream ต้องเสิร์ฟโมเดลที่ขอด้วย `conf_threshold`/`imgsz` เดียวกับ `train-config.json` ไม่อย่างนั้นจะไม่ยิงเลย
- รายการที่ล้ม (HTTP ไม่ใช่ 200 / เกิน 60 วินาที) ถูกบันทึก `answer: null` ไม่ตัดทิ้ง ไม่ส่งซ้ำ
- ถ้า `eval_hidden.py` ตายกลางทาง: รันซ้ำด้วย `--resume` (ส่งเฉพาะ id ที่ยังไม่มีในไฟล์) · ห้ามใช้ `--force` หลังส่งไปแล้ว

## 8. ช่วง `serve` (~15 นาที · ขั้น C1)

```bash
echo serve > ~/hw/PHASE
bash ~/ai/serve/cluster.sh status                   # c3 · trained · 8 upstream health=200
cd ~/ai && python3 -c "from common import hw; [print(i, p.name) for i, p in hw.hidden_items()[:10]]"   # 10 รายการแรกของ ORDER
```

บนเครื่องเรา: `.env` ของเว็บตั้ง `AI_MODE=gpu` `AI_BASE_URL=http://<ip>:<พอร์ต 8080 ภายนอก>` `AI_API_KEY` → ส่ง 10 ไฟล์นี้ (แตกจาก zip บนเครื่องเรา) ผ่านเว็บ · อัด `gpu-e2e.gif` · เขียน `results/deploy/E2E.md` (request_id · x_upstream · สถานะ) และตรวจว่ามีทั้ง `81xx` และ `82xx`

## 9. ช่วง `load` (35–50 นาที)

แต่ละขั้น = warm-up 10 วินาที + วัด 60 วินาที · N = 1 2 4 8 16 32 48 64 96 128 192 256 · หยุดเมื่อไม่ผ่าน SLO (p95 ≤ 1000 ms และ error < 1%) 2 ขั้นติดกัน · **ห้ามใส่ `--warmup` `--measure` `--levels`** (มีไว้ซ้อมเท่านั้น)

```bash
echo load > ~/hw/PHASE
cd ~/ai
bash serve/cluster.sh c1 && python3 loadgen/loadgen.py --config c1      # ~10–15 นาที
bash serve/cluster.sh c2 && python3 loadgen/loadgen.py --config c2      # ~10–15 นาที
bash serve/cluster.sh c3 && python3 loadgen/loadgen.py --config c3      # ~12–15 นาที (อัด gpu-load.gif ระหว่างนี้)
python3 loadgen/summary.py
```

- ทุกคำขอ (รวม warm-up และ error) ต่อท้าย `~/hw/results/serving/loadgen_raw.jsonl` เมื่อจบแต่ละขั้น · `summary.json` อัปเดตทุกขั้น
- ถ้า loadgen ตายกลางแบบใด: เปิดแบบเดิมแล้วรันแบบนั้นใหม่ตั้งแต่ขั้นแรก ขั้นที่ซ้ำได้ `run` = 2 (ผู้ตรวจใช้ run 1) · อย่าลบบรรทัดเดิม

## 10. ช่วง `failover` (~3 นาที)

```bash
echo failover > ~/hw/PHASE
cd ~/ai && python3 loadgen/failover.py      # N_f = max(1, floor(ความจุ c3 × 0.5)) · 90 วินาที · วินาทีที่ 30 kill -9 พอร์ต 8201–8204
python3 loadgen/summary.py && python3 eval/selfcheck.py
```

- อัด `gpu-failover.gif` หน้า `/telemetry` ช่วงวินาทีที่ 25–45 (กลุ่ม GPU 1 เป็น `down`, GPU 0 ยังรับงาน)
- `failover.py` เปิด GPU 1 กลับหลังครบ 90 วินาที (`restart_utc`) · ผ่านเมื่อ error ของช่วง [40, 90) = 0
- `selfcheck.py` ต้องขึ้น `selfcheck: PASS` (request_id ทุกตัวอยู่ใน `nginx_access.log` 1:1 · x_upstream ตรง · เวลาต่าง ≤ 2 วินาที · กลุ่ม GPU ละ ≥ 20% · summary ตรงกับข้อมูลดิบ)
- ก่อนออกจากช่วงนี้: รวม timelapse เป็น `train.mp4` `eval.mp4` ใน `~/evidence/evidence/live/timelapse/` (คำสั่ง ffmpeg ในโจทย์กลาง ขั้นที่ 4)

## 11. ช่วง `teardown` (~10 นาที)

```bash
echo teardown > ~/hw/PHASE
bash ~/ai/serve/cluster.sh stop
```

บนเครื่องเรา (ห้ามแก้ไฟล์ผลแม้ 1 ไบต์):

```bash
vastai show instance <ID> --raw > vast_instance_end.json      # ลบค่าลับ แล้ว scp ไป ~/evidence/evidence/live/
scp -P <SSH_PORT> -r root@<IP>:~/hw/results ./gpu_results     # รวม weights/best.pt baseline.pt สำหรับ Release
```

กลับไปที่เครื่องเช่า: `kill $(cat ~/recorder.pid)` (ไม่ใช้ `-9`) → รอ `tail -f ~/recorder.log` ขึ้น `exit on signal ... final_push=ok` → ตรวจบน GitHub ว่า commit ล่าสุดของ `evidence-live` มี heartbeat ช่วง `teardown` → ลบเครื่อง → `instances_empty.txt` → วิดีโอย้อนตรวจภายใน 60 นาที (ขั้นที่ 7 ของโจทย์กลาง)

- ไฟล์ใน `results/serving/` ที่เกิน 50 MB (`loadgen_raw.jsonl` · `nginx_access.log`) บีบเป็น `.gz` บนเครื่องเราก่อน commit (sha256 ใน heartbeat คือของไฟล์ก่อนบีบ)
- `weights/` ไม่ commit · แนบ `best.pt` `baseline.pt` ใน Release `hw-final` (sha256 ตรงกับ `model-card.json`)

## 12. ตารางเวลาโดยประมาณ

| ช่วง | เวลา | ไฟล์ผลที่เกิด |
|---|---|---|
| `setup` | 5–15 นาที | `train/split.json` `data.yaml` `DATA-CARD.md` · `quality/manifest.csv` · `serving/nginx*.conf` |
| `train` | 20–45 นาที (เพดาน 60) | `train-log.csv` `val-log.csv` `train-config.json` `model-card.json` `curves.png` `weights/` |
| `eval` | 10–15 นาที | `train/val_predictions.jsonl` `val_summary.json` · `quality/baseline_predictions.jsonl` `predictions.jsonl` · `serving/nginx_access.log` `nginx_error.log` |
| `serve` | ~15 นาที | (เว็บ · E2E.md บนเครื่องเรา) |
| `load` | 35–50 นาที | `serving/loadgen_raw.jsonl` `summary.json` |
| `failover` | ~3 นาที (+ ffmpeg) | `serving/failover_timeline.json` |
| `teardown` | ~10 นาที | — |

## 13. แก้ปัญหา

| อาการ | ทำ |
|---|---|
| `torch.cuda.is_available()` เป็น `False` | image ผิด → เช่าใหม่ด้วย `pytorch/pytorch:...-runtime` |
| `import cv2` ล้ม | `apt-get install -y libgl1 libglib2.0-0` |
| `cluster.sh` ขึ้น `server ... died while starting` | `tail -30 ~/hw/run/logs/server_<port>.log` |
| `nginx -t failed` | ยังไม่ได้ `cluster.sh apikey` หรือพอร์ต 8080 ถูก nginx ตัวอื่นใช้ (`service nginx stop`) |
| `could not build map_hash, you should increase map_hash_bucket_size` | key ยาวกว่า ~40 ตัว (`token_urlsafe(32)` ได้ 43 ตัว) ไม่พอดีกับ bucket 64 ไบต์ · `cluster.sh apikey` รุ่นปัจจุบันเขียน `map_hash_bucket_size 256;` ในไฟล์ key ให้แล้ว (พบในวันเช่าจริง) |
| `preflight: upstreams do not match` | ลืม `cluster.sh model <baseline\|trained>` หรือ `train-config.json` ไม่มี `conf_threshold` |
| `train.py` ตายกลางทาง | รัน `python3 train/train.py ... && echo eval > ~/hw/PHASE` ใหม่ (เริ่มรันใหม่ทั้งหมด ล้าง log เดิม) · ดูเวลาที่เหลือของช่วง `train` |

## 14. ทดสอบและซ้อมแบบไม่มี GPU (เครื่องเรา)

```bash
cd hw/app/ai
python -m pytest -q tests            # หรือ python tests/run_all.py  (--fast ข้ามการซ้อม end-to-end)
```

- unit test: ตารางค่าขอบ R1–R4 ทุกแถว · ตัวอย่างคำนวณมือข้อ 6 (50.0 · 11.8 · 3.8) · null answer · percentile nearest-rank (20 ค่า → p95 = ลำดับที่ 19, p5 = ลำดับที่ 1) · หน้าต่างนับของ summary.json · run แรกเท่านั้น · Failover รวมกฎคำขอค้างตอนหยุด → [30, 40) · ORDER · การนับด้วย `conf_threshold` · callback ของ `train.py` กับ trainer จำลอง (log ทุก optimizer step, baseline หลัง epoch 3, ตัวกันเวลา) · `prepare_data.py` กับ export จำลอง
- ซ้อม end-to-end (~40 วินาที): `eval_hidden` `eval_val` `score_val` `loadgen` `summary` `failover` กับ `tests/fake_server.py` (แทน NGINX + 8 upstream, ส่ง `X-Request-Id` / `X-Upstream` และเขียน access log) และ `serve/server.py` ตัวจริงกับ detector จำลอง (`tests/stub_server.py`)
- ซ้อมกับ NGINX จริง (Ubuntu 22.04 · nginx 1.18 เหมือน image pytorch): `HW_SERVER_CMD="python3 tests/stub_server.py" bash serve/cluster.sh c3` ใช้ `cluster.sh` ทุกคำสั่งได้โดยไม่มีโมเดล (ตัวแปร `HW_SERVER_CMD` ใช้เฉพาะตอนซ้อม)
