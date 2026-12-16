import LoginForm from "@/components/LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const { denied } = await searchParams;
  return (
    <div className="card login-box">
      <h1>เข้าสู่ระบบ CoolerCheck</h1>
      {denied && <p className="hint">บัญชีที่ใช้อยู่ไม่มีสิทธิ์เปิดหน้านั้น กรุณาเข้าสู่ระบบด้วยบัญชีที่มีสิทธิ์</p>}
      <LoginForm />
    </div>
  );
}
