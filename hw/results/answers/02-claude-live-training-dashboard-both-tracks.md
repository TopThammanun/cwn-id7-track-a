# B12 · Live Training Dashboard both tracks (yolo2 · Claude sub-agent)

เวลาเริ่ม 2026-12-16T10:10:59.316Z

The dashboard, timelapse capture and Vast.ai back-check recorder are written in `C:\Work\cwn-id7-track-a\hw\app\dashboard\` and copied to `C:\Work\cwn-id7-track-b\hw\app\dashboard\`. The two folders differ only in `.env.example`: A has `hw-7a-u59f6q` / `u59f6qdhnzm1` / `mAP50`, B has `hw-7b-rt7t0a` / `rt7t0axiapsj` / `macro_f1`. Everything passed in demo mode and against fake pages; the real Vast.ai pages and a real GPU have not been tested.

**Files:** `server.mjs`, `probe.py`, `public/` (the page), `vast_snap.mjs`, `capture.mjs`, `make_timelapse.sh`, `backcheck.mjs`, `lib/blur.mjs`, `lib/config.mjs`, `demo/` (sample data, simulator, `preview.jpg` 49 KB), `test/` (fake Vast.ai page and blur test), `README.md` (Thai), `package.json` with `playwright` pinned at `1.65.2`, `package-lock.json`, `.env.example`, `.gitignore`.

**How it works**
- **Dashboard:** one page on `127.0.0.1:3555`, 1280×720, dark, with the 4 panels and the corner info.
  - It keeps one SSH session open to the box and runs `probe.py` there. The probe only reads files and never writes on the box.
  - GPU stats refresh every 3 s, using the same `nvidia-smi` query and path as `recorder.py`.
  - Logs and eval files refresh every 10 s, reading only the new bytes.
  - Panel 3 prints the latest `train-log.csv` / `val-log.csv` rows exactly as in the file, so a grader can match a frame to the log.
- **Panel 1:** under the snapshot, a large-text line shows label, GPU count, uptime and $/hr. It comes from whitelisted fields of `vast_instance_start.json` on the box, or from the `vastai` command if configured.
- **Capture:**
  - Frames are taken every 20 s on a fixed schedule as `train_NNNN.jpg` / `eval_NNNN.jpg`, and numbering continues after a restart, using both local and remote files.
  - Quality is lowered only if a frame exceeds 150 KB, and this is logged.
  - Each frame is uploaded with `scp` to `~/hw/.frames_incoming/` then moved into the frames folder, so the recorder never hashes a half-written file. Upload time is logged in `frames/capture-log.csv` and frames over 60 s are marked `LATE`.
  - Capture waits for phase `train` and stops when the phase leaves train/eval.
- **Blur:** injected before the site's own scripts and re-applied whenever the page changes. A leak check runs before each snapshot; if anything is left unblurred, that snapshot is not saved.
- **Back-check video:** one recording, Billing row highlighted then the empty Instances page, with a UTC clock + nonce overlay. The page stays hidden until the first blur pass. It is capped at 57 s; if pages load slowly the start is cut, not the Instances page. `--preview`, `--manual` and `--export-billing` are also available.

**Verification**
- **Demo frames:** 3 frames taken at exactly 20 s apart, 1280×720, 96–105 KB each; I looked at them myself, with no overlapping text and all panels readable. Eval-phase and Track B frames also checked.
- **Blur test:** 14/14 pass (emails, the $12.34 balance and the 64-character API key are blurred; `$0.812/hr` and the instance's billing charge stay visible). The fixture video is 28.5 s, H.264 1280×720, 0.08 MB.
- **Timelapse script:** builds `train.mp4` / `eval.mp4`, including when a frame number is missing.
- **SSH test** against a throwaway Docker container with sshd (no GPU), since removed:
  - The probe ran over real SSH and picked up appended rows and a truncated log.
  - Upload sha256 matched local for all frames.
  - Capture stopped when the phase changed to `serve`.
  - `make_timelapse.sh` ran on Linux.
  - No secret fields from the start JSON reached the dashboard.
- **Packages:** `npm ci` works from a clean folder in both repos.

**Things to decide or know**
- **Frame size vs. the 30 MB total:** frames are about 96–105 KB because the page is text-heavy. That fits about 60 min of train plus 50 min of eval. If both phases run the full 60 min, the total would pass 30 MB (a format deduction, not a red flag). The script warns at 85%; trimming the train-log tail in panel 4 is the easiest way to save space.
- **Sample file names:** demo samples are named `*.sample.csv` / `*.sample.jsonl` so a checker searching the repo can't mistake them for the graded files.

**Only checkable on the rental day:** whether the blur catches everything on the real Vast.ai pages (`BLUR_SELECTORS` / `BLUR_RECTS` are there if not). Also:
- the Billing URL and whether the row is found by instance id or label (`--manual` is the fallback);
- the billing CSV download button;
- real `nvidia-smi` output and `CONTAINER_ID` on the box;
- SSH through Vast's own servers. I added a `touch ~/.no_auto_tmux` step, from memory of Vast's tmux opt-out, not tested.
