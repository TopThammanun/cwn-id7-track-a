# results/ · สถานะ

| โฟลเดอร์/ไฟล์ | สถานะ |
|---|---|
| `quality/manifest.csv` | มีแล้ว · คัดจาก `t0_kit/hidden_eval` (เฉพาะ `id,sha256` 200 แถว · ไม่ commit ไฟล์ input) |
| `answers/` | มีแล้ว · คำตอบของ AI แต่ละขั้น (คู่กับ `hw/PROMPTS.md`) |
| `train/` (`DATA-CARD.md` · `split.json` · `train-config.json` · `train-log.csv` · `val-log.csv` · `curves.png` · `model-card.json` · `val_predictions.jsonl` · `COMPARE.md` · `data.yaml` · asset `best.pt` และ `baseline.pt` ใน Release `hw-final`) | ยังไม่มี · เขียนลง `~/hw/results/` บนเครื่องที่เช่าขณะรัน (ระยะ M) แล้วคัดลอกกลับโดยไม่แก้ไฟล์ |
| `quality/baseline_predictions.jsonl` · `quality/predictions.jsonl` | ยังไม่มี · ระยะ C2 |
| `serving/` · `deploy/E2E.md` | ยังไม่มี · ระยะ C1 · C3–C5 |
| `cost.md` | ยังไม่มี · ระยะ E1 (จาก `vast_billing.csv`) |

ขั้นตอนวันเช่าเครื่องอยู่ใน [`hw/app/ai/README.md`](../app/ai/README.md) · หลักฐานสดอยู่ใน branch `evidence-live`
