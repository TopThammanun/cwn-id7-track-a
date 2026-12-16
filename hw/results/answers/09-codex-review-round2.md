# B04 รีวิวไขว้ รอบ 2 (Codex)

เวลาเริ่ม 2026-12-16T11:04:25Z

1. Medium · A/B `lib/dispatcher.ts:51–52` · Recovery corrupts the G4 first-pick streak · Restart with N1 (`seq=1`) and U4 (`seq=5`) processing, N2 and U5 waiting → U5 receives `seq=6`, producing five consecutive urgent picks.
2. Medium · A `lib/rules.ts:77–81` · G2 still accepts explicitly conflicting image types · Valid PNG plus GIF named `wrong.jpg` with MIME `image/gif` → HTTP 201 for both instead of whole-batch rejection.
3. Medium · B `lib/ai.ts:75–77,185–193` · Missing category logprobs silently become zero confidence · Valid REFUND JSON with `logprobs:null` → `WARN` on attempt one instead of retries followed by `ERROR`.
4. Medium · A/B `app/api/test/reset/route.ts:12–17`, A `lib/dispatcher.ts:64`, B `lib/dispatcher.ts:70` · Reset advances the generation before acquiring locks · An old item picked while reset waits finishes after reset → `data-count=1` without new submissions.
5. Medium · A/B `lib/telemetry.ts:26–30,69–80` · The 30-second inactivity check ignores failed HTTP responses · Both upstreams last succeeded 40 seconds ago, then only A responds 500 → B remains `up` instead of `down`.
6. Low · A/B `app/api/items/[id]/override/route.ts:19`, B `app/api/batches/route.ts:28` · Validation dereferences null request bodies · Authorized POST with JSON `null` → HTTP 500 instead of 400.

CHANGES_REQUESTED
