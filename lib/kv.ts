import { kv } from "@vercel/kv";

const STROKES_KEY = "eyedraw:strokes";

export interface StoredStroke {
  id: string;
  points: { x: number; y: number }[];
  color: string;
  width: number;
  createdAt: number;
}

const hasKv = () =>
  typeof process !== "undefined" &&
  process.env.KV_REST_API_URL &&
  process.env.KV_REST_API_TOKEN;

let memoryStrokes: StoredStroke[] = [];

export async function getAllStrokes(): Promise<StoredStroke[]> {
  if (!hasKv()) return memoryStrokes;
  try {
    const raw = await kv.get<StoredStroke[]>(STROKES_KEY);
    return Array.isArray(raw) ? raw : [];
  } catch {
    return memoryStrokes;
  }
}

export async function appendStroke(stroke: StoredStroke): Promise<void> {
  if (hasKv()) {
    const existing = await getAllStrokes();
    await kv.set(STROKES_KEY, [...existing, stroke]);
  } else {
    memoryStrokes = [...memoryStrokes, stroke];
  }
}

export async function resetCanvas(): Promise<void> {
  memoryStrokes = [];
  if (hasKv()) {
    try {
      await kv.del(STROKES_KEY);
    } catch {
      // already cleared in memory
    }
  }
}

const LAST_AUTO_RESET_KEY = "eyedraw:lastAutoResetAt";
const AUTO_RESET_COOLDOWN_MS = 4.5 * 60 * 1000;

export async function getLastAutoResetAt(): Promise<number | null> {
  if (!hasKv()) return null;
  try {
    const v = await kv.get<number>(LAST_AUTO_RESET_KEY);
    return typeof v === "number" ? v : null;
  } catch {
    return null;
  }
}

export async function setLastAutoResetAt(ts: number): Promise<void> {
  if (!hasKv()) return;
  try {
    await kv.set(LAST_AUTO_RESET_KEY, ts);
  } catch {
    // ignore
  }
}

export async function tryAutoReset(): Promise<boolean> {
  const last = await getLastAutoResetAt();
  const now = Date.now();
  if (last != null && now - last < AUTO_RESET_COOLDOWN_MS) return false;
  await resetCanvas();
  await setLastAutoResetAt(now);
  return true;
}

const CURSORS_KEY = "eyedraw:cursors";
const CURSOR_TTL_MS = 15_000;

export interface CursorPayload {
  id: string;
  x: number;
  y: number;
  emoji: string;
  updatedAt: number;
}

export type CursorsMap = Record<string, Omit<CursorPayload, "id">>;

export async function getCursors(): Promise<CursorPayload[]> {
  if (!hasKv()) return [];
  try {
    const raw = await kv.get<CursorsMap>(CURSORS_KEY);
    if (!raw || typeof raw !== "object") return [];
    const now = Date.now();
    return Object.entries(raw)
      .filter(([, v]) => v && now - (v.updatedAt ?? 0) < CURSOR_TTL_MS)
      .map(([id, v]) => ({ id, ...v }));
  } catch {
    return [];
  }
}

export async function setCursor(payload: CursorPayload): Promise<void> {
  if (!hasKv()) return;
  try {
    const raw = (await kv.get<CursorsMap>(CURSORS_KEY)) ?? {};
    const { id, ...rest } = payload;
    await kv.set(CURSORS_KEY, { ...raw, [id]: rest });
  } catch {
    // ignore
  }
}
