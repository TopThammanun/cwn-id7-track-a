"use client";

export default function LogoutButton() {
  return (
    <button
      data-testid="logout"
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        window.location.href = "/login";
      }}
    >
      ออกจากระบบ
    </button>
  );
}
