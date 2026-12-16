import SubmitForm from "@/components/SubmitForm";
import { requirePage } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function SubmitPage() {
  const user = await requirePage(["staff"]);
  return (
    <>
      <h1>ส่งภาพตู้แช่ · {user.unit === "U1" ? "เขตเหนือ (U1)" : "เขตใต้ (U2)"}</h1>
      <div className="card">
        <SubmitForm />
        <p className="hint">
          ชุดละ 1–30 ภาพ · JPG หรือ PNG ไม่เกิน 5 MB ต่อภาพ · ชุดด่วน (ร้านโทรแจ้งของหมด) ไม่เกิน 5 ภาพ ·
          ถ้ามีภาพใดผิดเงื่อนไข ระบบปฏิเสธทั้งชุด
        </p>
      </div>
    </>
  );
}
