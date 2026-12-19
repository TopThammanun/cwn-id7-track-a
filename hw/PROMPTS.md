# PROMPTS · พรอมต์ที่ใช้จริงทุกขั้น

ดึงจาก transcript จริงของการทำงาน (ข้อความตรงตามที่ส่ง ไม่แก้ไข) · เวลาเป็น UTC · คำตอบของแต่ละขั้นอยู่ใน [results/answers/](results/answers/)

ทีม: **yolo1** = Claude Code (Opus 5.5) หัวหน้าทีม/ผู้รวมงาน · **yolo2** = sub-agent ของ Claude ที่ yolo1 สั่ง (บัญชี Claude เดียวกัน) · **cyolo1** = Codex CLI (gpt-6.3-astra, บัญชี ChatGPT)

## 0. คำสั่งของพนักงาน (ต้นทางของทุกขั้น)

````text
follow 05_Final_Homework จะเป็นการบ้านที่ให้ฝึการใช้ ai โดยให้ไปสร้าง folder สำหรับทำไว้ที่ C:\Work เเล้วตั้งชื่อ repository ตาม redme ใน 05_Final_Homework เเล้ว push ขึ้น github https://github.com/TopThammanun น่าจะเชื่อมไว้อยู่เเล้วสามารถ push ได้เลย โดยให้ follow redme ในการบ้านเลย เเล้วทำจบเสร็จ เเต่จะมีข้อที่ต้องเช่า cloud ให้เว้นไว้ก่อนยังไม่ต้องทำ ข้ามไปทำอย่างอื่นก่อน หรือทำที่ทำได้ให้หมดก่อน โดยนักเรียนคือ 


เลขผู้สอบ (ID): 7
ชื่อ-นามสกุล: ธรรมนูญ อ้ายคำแดง

[แทร็ก A]
ข้อ: 10
โจทย์: CoolerCheck
Repository: cwn-id7-track-a
Nonce: u59f6qdhnzm1

[แทร็ก B]
ข้อ: 5
โจทย์: SupportTriage
Repository: cwn-id7-track-b
Nonce: rt7t0axiapsj
````

yolo1 อ่าน README โจทย์กลาง ไฟล์โจทย์ และตัวอย่าง แล้วเขียนสัญญากลางของทีม (หัวข้อ 1) ก่อนแจกงาน · งานที่ yolo1 ทำเอง (เว็บ บล็อก B01–B06 · ชุด Playwright · รวมระบบ B13) ทำต่อเนื่องจากคำสั่งนี้โดยไม่มีพรอมต์แยก

## 1. สัญญากลางของทีม (ทุก agent อ่านไฟล์นี้)

````text
# Shared contract · examinee 7 · CWN final homework

Source of truth for every agent working on the two repositories. Read the homework spec first:
- Central spec: `C:\Work\Teaching_CWN2026\05_Final_Homework\README.md` (1092 lines, Thai)
- Track A problem: `C:\Work\Teaching_CWN2026\05_Final_Homework\problems\10_coolercheck.md`
- Track B problem: `C:\Work\Teaching_CWN2026\05_Final_Homework\problems\05_supporttriage.md`
- Teacher's worked examples (same structure, different problems): `C:\Work\Teaching_CWN2026\05_Final_Homework\example\A_sitefleet\` and `...\example\B_beandoctor\`
- Reference labs: `C:\Work\Teaching_CWN2026\03_week03\02_VastAi_Application\lab1_yolo`, `lab3_qlora`, `lab6_microbatch_lb`, `lab7_llm_serving_lb` (each has `code_reference/`)
- recorder: `C:\Work\Teaching_CWN2026\05_Final_Homework\t0_kit\recorder.py` (DO NOT modify; read its `--help`/argparse to know its flags)

## Identity

| | Track A | Track B |
|---|---|---|
| repo (local) | `C:\Work\cwn-id7-track-a` | `C:\Work\cwn-id7-track-b` |
| GitHub | `TopThammanun/cwn-id7-track-a` | `TopThammanun/cwn-id7-track-b` |
| problem | 10 CoolerCheck | 5 SupportTriage |
| nonce | `u59f6qdhnzm1` | `rt7t0axiapsj` |
| tag (STUDENT_TAG, label, log tag) | `hw-7a-u59f6q` | `hw-7b-rt7t0a` |
| recorder `--examinee` | `7a` | `7b` |
| SEED = int(sha256(nonce)[:8],16) | `1561149612` | `2785623519` |
| student | ธรรมนูญ อ้ายคำแดง · เลขผู้สอบ 7 | same |

## Repository layout (both repos)

```
README.md · submission.json
hw/PROMPTS.md · hw/DELIVERY.md
hw/docs/        USER-STORIES.md REQUIREMENTS.md DESIGN.md TEST-DATA.md BUGS-SECRET.md
hw/plan/        blocks.json PLAN.md REPORT.md dag.png gantt-plan.png gantt-actual.png
hw/agent-team/  board.md state.json ledger.jsonl
hw/app/         docker-compose.yml .env.example web/ nginx/ mock-ai/ dashboard/ logs/
hw/app/ai/      train/ serve/ eval/ loadgen/   (GPU-side, runs on the rented Vast.ai box)
hw/results/     answers/ cost.md deploy/E2E.md train/ quality/ serving/
hw/evidence/gif/
hw/test/        CHARTERS.md EXPLORATION.md TEST-PLAN.md PLAN-REVIEW.md TEST-REPORT.md BUG-HUNT.md e2e/ evidence/
```

## Web (mock mode, built by the main session)

- `cd hw/app && cp .env.example .env && docker compose up -d --build` → `GET http://127.0.0.1:3430/api/health` = `{"status":"ok"}`.
- Compose services exactly: `web` (Next.js 15 + in-process Dispatcher, port 3430) · `db` (postgres:16) · `nginx` (port 8080 inside, least_conn) · `mock-ai-0` · `mock-ai-1`.
- mock-ai containers use `network_mode: "service:nginx"`, so NGINX upstreams in mock mode are the SAME addresses as on the GPU box:
  - Track A: `127.0.0.1:8101` (mock-ai-0 = GPU 0 group) and `127.0.0.1:8201` (mock-ai-1 = GPU 1 group). On the GPU box: 8101–8104 and 8201–8204 (same count on both GPUs).
  - Track B: `127.0.0.1:8001` (GPU 0) and `127.0.0.1:8002` (GPU 1).
- NGINX log format (both modes), last field is the tag literal:
  ```nginx
  log_format hw '$request_id|$msec|$upstream_addr|$upstream_response_time|$request_time|$status|$request_method|$uri|hw-7a-u59f6q';
  access_log /root/hw/results/serving/nginx_access.log hw;     # GPU box
  error_log  /root/hw/results/serving/nginx_error.log warn;
  add_header X-Request-Id $request_id always;
  add_header X-Upstream   $upstream_addr always;
  client_max_body_size 32m;
  ```
  Track A NGINX: `least_conn` · `proxy_next_upstream error timeout non_idempotent` · `max_fails=1 fail_timeout=10s`.
  Track B NGINX: `least_conn` · `proxy_buffering off` · `proxy_next_upstream error timeout non_idempotent` · `max_fails=1 fail_timeout=30s`.
  API key check at NGINX: `Authorization: Bearer <AI_API_KEY>` else 401. Committed nginx*.conf must NOT contain the real key: put the check in an `include`d file that is not committed (e.g. `/etc/nginx/hw_api_key.conf` containing `set $hw_api_key "...";`) or use the literal placeholder `<AI_API_KEY>`.
- Accounts (mock only, password `Hw-test-pass`): `staff1` (staff, U1) · `staff2` (staff, U2) · `reviewer1` · `admin1`.

### Dispatcher → NGINX API contract

**Track A** (`POST http://<AI_BASE_URL>/v1/detect`, NGINX on :8080)

Request headers: `Authorization: Bearer <AI_API_KEY>` · `Content-Type: application/json` · `X-Attempt: <1..3>`
Request body:
```json
{"id": "<item id or hidden-eval id>", "filename": "a9_f7_s5.jpg", "image_b64": "<base64 of the original JPG/PNG bytes>"}
```
Response 200 (`application/json`):
```json
{"model": "trained", "raw": {"boxes": [{"cls": "coca-cola", "conf": 0.9134, "xyxy": [12, 40, 118, 96]}],
 "conf_threshold": 0.25, "imgsz": 640}, "width": 1920, "height": 1080, "infer_ms": 11.2}
```
- `boxes` = EVERY box with conf ≥ 0.10 (4-decimal conf, xyxy in original-image pixels), `cls` ∈ `coca-cola` `fanta` `sprite`.
- The caller (web / eval script) computes `answer` = count of boxes with `conf >= conf_threshold` per class, mapped `coca-cola→cola`, `fanta→fanta`, `sprite→sprite`: `{"cola": int, "fanta": int, "sprite": int}`.
- `GET /health` → `{"status": "ok", "model": "...", "gpu": 0}`.
- Server env: `MODEL_PATH`, `CONF_THRESHOLD`, `IMGSZ`, `MAX_BATCH`, `MAX_WAIT_MS`, `PORT`, `CUDA_VISIBLE_DEVICES`.

**Track B** (vLLM OpenAI-compatible, `POST http://<AI_BASE_URL>/v1/chat/completions`)

```json
{"model": "<served model name>", "messages": [{"role": "system", "content": "<SYSTEM_PROMPT>"}, {"role": "user", "content": "<customer text>"}],
 "stream": true, "temperature": 0, "max_tokens": 256, "logprobs": true, "top_logprobs": 1,
 "stream_options": {"include_usage": true}}
```
- One vLLM server per GPU serves BOTH the base model (Baseline = model name `Qwen/Qwen3-4B-Instruct-2507`) and the LoRA adapter (trained = served LoRA name `triage`) via `--enable-lora --lora-modules triage=<adapter dir> --max-lora-rank <r>`.
- Model output text must be ONE JSON object with keys in this order: `{"category": "REFUND", "intent": "get_refund", "reply": "..."}`.
- `answer` = `{"category": upper(trim(category)), "intent": lower(trim(intent)), "conf_pct": floor(exp(sum logprob of the tokens that make up the category VALUE) * 100), "reply_len": code points of trim(reply)}`. Token→span mapping: concatenate token strings in order, find the character span of the category value inside the generated text (the characters between the quotes after `"category":`), sum the logprob of every token whose span overlaps it.
- SYSTEM_PROMPT is shared by Baseline, trained model, eval and loadgen; it lists the 11 categories and 27 intents and asks for the JSON format. File: `hw/app/ai/common/prompt.py` (track B) exporting `SYSTEM_PROMPT` and `build_messages(text)`; also written to `hw/results/train/prompt.md`.

### Mock rules (web side, already decided)

- Track A mock: filename `a<cola>_f<fanta>_s<sprite>` (suffix allowed, e.g. `a9_f7_s5_a.jpg`), other names = `a8_f8_s8`. `poison` in name → HTTP 500 always; `fail2` → HTTP 500 when `X-Attempt` ≤ 2.
- Track B mock: text starts with `[[CATEGORY:conf_pct:reply_len]] ` ; no prefix = `ORDER:90:120`; streams `reply_len` × `x` in 10-char chunks every 100 ms; logprob of the category token = ln((conf_pct+0.5)/100) so floor(exp·100) = conf_pct.

### BUG_MODE=1 (3 boundary bugs, only in `BUG_MODE=1`)

- Track A: R1 OK line `T >= 20` becomes `T > 20` (T 20 → WARN) · R4 `T > 45` becomes `T >= 45` (T 45 → INVALID) · G3 urgent max 5 becomes 6 (6 urgent accepted).
- Track B: R1 `conf_pct >= 75` becomes `> 75` (75 → WARN) · R2 `conf_pct < 60` becomes `<= 60` (60 → WARN) · G6 `P + n <= 200` becomes `P + n < 200` (200 → 429).

### Web data-testids (from README §ข้อกำหนดของเว็บเพื่อการตรวจ, plus ours)

- `/login`: `login-username` `login-password` `login-submit` `login-error`
- `/submit`: Track A `submit-files` (input type=file multiple) · Track B `submit-text` (textarea, 1 line = 1 message) · `submit-urgent` · `submit-send` · `submit-error` · ours: `submit-success`
- `/results`: `result-row` (attrs `data-item` `data-unit` `data-urgent` `data-status` `data-original-status` `data-seq` `data-attempts` `data-upstream` `data-request-id`, ours: `data-id`) · `override-open` · dialog `override-status` `override-reason` `override-submit` `override-error` · ours: `result-open` link to `/items/<id>`
- `/items/<id>` (Track B): `reply-draft` (attr `data-ttft-ms`) · ours: `item-status` (attr `data-status`)
- `/report`: `report-date` `report-row` (attrs `data-unit` `data-ok-rate` `data-alert` `data-total` `data-n-ok` `data-n-warn` `data-n-alert` `data-n-invalid` `data-n-error`) · `report-export-csv`
- `/telemetry`: `telemetry-pending` · `upstream-row` (attrs `data-upstream` `data-state` `data-count`)
- every page: `build-stamp` (STUDENT_TAG · AI_MODE · short commit · server UTC · Vast instance id in gpu mode)
- Test API (`ENABLE_TEST_API=1`, header `X-Test-Key: hw-test-key`): `POST /api/test/reset` · `POST /api/test/dispatcher {"paused": bool}`
- Submit API: `POST /api/batches` (Track A multipart `files` + `urgent`; Track B JSON `{"text": "...", "urgent": bool}`) → 201 · 400 (G1/G2/G3) · 403 (role) · 429 + `Retry-After` (G6)

## GPU box conventions (for ai/ scripts)

- Results are written WHILE RUNNING under `~/hw/results/` (`train/`, `quality/`, `serving/`) — recorder hashes that tree. Phase file `~/hw/PHASE` (`setup` `train` `eval` `serve` `load` `failover` `teardown`).
- NGINX on :8080 is the only public port; all upstreams `127.0.0.1`.
- `hidden_eval/` is unzipped on the GPU box only; `ORDER = sorted(ids, key=lambda i: sha256(f"{NONCE}:{i}").hexdigest())`.
- Load users: user `u` request `j` uses `ORDER[(u + j) % len(ORDER)]`.
- Timestamps: UTC ISO 8601 with milliseconds and `Z`, e.g. `2026-12-20T08:15:30.123Z`.

## Web internals (decided; DESIGN.md must describe exactly this)

- Next.js 15 App Router + TypeScript, `pg` (no ORM), `output: 'standalone'`. On container start `start.mjs` applies `db/schema.sql` (idempotent) and seeds the 4 users (scrypt hashes), then starts `server.js`. The Dispatcher starts inside the same Node process from `instrumentation.ts` (`register()` when `NEXT_RUNTIME === 'nodejs'`), so there is no extra compose service.
- Session: random 32-byte token in cookie `hw_session` (HttpOnly, SameSite=Lax) → table `sessions`. Pages check the role on the server and `redirect('/login?denied=1')` when not allowed; APIs answer 401 (no session) / 403 (wrong role).
- Roles (G12): staff → `/submit` `/results` (own unit only) `/items/<id>` (own unit); reviewer → `/results` (all) `/items/<id>` · override · `/report` + CSV; admin → `/telemetry` only. After login: staff→/submit, reviewer→/results, admin→/telemetry.
- Tables: `users(id, username, password_hash, role, unit)` · `sessions(token, user_id, created_at)` · `batches(id, user_id, unit, urgent, item_count, created_at)` · `items(id bigserial, batch_id, unit, urgent, item_name, position, filename, content_text, status, original_status, seq, attempts, upstream, request_id, raw jsonb, answer jsonb, error, reply, ttft_ms, received_at, submit_date date (Asia/Bangkok), picked_at, finished_at, overridden bool)` · `item_blobs(item_id, data bytea, mime)` (Track A) · `overrides(id, item_id, from_status, to_status, reason, user_id, username, created_at)` (append-only) · `dispatcher_state(id=1, paused, seq_counter, urgent_streak)` · `upstream_stats(upstream, resp_count, last_ok_at, last_fail_at, last_result)`.
- Outbox = `items` with `status='QUEUED'`. Picker (one DB transaction): `SELECT ... FROM dispatcher_state WHERE id=1 FOR UPDATE` (serialises pickers, holds paused/seq/streak) → if paused stop → `normal_waiting = EXISTS(QUEUED AND NOT urgent)` → choose urgent when an urgent item is QUEUED AND (`urgent_streak < 4` OR NOT normal_waiting), else normal → `SELECT id FROM items WHERE status='QUEUED' AND urgent=$u ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED` → `seq_counter+1`, streak = urgent ? streak+1 : 0 → item `PROCESSING`, `seq = COALESCE(seq, new seq)`. G4 is measured on `data-seq`.
- Workers: `DISPATCH_CONCURRENCY` (default 8) async workers in the web process; each picks, then runs up to 3 attempts INLINE (G5): attempt k sets `attempts=k`, sends HTTP with `X-Attempt: k`, 60 s timeout (AbortController); success = HTTP 200 + parseable result; failure → wait 300 ms and retry; 3 failures → `ERROR` (status & original_status), `answer=null`. No 4th call.
- Status is computed in the web (`lib/rules.ts`, single source for mock and gpu mode) when the result is stored: `status = original_status = rules(answer, item)`. Override (G8): reviewer only, reason ≥ 10 code points after trim, row in `overrides` + `items.status = new`, `items.original_status` unchanged, `overridden=true`.
- G6 at `POST /api/batches` inside a transaction holding `pg_advisory_xact_lock(42)`: P = count(items NOT urgent AND status IN (QUEUED, PROCESSING)); normal batch of n accepted when P + n ≤ 200, else 429 with `Retry-After = max(60, ceil((P + n − 200) / 8) × 60)`; urgent batches skip the check.
- Upstream telemetry: from the `X-Upstream` header of each response. NGINX lists every address it tried, comma separated: all but the last are recorded as failed connections; the last is recorded as a response (count+1, last_ok) unless the status is 502/504 (NGINX could not reach it → failed). `data-state=down` when the last result of that upstream is failed, or it has no response in the last 30 s while another upstream has. Configured upstreams (env `UPSTREAMS`) are always listed.
- Reset (`/api/test/reset`): TRUNCATE items/batches/overrides/item_blobs/upstream_stats (ids are NOT restarted, so in-flight workers cannot touch new rows), dispatcher unpaused, `seq_counter=0`, streak 0, in-memory generation counter bumped.
- Report (G9–G11): per unit U1/U2 for `submit_date = report-date`; counts by current status; `ok_rate` tenths = floor((2·1000·ok + d) / (2·d)) with d = OK+WARN+ALERT, `NA` when d = 0; red when tenths < 600. CSV `date,unit,total,ok,warn,alert,invalid,error,ok_rate`.
- Track B streaming: Dispatcher reads the SSE stream from NGINX, extracts the `reply` value as it grows and publishes it on an in-process event bus (`globalThis`); `GET /api/items/<id>/stream` is an SSE endpoint (`text/event-stream`) that first sends the current snapshot then each update, then `event: done` with the final status. `ttft_ms` = first content chunk time − request send time (integer ms, ≥ 1).
````

## 2. B09–B11 · Track A GPU-side scripts (yolo2 · Claude sub-agent)

เริ่ม 2026-12-16T10:09:58.178Z · คำตอบ: [answers/01-claude-track-a-gpu-side-scripts.md](results/answers/01-claude-track-a-gpu-side-scripts.md)

````text
You are one member of an AI team completing a graded homework (Teaching CWN final exam, examinee 7). Your block: write the GPU-side code for **Track A · problem 10 CoolerCheck** (YOLO11s fine-tune + FastAPI micro-batching serving + evaluation + load generator + failover) into `C:\Work\cwn-id7-track-a\hw\app\ai\`. Nothing here will run on a GPU today — the Vast.ai rental happens later — so the code must be correct by construction and rehearsed offline.

READ FIRST (all on disk):
1. `C:\Users\topto\AppData\Local\Temp\claude\C--Work-Teaching-CWN2026\bd22661d-78f1-4615-bac2-cb3e645a67da\scratchpad\CONTRACT.md` — the team contract (identity, tag `hw-7a-u59f6q`, nonce, SEED 1561149612, API contract `/v1/detect`, NGINX rules, ports 8101–8104 / 8201–8204). Follow it exactly.
2. `C:\Work\Teaching_CWN2026\05_Final_Homework\README.md` — sections: 2 แทร็ก, ค่าที่ได้จาก nonce, ระยะ M, ระยะ C, การวัดคุณภาพบนชุดวัดผลลับ, การวัด Serving (+ Failover table), ระบบหลักฐาน ขั้นที่ 2/3/7, รูปแบบล็อก NGINX, schema ของ predictions.jsonl, รูปแบบของไฟล์ผล, สิ่งที่ hw_checker ตรวจ (K1–K15). The "ข้อควรระวังบนเครื่องที่เช่า" bullet list matters (use image `pytorch/pytorch:<ver>-cuda12.x-cudnn9-runtime`; Ultralytics `time=` ignores `epochs`; copy baseline after Ultralytics saved epoch 3; `libgl1 libglib2.0-0`).
3. `C:\Work\Teaching_CWN2026\05_Final_Homework\problems\10_coolercheck.md` — dataset (Roboflow soda-bottles v4: train 1547, valid 486, test 216 FORBIDDEN), classes, R1–R4, metric `status_agreement` + wape, baseline = checkpoint at end of epoch 3, ≥10 epochs, SLO p95 ≤ 1000 ms.
4. Reference code worth reusing (adapt, don't copy blindly): `C:\Work\Teaching_CWN2026\03_week03\02_VastAi_Application\lab1_yolo\code_reference\`, `...\lab6_microbatch_lb\code_reference\`, `C:\Work\Teaching_CWN2026\03_week03\03_Agent_Team_End_to_End\01_sitesafe_inspect\code_reference\app\ai\`, and the teacher's finished example outputs in `C:\Work\Teaching_CWN2026\05_Final_Homework\example\A_sitefleet\results\` (look at the exact shapes of train-log.csv, val-log.csv, train-config.json, model-card.json, split.json, summary.json, failover_timeline.json, SERVING.md, COMPARE.md, nginx*.conf) — match those shapes.
5. `C:\Work\Teaching_CWN2026\05_Final_Homework\t0_kit\recorder.py` — read its argparse only; never modify it.

PRODUCE (all under `C:\Work\cwn-id7-track-a\hw\app\ai\`):
- `common/` — `hw.py` (TAG, NONCE, SEED, ORDER helper, utc ms timestamps, sha256 helpers), `rules.py` (status from cola/fanta/sprite counts: R1–R4 + G7, exactly as the problem file), `metrics.py` (status_agreement, wape per class + total, exact rounding as problem §6, null answer = all zeros & mismatch).
- `train/prepare_data.py` (phase `setup`): download soda-bottles v4 in YOLO format with `ROBOFLOW_API_KEY` (roboflow pip package; workspace `roboflow-100`, project `soda-bottles`, version 4), never touch the test split, write `~/hw/results/train/split.json` (`train`/`val` lists of `{"id","sha256"}` of the image files; counts must be 1547/486), copy `data.yaml` to `~/hw/results/train/data.yaml`, write `DATA-CARD.md` (per-class box counts and image counts per split, license CC BY 4.0, mean bottles per image) and optionally check no sha256 overlaps with `hidden_eval/manifest.csv` when present (K6).
- `train/train.py` (phase `train`): Ultralytics `YOLO("yolo11s.pt")` fine-tune on 1 GPU, seed=SEED + deterministic, chosen epochs (≥10; pick a sensible number that fits ≤ ~50 min on one RTX 3090/4090 class GPU at the chosen imgsz — document the reasoning), wall-clock guard that stops cleanly before 55 minutes WITHOUT using `time=`, callbacks writing `train-log.csv` (`tag,ts_utc,step,epoch,train_loss,lr,gpu_mem_mb` one row per optimizer step, flushed live) and `val-log.csv` (`tag,ts_utc,epoch,step,val_loss,val_metric` one row per epoch, val_metric = mAP50), copies `baseline.pt` right after epoch 3's checkpoint is saved, ends with `weights/best.pt` + `weights/baseline.pt` in `~/hw/results/train/weights/`, `train-config.json` (fields from README §รูปแบบของไฟล์ผล incl. `conf_threshold` and `selected_checkpoint`), `model-card.json` (tag, base_model, train_seconds, best_epoch, files[name,sha256,bytes] for best.pt and baseline.pt), `curves.png`.
- `train/select_threshold.py`: run best.pt directly on the VALIDATION images only, compute status_agreement for conf thresholds 0.10…0.90 (step 0.05), pick the best (ties → lower), write it into train-config.json. This is the single conf_threshold used everywhere afterwards.
- `serve/server.py`: FastAPI micro-batching server implementing `/v1/detect` + `/health` per CONTRACT (env MODEL_PATH, CONF_THRESHOLD, IMGSZ, MAX_BATCH, MAX_WAIT_MS, PORT; boxes ≥ 0.10 with 4-decimal conf, xyxy original pixels; cls names coca-cola/fanta/sprite resolved from model.names by name). `serve/cluster.sh` with subcommands to start/stop configurations `c1` (1 process GPU0 port 8101, MAX_BATCH=1), `c2` (1 process GPU0 micro-batching), `c3` (4 processes per GPU: 8101–8104 on GPU0, 8201–8204 on GPU1), `model baseline|trained` switch, `stop-gpu1` (kill all 82xx processes), `status`. `serve/nginx_c1.conf`, `serve/nginx_c2.conf`, `serve/nginx.conf` (c3) — complete nginx.conf files with the exact `log_format hw` line (tag literal `hw-7a-u59f6q`), access/error logs to `/root/hw/results/serving/`, `least_conn`, `proxy_next_upstream error timeout non_idempotent`, `max_fails=1 fail_timeout=10s`, `client_max_body_size 32m`, `add_header X-Request-Id/X-Upstream ... always`, API-key check via `include /etc/nginx/hw_api_key.conf;` (a NOT-committed file; provide `hw_api_key.conf.example` with `<AI_API_KEY>`), listen 8080, upstream addresses 127.0.0.1 only.
- `eval/eval_hidden.py` (phase `eval`): send every hidden_eval image through `http://127.0.0.1:8080/v1/detect` in ORDER, 1 request per item, 4 concurrent, 60 s timeout, `--model baseline|trained` → `~/hw/results/quality/baseline_predictions.jsonl` / `predictions.jsonl`, exact schema (tag,id,model,request_id from X-Request-Id,x_upstream from X-Upstream,t_send,t_recv,status,raw,answer,error); failures recorded with answer null, never retried or dropped. `eval/eval_val.py`: same path over NGINX for the 486 validation images for both models → `~/hw/results/train/val_predictions.jsonl` with `truth` from labels. `eval/score_val.py`: recompute status_agreement + wape for baseline and trained from val_predictions.jsonl (numbers that go into COMPARE.md, rounding per problem file).
- `loadgen/loadgen.py` (phase `load`): closed-loop users, think time 0, levels 1,2,4,8,16,32,48,64,96,128,192,256, warm-up 10 s + measure 60 s per level, stop after 2 consecutive SLO failures, 60 s timeout, `--config c1|c2|c3`, appends every request (warm-up and errors included) to `~/hw/results/serving/loadgen_raw.jsonl` with fields tag,request_id,x_upstream,status,error,config,n,run,user,item_id,level_start,t_start,t_first,t_end (t_first = first response byte). Images sent unresized from hidden_eval in ORDER per user formula. `loadgen/summary.py` → `summary.json` computed exactly per README "นิยามที่ hw_checker ใช้" (count window [start+10, start+70), nearest-rank p95, error rate, throughput = ok/60, capacity, first run only) + failover section. `loadgen/failover.py` (phase `failover`): N_f = max(1, floor(c3 capacity × 0.5)) users for 90 s against c3, at second 30 runs `cluster.sh stop-gpu1`, no restart until 90 s, writes `failover_timeline.json` (tag,t0_utc,stop_utc,restart_utc,stopped_upstreams,n_users) and appends config `failover` rows to loadgen_raw.jsonl.
- `requirements.txt` for the GPU box, and `C:\Work\cwn-id7-track-a\hw\app\ai\README.md` — a precise runbook in Thai for the rental day: image choice, rent with label `hw-7a-u59f6q`, recorder start command (`--nonce u59f6qdhnzm1 --examinee 7a`), each `echo <phase> > ~/hw/PHASE`, every command in order through teardown, with expected durations (setup 5–15 min, train ≤ 60 min, eval, serve, load c1/c2/c3, failover, teardown).

VERIFY OFFLINE (no GPU, no internet downloads of datasets/models needed): `python -m py_compile` on every file; a `tests/` folder with plain pytest-style asserts (runnable with `python -m pytest` if pytest exists, else `python tests/run_all.py`) covering: problem §6 worked example (status_agreement 50.0, wape_sprite 11.8, wape_total 3.8), every R1–R4 boundary row of the problem's boundary table, nearest-rank percentile example from README (20 values → p95 = 19th, p5 = 1st), summary.json computation on a synthetic loadgen_raw, failover window counting incl. in-flight-at-30 s rule, ORDER determinism, conf_threshold-based answer counting. Also rehearse `eval_hidden.py` and `loadgen.py` end-to-end against a small fake HTTP server you write in `tests/` that mimics `/v1/detect` and returns `X-Request-Id`/`X-Upstream` headers (short level durations via CLI flags so the rehearsal takes < 1 min). Python 3.13 is on PATH (`python`); install only lightweight pip packages you need for rehearsal (e.g. `aiohttp`, `pytest`) into the user site — do NOT install torch/ultralytics locally.

RULES: Don't touch anything outside `C:\Work\cwn-id7-track-a\hw\app\ai\`. No real secrets anywhere (keys come from env / not-committed include files). Don't run git commands. Keep comments sparse and useful; code in English, runbook in Thai.

FINAL REPORT (keep it under ~40 lines): files created, the chosen epochs/imgsz/batch and why, test results (paste pass counts), anything you could not verify, and any contract ambiguity you resolved and how.
````

## 3. B12 · Live Training Dashboard both tracks (yolo2 · Claude sub-agent)

เริ่ม 2026-12-16T10:10:59.316Z · คำตอบ: [answers/02-claude-live-training-dashboard-both-tracks.md](results/answers/02-claude-live-training-dashboard-both-tracks.md)

````text
You are one member of an AI team completing a graded homework (Teaching CWN final exam, examinee 7, two repositories). Your block: the **Live Training Dashboard + timelapse capture + Vast.ai back-check recorder**, stored at `hw/app/dashboard/` in BOTH repos: write it once in `C:\Work\cwn-id7-track-a\hw\app\dashboard\`, make it config-driven, then copy the identical folder to `C:\Work\cwn-id7-track-b\hw\app\dashboard\` (only a config/env example differs).

READ FIRST:
1. `C:\Users\topto\AppData\Local\Temp\claude\C--Work-Teaching-CWN2026\bd22661d-78f1-4615-bac2-cb3e645a67da\scratchpad\CONTRACT.md` (tags `hw-7a-u59f6q` / `hw-7b-rt7t0a`, nonces, GPU-box conventions: results under `~/hw/results/`, phase file `~/hw/PHASE`, evidence clone `~/evidence`).
2. `C:\Work\Teaching_CWN2026\05_Final_Homework\README.md` — "ระบบหลักฐาน" ขั้นที่ 4 (dashboard 1280×720 with 4 panels + corner info; capture every 20 s, JPEG q70, width 1280, names `train_0001.jpg`…/`eval_0001.jpg`…, copy each frame immediately to the box at `~/evidence/evidence/live/timelapse/frames/`; ffmpeg commands), the size caps table (frame ≤ 150 KB, mp4 ≤ 10 MB), ขั้นที่ 7 ลำดับ 4 (`vast_backcheck.mp4`: ≤ 60 s continuous Playwright video, Billing page showing the instance row → empty Instances page, UTC clock + nonce in a corner, emails/balance/API keys blurred), and the "ไม่เบลอ = หัก 2 คะแนน" rule. Also look at the image `C:\Work\Teaching_CWN2026\05_Final_Homework\image\live-dashboard.jpg` (mock-up) and the teacher's example timelapse `C:\Work\Teaching_CWN2026\05_Final_Homework\example\A_sitefleet\evidence\train-timelapse.gif` (view a couple of frames with ffmpeg if useful).
3. Lab material that may already have pieces: search `C:\Work\Teaching_CWN2026\03_week03\` for "dashboard", "timelapse", "backcheck", "storage_state" before writing from scratch.

WHAT TO BUILD (runs on the student's own Windows/Linux machine, NOT on the GPU box; Node 22 + Playwright are available; Python 3.13 too):
- A dashboard server (Node, no framework needed, or tiny Python) serving one page at e.g. `http://127.0.0.1:3555/` sized 1280×720, dark theme, 4 panels: (1) top-left latest Vast.ai Instances screenshot (file written by the snapshot script), showing label/GPU count/uptime/$/hr; (2) top-right `nvidia-smi` for both GPUs (util %, memory used/total) refreshed ≤ 5 s — fetched from the GPU box over SSH (`ssh -p <port> root@<host> nvidia-smi --query-gpu=index,name,utilization.gpu,memory.used,memory.total --format=csv,noheader,nounits`) or through a forwarded port; (3) bottom-left charts of train loss, val loss and val metric read from the box's `~/hw/results/train/train-log.csv` and `val-log.csv` (pulled over SSH every ≤ 20 s; inline SVG/canvas, no CDN dependency); (4) bottom-right eval progress during phase `eval`: answered/total, errors, answers per upstream for `baseline_predictions.jsonl` and `predictions.jsonl` (total from `manifest.csv` line count). Corner: UTC clock with seconds, nonce, short sha of the latest commit in `~/evidence` (`git -C ~/evidence rev-parse --short HEAD`), current phase (`cat ~/hw/PHASE`). Config by env/CLI: SSH host/port/key path, TAG, NONCE, track (A/B → metric label `mAP50` vs `macro_f1`), poll intervals. A `--demo` mode that reads a local fake box directory (ship `demo/` sample CSVs/JSONL) so it can be developed and screenshotted without a GPU.
- `vast_snap.mjs` — Playwright (Chromium) opens `https://cloud.vast.ai/instances/` with the student's saved storage state (path from env, kept OUTSIDE the repo), injects CSS/JS that blurs email addresses, account balance/credit amounts and API keys BEFORE every capture, saves the latest screenshot for panel 1 every N seconds. It must never print or write the storage state anywhere.
- `capture.mjs` — every 20 s screenshots the dashboard at 1280×720 → JPEG quality 70 → names `<phase>_NNNN.jpg` (phase `train` or `eval`, numbering continues across restarts), verifies ≤ 150 KB (retries with lower quality if not, logs it), then immediately `scp`s it to `root@host:~/evidence/evidence/live/timelapse/frames/` and logs the upload latency (README: frames arriving > 60 s late fall out of the chain). Stops when phase changes away from train/eval.
- `make_timelapse.sh` — the two ffmpeg commands from README (run on the box) plus a size check, and a fallback to `-crf 32` / width 960 when > 10 MB.
- `backcheck.mjs` — records one continuous Playwright video (1280×720, ≤ 60 s): Billing page filtered/scrolled to show the instance row for the given label (start, end, amount) → empty Instances page; a fixed overlay with UTC clock and nonce; blur CSS for emails, balance, API keys; converts the recording to `vast_backcheck.mp4` (H.264, ≤ 10 MB) with ffmpeg; also a `--export-billing` helper note for downloading the billing CSV later.
- `README.md` (Thai) — exact usage for track A and B on the rental day, how to make the storage state once (`npx playwright codegen --save-storage=...` or a login script) and where to keep it (outside the repo, never copied to the box), required SSH tunnel/ports, troubleshooting.
- `package.json` with pinned dependency versions (e.g. `playwright` exact version), `.env.example`, and a `.gitignore` inside the folder that ignores storage-state files, captured frames and node_modules.

VERIFY: run the dashboard in `--demo` mode, capture 3 frames with `capture.mjs` in a dry-run mode that skips scp (`--no-upload`), confirm each JPEG is 1280 px wide and ≤ 150 KB, look at one frame yourself (Read the image) and fix layout problems (no overlapping text, all 4 panels visible, readable at 1280×720). Build a short ffmpeg timelapse from the demo frames to prove the command works. For `vast_snap.mjs` and `backcheck.mjs`, you cannot log in to Vast.ai — test the blur injection against a local HTML fixture that contains fake emails, a "$12.34" balance and an API-key-looking string, and screenshot it to prove they are blurred. Don't open real Vast.ai pages. Keep demo frames you generate out of the repo (put them in your own temp dir) except at most one small `demo/preview.jpg` if useful for the README.

RULES: only write inside the two `hw/app/dashboard/` folders (and temp dirs). No secrets. No git commands. Code comments sparse; README in Thai. If you install npm packages, do it inside `hw/app/dashboard/` (node_modules is git-ignored) and make sure `npm ci` works from the committed `package-lock.json`.

FINAL REPORT (under ~30 lines): files, how each requirement is met, verification evidence (frame sizes, which checks passed), and what can only be verified on the rental day.
````

## 4. A1–A4 · Phase A docs for Track A (yolo2 · Claude sub-agent)

เริ่ม 2026-12-16T10:11:26.514Z · คำตอบ: [answers/03-claude-phase-a-docs-for-track-a.md](results/answers/03-claude-phase-a-docs-for-track-a.md)

````text
You are one member of an AI team completing a graded homework (Teaching CWN final exam, examinee 7). Your block: **Phase A documents for Track A · problem 10 CoolerCheck** in `C:\Work\cwn-id7-track-a\hw\docs\`: `USER-STORIES.md`, `REQUIREMENTS.md`, `DESIGN.md`, `TEST-DATA.md`, `BUGS-SECRET.md`. Write in Thai (technical identifiers in English), in the same style and depth as the teacher's worked example.

READ FIRST:
1. `C:\Users\topto\AppData\Local\Temp\claude\C--Work-Teaching-CWN2026\bd22661d-78f1-4615-bac2-cb3e645a67da\scratchpad\CONTRACT.md` — team contract. Its "Web internals", "Dispatcher → NGINX API contract" (Track A), "Mock rules", "BUG_MODE=1" and "Web data-testids" sections are DECIDED and the code is being built to them right now: DESIGN.md and BUGS-SECRET.md must describe exactly that (don't invent different table names, endpoints, ports, testids or bug choices).
2. `C:\Work\Teaching_CWN2026\05_Final_Homework\README.md` — especially ระยะ A (A1–A4), กติกากลาง G1–G12 with boundary values, ข้อกำหนดของเว็บเพื่อการตรวจ (all 5 parts — DESIGN.md must contain all 5 parts; grading row A3c), การวัด Serving, and the grading rows A1, A2a, A2b, A2c, A3a, A3b, A3c, A4 in "เกณฑ์คะแนน".
3. `C:\Work\Teaching_CWN2026\05_Final_Homework\problems\10_coolercheck.md` — the customer interview (§1.1, quote it), roles, R1–R4 + boundary table, quality targets (status_agreement ≥ 80.0, trained − baseline ≥ 5.0), SLO (p95 latency ≤ 1,000 ms, error rate < 1%), red threshold 60.0, minimum test cases §9.
4. The teacher's example docs for the same deliverables: `C:\Work\Teaching_CWN2026\05_Final_Homework\example\A_sitefleet\docs\*.md` (and `...\B_beandoctor\docs\` for comparison). Match their structure; content must be CoolerCheck's.

REQUIREMENTS PER FILE (these are graded):
- USER-STORIES.md (A1): ≥ 15 stories (aim 18–20), each "ในฐานะ <one of the 3 roles: พนักงานขาย (staff1/staff2) · หัวหน้าเขตขาย (reviewer1) · เจ้าหน้าที่ไอที (admin1)> ฉันต้องการ … เพื่อ …", priority Must/Should/Could on EVERY story, acceptance criteria, and the exact interview quote (speaker + words) that is the source. Give each an id `US-01`….
- REQUIREMENTS.md (A2): FR list (`FR-01`…) · BR containing ALL 16 rules G1–G12 and R1–R4 (`BR-G1`…`BR-R4`), and for every rule that has a number, 3 boundary points (below / at / above) whose values match the README and problem file exactly (G1 0/1/30/31, G2 5 MiB = 5,242,880 bytes accepted and +1 byte rejected, G3 5/6, G4 streak 3/4, G5 attempts 2-fail-then-success / 3 fails, G6 P+n 199/200/201 with Retry-After 60, G8 reason 9/10/11 chars, G9 rounding + NA, G10 59.9/60.0/60.1, R1 T 9/10/11 and 19/20/21, R2 N 0/1, R3 N 1/2/3/4 region, R4 T 0/1 and 44/45/46…). · NFR ≥ 6 incl. the SLO numbers (p95 ≤ 1,000 ms, error < 1%), quality targets (≥ 80.0, ≥ +5.0), 30 items final within 60 s, health within 600 s, security (API key, no secrets in repo/UI), timezone Asia/Bangkok. · A traceability table User Story → Requirement where every Must story maps to ≥ 1 requirement.
- DESIGN.md (A3): 4 Mermaid diagrams that GitHub renders (Architecture flowchart, ER diagram of the decided tables, Sequence of one batch end-to-end incl. retry, State diagram QUEUED→PROCESSING→OK/WARN/ALERT/INVALID/ERROR + override) — keep Mermaid syntax conservative (no special characters that break GitHub rendering; quote labels containing parentheses or Thai with spaces). API contract Dispatcher ↔ NGINX (`POST /v1/detect`, headers incl. `Authorization: Bearer`, `X-Attempt`, response JSON, `X-Request-Id`/`X-Upstream`, status codes, timeout 60 s, how `answer` is computed from boxes ≥ conf_threshold). Outbox/Dispatcher design that explicitly explains how G3, G4 (picker SQL with FOR UPDATE SKIP LOCKED + urgent_streak), G5 (inline attempts, X-Attempt), G6 (advisory lock, P formula, Retry-After formula) are implemented. The full "ข้อกำหนดของเว็บเพื่อการตรวจ" 5 parts (การเปิดระบบ · บัญชีทดสอบ · ตัวประมวลผลจำลองและ API ทดสอบ · หน้าเว็บและ data-testid · สิ่งที่ชุดทดสอบของผู้สอนตรวจ V1–V17) restated for CoolerCheck with our concrete values. Also: mock-mode vs gpu-mode table, NGINX config summary (least_conn, max_fails=1 fail_timeout=10s, ports 8101/8201 in mock, 8101–8104/8201–8204 on GPU, log format line with tag hw-7a-u59f6q), telemetry up/down rule, report computation, security notes.
- TEST-DATA.md (A4): concrete test inputs for EVERY boundary point of R1–R4 (file names like `a8_f6_s6.jpg` and expected status; include the problem's boundary table and the §9 minimum cases TC-R1-1…TC-MOCK-1), plus data for G1–G12 (batch sizes, the 5 MiB files, urgent sizes, the V9 sequence 10 normal + 5 + 5 urgent and the expected data-seq pattern, fail2/poison, 200/201 for G6, reason strings of 9/10/11 Thai/English code points, report ok-rate cases giving 59.9/60.0/60.1 and NA with exact item counts, CSV expected rows).
- BUGS-SECRET.md (A4): the 3 BUG_MODE=1 bugs exactly as in CONTRACT (R1 T=20 → WARN, R4 T=45 → INVALID, G3 6 urgent accepted), each with rule, correct behavior, buggy behavior, boundary value that exposes it, which test cases/V-rows should catch it, and where in code it lives (`hw/app/web/lib/rules.ts` and `hw/app/web/app/api/batches/route.ts`; use those paths).

VERIFY before finishing: count stories (≥ 15, all with priority); check every boundary number against the README/problem file; make sure every Mermaid block is syntactically valid (if `npx -y @mermaid-js/mermaid-cli` is too heavy, at least re-read each block carefully for GitHub-safe syntax). Don't write outside `C:\Work\cwn-id7-track-a\hw\docs\`. No git commands.

FINAL REPORT (under ~25 lines): files with line counts, story count + priority split, any place where you had to choose an interpretation (list them so the integrator can check the code matches).
````

## 5. D1–D2 · D1 exploration + D2 test plans (yolo2 · Claude sub-agent)

เริ่ม 2026-12-16T10:37:08.218Z · คำตอบ: [answers/04-claude-d1-exploration-d2-test-plans.md](results/answers/04-claude-d1-exploration-d2-test-plans.md)

````text
You are the QA member of an AI team completing a graded homework (Teaching CWN final exam, examinee 7, two repositories). Your blocks: **D1 (test charters + exploratory testing)** and **D2 (written Test Plan)** for BOTH tracks:
- Track A · problem 10 CoolerCheck · repo `C:\Work\cwn-id7-track-a` → write `hw/test/CHARTERS.md`, `hw/test/EXPLORATION.md`, `hw/test/TEST-PLAN.md`
- Track B · problem 5 SupportTriage · repo `C:\Work\cwn-id7-track-b` → same three files

READ FIRST:
1. `C:\Work\Teaching_CWN2026\05_Final_Homework\README.md` — ระยะ D (D1–D5), ข้อกำหนดของเว็บเพื่อการตรวจ (V1–V17), and grading rows D1, D2a–D2d. Problem files: `...\05_Final_Homework\problems\10_coolercheck.md` and `...\05_supporttriage.md` (§9 minimum test cases).
2. The Test Case list I (the integrator) am implementing in Playwright right now — your TEST-PLAN must use EXACTLY these ids, steps and expected results, and you add traceability + test data + exit criteria around them: `C:\Users\topto\AppData\Local\Temp\claude\C--Work-Teaching-CWN2026\bd22661d-78f1-4615-bac2-cb3e645a67da\scratchpad\TC-LIST.md`. Don't invent extra executable TCs (every TC in the plan must have a GIF later); if you find a gap, put it in a "ข้อเสนอเพิ่ม (ยังไม่อยู่ในชุดรัน)" section instead.
3. Requirements to trace: `C:\Work\cwn-id7-track-a\hw\docs\REQUIREMENTS.md` (+ USER-STORIES, TEST-DATA, DESIGN in the same folder). For Track B the docs agent may still be writing `C:\Work\cwn-id7-track-b\hw\docs\REQUIREMENTS.md`: do Track A first; if Track B's REQUIREMENTS.md is missing when you get there, check every 2 minutes (up to 30 minutes) before tracing Track B.
4. Teacher's examples of these deliverables: `C:\Work\Teaching_CWN2026\03_week03\03_Agent_Team_End_to_End\01_sitesafe_inspect\test\` and `...\02_receipt_desk\test\` (CHARTERS, EXPLORATION, TEST-PLAN) — match their style. The scratchpad contract `...\scratchpad\CONTRACT.md` explains the system.

EXPLORATION (D1) — run the real apps in mock mode on your OWN ports so you don't disturb my test runs on port 3430:
- Track A: `cd C:\Work\cwn-id7-track-a\hw\app` then `WEB_PORT=3440 docker compose -p coolercheck-explore up -d --build` (a `.env` already exists there). Track B: `cd C:\Work\cwn-id7-track-b\hw\app` then `WEB_PORT=3441 docker compose -p supporttriage-explore up -d --build`. Wait for `http://127.0.0.1:3440/api/health` / `:3441` = `{"status":"ok"}`. Never run `docker compose` against the default project names `coolercheck` / `supporttriage` (that's my stack). When you finish, `docker compose -p coolercheck-explore down -v` and `docker compose -p supporttriage-explore down -v`.
- Drive the browser with the `agent-browser` CLI (the user's global rule: run `agent-browser skills get core` first and follow it; get a session name with `agent-browser session id --scope worktree --prefix e2e` and pass `--session <name>` on every command; loop open → `snapshot -i` → act on @refs → snapshot again; `close` at the end). In EXPLORATION.md say the tool was agent-browser (a Playwright/CDP-based CLI) used in place of `playwright-cli`.
- Test API: header `X-Test-Key: hw-test-key` on `POST /api/test/reset` and `POST /api/test/dispatcher {"paused":true|false}`. Accounts staff1, staff2, reviewer1, admin1 / `Hw-test-pass`. Track A mock: file names `a<cola>_f<fanta>_s<sprite>.jpg` (make small JPGs with ffmpeg: `ffmpeg -f lavfi -i color=c=gray:s=64x36 -frames:v 1 x.jpg`); Track B mock: lines `[[CATEGORY:conf:len]] text`.
- Write ≥ 4 charters per track (aim 5–6: e.g. submit limits & error messages, Outbox priority/pause, override & audit trail, report/CSV & timezone, roles & URL tampering, telemetry/failover, Track B streaming draft). In EXPLORATION.md, for every charter: time box, what you did, **ผลที่คาด (written before) then ผลที่พบ**, issues found with severity, screenshots you took (save to `hw/test/evidence/exploration/` as PNG, keep each < 300 KB, blur nothing needed since it's mock data).
- If you find a real defect in the web app, DO NOT fix code — list it at the top of your final report with exact repro steps so I can fix it.

TEST PLAN (D2) per track: scope, environment, entry criteria, the full TC table (id · requirement ids · preconditions/data · steps · expected) using the ids from TC-LIST, a traceability table where EVERY FR-xx and BR-xx from that track's REQUIREMENTS.md maps to ≥ 1 TC (if a requirement truly can't be covered by an executable TC, say so explicitly and why — but try hard to map), the problem's §9 minimum TCs flagged, numeric Exit Criteria (use EC-1…EC-5 from TC-LIST), risk notes, and how results/GIFs are produced (`hw/test/e2e`, `npx playwright test`, `hw/evidence/gif/TC-*.gif`). Thai prose, English ids.

Only write in `hw/test/` of each repo (CHARTERS.md, EXPLORATION.md, TEST-PLAN.md, evidence/exploration/). No git commands. Don't edit app code or docs.

FINAL REPORT (under ~30 lines): defects found (repro steps, severity) FIRST, then files written with TC counts, any FR/BR you could not map, anything in TC-LIST you think is wrong.
````

## 6. B04 รีวิวไขว้ รอบ 1 (Codex)

เริ่ม 2026-12-16T10:58:34Z · คำตอบ: [answers/05-codex-review-round1.md](results/answers/05-codex-review-round1.md)

````text
You are the REVIEWER in a review loop (block B04 of an AI-team homework). Another agent (Claude) wrote the code; you check it. Do NOT modify any file. Answer in Thai or English (concise).

Spec (read these): C:\Work\Teaching_CWN2026\05_Final_Homework\README.md (sections "กติกากลาง (ใช้ทุกข้อ)" G1–G12, "ข้อกำหนดของเว็บเพื่อการตรวจ", "ระบบที่ต้องสร้าง"), C:\Work\Teaching_CWN2026\05_Final_Homework\problems\10_coolercheck.md (§4–§5 Track A) and ...\problems\05_supporttriage.md (§4–§5 Track B).

Code under review (both repos):
- C:\Work\cwn-id7-track-a\hw\app\web\lib\rules.ts, lib\dispatcher.ts, lib\telemetry.ts, lib\report.ts, app\api\batches\route.ts, app\api\items\[id]\override\route.ts, app\api\test\reset\route.ts
- C:\Work\cwn-id7-track-b\hw\app\web\lib\rules.ts, lib\ai.ts, lib\dispatcher.ts, app\api\batches\route.ts, app\api\items\[id]\stream\route.ts
- BUG_MODE=1 is SUPPOSED to break exactly 3 boundaries (A: R1 T=20→WARN, R4 T=45→INVALID, G3 6 urgent accepted · B: R1 conf 75→WARN, R2 conf 60→WARN, G6 P+n=200→429). Don't report those as bugs; DO report if BUG_MODE=0 behaviour is wrong anywhere or if a planted bug leaks into BUG_MODE=0.

Criteria (done when all hold): R1–R4 + G7 exactly match the problem tables at every boundary for BUG_MODE=0; G1 (1–30), G2 (A: JPG/PNG ≤ 5,242,880 bytes, B: 1–500 code points after trim, prefix [[...]] not counted, blank line rejects), G3 (≤5 urgent), G4 (urgent first, ≤4 consecutive urgent while a normal item waits, FIFO inside each group, data-seq = first pick), G5 (≤3 attempts total, HTTP≠200 or >60 s = failure, then ERROR, no 4th call), G6 (P = normal QUEUED+PROCESSING, accept when P+n ≤ 200, 429 + Retry-After = max(60, ceil((P+n−200)/8)×60), urgent exempt), G8 (reviewer only, ≥10 code points, original status kept), G9 (round half up 1 decimal, INVALID/ERROR excluded, NA), G10 (< 60.0 red), G11 column order, G12 roles; Track B conf_pct = floor(exp(sum logprob of category-value tokens)×100); concurrency safety of the picker and of G6; no deadlocks between reset, picker and submit.

Output format, exactly:
1. A numbered list of findings, each: severity (High/Medium/Low) · file:line · what is wrong · concrete failing input → wrong output.
2. Last line: `APPROVED` if there is no High or Medium finding, otherwise `CHANGES_REQUESTED`.
````

## 7. B07 unit test ของ rules.ts (Codex)

เริ่ม 2026-12-16T10:58:48Z · คำตอบ: [answers/06-codex-unit-tests.md](results/answers/06-codex-unit-tests.md)

````text
Block B07 (cyolo) of an AI-team homework: write unit tests for the pure rule functions of the web app in THIS repository.

Read first: hw/app/web/lib/rules.ts (the code under test), hw/docs/REQUIREMENTS.md and hw/docs/TEST-DATA.md (boundary values), and the problem file referenced in README.md (C:\Work\Teaching_CWN2026\05_Final_Homework\problems\...).

Write `hw/app/web/tests/rules.test.ts` using only Node's built-in test runner (`node:test` + `node:assert/strict`), importing `../lib/rules.ts` directly. It must run with Node 22: `node --experimental-strip-types --test tests/` from hw/app/web (Node prints an experimental warning; that's fine). Cover, with BUG_MODE off (pass `bug=false` explicitly where the function accepts it, and make sure process.env.BUG_MODE is unset):
- every R1–R4 boundary row and every G7 example from the problem file (status AND that BUG_MODE=true flips exactly the planted boundaries listed in hw/docs/BUGS-SECRET.md),
- the helpers for G2/G3/G6 (incl. Retry-After formula at P+n = 201, 208, 209, 300), G8 (9/10/11 code points incl. Thai), G9 rounding (e.g. 82/137 → 59.9, 3/5 → 60.0, 83/138 → 60.1, 2/3 → 66.7, 0 denominator → NA), G10 red threshold.
Then:
- add `"test:unit": "node --experimental-strip-types --test tests/"` to hw/app/web/package.json scripts (keep everything else unchanged),
- add `"tests"` to the `exclude` array of hw/app/web/tsconfig.json so `next build` does not type-check the test file,
- add a line `tests` to hw/app/web/.dockerignore.
Run the tests (`cd hw/app/web && node --experimental-strip-types --test tests/`) and make them pass WITHOUT changing lib/rules.ts. If a test fails because you believe lib/rules.ts is wrong, keep the test, mark it with `{ todo: "suspected bug: ..." }` and explain it in your final message.
Only touch those 4 files. Final message: number of tests, pass/fail counts, any suspected bugs.
````

## 8. B08 debate · คำถาม (ผู้ตอบ Codex)

เริ่ม 2026-12-16T11:01:11Z · คำตอบ: [answers/07-codex-debate-answer.md](results/answers/07-codex-debate-answer.md)

````text
DEBATE (block B08 of an AI-team homework). Answer BOTH questions independently with your own reasoning. Be concrete and short (≤ 350 words per question). Read the problem files to ground your numbers:
- Central spec: C:\Work\Teaching_CWN2026\05_Final_Homework\README.md (training phase must be ≤ 60 minutes; rented box = 1 node × 2 identical GPUs with ≥ 24 GB each, typically 2× RTX 3090 or 2× RTX 4090; the training phase is timed from the first to the last line of train-log.csv)
- Track A: C:\Work\Teaching_CWN2026\05_Final_Homework\problems\10_coolercheck.md (YOLO11s fine-tune, Roboflow soda-bottles v4: 1,547 train / 486 val images of 1920×1080, ~27.6 bottles per train image; baseline = checkpoint at end of epoch 3; ≥ 10 epochs; metric status_agreement from per-class counts ≥ conf_threshold; target ≥ 80.0 and ≥ +5.0 over baseline; serving SLO p95 ≤ 1,000 ms per 1920×1080 image)
- Track B: C:\Work\Teaching_CWN2026\05_Final_Homework\problems\05_supporttriage.md (Qwen/Qwen3-4B-Instruct-2507, QLoRA or LoRA, 8,000 training rows, target JSON {category,intent,reply≤300 chars}, max_tokens 256, metric macro_f1_category ≥ 0.850 and ≥ +0.050 over the base model; served by vLLM with the adapter)

Q-A (Track A): choose ONE value each for imgsz, epochs and batch size for YOLO11s on ONE GPU, so training safely finishes within the 60-minute phase (leave margin for validation each epoch) and maximises status_agreement. Give ≥ 2 reasons that cite the image size, dataset size and time budget, and the main risk.
Q-B (Track B): choose LoRA (bf16 base) or QLoRA (4-bit NF4), plus lora_rank, epochs, effective batch size and learning rate, on 1 or 2 GPUs (say which), to finish within 60 minutes and reach the target. Give ≥ 2 reasons citing model size, row count / token budget, GPU memory and the time budget, and the main risk.

Format:
## Q-A
imgsz=…, epochs=…, batch=…
reasons…
## Q-B
method=…, lora_rank=…, epochs=…, effective_batch=…, lr=…, gpus=…
reasons…
````

## 9. B08 (ผู้ตอบ Claude) · Debate answer (Claude side) (yolo2 · Claude sub-agent)

เริ่ม 2026-12-16T11:01:16.998Z · คำตอบ: [answers/08-claude-debate-answer-claude-side.md](results/answers/08-claude-debate-answer-claude-side.md)

````text
You are the Claude side of a debate (block B08 of an AI-team homework). Another model answers the same question independently; a judge compares. Do NOT look at any existing training code or configs in C:\Work\cwn-id7-track-a or C:\Work\cwn-id7-track-b (to keep your answer independent) — only read the spec files named in the question. Don't write any files. Your final message must be exactly the formatted answer.

The question is in this file — read it and follow its format: C:\Users\topto\AppData\Local\Temp\claude\C--Work-Teaching-CWN2026\bd22661d-78f1-4615-bac2-cb3e645a67da\scratchpad\debate\question.md
````

## 10. B04 รีวิวไขว้ รอบ 2 (Codex)

เริ่ม 2026-12-16T11:04:25Z · คำตอบ: [answers/09-codex-review-round2.md](results/answers/09-codex-review-round2.md)

````text
Round 2 of the review loop. The author (Claude) responded to your 12 findings. Re-read the changed files in both repos and judge again. Do NOT modify files.

Fixed:
1. G5 budget across restarts — dispatcher.ts: picker returns `attempts`; the loop starts at `item.attempts + 1`, so a requeued item never exceeds 3 calls in total.
2. G4 snapshot — pickNext reads both queue heads in ONE statement (`SELECT DISTINCT ON (urgent) id, urgent ... ORDER BY urgent, id`), then locks the chosen row `FOR UPDATE SKIP LOCKED`.
3. seq gap — `seq_counter` is incremented only when the picked item has no seq yet; a requeued item keeps its seq and only the streak is updated.
4. Deadlock — reset now TRUNCATEs `items, batches, overrides, ...` (items first) after locking the dispatcher_state row, the same order as the override API (items row → overrides insert).
7. conf floor — epsilon removed: `Math.floor(conf * 100)` exactly as README.
8. strict JSON — `JSON.parse(text.trim())` must be one object; anything else is a failed attempt (same rule as hw/app/ai/common/parse.py).
9. concurrency — Track B default DISPATCH_CONCURRENCY 32 (A: 16); DB pool 40.
10/11. type checks — override `status`/`reason` and Track B `text` must be strings, else 400.
12. telemetry — any non-200 answer from an upstream now records `last_result='fail'` (still counted as a response); 502/504 = NGINX could not reach it.
5 (partial). zero-byte files are now rejected.

Not changed, with reasons (tell us if you still consider them High/Medium):
5. G2 type by content: the spec says "JPG หรือ PNG" without defining detection; the grader's mock-mode boundary fixtures (exactly 5,242,880 bytes) are likely padded or non-decodable buffers named *.jpg, so rejecting by magic bytes risks failing V7. The mock decides by file name; GPU mode decodes the image and fails the attempt (→ retries → ERROR) if it is not an image.
6. Trailing newline: exactly ONE final line break (Enter after the last message) is dropped; any other empty or whitespace-only line still rejects the batch. The interview says "มีบรรทัดว่างแทรกอยู่" (inserted between messages); `"helps\n\n"` and `"a\n\nb"` are rejected.

Same output format as before: numbered findings (severity · file:line · problem · failing input → wrong output), last line `APPROVED` or `CHANGES_REQUESTED`.
````

## 11. B08 (ผู้ตัดสิน) · Debate judge writes DECISION.md (yolo2 · Claude sub-agent)

เริ่ม 2026-12-16T11:05:46.904Z · คำตอบ: [answers/10-claude-debate-judge-writes-decision-md.md](results/answers/10-claude-debate-judge-writes-decision-md.md)

````text
You are the JUDGE of a debate (block B08 of an AI-team homework, Teaching CWN final exam, examinee 7). Two models answered the same question independently; decide ONE configuration per track and write the decision file. Do not run training; reason from the specs and numbers.

Question: `C:\Users\topto\AppData\Local\Temp\claude\C--Work-Teaching-CWN2026\bd22661d-78f1-4615-bac2-cb3e645a67da\scratchpad\debate\question.md`
Answer A (Codex, gpt-6.3-astra): `...\scratchpad\debate\codex-answer.md` (same folder)
Answer B (Claude, Opus 5.5 sub-agent) — verbatim:
---
Q-A: imgsz=1024, epochs=40, batch=16. Reasons: 1920×1080 frames with ~27.6 small overlapping bottles → 1024 keeps 2.6× the pixels per bottle vs 640; one missed box flips status at T 9/10, 19/20, N 0/1/2/3. Cost ∝ imgsz² → ~30–60 s/epoch on a 3090 incl. val (half on 4090) → 40 epochs ≈ 20–40 min, leaving ≥ 20 min margin. COCO-pretrained YOLO11s already knows "bottle"; 40×1,547 ≈ 62k views is enough; close_mosaic=10 suits val/test full frames with fewer bottles. Batch 16 (~10 GB at 1024; Ultralytics accumulates to nbs=64 anyway). Main risk: dataloader-bound (4 JPEG decodes per mosaic sample) on few vCPUs → pre-resize to 1024 or cache=ram, time epochs 1–3, epoch-end stop at ~52 min (no time=). Sweep conf_threshold on val for status_agreement.
Q-B: LoRA (bf16 base), lora_rank=16 (alpha 32, dropout 0.05, all 7 linear proj), epochs=2, effective_batch=32 (8/GPU × 2 GPUs × accum 2), lr=2e-4 cosine, warmup_steps=20, gpus=2 DDP. Reasons: 4B bf16 ≈ 8 GB, r16 ≈ 33M params, ~14–16 GB/GPU with grad checkpointing; QLoRA's dequant makes steps 30–50% slower and vLLM serves on bf16 so training on bf16 avoids mismatch. ~330 tokens/row → 2.6M tokens/epoch, 5.3M for 2 epochs; 2-GPU DDP ≈ 15–20 min on 4090, 27–41 min on 3090 (one 3090 alone 50–75 min). 500 optimizer steps; smallest classes ~280–300 rows seen twice at 2e-4 is enough; macro-F1 well above 0.850 and +0.050 realistic. Main risk: throughput/NCCL on 2×3090 (no P2P) → NCCL_P2P_DISABLE=1, group by length, check s/step after 20 steps, stop+save at ~50 min, val_metric via teacher-forced category scoring.
---

The team's GPU scripts ALREADY contain defaults chosen earlier by another agent — read them before deciding and say explicitly whether they must change:
- Track A: `C:\Work\cwn-id7-track-a\hw\app\ai\train\train.py` (+ `README.md` in `hw\app\ai\`) — currently imgsz 960, 60 epochs, batch 16, AdamW lr0 ≈ 0.001429, wall-clock guard 50 min that shrinks the epoch count.
- Track B: `C:\Work\cwn-id7-track-b\hw\app\ai\train\train_qlora.py` (+ `run_train.sh`, `README.md`) — currently LoRA bf16, rank 16 / alpha 32, 2 epochs, global batch 16, lr 2e-4 cosine, 2 GPUs.

Write the decision (Thai prose, technical terms in English) to BOTH files:
- `C:\Work\cwn-id7-track-a\hw\app\ai\train\DECISION.md` — Track A only
- `C:\Work\cwn-id7-track-b\hw\app\ai\train\DECISION.md` — Track B only
Each file: the question; a short table comparing Answer A (Codex), Answer B (Claude) and the current script defaults; the decision (ONE value per parameter); ≥ 2 reasons citing image size / dataset size / model size / GPU memory / the 60-minute cap as relevant; the main risk + mitigation; and a final line `เปลี่ยนค่าในสคริปต์: <exact parameter changes needed, or "ไม่ต้องเปลี่ยน">`. Mark the winner (`ผู้ชนะ: Codex` / `Claude` / `ผสม`) with one sentence why.

Do NOT edit the training scripts yourself. Only write the two DECISION.md files. No git commands.
FINAL MESSAGE: per track, the decided values and the exact script changes required (or none).
````

## 12. B04 รีวิวไขว้ รอบ 3 (Codex)

เริ่ม 2026-12-16T11:07:36Z · คำตอบ: [answers/11-codex-review-round3.md](results/answers/11-codex-review-round3.md)

````text
Round 3 (final). The author fixed all 6 round-2 findings:
1. Streak: a requeued item (seq already set) no longer touches `urgent_streak`; only first picks update streak and seq_counter.
2. G2 (A): a browser MIME naming another image type (e.g. image/gif) rejects the file even if the name ends in .jpg; zero-byte files are rejected.
3. Missing category logprobs (B): `parseAnswer` returns null → failed attempt → retries → ERROR.
4. Reset: `bumpGeneration()` now runs inside the reset transaction right after `SELECT ... FROM dispatcher_state ... FOR UPDATE`; the picker reads `generation()` while holding the same row lock and passes it to processItem.
5. Telemetry: new column `upstream_stats.last_resp_at` (any HTTP answer); the 30-second rule uses it.
6. Null / non-object JSON bodies → 400 in the override API and the Track B batch API.
Re-read the changed files (both repos: lib/dispatcher.ts, lib/telemetry.ts, db/schema.sql, app/api/test/reset/route.ts, app/api/items/[id]/override/route.ts, A lib/rules.ts, B lib/ai.ts, B app/api/batches/route.ts) and give your final verdict. Only report NEW High/Medium problems that would make a grader's test fail or violate G1–G12/R1–R4; note anything else as Low. Same format; last line APPROVED or CHANGES_REQUESTED.
````

## 13. A2–A4 · D2 (ปรับเอกสารให้ตรงโค้ด) · Sync docs and test plans to code (yolo2 · Claude sub-agent)

เริ่ม 2026-12-16T11:22:53.926Z · คำตอบ: [answers/12-claude-sync-docs-and-test-plans-to-code.md](results/answers/12-claude-sync-docs-and-test-plans-to-code.md)

````text
You are the documentation integrator of an AI team (Teaching CWN final exam, examinee 7, two repos). The code changed after review rounds; make the docs match the code EXACTLY. Edit only Markdown in `hw/docs/` and `hw/test/TEST-PLAN.md` of both repos: `C:\Work\cwn-id7-track-a` (Track A · problem 10 CoolerCheck) and `C:\Work\cwn-id7-track-b` (Track B · problem 5 SupportTriage). Don't change code, don't run git. Thai prose, English identifiers. When a doc and this list disagree, this list (= the code) wins; when unsure, open the code file named below and follow it.

FACTS (both tracks, code in `hw/app/web/`):
1. Dispatcher (`lib/dispatcher.ts`): default `DISPATCH_CONCURRENCY` A=16, B=32 workers; DB pool 40. Picker reads the oldest urgent and oldest normal QUEUED item in ONE statement (`SELECT DISTINCT ON (urgent) id, urgent ... ORDER BY urgent, id`) while holding `dispatcher_state` FOR UPDATE, then locks the chosen row `FOR UPDATE SKIP LOCKED`; `seq_counter` and `urgent_streak` change only on an item's FIRST pick (a requeued item keeps its seq). G5: `attempts` is stored before each call and the loop starts at `attempts + 1`, so the 3-call budget survives a web restart; 300 ms pause between attempts; 60 s timeout. On start, PROCESSING items go back to QUEUED.
2. Override API (`app/api/items/[id]/override/route.ts`): reviewer only; targets OK/WARN/ALERT/INVALID; items still QUEUED/PROCESSING → 409; **ERROR items cannot be overridden → 409** (`override-open` is shown only on OK/WARN/ALERT/INVALID rows); `status`/`reason` must be JSON strings (else 400); reason ≥ 10 code points after trim.
3. Telemetry (`lib/telemetry.ts`): only `host:port` entries of `X-Upstream` are used; all but the last = failed connection; last: HTTP 200 → ok + count; any other HTTP status → count + failed; 502/504 → failed, no count. `data-state=down` when the last result is failed, or the upstream gave no HTTP answer in the last 30 s (`last_resp_at`) while another upstream did.
4. Reset (`app/api/test/reset/route.ts`): `pg_advisory_xact_lock(42)` → `dispatcher_state` row FOR UPDATE → bump in-memory generation → `TRUNCATE items, batches, overrides, [item_blobs (A only)], upstream_stats` (ids not restarted) → unpause, seq 0, streak 0.
5. Report API: no `date` → today (Asia/Bangkok); an invalid date (e.g. 2026-02-30, abc) → 400. Pages poll: /results and /telemetry every 1 s, /report every 2 s.
6. Another unit's `/items/<id>` → redirect `/login?denied=1`; its APIs (A `/api/items/<id>/image`, B `/api/items/<id>/stream`) → 403.
7. Mock-mode NGINX (`hw/app/nginx/templates/default.conf.template`): nginx image template, `${AI_API_KEY}` substituted at container start into `if ($http_authorization != "Bearer …") { return 401; }`; `zone ai_backend 64k` (least_conn counters shared by all workers); `proxy_connect_timeout 2s`, `proxy_read_timeout 65s`, `proxy_next_upstream error timeout non_idempotent`; mock-ai-0/1 use `network_mode: service:nginx` so upstreams are 127.0.0.1 (A 8101/8201 · B 8001/8002); after restarting nginx, recreate the mocks. GPU-box NGINX (`hw/app/ai/serve/nginx*.conf`) uses an `include`d key file that is never committed — read those files for the exact mechanism.
Track A only: G2 = extension jpg/jpeg/png AND a browser MIME that names another type (e.g. image/gif, text/plain) rejects, 0-byte file rejects, ≤ 5,242,880 bytes; confidences compared as integers ×10000; the mock adds one extra box per class at conf 0.1234 (below conf_threshold 0.25), so `answer` still equals the file-name counts.
Track B only: text: CRLF→LF, exactly one trailing line break dropped, any other empty/whitespace line rejects; mock prefix regex `^\[\[[^\]]*\]\] ?` removed before L and the 500 limit; `text` must be a JSON string. Model output must be ONE JSON object (`JSON.parse(text.trim())`), keys category/intent/reply strings; no logprob tokens covering the category value → failed attempt; `conf_pct = floor(exp(sum)×100)` with no epsilon. SSE (`/api/items/<id>/stream`) sends NAMED events: `snapshot` {status, reply, ttftMs}, `attempt` {attempt}, `draft` {reply, ttftMs}, `done` {status, reply, ttftMs}, `ping` every 15 s. Mock: category token logprob = ln((conf+0.5)/100), other tokens −0.0001…−0.01; unknown category → intent `unknown`; `MOCK_DELAY_MS` before the first chunk. `AI_MODEL=triage`. New UI: `/results` status filter `data-testid="result-filter"` (default ทั้งหมด) and `/items/<id>` copy button `reply-copy` (+ `reply-copied` message).

TASKS
A. DESIGN.md (both): fix every statement that contradicts the facts (search for: ERROR override, refresh 2 s, SSE event format, logprob/epsilon, JSON extraction, telemetry rule, reset order, mock boxes, NGINX key mechanism, concurrency 8). Keep the 4 Mermaid diagrams valid. Update the "interpretations" section accordingly.
B. REQUIREMENTS.md: Track B FR-17 must NOT name which rules are bugged (D5 is a blind bug hunt) — write it generically like Track A's FR-15 ("3 rules among R1–R4/G3–G6, listed only in BUGS-SECRET.md"); fix any FR/BR text contradicting the facts.
C. TEST-DATA.md (both): its test-data ids reuse `TC-…` ids that mean different cases than the executable suite — rename every test-data id to `TD-…` (keep a mapping column to the executable TC where one exists). Remove the section that lists expected results under BUG_MODE=1 from Track B's TEST-DATA (that belongs only in BUGS-SECRET.md); if Track A has one, remove it too.
D. TEST-PLAN.md (both): add the new executable TCs and update counts/traceability so EVERY FR and BR maps to ≥ 1 TC (EC-3 = 100%):
   - Track A (now 49): `TC-ITEM-1` /items/<id> shows the 3 counts, total and only boxes ≥ conf_threshold, status; staff2 opening a U1 item → /login, image API 403 (FR-08, FR-12/BR-G12) · `TC-AI-1` `python -m pytest` in hw/app/ai passes: offline rehearsal of train helpers, serving with stub model, eval/loadgen/summary/failover against fake servers (FR-16, FR-17, FR-18 — say clearly it is offline, the real GPU run is phase M/C evidence) · `TC-DASH-1` dashboard `node server.mjs --demo` shows 4 panels + tag/nonce/UTC clock (FR-19).
   - Track B (now 47): `TC-UI-1` result filter ALERT shows only ALERT rows, copy button copies the full draft, staff2 opening a U1 item → /login, stream API 403 (FR-19, FR-12/BR-G12) · `TC-AI-1` (FR-18 pipeline, offline) · `TC-DASH-1` (dashboard part of FR-18).
   - fix TC-G9-1 wording ("INVALID/ERROR not counted", not "G7 not counted"); note that Track B TC-FO-1 must run after TC-TEL-1 (fail_timeout 30 s) — the suite file order already guarantees it; move proposals that are now implemented out of "ข้อเสนอเพิ่ม".
   The executable suites are `hw/test/e2e/tests/{common,rules,extra}.spec.ts` — read them to confirm ids and steps.
FINAL MESSAGE (≤ 20 lines): files changed, EC-3 coverage per track (FR x/x, BR x/x), anything you could not reconcile.
````

## 14. D3 รีวิว Test Plan ไขว้ค่าย แทร็ก A (Codex)

เริ่ม 2026-12-16T14:47:47Z · คำตอบ: [answers/13-codex-d3-test-plan-review-a.md](results/answers/13-codex-d3-test-plan-review-a.md)

````text
D3 · cross-vendor review of a Test Plan. The Test Plan of Track A · problem 10 CoolerCheck was written by Claude (Anthropic) agents; you (Codex, OpenAI) review it as the independent reviewer. Do NOT modify any file.

Read: C:\Work\cwn-id7-track-a\hw\test\TEST-PLAN.md (the plan under review), C:\Work\cwn-id7-track-a\hw\docs\REQUIREMENTS.md, C:\Work\Teaching_CWN2026\05_Final_Homework\problems$P (§5 rules, §9 minimum test cases), and C:\Work\Teaching_CWN2026\05_Final_Homework\README.md (sections "กติกากลาง", "ข้อกำหนดของเว็บเพื่อการตรวจ" V1–V17, grading rows D2a–D2d). The executable suite is C:\Work\cwn-id7-track-a\hw\test\e2e\tests\*.spec.ts — check that the plan's steps/expected results match what the suite really asserts.

Check: ≥ 30 TCs · every §9 minimum TC present with the exact expected status · every FR and BR traced to ≥ 1 TC · every numeric rule tested at its boundary values · expected results correct per the problem file · V1–V17 all covered · Exit Criteria numeric and consistent · TCs that are not deterministic or depend on order/timing · anything a grader would mark wrong.

Output exactly: a numbered list, each item: ID (D3-a-NN) · severity (High/Medium/Low) · section/TC · problem · concrete recommendation. Then a final line: "High: <n> · Medium: <n> · Low: <n>".
````

## 15. ข้อความเพิ่มเติมระหว่างทำงาน (SendMessage)

- 2026-12-16T10:25:50.473Z · add zone to nginx upstream blocks

````text
Integration finding from the main session (tested in Docker): with nginx `worker_processes auto`, `least_conn` and max_fails/fail_timeout are tracked PER WORKER unless the upstream block has a shared memory zone — 8 concurrent requests all went to the first upstream. In every nginx*.conf you write (c1, c2, c3), put `zone ai_backend 64k;` (any name) as the first line inside the `upstream { }` block. No reply needed; just include it.
````

- 2026-12-16T10:25:52.124Z · add zone to nginx upstream blocks

````text
Integration finding from the main session (tested in Docker): with nginx `worker_processes auto`, `least_conn` and max_fails/fail_timeout are tracked PER WORKER unless the upstream block has a shared memory zone — 8 concurrent requests all went to the first upstream. In every nginx*.conf you write (c1, c2, c3), put `zone ai_backend 64k;` (any name) as the first line inside the `upstream { }` block. No reply needed; just include it.
````

## 16. ระยะ M · C · E บน GPU จริง และการตรวจจำลองก่อนส่ง (คำสั่งของพนักงาน · 16–17 ธันวาคม 2569)

งานช่วงนี้ทำโดย session หลัก (yolo1 · Claude Code) ตาม runbook [`app/ai/README.md`](app/ai/README.md) และ [`app/dashboard/README.md`](app/dashboard/README.md) ไม่มีพรอมต์ถึง agent อื่นนอกจากผู้ตรวจจำลอง 2 ตัวในข้อสุดท้าย · ค่า key และ token ไม่อยู่ในไฟล์นี้ (พนักงานใส่ในไฟล์นอก repository) · คำตอบของ AI: [`results/answers/14-claude-gpu-run-and-closing.md`](results/answers/14-claude-gpu-run-and-closing.md)

````text
เพิ่ม credit ให้ละทำเลย เเต่อาจารย์บอกว่าให้หลีกเลี่ยงเครื่องจากจีน
````

````text
เเปลไทยหน่อยต้องการอะไรนะ
````

````text
เปิดหน้าอีกทีเผลอปิดไป
````

````text
ROBOFLOW_API_KEY หาจากไหน
````

````text
(พนักงานส่งพาธของไฟล์ key บนเครื่องตัวเอง · ไม่แสดงพาธและค่า)
````

````text
ต้อง login vast.ai ให้ที่ไหน
````

````text
login ให้เเล้ว
````

````text
ลองจำลองเปป็นอาจารย์ที่ใช้ claude ตรวจการบ้านนี้ให้หน่อยว่าจะให้คะเเนนกี่คะเเนน เป้าหมายคืออยากได้ 10/10
````

พรอมต์ถึงผู้ตรวจจำลอง (Claude sub-agent ที่ไม่เห็นบทสนทนาเดิม · อ่านอย่างเดียว) ของแทร็ก A · CoolerCheck: ให้ตรวจ repository นี้ตามเกณฑ์คะแนนของโจทย์กลางเฉพาะแถวที่ "ดูด้วยตา" (A1–A4 · B1–B3b · M1a · M4c · C1b · C5 · D1–D5b · E1c · E3a · E3b) ตรวจตารางการหักคะแนน ไฟล์ที่ขาด และตัวเลขในเอกสารเทียบกับไฟล์ผลดิบ แล้วรายงานเป็นตาราง แถว · คะแนนเต็ม · คะแนนที่ให้ · หลักฐาน · สิ่งที่ต้องแก้

## 17. ตรวจซ้ำด้วย Codex และรันบน GPU ใหม่ (คำสั่งของพนักงาน · 18–19 ธันวาคม 2569)

งานช่วงนี้ทำโดย session หลัก (yolo1 · Claude Code) · ผลของแทร็ก Aที่ใช้ส่งมาจากรอบ 3 (19 ธ.ค. · `66786329` · 2× RTX 3090 · Thailand) · คำตอบของ AI สรุปใน [`results/answers/15-claude-codex-regrade-and-gpu-rerun.md`](results/answers/15-claude-codex-regrade-and-gpu-rerun.md)

````text
สรุปคะเเนนให้อีกทีรอบนี้ลองไปเทียบโดยให้ codex รีวิว
````

````text
ลองปรับปรุงให้ดีขึ้นอีก สามารถให้เงินที่เหลืออยู่ใน vast ai ได้เเละ ลบ tags เก่าทิ้งได้ เพราะยังไม่ถึงกำหนดส่งเลย
````

````text
(เลือกตัวเลือก) ล้าง evidence-live ทั้ง 2 แทร็ก (แนะนำ)
````

````text
ยังไม่เสร็จหรอ
````

````text
(เลือกตัวเลือก) ไม่เติมเงิน ย้อน A กลับเป็นรอบ 1
````

````text
ได้ credit มาใหม่ละ เเต่การตรวจรอบนี้ต้องระมัดระวังอย่างมาก หากเครื่องค้างอีกจะไม่มีการเติมเเล้วรอบสอง ให้ระวังเรื่องนี้ให้มากอย่าพลาดซ้ำ เป้าหมายคือทำให้ได้ 10/10
````

พรอมต์ถึงผู้ตรวจจำลอง (Codex CLI `codex exec -s read-only` · ไม่เห็นบทสนทนาและไม่เห็นคะแนนที่ Claude ให้): ให้ตรวจ repository ของแทร็กนี้ตามเกณฑ์ใน README ของการบ้านทุกแถว (A · B · M · C · D · V · E · หักเพิ่ม) โดยอ่านไฟล์จริงใน repository, branch `evidence-live` ที่ดึงมาไว้ และบันทึกเวลา push ฝั่ง server จาก GitHub API ให้คะแนนแบบเคร่งครัดและแบบผ่อนปรน อ้างไฟล์และบรรทัดทุกแถว คำนวณตัวชี้วัดซ้ำเองจากไฟล์ผล และห้ามเปิดเฉลยลับ
