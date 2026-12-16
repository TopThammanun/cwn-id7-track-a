# B07 unit test ของ rules.ts (Codex)

เวลาเริ่ม 2026-12-16T10:58:48Z

### repository a
**B07 completed.** Only the four requested files were changed. `lib/rules.ts` remains untouched.

- **59 tests — 59 passed, 0 failed, 0 TODO**
- All three planted bugs verified.
- No suspected bugs found.

**Node 22.16.0 compatibility issue:** The requested `--test tests/` command fails with `MODULE_NOT_FOUND` before loading tests. I preserved the exact requested package script. All 59 tests pass with:

```bash
node --experimental-strip-types --test tests/rules.test.ts
```

### repository b
**100 tests passed, 0 failed, 0 TODO.** No suspected bugs in `lib/rules.ts`.

Only the four requested files were changed.

**Node 22.16 compatibility issue:** The exact requested `--test tests/` command fails with `MODULE_NOT_FOUND` before running any tests. I preserved the requested script unchanged.

All 100 tests pass using:

```bash
cd hw/app/web
node --experimental-strip-types --test tests/rules.test.ts
```
