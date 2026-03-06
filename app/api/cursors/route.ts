import { NextResponse } from "next/server";
import { getCursors, setCursor, type CursorPayload } from "@/lib/kv";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const cursors = await getCursors();
    return NextResponse.json({ cursors });
  } catch (e) {
    console.error("Cursors GET error:", e);
    return NextResponse.json(
      { error: "Failed to load cursors" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { id, x, y, emoji, updatedAt } = body as CursorPayload;
    if (
      !id ||
      typeof x !== "number" ||
      typeof y !== "number" ||
      typeof emoji !== "string" ||
      typeof updatedAt !== "number"
    ) {
      return NextResponse.json({ error: "Invalid cursor" }, { status: 400 });
    }
    await setCursor({ id, x, y, emoji, updatedAt });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("Cursors POST error:", e);
    return NextResponse.json(
      { error: "Failed to update cursor" },
      { status: 500 }
    );
  }
}
