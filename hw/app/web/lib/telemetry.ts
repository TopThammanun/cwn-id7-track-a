import { q } from "./db";
import { generation } from "./bus";

/**
 * Record one HTTP exchange from the X-Upstream header. NGINX lists every upstream it tried,
 * comma separated: all but the last failed to connect. The last one answered (count + 1) unless
 * NGINX itself gave up (502/504); any answer other than 200 counts as a failed request.
 */
export async function recordUpstream(xUpstream: string | null, httpStatus: number, gen: number): Promise<void> {
  if (!xUpstream || gen !== generation()) return;
  const addrs = xUpstream
    .split(/[,]/)
    .flatMap((s) => s.split(" : "))
    .map((s) => s.trim())
    .filter((s) => /^[^\s:]+:\d+$/.test(s));
  if (addrs.length === 0) return;
  const last = addrs[addrs.length - 1];
  for (const a of addrs.slice(0, -1)) await markFail(a);
  if (httpStatus === 502 || httpStatus === 504) {
    await markFail(last);
    return;
  }
  const ok = httpStatus === 200;
  await q(
    `INSERT INTO upstream_stats (upstream, resp_count, last_resp_at, last_ok_at, last_fail_at, last_result)
     VALUES ($1, 1, now(), CASE WHEN $2 THEN now() END, CASE WHEN $2 THEN NULL ELSE now() END, CASE WHEN $2 THEN 'ok' ELSE 'fail' END)
     ON CONFLICT (upstream) DO UPDATE SET resp_count = upstream_stats.resp_count + 1, last_resp_at = now(),
       last_ok_at = CASE WHEN $2 THEN now() ELSE upstream_stats.last_ok_at END,
       last_fail_at = CASE WHEN $2 THEN upstream_stats.last_fail_at ELSE now() END,
       last_result = CASE WHEN $2 THEN 'ok' ELSE 'fail' END`,
    [last, ok],
  );
}

async function markFail(addr: string): Promise<void> {
  await q(
    `INSERT INTO upstream_stats (upstream, last_fail_at, last_result) VALUES ($1, now(), 'fail')
     ON CONFLICT (upstream) DO UPDATE SET last_fail_at = now(), last_result = 'fail'`,
    [addr],
  );
}

export interface UpstreamRow {
  upstream: string;
  state: "up" | "down";
  count: number;
  lastOkAgoS: number | null;
}

export interface Telemetry {
  pending: number;
  pendingUrgent: number;
  paused: boolean;
  seq: number;
  byStatus: Record<string, number>;
  upstreams: UpstreamRow[];
}

export async function readTelemetry(): Promise<Telemetry> {
  const [pend] = await q<{ normal: string; urgent: string }>(
    `SELECT count(*) FILTER (WHERE NOT urgent) AS normal, count(*) FILTER (WHERE urgent) AS urgent
       FROM items WHERE status IN ('QUEUED', 'PROCESSING')`,
  );
  const [state] = await q<{ paused: boolean; seq_counter: string }>(
    "SELECT paused, seq_counter FROM dispatcher_state WHERE id = 1",
  );
  const statusRows = await q<{ status: string; n: string }>("SELECT status, count(*) AS n FROM items GROUP BY status");
  const stats = await q<{
    upstream: string; resp_count: string; ok_ago: number | null; resp_ago: number | null; last_result: string | null;
  }>(
    `SELECT upstream, resp_count, last_result, EXTRACT(EPOCH FROM (now() - last_ok_at))::float AS ok_ago,
            EXTRACT(EPOCH FROM (now() - last_resp_at))::float AS resp_ago FROM upstream_stats`,
  );

  const configured = (process.env.UPSTREAMS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const names = [...new Set([...configured, ...stats.map((s) => s.upstream)])];
  const byName = new Map(stats.map((s) => [s.upstream, s]));
  // "no answer from this upstream in the last 30 s while another one answered" (any HTTP answer counts)
  const recent = (s?: { resp_ago: number | null }) => !!s && s.resp_ago !== null && s.resp_ago <= 30;

  const upstreams: UpstreamRow[] = names.sort().map((name) => {
    const s = byName.get(name);
    const othersRecent = names.some((o) => o !== name && recent(byName.get(o)));
    const down = s?.last_result === "fail" || (othersRecent && !recent(s));
    return {
      upstream: name,
      state: down ? "down" : "up",
      count: Number(s?.resp_count ?? 0),
      lastOkAgoS: s?.ok_ago == null ? null : Math.round(s.ok_ago),
    };
  });

  return {
    pending: Number(pend?.normal ?? 0),
    pendingUrgent: Number(pend?.urgent ?? 0),
    paused: !!state?.paused,
    seq: Number(state?.seq_counter ?? 0),
    byStatus: Object.fromEntries(statusRows.map((r) => [r.status, Number(r.n)])),
    upstreams,
  };
}
