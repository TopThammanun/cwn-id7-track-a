# D1–D2 · D1 exploration + D2 test plans (yolo2 · Claude sub-agent)

เวลาเริ่ม 2026-12-16T10:37:08.218Z

I wrote all six files. Exploration found one high-severity defect, and your working tree already fixes it. The fix isn't committed yet, and as it stands both plans fail EC-3, which costs the D2c point.

**Defects found (I changed no code):**
1. **High · reset deadlock (A, and the same code in B).** On commit `b2c029c`, 5 of 40 `POST /api/test/reset` calls on an idle stack returned 500 (Postgres deadlock `40P01`). A failed reset leaves the old rows in place and `data-seq` keeps counting (12–21 instead of starting at 1). Repro: build `b2c029c`, then call reset 40 times with `X-Test-Key: hw-test-key` and count the non-200s. Your uncommitted change to `route.ts` (lock `dispatcher_state` before `TRUNCATE`) fixes it: after rebuilding, A passed 60/60 idle and 10/10 mid-batch, and B passed 40/40. **Commit it.**
2. **Medium · A file-type check is extension-only.** A GIF, a text file and a 0-byte file named `.jpg` all get 201. Repro: `curl -F files=@empty.jpg -F urgent=false /api/batches`. A magic-byte check would fix it, and V7 doesn't test this.
3. **Low · A and B:** `/api/report/csv?date=2026-02-30` (and `/api/report`) returns 500. `?date=abc` silently falls back to today.
4. **Low · A and B:** `staff2` opening `/items/<U1 id>` (and the stream endpoint in B) gets 404. Nothing leaks, but TEST-DATA's TC-G12-4 and TC-SSE-2 expect `/login` or 403.
5. **Low · A and B:** with both mocks stopped, NGINX sends `X-Upstream: ai_backend`, so `/telemetry` shows a third `upstream-row` named `ai_backend`. This doesn't happen in the V15/V16 scenarios.
6. **Low, UX · B:** the right panel on `/items/<id>` stays at "seq - · ส่ง 0 ครั้ง" while the draft streams. The `submit-text` box isn't cleared after a 201.

Everything else behaved as expected: all R1–R4 and G7 boundaries, the G4 order, `fail2`/`poison`, the G6 limits from 199 to 230 with correct `Retry-After`, the G8/G9/G10/G11 checks, the role matrices, V15/V16, streaming (12 increments, TTFT 203 ms), and B's 60-second timeout going to `ERROR` after 3 attempts.

**Files written** (both repos, `hw/test/` only):
- **Track A:** `CHARTERS.md` (6 charters), `EXPLORATION.md` (6 charters, expected written before found), `TEST-PLAN.md` with **46 TCs**, all 20 §9 TCs marked. 8 screenshots in `evidence/exploration/`, all under 100 KB.
- **Track B:** the same three files with 7 charters, **44 TCs** and all 18 §9 TCs marked. 9 screenshots.
- The TC ids in both plans match TC-LIST exactly (I diffed them), and EC-1 to EC-5 are copied from it.
- Both explore stacks are down (`down -v`) and the browser session is closed. Their NGINX logs went to my scratchpad, so `hw/app/logs` is untouched.

**FR with no TC (D2c gives 0 if any FR lacks one):**
- **Track A:** EC-3 currently reaches 32/35.
  - FR-08 (`/items/<id>`): nothing opens the page. The cheapest fix is P-A1, an extra step in TC-G8-2.
  - FR-16 (training) and FR-19 (dashboard): GPU-side, no TC.
  - FR-17 and FR-18 are only partly covered, through TC-TEL-1 and TC-FO-1.
- **Track B:** EC-3 reaches 34/35. FR-19 (the Could-level filter and copy button) has no TC; FR-18 is partly covered.
- Each plan's "ข้อเสนอเพิ่ม" section has ready-to-implement TCs for these (P-A1–P-A3 and P-B2–P-B3).

**Problems in TC-LIST and the docs:**
- TC-G9-1 says "G7 not counted"; it should say "INVALID/ERROR not counted".
- For B's TC-R1-4 and TC-R1-5, the message text after the prefix differs from `rules.spec.ts`. The plan follows the spec; the result is unaffected.
- TEST-DATA in both repos reuses `TC-G…` ids for different cases (its TC-G1-1 is an empty batch). I added a mapping table in each plan; the docs agent should rename those to `TD-*`.
- B's REQUIREMENTS FR-17 names the bugged rules (R1, R2, G6), and its TEST-DATA has a §5 listing the `BUG_MODE=1` expectations. That undermines D5. A's FR-15 is written generically. I've also seen the bug list in CONTRACT.md, so BUG-HUNT should say so or be run by someone else.
- B's TC-FO-1 must run after TC-TEL-1, because NGINX's 30-second `fail_timeout` keeps 8002 out of rotation for that long.
