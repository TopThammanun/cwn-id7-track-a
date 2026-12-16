import { q } from "./db";
import { formatRate, isRed, okRateTenths } from "./rules";

export const UNITS = ["U1", "U2"] as const;

export interface ReportRow {
  date: string;
  unit: string;
  total: number;
  ok: number;
  warn: number;
  alert: number;
  invalid: number;
  error: number;
  okRate: string;
  red: boolean;
}

export function todayBangkok(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
}

/** YYYY-MM-DD that is a real calendar day (2026-02-30 is not). */
export function validDate(s: string | null): string | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s ? s : null;
}

/** G9–G10 per unit for one Bangkok day, using the status after overrides. */
export async function dailyReport(date: string): Promise<ReportRow[]> {
  const rows = await q<Record<string, string>>(
    `SELECT unit,
            count(*) FILTER (WHERE status IN ('OK','WARN','ALERT','INVALID','ERROR')) AS total,
            count(*) FILTER (WHERE status = 'OK') AS ok,
            count(*) FILTER (WHERE status = 'WARN') AS warn,
            count(*) FILTER (WHERE status = 'ALERT') AS alert,
            count(*) FILTER (WHERE status = 'INVALID') AS invalid,
            count(*) FILTER (WHERE status = 'ERROR') AS error
       FROM items WHERE submit_date = $1::date GROUP BY unit`,
    [date],
  );
  const byUnit = new Map(rows.map((r) => [r.unit, r]));
  return UNITS.map((unit) => {
    const r = byUnit.get(unit);
    const n = (k: string) => Number(r?.[k] ?? 0);
    const tenths = okRateTenths(n("ok"), n("warn"), n("alert"));
    return {
      date,
      unit,
      total: n("total"),
      ok: n("ok"),
      warn: n("warn"),
      alert: n("alert"),
      invalid: n("invalid"),
      error: n("error"),
      okRate: formatRate(tenths),
      red: isRed(tenths),
    };
  });
}

/** G11 column order: date,unit,total,ok,warn,alert,invalid,error,ok_rate */
export function toCsv(rows: ReportRow[]): string {
  const lines = ["date,unit,total,ok,warn,alert,invalid,error,ok_rate"];
  for (const r of rows) {
    lines.push([r.date, r.unit, r.total, r.ok, r.warn, r.alert, r.invalid, r.error, r.okRate].join(","));
  }
  return lines.join("\n") + "\n";
}
