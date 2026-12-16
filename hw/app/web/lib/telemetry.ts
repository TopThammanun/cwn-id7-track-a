import { q } from "./db";
import { generation } from "./bus";

/**
 * Record one HTTP exchange from the X-Upstream header. NGINX lists every upstream it tried,
 * comma separated: all but the last failed to connect; the last one answered unless NGINX
 * itself had to give up (502/504).
 */
export async function recordUpstream(xUpstream: string | null, httpStatus: number, gen: number): Promise<void> {
  if (!xUpstream || gen !== generation()) return;
  const addrs = xUpstream
    .split(/[,]/)
    .flatMap((s) => s.split(" : "))
    .map((s) => s.trim())
    .filter((s) => s && s !== "-");
  if (addrs.length === 0) return;
  const last = addrs[addrs.length - 1];
  for (const a of addrs.slice(0, -1)) await markFail(a);
  if (httpStatus === 502 || httpStatus === 504) await markFail(last);
  else
    await q(
      `INSERT INTO upstream_stats (upstream, resp_count, last_ok_at, last_result) VALUES ($1, 1, now(), 'ok')
       ON CONFLICT (upstream) DO UPDATE SET resp_count = upstream_stats.resp_count + 1, last_ok_at = now(), last_result = 'ok'`,
      [last],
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
  const stats = await q<{ upstream: string; resp_count: string; ok_ago: number | null; last_result: string | null }>(
    `SELECT upstream, resp_count, last_result, EXTRACT(EPOCH FROM (now() - last_ok_at))::float AS ok_ago FROM upstream_stats`,
  );

  const configured = (process.env.UPSTREAMS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const names = [...new Set([...configured, ...stats.map((s) => s.upstream)])];
  const byName = new Map(stats.map((s) => [s.upstream, s]));
  const recent = (s?: { ok_ago: number | null }) => !!s && s.ok_ago !== null && s.ok_ago <= 30;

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
