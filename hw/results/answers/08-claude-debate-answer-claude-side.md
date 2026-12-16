# B08 (ผู้ตอบ Claude) · Debate answer (Claude side) (yolo2 · Claude sub-agent)

เวลาเริ่ม 2026-12-16T11:01:16.998Z

## Q-A
imgsz=1024, epochs=40, batch=16

1. **Image size.** Each frame is a 1920×1080 wide-angle shot from inside the cooler with about 27.6 bottles, so back-row and edge bottles are small and overlap. imgsz=640 shrinks the frame 3×. imgsz=1024 shrinks it only 1.9×, which gives each bottle about 2.6× more pixels. One missed or doubled box changes the status at T 9/10, at T 19/20 and at N 0/1/2/3, so getting every bottle matters more than extra epochs. imgsz=1280 would need about 1.6× more compute again and use up the time margin.
2. **Time budget.** Compute grows with imgsz², so 1024 costs about 2.6× as much as 640. 1,547 images make 97 iterations per epoch at batch 16. I estimate 30–60 s per epoch on a 3090, including validation on 486 images, and about half that on a 4090. 40 epochs then take about 20–40 min. That leaves at least 20 min of the 60-minute train phase for model load, caching and slow NMS in the early epochs.
3. **Dataset size.** YOLO11s is pretrained on COCO, which already has a "bottle" class. 40 × 1,547 ≈ 62k image views is enough for a 3-class fine-tune. The last 10 epochs run without mosaic (close_mosaic=10). That suits the val and test images, which are full frames with fewer bottles (19.2 and 12.0 per image against 27.6 in train). Epoch 3 is the end of warmup, so the baseline is still weak and +5.0 over it is easy.
4. **Batch 16.** Ultralytics accumulates gradients up to nbs=64 anyway, so the batch size changes memory use, not training. At 1024, batch 16 needs about 10 GB of the 24 GB. Batch 32 needs about 20 GB with these dense labels, risks running out of memory and gives no accuracy gain.
5. **Serving.** Serving uses the same imgsz. YOLO11s at 1024 takes a few ms per image on the GPU, so p95 ≤ 1,000 ms is safe.

**Main risk:** the dataloader, not the GPU, sets the pace. Each mosaic sample decodes 4 JPEGs of 1920×1080, and a Vast box with few vCPUs can double the epoch time. To prevent this:
- Pre-resize the images to 1024 px during `setup`; YOLO labels are normalised, so they stay valid. Or use `cache=ram`, about 3.6 GB.
- Time epochs 1–3.
- Add an epoch-end callback that stops training at about 52 min. Don't use `time=`, because it ignores `epochs`.

After training, sweep `conf_threshold` on val for status_agreement directly, not for mAP.

## Q-B
method=LoRA (bf16 base), lora_rank=16, epochs=2, effective_batch=32, lr=2e-4, gpus=2
(alpha 32, dropout 0.05, all 7 linear projections · 8 per GPU × 2 GPUs × grad-accum 2 · cosine schedule, warmup_steps=20 · DDP)

1. **Model size and GPU memory: LoRA, not QLoRA.** Qwen3-4B has about 4.0B parameters, about 8 GB in bf16. LoRA r=16 on q/k/v/o/gate/up/down trains about 33M parameters, about 0.5 GB with Adam states. With gradient checkpointing at micro-batch 8 × about 330 tokens, each GPU needs about 14–16 GB of its 24 GB.
   - QLoRA would save about 5 GB, which is not needed here.
   - Its 4-bit dequantisation makes each step about 30–50% slower.
   - vLLM serves the adapter on the bf16 base, so training on bf16 avoids a 4-bit-to-bf16 mismatch.
2. **Row count, token budget and time.**
   - One row is about 330 tokens: a compact system prompt of about 200 tokens (11 categories + 27 intents), about 20 user tokens and about 95 target tokens (JSON with a reply ≤ 300 chars).
   - 8,000 rows make about 2.6M tokens per epoch, 5.3M for 2 epochs.
   - LoRA in bf16 runs about 1.2–1.8k tokens/s on a 3090 and 2.5–3.5k on a 4090.
   - With 2-GPU DDP that is about 15–20 min on 2× 4090 and 27–41 min on 2× 3090. DDP only has to sync about 130 MB of adapter gradients, which PCIe handles fine.
   - One 3090 alone would need about 50–75 min, so use 2 GPUs. The run is 500 optimizer steps.
3. **Task.** The Bitext data is templated and the category is mostly decided by keywords. The fine-tune teaches the exact JSON and the boundaries between labels: CANCEL (check_cancellation_fee) vs ORDER (cancel_order), DELIVERY vs SHIPPING, INVOICE vs PAYMENT.
   - The smallest classes have about 280 rows (CANCEL) and 300 rows (SUBSCRIPTION) in the 8,000 sample. Seen twice at 2e-4, that is enough.
   - Compute the loss on assistant tokens only.
   - Macro-F1 should end well above 0.850. The base model loses points to JSON wrapped in markdown, long replies cut at 256 tokens and label confusion, so +0.050 is realistic.

**Main risk:** throughput and stability on a 2× 3090 box. A longer prompt, padding, or an NCCL hang on GeForce cards (they have no P2P) could push training past 60 min. To prevent this:
- Start with `NCCL_P2P_DISABLE=1`; the cost is negligible for about 130 MB of gradients.
- Group batches by length.
- Check seconds per step after 20 steps.
- Add a TrainerCallback that saves the adapter and stops at about 50 min.
- Compute each epoch's val_metric by teacher-forced scoring of the category on the 800 val rows, which takes seconds, instead of full generation.
