"""prepare_data.py on a synthetic Roboflow-style export (no download): class mapping by name, test split
deleted unread, K6 exclusion against the hidden manifest, split.json / index.json / data.yaml / DATA-CARD."""
import hashlib
import json
from pathlib import Path

import _util  # noqa: F401
from _util import TempHW, fake_jpeg


def make_export(src: Path):
    src.mkdir(parents=True, exist_ok=True)
    # names out of order + an extra parent class, like some Roboflow 100 exports
    (src / "data.yaml").write_text("names: ['soda-bottles', 'sprite', 'coca-cola', 'fanta']\nnc: 4\n"
                                   "train: ../train/images\nval: ../valid/images\ntest: ../test/images\n")
    plan = {"train": 6, "valid": 4, "test": 2}
    seed = 0
    for split, n in plan.items():
        (src / split / "images").mkdir(parents=True)
        (src / split / "labels").mkdir(parents=True)
        for k in range(n):
            seed += 1
            name = f"img{k}_jpg.rf.{split}{k}"
            (src / split / "images" / f"{name}.jpg").write_bytes(fake_jpeg(seed))
            # 2 sprite (orig 1), 3 coca-cola (orig 2), k fanta (orig 3), 1 parent box (orig 0)
            lines = ["1 0.5 0.5 0.1 0.1"] * 2 + ["2 0.4 0.4 0.1 0.1"] * 3 + ["3 0.3 0.3 0.1 0.1"] * k \
                + ["0 0.5 0.5 1 1"]
            (src / split / "labels" / f"{name}.txt").write_text("\n".join(lines) + "\n")


def test_prepare_data_offline():
    with TempHW() as root:
        from common import hw
        from train import prepare_data
        src = root / "data" / "soda-bottles-4"
        make_export(src)
        leaked = src / "train" / "images" / "img5_jpg.rf.train5.jpg"
        hidden = root / "hidden_eval"
        hidden.mkdir()
        (hidden / "manifest.csv").write_text(
            f"id,sha256\nabc,{hashlib.sha256(leaked.read_bytes()).hexdigest()}\n")
        rc = prepare_data.main(["--src", str(src), "--expect-train", "5", "--expect-val", "4"])
        assert rc == 0
        assert not (src / "test").exists()                               # forbidden split deleted
        split = json.loads((hw.train_dir() / "split.json").read_text())
        assert set(split) == {"train", "val"}
        assert len(split["train"]) == 5 and len(split["val"]) == 4
        assert all(set(e) == {"id", "sha256"} and len(e["sha256"]) == 64 for e in split["train"] + split["val"])
        assert "img5_jpg.rf.train5" not in {e["id"] for e in split["train"]}  # K6 exclusion
        index = json.loads((hw.work_dataset_dir() / "index.json").read_text())
        v3 = next(r for r in index["val"] if r["id"] == "img3_jpg.rf.valid3")
        assert v3["truth"] == {"cola": 3, "fanta": 3, "sprite": 2}
        assert Path(v3["image"]).exists()
        lbl = (hw.work_dataset_dir() / "valid" / "labels" / "img3_jpg.rf.valid3.txt").read_text().split("\n")
        assert sorted({ln.split()[0] for ln in lbl if ln}) == ["0", "1", "2"]
        import yaml
        y = yaml.safe_load((hw.train_dir() / "data.yaml").read_text())
        assert y["names"] == {0: "coca-cola", 1: "fanta", 2: "sprite"} and "test" not in y and y["nc"] == 3
        card = (hw.train_dir() / "DATA-CARD.md").read_text(encoding="utf-8")
        assert "CC BY 4.0" in card and "EXCLUDED" in card and "never read" in card
        # val: sprite 2 x 4 + cola 3 x 4 + fanta 0+1+2+3 = 26 boxes, 6.50 per image, max T = 8
        assert "| `val` | 4 | 26 | 6.50 | 8 |" in card
