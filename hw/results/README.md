# results/ · สถานะ

| โฟลเดอร์/ไฟล์ | สถานะ |
|---|---|
| `quality/manifest.csv` | มีแล้ว · คัดจาก `t0_kit/hidden_eval` (เฉพาะ `id,sha256` 200 แถว · ไม่ commit ไฟล์ input) |
| `answers/` | มีแล้ว · คำตอบของ AI แต่ละขั้น (คู่กับ `hw/PROMPTS.md`) |
| `train/` (`DATA-CARD.md` · `split.json` · `data.yaml` · `train-config.json` · `train-log.csv` · `val-log.csv` · `curves.png` · `model-card.json` · `val_predictions.jsonl` · `val_summary.json` · `COMPARE.md`) | มีแล้ว · เขียนบนเครื่องที่เช่า (Vast.ai `66786329` · รอบ 3) ขณะรัน แล้วคัดลอกกลับโดยไม่แก้ไฟล์ · sha256 ตรงกับ heartbeat ล่าสุด · `best.pt` และ `baseline.pt` อยู่ใน Release `hw-final` |
| `quality/baseline_predictions.jsonl` · `quality/predictions.jsonl` | มีแล้ว · 200 บรรทัดต่อไฟล์ · ระยะ C2 |
| `serving/` (`loadgen_raw.jsonl.gz` · `nginx_access.log` · `nginx_error.log` · `nginx_local.log` · `nginx*.conf` · `summary.json` · `failover_timeline.json` · `SERVING.md`) · `deploy/E2E.md` | มีแล้ว · ระยะ C1 · C3–C5 · `loadgen_raw.jsonl` 125 MB เกิน 50 MB จึง commit เป็น `.gz` (sha256 ใน heartbeat เป็นของไฟล์ก่อนบีบ · `gzip -dc` แล้วได้ค่าเดียวกัน) |
| `cost.md` | มีแล้ว · จาก `evidence/live/vast_billing.csv` (ส่งออก 1 ชั่วโมง 4 นาทีหลังลบเครื่อง) · ยอดรวมของเครื่องที่ใช้ทำงาน (รอบ 3) $0.621 · แยกแถวของรอบ 1 และรอบ 2 ไว้ด้วย |

ขั้นตอนวันเช่าเครื่องอยู่ใน [`hw/app/ai/README.md`](../app/ai/README.md) · หลักฐานสดอยู่ใน branch `evidence-live`
