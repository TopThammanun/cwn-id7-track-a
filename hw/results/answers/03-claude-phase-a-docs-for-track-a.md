# A1–A4 · Phase A docs for Track A (yolo2 · Claude sub-agent)

เวลาเริ่ม 2026-12-16T10:11:26.514Z

I've written all five Phase A documents for CoolerCheck in `C:\Work\cwn-id7-track-a\hw\docs\`. Story counts, priorities, every boundary number and all four diagrams have been checked.

| File | Lines | Contents |
|---|---|---|
| `USER-STORIES.md` | 383 | 23 stories: 20 Must, 2 Should, 1 Could. Each has one of the three roles, Given/When/Then criteria, and the exact interview quote with a link to its line in the problem file. |
| `REQUIREMENTS.md` | 129 | 19 FR, all 16 business rules (BR-G1–G12, BR-R1–R4) with 3 boundary points each, 9 NFR, and a story → requirement table (every Must story maps to at least one requirement). |
| `DESIGN.md` | 702 | 4 Mermaid diagrams, the Dispatcher ↔ NGINX contract, Outbox/Dispatcher design for G3–G6, all 5 parts of the web-check spec (V1–V17), plus the other sections you asked for and a list of interpretation choices. |
| `TEST-DATA.md` | 275 | 27 rule test cases (all 20 minimum cases from §9), data for G1–G12, the expected V9 `data-seq` order, a G6 step table, exact report counts, expected CSV rows, and a fixture generator script. |
| `BUGS-SECRET.md` | 77 | The 3 contract bugs (R1 at T=20, R4 at T=45, G3 accepting 6 urgent), each with normal and buggy behaviour, the exposing file, the catching test (TC-R1-5/V2, TC-R4-5/V5, TC-G3-3/V8) and the code paths you gave. |

**Checks:**
- Every boundary value matches the README and problem file.
- The report cases use the smallest counts that hit each boundary: 59.9 = 82 OK of 137, 60.0 = 3 of 5, 60.1 = 83 of 138.
- The Thai override reasons are exactly 9, 10 and 11 code points.
- SEED 1561149612 matches the contract.
- All 4 diagrams parse and render with mermaid 10.9.1 and 11.4.1 (via agent-browser), and I looked at the rendered output.

**Choices to check against the code** (also listed in DESIGN.md §15):
1. **File type (G2):** checked by extension only (`.jpg/.jpeg/.png`, any case), not by file contents. A 5 MiB test file that isn't a real image therefore still passes.
2. **Submit order:** role, then G1, G3, G2, then G6 inside the advisory lock. G1–G3 failures return 400.
3. **Mock:** filename read with `^a(\d+)_f(\d+)_s(\d+)` after dropping path and extension. Every mock box is at or above the confidence threshold, so `answer` equals the filename numbers.
4. **Confidence:** compared to the threshold as whole numbers (×10000).
5. **Override:** targets are OK/WARN/ALERT/INVALID only. ERROR rows can't be overridden, and `override-open` appears only on rows with a final status.
6. **Result rows:** `data-upstream` holds the whole `X-Upstream` string as received. `data-original-status` stays empty until a result arrives.
7. **Item page:** `/items/<id>` uses `item-status`, which the contract lists under Track B. It shows override history (US-22, Should) and boxes on the image (US-23, Could).
8. **Routes:** login, logout, override, CSV and telemetry API paths are described by what they do, not named, because the contract doesn't fix them. Only contract endpoints are named.
9. **`.env.example`:** written as the README values plus `AI_BASE_URL=http://nginx:8080`, `DISPATCH_CONCURRENCY=8`, `UPSTREAMS=127.0.0.1:8101,127.0.0.1:8201`, an empty `VAST_INSTANCE_ID` and a placeholder `AI_API_KEY`.
10. **NGINX:** short `proxy_connect_timeout`, `proxy_read_timeout` of at least 60 s, and the key kept in an included file that isn't committed.
11. **Report:** always shows both U1 and U2 rows, with zeros and `NA` when a unit has nothing. A 500 from mock counts as a response in telemetry, and reset also clears `upstream_stats`.
12. **G3 bug:** the urgent limit lives in `lib/rules.ts` and is used by `app/api/batches/route.ts`. The submit page doesn't check the limit itself.

**For the test-plan author:** a "fail once, then succeed" case (attempts = 2) and the 59/61-second timeout can't be produced by the mock, so TEST-DATA marks them as unit-level tests.

No git commands were run, and nothing was written outside `hw/docs/` apart from scratch files in the scratchpad.
