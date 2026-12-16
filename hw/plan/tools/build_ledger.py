#!/usr/bin/env python3
"""Rebuild the agent-team run record (ledger.jsonl · state.json · board.md) of this repository from the
real transcripts of the run, in the format of the course's agent-team skill, so `dagplan.py report`
can draw gantt-actual.png and REPORT.md.

Why a rebuild: the course's `multi-account` container (team.py) was not available on this machine.
The team ran as one Claude Code session (yolo1) + Claude sub-agents launched by it (yolo2, same Claude
login) + Codex CLI (cyolo1, ChatGPT login). Every Claude assistant message carries its own usage and
timestamp; every Codex run printed its usage (`codex exec --json`). Each message is attributed to the
block whose files it wrote next (research before a write belongs to that write's block).

usage: python build_ledger.py --repo a|b --transcripts <dir with session .jsonl> --codex <codex runs json>
       --out <team dir>/<run_id>
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import re
from pathlib import Path

LEDGER_FIELDS = ["ts_start", "ts_end", "run_id", "node", "account", "cli", "model", "effort", "duration_s",
                 "input_tokens", "cached_input_tokens", "cache_write_tokens", "output_tokens", "reasoning_tokens",
                 "cost_usd", "status", "error", "prompt_chars", "result_chars"]

# file path (inside hw/app or hw/test) -> block id; first match wins
RULES = [
    (r"/hw/app/ai/train/decision", "B08"),
    (r"/hw/app/ai/(train|common)/", "B09"),
    (r"/hw/app/ai/serve/", "B10"),
    (r"/hw/app/ai/(eval|loadgen|tests)/|/hw/app/ai/(readme|requirements)", "B11"),
    (r"/hw/app/dashboard/", "B12"),
    (r"/hw/app/web/tests/", "B07"),
    (r"/hw/app/web/lib/rules\.ts", "B04"),
    (r"/hw/app/web/(lib/(dispatcher|ai|telemetry|bus|prompt)\.ts|instrumentation\.ts)", "B05"),
    (r"/hw/app/web/(db/|start\.mjs|lib/db\.ts)", "B03"),
    (r"/hw/app/(nginx|mock-ai)/", "B02"),
    (r"/hw/app/(docker-compose\.yml|\.env\.example|logs/)|/hw/app/web/(package(-lock)?\.json|tsconfig|next\.config|"
     r"next-env|dockerfile|\.dockerignore|app/layout\.tsx|app/globals\.css|app/page\.tsx|public/)", "B01"),
    (r"/hw/app/web/", "B06"),
    (r"/hw/test/e2e/|/hw/app/smoke\.md", "B13"),
]
# test-phase steps that are not DAG blocks but belong in the ledger (D3 = cross-vendor review of the Test Plan)
EXTRA_NODES = {"D3"}
PATH_RE = re.compile(r"cwn-id7-track-([ab])[/\\]+((?:[^\s'\"<>|;&)]+))", re.I)


def iso(t: dt.datetime) -> str:
    return t.astimezone(dt.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def parse_ts(s: str) -> dt.datetime:
    return dt.datetime.fromisoformat(s.replace("Z", "+00:00"))


def block_of(path: str, track: str) -> str | None:
    p = path.replace("\\", "/").lower()
    m = re.search(r"cwn-id7-track-([ab])/", p)
    if not m or m.group(1) != track:
        return None
    for pat, block in RULES:
        if re.search(pat, p):
            return block
    return None


def written_blocks(entry_tools: list[dict], track: str) -> list[str]:
    """Blocks whose files this message WROTE (Write/Edit paths, or paths inside a Bash command)."""
    out = []
    for t in entry_tools:
        inp = t.get("input") or {}
        paths = []
        if t.get("name") in ("Write", "Edit", "NotebookEdit"):
            paths.append(str(inp.get("file_path", "")))
        elif t.get("name") in ("Bash", "PowerShell"):
            cmd = str(inp.get("command", ""))
            if re.search(r"(>|tee |cp |sed -i|python|mkdir|tar |npm install|codex exec)", cmd):
                paths += ["cwn-id7-track-%s/%s" % (m.group(1).lower(), m.group(2)) for m in PATH_RE.finditer(cmd)]
        for p in paths:
            b = block_of(p, track)
            if b and b not in out:
                out.append(b)
    return out


def messages(path: Path) -> list[dict]:
    """Assistant messages of one transcript, de-duplicated by message id (usage counted once)."""
    by_id: dict[str, dict] = {}
    order = []
    for line in path.open(encoding="utf-8"):
        try:
            d = json.loads(line)
        except ValueError:
            continue
        if d.get("type") != "assistant":
            continue
        m = d.get("message") or {}
        mid = m.get("id") or d.get("uuid")
        if mid not in by_id:
            by_id[mid] = {"ts": parse_ts(d["timestamp"]), "usage": m.get("usage") or {}, "model": m.get("model"), "tools": []}
            order.append(mid)
        by_id[mid]["ts_end"] = parse_ts(d["timestamp"])
        for c in m.get("content") or []:
            if isinstance(c, dict) and c.get("type") == "tool_use":
                by_id[mid]["tools"].append(c)
    return [by_id[i] for i in order]


def attribute(msgs: list[dict], track: str) -> list[tuple[str | None, dict]]:
    """Each message -> block of the next write (falling back to the previous write)."""
    tags = [None] * len(msgs)
    nxt = None
    for i in range(len(msgs) - 1, -1, -1):
        w = written_blocks(msgs[i]["tools"], track)
        if w:
            nxt = w[0]
        tags[i] = nxt
    return list(zip(tags, msgs))


def segments(tagged, account, role_suffix, run_id, idle_gap_s=900):
    """Contiguous runs of messages with the same block -> one ledger row (= one call/round)."""
    rows = []
    cur = None
    for tag, m in tagged:
        if tag is None:
            cur = None
            continue
        gap = cur and (m["ts"] - cur["_last"]).total_seconds() > idle_gap_s
        if cur is None or cur["_block"] != tag or gap:
            cur = {"_block": tag, "_first": m["ts"], "_last": m["ts"], "in": 0, "cr": 0, "cw": 0, "out": 0,
                   "model": m.get("model")}
            rows.append(cur)
        u = m["usage"]
        cur["_last"] = m.get("ts_end", m["ts"])
        cur["in"] += int(u.get("input_tokens") or 0)
        cur["cr"] += int(u.get("cache_read_input_tokens") or 0)
        cur["cw"] += int(u.get("cache_creation_input_tokens") or 0)
        cur["out"] += int(u.get("output_tokens") or 0)
    out = []
    counters: dict[str, int] = {}
    for r in rows:
        counters[r["_block"]] = counters.get(r["_block"], 0) + 1
        node = f"{r['_block']}{role_suffix}" if role_suffix else f"{r['_block']}#w{counters[r['_block']]}"
        out.append({"ts_start": iso(r["_first"]), "ts_end": iso(r["_last"]), "run_id": run_id, "node": node,
                    "account": account, "cli": "claude", "model": r["model"], "effort": None,
                    "duration_s": round((r["_last"] - r["_first"]).total_seconds(), 1),
                    "input_tokens": r["in"], "cached_input_tokens": r["cr"], "cache_write_tokens": r["cw"],
                    "output_tokens": r["out"], "reasoning_tokens": None, "cost_usd": None, "status": "ok",
                    "error": None, "prompt_chars": None, "result_chars": None})
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", choices=["a", "b"], required=True)
    ap.add_argument("--transcripts", required=True, help="folder with <session>.jsonl and <session>/subagents/")
    ap.add_argument("--session", required=True)
    ap.add_argument("--codex", required=True, help="JSON list of codex runs {node, ts_start, ts_end, jsonl, model, effort, repos}")
    ap.add_argument("--extra", help="JSON list of extra Claude sub-agent runs {node, agent_id} with an explicit role")
    ap.add_argument("--main-since", help="ignore main-session messages before this UTC time (reading the brief)")
    ap.add_argument("--main-until", help="attribute main-session messages to blocks only before this UTC time")
    ap.add_argument("--rework-since", help="main-session messages from this UTC time on = fixes after D3 (node D3#fix)")
    ap.add_argument("--blocks", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()

    run_id = Path(a.out).name
    blocks = json.loads(Path(a.blocks).read_text(encoding="utf-8"))["blocks"]
    ids = [b["id"] for b in blocks]
    root = Path(a.transcripts)
    rows = []
    explicit = {e["agent_id"]: e for e in json.loads(Path(a.extra).read_text(encoding="utf-8"))} if a.extra else {}

    # yolo1 = main Claude Code session
    main_msgs = messages(root / f"{a.session}.jsonl")
    if a.main_since:
        main_msgs = [m for m in main_msgs if m["ts"] >= parse_ts(a.main_since)]
    rework = [m for m in main_msgs if a.rework_since and m["ts"] >= parse_ts(a.rework_since)]
    if a.main_until:
        main_msgs = [m for m in main_msgs if m["ts"] < parse_ts(a.main_until)]
    rows += segments(attribute(main_msgs, a.repo), "yolo1", None, run_id)
    # fixes after the D3 review touch many blocks hours after they ended: one separate node, not the blocks
    rows += segments([("D3", m) for m in rework], "yolo1", "#fix", run_id)
    # yolo2 = Claude sub-agents launched by the main session (same Claude login)
    for t in sorted((root / a.session / "subagents").glob("agent-*.jsonl")):
        aid = t.stem.replace("agent-", "")
        msgs = messages(t)
        if aid in explicit:  # debate answer / judge: whole sub-agent = one role of one block
            e = explicit[aid]
            if a.repo not in e.get("repos", "ab"):
                continue
            tagged = [(e["node"].split("#")[0], m) for m in msgs]
            rows += segments(tagged, "yolo2", "#" + e["node"].split("#")[1], run_id, idle_gap_s=10**9)
        else:
            rows += segments(attribute(msgs, a.repo), "yolo2", None, run_id)
    # cyolo1 = Codex CLI runs (usage from `codex exec --json`)
    for c in json.loads(Path(a.codex).read_text(encoding="utf-8")):
        if a.repo not in c["repos"]:
            continue
        usage = {}
        for line in Path(c["jsonl"]).open(encoding="utf-8"):
            if '"turn.completed"' in line:
                usage = json.loads(line)["usage"]
        t0, t1 = parse_ts(c["ts_start"]), parse_ts(c["ts_end"])
        rows.append({"ts_start": iso(t0), "ts_end": iso(t1), "run_id": run_id, "node": c["node"], "account": "cyolo1",
                     "cli": "codex", "model": c["model"], "effort": c["effort"],
                     "duration_s": round((t1 - t0).total_seconds(), 1),
                     "input_tokens": usage.get("input_tokens", 0), "cached_input_tokens": usage.get("cached_input_tokens", 0),
                     "cache_write_tokens": usage.get("cache_write_input_tokens", 0),
                     "output_tokens": usage.get("output_tokens", 0), "reasoning_tokens": usage.get("reasoning_output_tokens"),
                     "cost_usd": None, "status": c.get("status", "ok"), "error": c.get("error"), "prompt_chars": None,
                     "result_chars": None, "note": c.get("note")})
    rows = [r for r in rows if r["node"].split("#")[0] in ids or r["node"].split("#")[0] in EXTRA_NODES]
    rows.sort(key=lambda r: r["ts_start"])

    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    with (out / "ledger.jsonl").open("w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps({k: r.get(k) for k in LEDGER_FIELDS} | ({"note": r["note"]} if r.get("note") else {}),
                               ensure_ascii=False) + "\n")
    nodes = {}
    for b in blocks:
        rs = [r for r in rows if r["node"].split("#")[0] == b["id"]]
        if not rs:
            nodes[b["id"]] = {"status": "not_run"}
            continue
        nodes[b["id"]] = {"status": "ok", "started": min(r["ts_start"] for r in rs), "ended": max(r["ts_end"] for r in rs),
                          "account": ", ".join(sorted({r["account"] for r in rs})), "calls": len(rs)}
    state = {"run_id": run_id, "created": rows[0]["ts_start"] if rows else iso(dt.datetime.now(dt.timezone.utc)),
             "accounts": {"yolo1": {"cli": "claude", "note": "Claude Code main session (Opus 5.5)"},
                          "yolo2": {"cli": "claude", "note": "Claude sub-agents of the same login"},
                          "cyolo1": {"cli": "codex", "note": "Codex CLI, ChatGPT login"}},
             "nodes": nodes, "source": "rebuilt from transcripts by hw/plan/tools/build_ledger.py"}
    (out / "state.json").write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"{len(rows)} ledger rows · {sum(1 for n in nodes.values() if n['status'] == 'ok')}/{len(nodes)} blocks -> {out}")


if __name__ == "__main__":
    main()
