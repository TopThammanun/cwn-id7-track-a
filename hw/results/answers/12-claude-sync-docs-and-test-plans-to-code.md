# A2–A4 · D2 (ปรับเอกสารให้ตรงโค้ด) · Sync docs and test plans to code (yolo2 · Claude sub-agent)

เวลาเริ่ม 2026-12-16T11:22:53.926Z

I've updated the docs in both repos to match the code. All 8 Mermaid diagrams still parse with mermaid 11.4.1, and every Markdown table has the right number of columns.

**Files changed (5 per repo):** `hw/docs/DESIGN.md`, `REQUIREMENTS.md`, `TEST-DATA.md`, `BUGS-SECRET.md` and `hw/test/TEST-PLAN.md`, in both `C:\Work\cwn-id7-track-a` and `C:\Work\cwn-id7-track-b`.

**EC-3 coverage**
- **Track A (49 TCs):** FR 19/19, BR 16/16, so 35/35. FR-16/17/18 are only partly covered: TC-AI-1 runs the GPU scripts offline, and the real GPU run is phase M/C evidence.
- **Track B (47 TCs):** FR 19/19, BR 16/16, so 35/35. FR-18 is partly covered the same way, by TC-AI-1 and TC-DASH-1.

**Things outside the list you should know about**
- **`BUGS-SECRET.md` edited in both repos.** It's in `hw/docs/` but wasn't on your list. I had to change it because it referred to the old `TC-` ids in TEST-DATA, and Track B's BUG_MODE table moved into it. Its code excerpt in Track B also named functions that don't exist (`isMoneyAlert`, `fitsQueueCap`); it now shows the real `evaluate()` and `overPendingLimit()`.
- **Track A D5 will show 8 failing tests, not 3.** Besides TC-R1-5, TC-R4-5 and TC-G3-2, five more fail as a side effect: TC-G5-2, TC-G8-1, TC-G8-2, TC-G9-1 and TC-G10-1. They use `a8_f6_s6` (T 20) as their "OK" file, and the R1 bug turns it into WARN. I documented this in `BUGS-SECRET.md`.
- **Track B D5 will show 5 failing tests:** TC-R1-2, TC-R1-4, TC-R1-5, TC-R2-2 and TC-G6-1.
- **Track B DESIGN named the bugged rules.** The V17 row and the BUG_MODE code comments both gave them away; I removed them. Track B also had no "interpretations" section, so I added one as §15.
- **TC-G9-1 never said "G7 not counted"** in either plan. I made the "INVALID/ERROR not counted" wording explicit anyway.
- **GPU NGINX timeouts differ from mock mode.** Track A's GPU configs use 60 s; Track B's use 120 s plus `proxy_next_upstream_tries 2`. I documented each as the code has it.
- **I fixed one pre-existing table break.** The `true|false` in both test plans' environment table split the table, so I escaped it.

**Not reconciled:** `hw/test/EXPLORATION.md` (both repos) and Track B's `hw/test/CHARTERS.md` still say `DISPATCH_CONCURRENCY=8`. They record past test sessions and weren't in scope, so I left them as they are.
