import { NextResponse } from "next/server";
import { getAllStrokes, appendStroke, type StoredStroke } from "@/lib/kv";

export const dynamic = "force-dynamic";
export const maxDuration = 10;

export async function GET() {
  try {
    const strokes = await getAllStrokes();
    return NextResponse.json({ strokes });
  } catch (e) {
    console.error("Canvas GET error:", e);
    return NextResponse.json(
      { error: "Failed to load canvas" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { id, points, color, width, createdAt } = body as StoredStroke;
    if (
      !id ||
      !Array.isArray(points) ||
      typeof color !== "string" ||
      typeof width !== "number" ||
      typeof createdAt !== "number"
    ) {
      return NextResponse.json({ error: "Invalid stroke" }, { status: 400 });
    }
    const stroke: StoredStroke = {
      id,
      points,
      color,
      width,
      createdAt,
    };
    await appendStroke(stroke);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("Canvas POST error:", e);
    return NextResponse.json(
      { error: "Failed to save stroke" },
      { status: 500 }
    );
  }
}
