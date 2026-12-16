# B08 debate · คำถาม (ผู้ตอบ Codex)

เวลาเริ่ม 2026-12-16T11:01:11Z

## Q-A
imgsz=960, epochs=30, batch=8

- **Resolution:** Resizing 1920×1080 to 960×540 before padding preserves 50% of the original linear resolution. With 27.6 bottles per training image, retaining detail helps distinguish adjacent bottles and brands. It provides 2.25× as many pixels as `imgsz=640`.
- **Training budget:** On one 24 GB RTX 3090/4090 with AMP, 1,547 images give 194 batches per epoch. Budgeting 0.4 seconds per batch plus 20 seconds for validation on 486 images gives **48.8 minutes** across 30 epochs, leaving 11.2 minutes of margin. These are planning assumptions to verify during epoch 1.
- **Quality:** Save the epoch-3 baseline. Select the later checkpoint and confidence threshold that maximize validation `status_agreement`, applying the same threshold to both models. Verify serving p95 ≤ 1,000 ms.

**Main risk:** Distribution shift. Training averages 27.6 bottles versus 19.2 in validation and 12.0 in the test set. A single missed bottle can change a brand count from one to zero, triggering `ALERT`. High mAP therefore does not guarantee ≥80.0 agreement or a +5.0-point improvement.

## Q-B
method=LoRA (bf16), lora_rank=16, epochs=2, effective_batch=32, lr=1e-4, gpus=2 (DDP)

- **Memory:** [Qwen3-4B](https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507) has 4 billion parameters, requiring approximately 8 GB per GPU for frozen BF16 weights. Each 24 GB GPU retains approximately 16 GB for activations, adapters and overhead. Use microbatch 4 per GPU, gradient accumulation 4, and gradient checkpointing. BF16 avoids NF4 dequantization overhead.
- **Training budget:** 8,000 rows × 2 epochs ÷ 32 = 500 optimizer steps. Assuming 320 tokens per formatted example, including the required label list and JSON completion, that is 5.12 million tokens. At an estimated aggregate 2,000 training tokens/s, training takes **42.7 minutes**, leaving 17.3 minutes for validation and checkpoints. Verify actual token lengths and throughput early.
- **Quality:** Rank 16 and two passes should provide sufficient capacity for 11 categories and 27 intents. Use assistant-only loss, preserve complete JSON targets, and select by validation macro-F1 across 800 rows.

**Main risk:** The +0.050 improvement requirement. A strong baseline scoring 0.930 requires 0.980 after training. Rare categories disproportionately affect macro-F1, so inspect per-category errors and JSON validity. Neither the runtime nor quality target is guaranteed without measurement.
