# B09–B11 · Track A GPU-side scripts (yolo2 · Claude sub-agent)

เวลาเริ่ม 2026-12-16T10:09:58.178Z

I've written the Track A problem 10 GPU code into `C:\Work\cwn-id7-track-a\hw\app\ai\`. All 27 tests pass, and the full serving chain rehearses cleanly behind a real NGINX 1.18. Nothing has touched a GPU yet: training, threshold selection and real inference are unverified until rental day.

**Files**
- `common/`: `hw.py`, `rules.py`, `metrics.py`, plus `detect.py` (shared box filtering and answer counting) and `httpc.py` (HTTP client that records the first-response-byte time).
- `train/`: `prepare_data.py`, `train.py`, `select_threshold.py`, `curves.py`.
- `serve/`: `server.py`, `cluster.sh`, `nginx.conf`, `nginx_c1.conf`, `nginx_c2.conf`, `hw_api_key.conf.example`.
- `eval/`: `eval_hidden.py`, `eval_val.py`, `score_val.py`, plus `selfcheck.py` (re-checks the result files like K7/K8/K9/K10).
- `loadgen/`: `loadgen.py`, `summary.py`, `failover.py`, with the shared engine and stats in `engine.py` and `stats.py`.
- `tests/`, `requirements.txt` (pins `ultralytics==8.4.216`, the version the course lab used) and `README.md` (Thai runbook, rental through teardown, with commands and expected durations).

**Training choices**
- **imgsz 960:** at 640 the back-row bottles in 1920×1080 shots are only about 15–25 px wide.
- **60 epochs, batch 16:** I estimate 25–30 s per epoch on a 3090 with images cached in RAM, so about 15–30 min. That's my estimate, not a measurement.
- **Optimizer:** AdamW, lr0 0.001429, `seed=1561149612`, deterministic.
- **Time guard (no `time=`):** the budget is 50 min for the whole script. After each epoch it can lower the epoch count and refit the LR schedule, or stop cleanly.
- **Baseline:** copied right after epoch 3 is saved, checking the epoch number stored in the file.
- **`best.pt`:** whichever of Ultralytics' best/last scores higher `status_agreement` on validation.
- **`conf_threshold`:** swept 0.10–0.90 on validation only; ties go to the lower value.

**Test results**
- **Unit tests:** pytest gives 27 passed. They cover the §6 worked example (50.0 / 11.8 / 3.8), every row of the boundary table, nearest-rank (p95 = 19th of 20, p5 = 1st), the summary window and first-run-only rule, and the failover in-flight-at-30 s rule. They also cover ORDER, threshold counting and `prepare_data`. The training callbacks were driven through a fake trainer that follows the call order of Ultralytics 8.4.216.
- **Python 3.10:** `tests/run_all.py --fast` gives 25 passed (everything except the end-to-end rehearsal).
- **End-to-end rehearsal:** about 35 s. It runs `eval_hidden`, `eval_val`, `score_val`, `loadgen`, `summary` and `failover` against a fake server, and the real `server.py` with a stub model, confirming micro-batching happens.
- **Real NGINX 1.18 (Ubuntu 22.04 in Docker):**
  - All three configs pass `nginx -t`; requests without the key or with a wrong key get 401, and an 8 MB body is accepted.
  - `cluster.sh` worked end to end: c1/c2/c3, the model switch and `stop-gpu1`/`start-gpu1`.
  - `selfcheck` found every one of 126k request IDs in the access log exactly once.
  - Failover had 0 errors in [40, 90). The error log shows the same lines as the teacher's example: "prematurely closed" at the stop second, "connect() failed" about 10 s later.
- **Static checks:** ShellCheck is clean and `py_compile` passes on everything.

**Bug found and fixed:** the Docker run caught `cluster.sh` starting servers with an empty model name. It's fixed and re-verified.

**Not verified offline:** the Roboflow download (including whether the export has an extra parent class; mapping is by name either way), real Ultralytics training and the epoch timing, the threshold selection, `curves.png`, and real GPU latency and memory.

**Contract decisions**
1. **API key include:** `/etc/nginx/hw_api_key.conf` defines a `map` of `Authorization` to `$hw_api_key_ok`. The contract's example used a `set`-based file, which isn't allowed at the http level. `cluster.sh apikey` writes it from `AI_API_KEY` with permissions 600. The web docs (DESIGN.md) may need to say this.
2. **Upstream `zone`:** every upstream block starts with `zone hw_detect 64k;`, as the coordinator asked.
3. **Failed requests:** written as `raw: {}`, `answer: null`, and `request_id: null` when NGINX never answered.
4. **Rerunning `eval_hidden.py`:** it refuses to overwrite an existing file. `--resume` sends only the IDs that are still missing.
5. **Other choices:**
   - `/health` is reachable without the key.
   - NGINX runs as root with temp files under `/root/hw/run`.
   - The Test Set folder is deleted right after download without being read.
   - Any train/val image whose sha256 appears in the hidden manifest is excluded (K6).
   - Rehearsal-only flags (`--warmup`, `--measure`, `--levels`, `--scale`, `HW_SERVER_CMD`) are marked in the runbook as never for rental day.
