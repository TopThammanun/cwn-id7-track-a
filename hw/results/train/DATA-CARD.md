# DATA-CARD · CoolerCheck (hw-7a-u59f6q)

- **Generated (UTC):** 2026-12-19T13:13:21.523Z
- **Dataset:** Roboflow Universe `roboflow-100/soda-bottles` version 4 (https://universe.roboflow.com/roboflow-100/soda-bottles/dataset/4) · YOLO format · license **CC BY 4.0**
- **Used:** Training Set -> `train` (1547 images) · Validation Set -> `val` (486 images; used for checkpoint and `conf_threshold` selection)
- **Not used:** Test Set (216 files in the download) — never read; the folder was deleted right after the download, it is not in `data.yaml`
- **Expected counts (problem 10 §2):** train 1547 · val 486 -> **match**

## 1. Class mapping (by name)

| `answer` key | class in `data.yaml` (ours) | id (ours) | original name | original id |
|---|---|---:|---|---:|
| `cola` | `coca-cola` | 0 | `coca-cola` | 0 |
| `fanta` | `fanta` | 1 | `fanta` | 1 |
| `sprite` | `sprite` | 2 | `sprite` | 2 |

## 2. Images and boxes per split and class

| split | images | boxes | mean bottles / image | max | `coca-cola` boxes (images with it) | `fanta` boxes (images with it) | `sprite` boxes (images with it) |
|---|---:|---:|---:|---:|---|---|---|
| `train` | 1547 | 42756 | 27.64 | 41 | 14556 (1489) | 13535 (1494) | 14665 (1495) |
| `val` | 486 | 9344 | 19.23 | 39 | 3144 (480) | 2993 (477) | 3207 (480) |

## 3. Status of the ground truth (R1–R4 + G7)

| split | OK | WARN | ALERT | INVALID |
|---|---:|---:|---:|---:|
| `train` | 1253 (81.0%) | 191 (12.3%) | 103 (6.7%) | 0 (0.0%) |
| `val` | 217 (44.7%) | 120 (24.7%) | 149 (30.7%) | 0 (0.0%) |

## 4. Bottles per image (T)

- `train`: T 0: 0 · T 1-9: 16 · T 10-19: 173 · T 20-45: 1358 · T >45: 0
- `val`: T 0: 0 · T 1-9: 140 · T 10-19: 119 · T 20-45: 227 · T >45: 0

## 5. Notes

- Train is mostly full coolers while validation has many nearly empty ones (problem 10 §2): the status boundaries T = 10 / 20 and N = 0 / 1–2 matter more on validation than on train.
- Boxes of dropped classes: train 0, val 0.
- K6 check against `hidden_eval/manifest.csv` (sha256): no overlap
- Download folder: `/root/hw/data/soda-bottles-4` (outside `results/`).
