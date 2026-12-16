import { NextResponse } from "next/server";

/** Test API is enabled only with ENABLE_TEST_API=1 and the header X-Test-Key = TEST_KEY. */
export function testGuard(req: Request): NextResponse | null {
  if (process.env.ENABLE_TEST_API !== "1") return NextResponse.json({ error: "not found" }, { status: 404 });
  const key = req.headers.get("x-test-key");
  if (!process.env.TEST_KEY || key !== process.env.TEST_KEY) {
    return NextResponse.json({ error: "invalid X-Test-Key" }, { status: 403 });
  }
  return null;
}
