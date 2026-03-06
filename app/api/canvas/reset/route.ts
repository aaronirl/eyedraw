import { NextRequest, NextResponse } from "next/server";
import { resetCanvas } from "@/lib/kv";

export const dynamic = "force-dynamic";

const ADMIN_SECRET = process.env.ADMIN_SECRET || "change-me-in-production";

export async function POST(request: NextRequest) {
  const auth =
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    request.nextUrl.searchParams.get("secret");
  if (auth !== ADMIN_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    await resetCanvas();
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("Reset error:", e);
    return NextResponse.json(
      { error: "Failed to reset canvas" },
      { status: 500 }
    );
  }
}
