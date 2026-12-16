import { notFound, redirect } from "next/navigation";
import { requirePage } from "@/lib/auth";
import { q } from "@/lib/db";
import { getItem, itemExists } from "@/lib/items";
import type { Box } from "@/lib/rules";

export const dynamic = "force-dynamic";

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePage(["staff", "reviewer"]);
  const { id } = await params;
  const item = await getItem(user, id);
  if (!item) {
    if (await itemExists(id)) redirect("/login?denied=1"); // G12: another unit's item
    notFound();
  }
  const [extra] = await q<{ raw: { boxes: Box[]; conf_threshold: number } | null }>("SELECT raw FROM items WHERE id = $1", [id]);
  const history = await q<{ from: string; to: string; reason: string; username: string; at: string }>(
    `SELECT from_status AS "from", to_status AS "to", reason, username,
            to_char(created_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD HH24:MI:SS') AS at
       FROM overrides WHERE item_id = $1 ORDER BY id`,
    [id],
  );
  const raw = extra?.raw;
  const shown = raw ? raw.boxes.filter((b) => b.conf >= raw.conf_threshold) : [];

  return (
    <>
      <h1>รายการ {item.item}</h1>
      <div className="detail">
        <div className="card">
          <div className="photo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/items/${item.id}/image`} alt={item.item} />
            {shown.map((b, i) => (
              <div key={i} className={`box ${b.cls}`} title={`${b.cls} ${b.conf}`}
                style={{
                  left: `${(b.xyxy[0] / 1920) * 100}%`, top: `${(b.xyxy[1] / 1080) * 100}%`,
                  width: `${((b.xyxy[2] - b.xyxy[0]) / 1920) * 100}%`, height: `${((b.xyxy[3] - b.xyxy[1]) / 1080) * 100}%`,
                }} />
            ))}
          </div>
          <p className="hint">กรอบที่แสดง = conf ≥ {raw?.conf_threshold ?? "-"} · น้ำเงิน = โค้ก · ส้ม = แฟนต้า · แดง = สไปรท์</p>
        </div>
        <div className="card">
          <p data-testid="item-status" data-status={item.status}>
            สถานะ <span className={`badge b-${item.status}`}>{item.status}</span>
            {item.overridden && <> · เดิม <span className={`badge b-${item.originalStatus}`}>{item.originalStatus}</span></>}
          </p>
          {item.answer && (
            <p className="counts">
              <span>โค้ก <b>{item.answer.cola}</b></span>
              <span>แฟนต้า <b>{item.answer.fanta}</b></span>
              <span>สไปรท์ <b>{item.answer.sprite}</b></span>
              <span>รวม <b>{item.answer.cola + item.answer.fanta + item.answer.sprite}</b></span>
            </p>
          )}
          <p className="hint">{item.reasons ?? item.error ?? ""}</p>
          <p className="mono">seq {item.seq ?? "-"} · ส่ง {item.attempts} ครั้ง · {item.upstream ?? "-"}<br />request {item.requestId ?? "-"}</p>
          {history.length > 0 && (
            <>
              <h3>ประวัติการแก้ผล</h3>
              <ul data-testid="override-history">
                {history.map((h, i) => (
                  <li key={i} data-testid="override-entry" data-from={h.from} data-to={h.to} data-user={h.username}
                    data-at={h.at} data-reason={h.reason}>
                    {h.at} · {h.username}: {h.from} → {h.to} · “{h.reason}”
                  </li>
                ))}
              </ul>
            </>
          )}
          <p><a href="/results">กลับไปหน้าผล</a></p>
        </div>
      </div>
    </>
  );
}
