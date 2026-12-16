import "./globals.css";
import type { ReactNode } from "react";
import BuildStamp from "@/components/BuildStamp";
import LogoutButton from "@/components/LogoutButton";
import { currentUser, type Role } from "@/lib/auth";
import { stamp } from "@/lib/stamp";

export const metadata = { title: "CoolerCheck", description: "นับขวด 3 ยี่ห้อในตู้แช่" };
export const dynamic = "force-dynamic";

const LINKS: Record<Role, Array<[string, string]>> = {
  staff: [["/submit", "ส่งภาพ"], ["/results", "ผลการนับ"]],
  reviewer: [["/results", "ผลการนับ"], ["/report", "รายงานรายวัน"]],
  admin: [["/telemetry", "สถานะระบบ"]],
};

const ROLE_TH: Record<Role, string> = { staff: "พนักงานขาย", reviewer: "หัวหน้าเขตขาย", admin: "เจ้าหน้าที่ไอที" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const user = await currentUser().catch(() => null);
  return (
    <html lang="th">
      <body>
        <header className="topbar">
          <div className="brand">
            CoolerCheck<small>นับขวดในตู้แช่</small>
          </div>
          <nav>
            {user && LINKS[user.role].map(([href, label]) => (
              <a key={href} href={href}>
                {label}
              </a>
            ))}
          </nav>
          {user && (
            <>
              <span className="who">
                {user.username} · {ROLE_TH[user.role]}
                {user.unit ? ` · ${user.unit === "U1" ? "เขตเหนือ (U1)" : "เขตใต้ (U2)"}` : ""}
              </span>
              <LogoutButton />
            </>
          )}
        </header>
        <main>{children}</main>
        <BuildStamp initial={stamp()} />
      </body>
    </html>
  );
}
