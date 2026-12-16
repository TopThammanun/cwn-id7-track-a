"use client";

import { useEffect, useState } from "react";
import type { Stamp } from "@/lib/stamp";

/** Bottom-of-page stamp: STUDENT_TAG · AI_MODE · short commit · server UTC (· Vast instance id in gpu mode). */
export default function BuildStamp({ initial }: { initial: Stamp }) {
  const [s, setS] = useState(initial);
  useEffect(() => {
    const t = setInterval(async () => {
      try {
        const r = await fetch("/api/stamp", { cache: "no-store" });
        if (r.ok) setS(await r.json());
      } catch {
        /* keep the last stamp */
      }
    }, 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <footer className="stamp" data-testid="build-stamp">
      <span>{s.tag}</span>
      <span>AI_MODE={s.mode}</span>
      <span>commit {s.commit}</span>
      {s.instance !== null && <span>vast instance {s.instance}</span>}
      <span>{s.utc} UTC</span>
    </footer>
  );
}
