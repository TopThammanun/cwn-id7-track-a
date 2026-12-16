import { NextResponse } from "next/server";
import { requireApi } from "@/lib/auth";
import { listItems } from "@/lib/items";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await requireApi(["staff", "reviewer"]);
  if (user instanceof NextResponse) return user;
  return NextResponse.json({ items: await listItems(user) });
}
