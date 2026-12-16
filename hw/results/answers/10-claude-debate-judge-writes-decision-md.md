# B08 (ผู้ตัดสิน) · Debate judge writes DECISION.md (yolo2 · Claude sub-agent)

เวลาเริ่ม 2026-12-16T11:05:46.904Z

Neither training script needs a change. The values I decided match the current defaults in both tracks. I wrote both DECISION.md files, didn't touch the scripts and ran no git commands. The decisions come from the specs and numbers only; nothing was trained.

## Track A (YOLO11s, 1 GPU)
**Decision:** `imgsz=960`, `epochs=60`, `batch=16`. Optimizer stays AdamW with lr0 0.001429, and `cache="ram"` stays.

- **Winner: mixed.** 960 comes from Codex, batch 16 from Claude, and 60 epochs from neither.
- **Why 60 epochs:** `train.py` already has a wall-clock guard. After epoch 2 it lowers the epoch count and refits the LR schedule to fit 50 minutes, keeping 6 minutes for final validation and threshold selection. So `epochs` only sets an upper limit. Choosing 30 or 40 is no safer than 60; it just wastes the spare 15–25 minutes on a fast machine. Even with Codex's slow-machine timing, the guard would trim 60 to about 26 epochs.
- **Why 960, not 1024:** the big gain is from 640 to 960. Going to 1024 adds only 6.7% per side but costs 14% more compute, both in training and when serving under the p95 limit.
- **Why batch 16, not 8:** it uses about 10–12 GB of the 24 GB card. Ultralytics accumulates gradients to a batch of 64 anyway, so batch 8 gains nothing.
- **Main risk:** a slow box with few CPUs can stretch each epoch. The guard handles it. Check the epoch 2–3 times in `val-log.csv`: about 40 s or less means all 60 epochs fit. Over about 80 s means something is wrong with the box.
- **Second risk:** the bottle count drops from 27.6 per image in training to 19.2 in validation and 12.0 in the test set. Picking the checkpoint and `conf_threshold` by validation status agreement covers this, and `select_threshold.py` already does it.

`เปลี่ยนค่าในสคริปต์: ไม่ต้องเปลี่ยน` (no change to the script)

## Track B (Qwen3-4B, 2 GPUs)
**Decision:** LoRA on a bf16 base, rank 16 (alpha 32, dropout 0.05, all 7 projections), 2 epochs, global batch 16 (8 per GPU × 2 GPUs, no accumulation), lr 2e-4 (warm-up 20, cosine down to 10%), 2 GPUs with DDP.

- **Winner: Claude.** It matches the decision on everything except batch size. Codex differs on both batch size and learning rate.
- **Why batch 16, not 32:** both answers chose 32, but it isn't faster because each GPU still processes 8 rows per step. Batch 16 gives 1,000 optimizer steps instead of 500 from the same data, which matters if time runs out on a 3090.
- **Why 2e-4, not 1e-4:** if the guard stops the run early, 1e-4 risks under-training.
- **Both debaters underestimated the tokens.** A row is about 425 tokens, not 320–330, because the required system prompt alone is about 300. That makes 6.8M tokens for 2 epochs.
- **Time:** about 27–33 minutes on 2× RTX 4090. On 2× RTX 3090 the 55-minute guard may stop at about 1.6–1.9 epochs. Even then `val-log.csv` still has two rows for the overfitting analysis (M4c).
- **Main risk:** speed on 2× 3090 and NCCL on consumer cards. Rent 2× 4090.
  - After step 20, check the seconds per step in `train.log`. Above about 2.7 s, let the guard stop the run; don't restart it.
  - If DDP hangs before step 1, rerun with `NCCL_P2P_DISABLE=1` or `NPROC=1`.
- **Second risk:** the model must beat the base model by at least 0.050. Check the F1 for each category on validation during eval.

`เปลี่ยนค่าในสคริปต์: ไม่ต้องเปลี่ยน` (no change to the script)

Files are in `C:\Work`:
- `cwn-id7-track-a\hw\app\ai\train\DECISION.md`
- `cwn-id7-track-b\hw\app\ai\train\DECISION.md`
