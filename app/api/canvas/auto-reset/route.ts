import { NextResponse } from "next/server";
import { tryAutoReset } from "@/lib/kv";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const didReset = await tryAutoReset();
    return NextResponse.json({ ok: true, reset: didReset });
  } catch (e) {
    console.error("Auto-reset error:", e);
    return NextResponse.json(
      { error: "Failed to reset canvas" },
      { status: 500 }
    );
  }
}
