# B04 รีวิวไขว้ รอบ 1 (Codex)

เวลาเริ่ม 2026-12-16T10:58:34Z

1. High · A `lib/dispatcher.ts:56,124`, B `lib/dispatcher.ts:64,142` · G5 resets the retry budget on restart · Restart after two `poison` failures → five total calls, with `data-attempts=3`.
2. High · A/B `lib/dispatcher.ts:34–38` · G4 uses separate database snapshots for priority selection · Urgent then normal submissions commit between the two lookups on an empty queue → normal receives `seq=1` before urgent.
3. Medium · A/B `lib/dispatcher.ts:40–45` · Recovery increments the sequence counter for previously picked items · Restart with `seq=1` processing → next new item receives `seq=3` instead of 2.
4. Medium · A/B `app/api/test/reset/route.ts:17`, `app/api/items/[id]/override/route.ts:30–36` · Opposite table lock ordering permits deadlock · Override locks `items`, reset locks `overrides`, then each requests the other's table → PostgreSQL aborts one transaction.
5. Medium · A `lib/rules.ts:77–81` · G2 trusts file extensions without validating image content · Valid PNG plus zero-byte `empty.jpg` → HTTP 201 for both instead of whole-batch rejection.
6. Medium · B `lib/rules.ts:74–77` · G2 silently removes a trailing blank line · `"helps\n"` → accepted as one message instead of rejected.
7. Medium · B `lib/ai.ts:78` · Added epsilon violates exact confidence flooring · REFUND with category logprob `-0.28768207245844757`, valid message and reply → `75/ALERT` instead of `74/WARN`.
8. Medium · B `lib/ai.ts:50–55` · Malformed model output is accepted by extracting embedded JSON · `oops {"category":"ORDER","intent":"track_order","reply":"xxxxxxxxxxxxxxxxxxxx"}` with 90% confidence → `OK` instead of retrying and eventually returning `ERROR`.
9. Medium · B `lib/dispatcher.ts:139` · Default eight workers cannot meet the 60-second batch deadline · 30 lines of `[[ORDER:90:2000]] helps` → four processing waves requiring at least 80 seconds.
10. Medium · A/B `app/api/items/[id]/override/route.ts:20–24` · G8 accepts non-text reasons through coercion · Reviewer submits `{"status":"OK","reason":{}}` → accepted with reason `[object Object]`.
11. Medium · B `app/api/batches/route.ts:31` · G2 accepts non-text input through coercion · `{"text":{}}` → HTTP 201 with `[object Object]` as the customer message.
12. Medium · A/B `lib/telemetry.ts:19–24` · Failed HTTP requests are recorded as successful upstream results · `poison` returns HTTP 500 → upstream remains `up` despite the latest request failing.

CHANGES_REQUESTED
