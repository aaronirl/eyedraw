"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import SharedCanvas, { useCanvasSize, type SharedCanvasHandle } from "./SharedCanvas";
import CalibrationOverlay from "./CalibrationOverlay";
import type { Point } from "@/lib/types";
import { LINE_WIDTHS, COLORS } from "@/lib/types";
import type { StoredStroke } from "@/lib/kv";

function genId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

const POLL_MS = 900;
const CURSOR_POLL_MS = 400;
const FIVE_MIN_MS = 5 * 60 * 1000;
const EAR_THRESHOLD = 0.21;
const LONG_BLINK_MS = 400;
const QUICK_BLINK_MS = 150;

const CURSOR_EMOJIS = [
  "👁", "✨", "🎨", "🖌", "⭐", "🔮", "💫", "🌸", "🦋", "🐝", "🍀", "🌈",
  "💎", "🔥", "🌙", "☀️", "🦉", "🐢", "🦊", "🐙", "🦄", "🐲", "🦋", "🌺",
];

interface WebGazerInstance {
  setRegression(name: string): WebGazerInstance;
  setGazeListener(cb: (data: { x: number; y: number } | null) => void): WebGazerInstance;
  begin(): Promise<WebGazerInstance>;
  pause(): void;
  showVideoPreview(val: boolean): WebGazerInstance;
  showPredictionPoints(val: boolean): WebGazerInstance;
  showFaceOverlay(val: boolean): WebGazerInstance;
  showFaceFeedbackBox(val: boolean): WebGazerInstance;
  getTracker(): { getPositions(): number[][] | null };
}

function loadWebGazer(): Promise<WebGazerInstance> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") {
      reject(new Error("WebGazer runs in browser only"));
      return;
    }
    const w = window as Window & { webgazer?: WebGazerInstance };
    if (w.webgazer && typeof w.webgazer.setRegression === "function") {
      resolve(w.webgazer);
      return;
    }
    const script = document.createElement("script");
    script.src = "/webgazer.js";
    script.async = true;
    script.onload = () => {
      if (w.webgazer && typeof w.webgazer.setRegression === "function") {
        resolve(w.webgazer);
      } else {
        reject(new Error("WebGazer did not attach to window"));
      }
    };
    script.onerror = () => reject(new Error("Failed to load WebGazer script"));
    document.head.appendChild(script);
  });
}

// Same 468-landmark indices WebGazer's TFFaceMesh uses.
// positions[i] = [x, y, z] in pixel coords.
const LEFT_EYE_INDICES = [33, 160, 158, 133, 153, 144];
const RIGHT_EYE_INDICES = [362, 385, 387, 263, 373, 380];

function eyeAspectRatio(positions: number[][], indices: number[]): number {
  if (indices.some((i) => !positions[i])) return 1;
  const p = (i: number) => positions[indices[i]];
  const v1 = Math.hypot(p(1)[0] - p(5)[0], p(1)[1] - p(5)[1]);
  const v2 = Math.hypot(p(2)[0] - p(4)[0], p(2)[1] - p(4)[1]);
  const h = Math.hypot(p(0)[0] - p(3)[0], p(0)[1] - p(3)[1]);
  if (h === 0) return 1;
  return (v1 + v2) / (2 * h);
}

export default function GazeDraw() {
  const { w, h } = useCanvasSize();
  const [strokes, setStrokes] = useState<StoredStroke[]>([]);
  const [currentPoints, setCurrentPoints] = useState<Point[]>([]);
  const [lineWidthIndex, setLineWidthIndex] = useState<0 | 1 | 2>(1);
  const [color, setColor] = useState(COLORS[0]);
  const [smoothness, setSmoothness] = useState(50);
  const [cursorPosition, setCursorPosition] = useState<Point | null>(null);
  const [otherCursors, setOtherCursors] = useState<{ id: string; x: number; y: number; emoji: string }[]>([]);
  const [resetCountdown, setResetCountdown] = useState<number>(0);
  const nextResetAtRef = useRef<number>(0);
  const [status, setStatus] = useState<"loading" | "calibrating" | "ready" | "error">("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const lastGazeRef = useRef<Point | null>(null);
  const smoothedGazeRef = useRef<Point | null>(null);
  const blinkStartRef = useRef<number | null>(null);
  const webgazerRef = useRef<WebGazerInstance | null>(null);
  const webgazerStartedRef = useRef(false);
  const blinkTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pendingStrokeIdsRef = useRef<Set<string>>(new Set());
  const canvasRef = useRef<SharedCanvasHandle>(null);
  const clientIdRef = useRef<string>("");
  const userEmojiRef = useRef<string>("");
  if (typeof window !== "undefined" && !clientIdRef.current) {
    let id = sessionStorage.getItem("eyedraw_id");
    if (!id) {
      id = genId();
      sessionStorage.setItem("eyedraw_id", id);
    }
    clientIdRef.current = id;
    userEmojiRef.current = CURSOR_EMOJIS[Math.floor(Math.random() * CURSOR_EMOJIS.length)];
  }
  const lineWidth = LINE_WIDTHS[lineWidthIndex];
  const colorRef = useRef(color);
  const lineWidthRef = useRef(lineWidth);
  const smoothnessRef = useRef(smoothness);
  colorRef.current = color;
  lineWidthRef.current = lineWidth;
  smoothnessRef.current = smoothness;

  const fetchStrokes = useCallback(async () => {
    try {
      const res = await fetch("/api/canvas");
      const data = await res.json();
      if (res.ok && Array.isArray(data.strokes)) {
        setStrokes((prev) => {
          const incoming = data.strokes as StoredStroke[];
          if (pendingStrokeIdsRef.current.size === 0) return incoming;
          const incomingIds = new Set(incoming.map((s) => s.id));
          const pendingLocal = prev.filter(
            (s) =>
              pendingStrokeIdsRef.current.has(s.id) && !incomingIds.has(s.id)
          );
          return [...incoming, ...pendingLocal];
        });
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchStrokes();
    const t = setInterval(fetchStrokes, POLL_MS);
    return () => clearInterval(t);
  }, [fetchStrokes]);

  const fetchCursors = useCallback(async () => {
    try {
      const res = await fetch("/api/cursors");
      const data = await res.json();
      if (res.ok && Array.isArray(data.cursors)) {
        const mine = clientIdRef.current;
        setOtherCursors(
          data.cursors
            .filter((c: { id: string }) => c.id !== mine)
            .map((c: { id: string; x: number; y: number; emoji: string }) => ({
              id: c.id,
              x: c.x,
              y: c.y,
              emoji: c.emoji,
            }))
        );
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (status !== "ready") return;
    fetchCursors();
    const t = setInterval(fetchCursors, CURSOR_POLL_MS);
    return () => clearInterval(t);
  }, [status, fetchCursors]);

  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      if (nextResetAtRef.current === 0) {
        nextResetAtRef.current = Math.ceil(now / FIVE_MIN_MS) * FIVE_MIN_MS;
      }
      const remaining = Math.max(0, Math.ceil((nextResetAtRef.current - now) / 1000));
      setResetCountdown(remaining);
      if (remaining === 0) {
        nextResetAtRef.current = Math.ceil(now / FIVE_MIN_MS) * FIVE_MIN_MS;
        fetch("/api/canvas/auto-reset", { method: "POST" })
          .then((res) => res.json())
          .then((data) => {
            if (data?.reset) {
              setStrokes([]);
              setCurrentPoints([]);
              fetchStrokes();
            }
          })
          .catch(() => {});
      }
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [fetchStrokes]);

  const pushStroke = useCallback(
    async (points: Point[], strokeColor: string, strokeWidth: number) => {
      if (points.length < 2) return;
      const id = genId();
      const stroke: StoredStroke = {
        id,
        points,
        color: strokeColor,
        width: strokeWidth,
        createdAt: Date.now(),
      };
      pendingStrokeIdsRef.current.add(id);
      setStrokes((prev) => [...prev, stroke]);
      try {
        await fetch("/api/canvas", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(stroke),
        });
        pendingStrokeIdsRef.current.delete(id);
      } catch {
        pendingStrokeIdsRef.current.delete(id);
        setStrokes((prev) => prev.filter((s) => s.id !== id));
      }
    },
    []
  );

  // Phase 1: Load WebGazer and start the camera (loading → calibrating)
  useEffect(() => {
    if (w === 0 || h === 0) return;
    let cancelled = false;

    (async () => {
      try {
        setStatus("loading");
        const webgazer = await loadWebGazer();
        if (cancelled) return;
        webgazerRef.current = webgazer;

        webgazer
          .showVideoPreview(true)
          .showPredictionPoints(false)
          .showFaceOverlay(false)
          .showFaceFeedbackBox(true)
          .setRegression("ridge")
          .setGazeListener((data: { x: number; y: number } | null) => {
            if (cancelled || !data) {
              lastGazeRef.current = null;
              smoothedGazeRef.current = null;
              return;
            }
            const prev = smoothedGazeRef.current;
            if (!prev) {
              const first = { x: data.x, y: data.y };
              smoothedGazeRef.current = first;
              lastGazeRef.current = first;
              return;
            }
            const s = smoothnessRef.current;
            const alpha = 0.08 + (1 - s / 100) * 0.92;
            const next = {
              x: prev.x + alpha * (data.x - prev.x),
              y: prev.y + alpha * (data.y - prev.y),
            };
            smoothedGazeRef.current = next;
            lastGazeRef.current = next;
          });

        await webgazer.begin();
        if (cancelled) return;
        webgazerStartedRef.current = true;

        setStatus("calibrating");
      } catch (e) {
        if (!cancelled) {
          setStatus("error");
          setErrorMessage(e instanceof Error ? e.message : "Could not start camera or models");
        }
      }
    })();

    return () => {
      cancelled = true;
      if (blinkTimerRef.current) clearInterval(blinkTimerRef.current);
      if (webgazerStartedRef.current) {
        try {
          webgazerRef.current?.pause();
        } catch {}
      }
    };
  }, [w, h]);

  // Phase 2: Transition calibrating → ready (called by CalibrationOverlay)
  const finishCalibration = useCallback(() => {
    const webgazer = webgazerRef.current;
    if (!webgazer) return;
    webgazer.showVideoPreview(false).showFaceFeedbackBox(false);
    setStatus("ready");

    // Start blink detection using WebGazer's own landmarks
    blinkTimerRef.current = setInterval(() => {
      const positions = webgazer.getTracker().getPositions();
      if (!positions || positions.length < 468) return;

      const leftEAR = eyeAspectRatio(positions, LEFT_EYE_INDICES);
      const rightEAR = eyeAspectRatio(positions, RIGHT_EYE_INDICES);
      const ear = Math.min(leftEAR, rightEAR);
      const now = Date.now();

      if (ear < EAR_THRESHOLD) {
        if (blinkStartRef.current === null) blinkStartRef.current = now;
      } else {
        if (blinkStartRef.current !== null) {
          const duration = now - blinkStartRef.current;
          if (duration >= LONG_BLINK_MS) {
            setCurrentPoints((pts) => {
              if (pts.length >= 2) {
                pushStroke([...pts], colorRef.current, lineWidthRef.current);
                setColor(COLORS[Math.floor(Math.random() * COLORS.length)]);
              }
              return [];
            });
          } else if (duration >= QUICK_BLINK_MS) {
            setCurrentPoints((pts) => {
              if (pts.length >= 2) pushStroke([...pts], colorRef.current, lineWidthRef.current);
              return [];
            });
            setLineWidthIndex((i) => ((i + 1) % 3) as 0 | 1 | 2);
          }
          blinkStartRef.current = null;
        }
      }
    }, 33);
  }, [pushStroke]);

  const startRecalibrate = useCallback(() => {
    if (blinkTimerRef.current) {
      clearInterval(blinkTimerRef.current);
      blinkTimerRef.current = null;
    }
    webgazerRef.current?.showVideoPreview(true).showFaceFeedbackBox(true);
    setStatus("calibrating");
  }, []);

  useEffect(() => {
    if (status !== "ready" || w === 0 || h === 0) return;
    const interval = setInterval(() => {
      const gaze = lastGazeRef.current;
      if (!gaze) {
        setCursorPosition(null);
        return;
      }
      const x = Math.max(0, Math.min(w, gaze.x));
      const y = Math.max(0, Math.min(h, gaze.y));
      setCursorPosition({ x, y });
      setCurrentPoints((prev) => {
        const next = [...prev, { x, y }];
        if (next.length > 5000) {
          const chunk = next.slice(0, -1);
          if (chunk.length >= 2) {
            pushStroke(chunk, colorRef.current, lineWidthRef.current);
          }
          return [next[next.length - 1]];
        }
        return next;
      });
      const cid = clientIdRef.current;
      const emoji = userEmojiRef.current;
      if (cid && emoji) {
        fetch("/api/cursors", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: cid, x, y, emoji, updatedAt: Date.now() }),
        }).catch(() => {});
      }
    }, 50);
    return () => clearInterval(interval);
  }, [status, w, h, pushStroke]);

  const scale = 1;

  return (
    <div className="relative w-full h-screen bg-[#1a1a2e] overflow-hidden">
      <SharedCanvas
        ref={canvasRef}
        strokes={strokes}
        currentStroke={currentPoints.length > 0 ? currentPoints : null}
        currentColor={color}
        currentWidth={lineWidth}
        scale={scale}
      />
      {status === "ready" && (
        <div className="absolute inset-0 pointer-events-none">
          {cursorPosition && (
            <div
              className="absolute text-2xl select-none"
              style={{
                left: cursorPosition.x,
                top: cursorPosition.y,
                transform: "translate(-50%, -50%)",
              }}
            >
              {userEmojiRef.current}
            </div>
          )}
          {otherCursors.map((c) => (
            <div
              key={c.id}
              className="absolute text-2xl select-none"
              style={{
                left: c.x,
                top: c.y,
                transform: "translate(-50%, -50%)",
              }}
            >
              {c.emoji}
            </div>
          ))}
        </div>
      )}
      {status === "loading" && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#1a1a2e]/90 text-zinc-300">
          Loading camera and models…
        </div>
      )}
      {status === "calibrating" && (
        <CalibrationOverlay onComplete={finishCalibration} />
      )}
      {status === "error" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#1a1a2e]/95 text-zinc-300 text-center px-4">
          <p className="text-rose-400">{errorMessage}</p>
          <p className="text-sm text-zinc-500">Use HTTPS and allow camera access.</p>
        </div>
      )}
      {status === "ready" && (
        <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center gap-4 text-zinc-500 text-sm pointer-events-auto">
          <span>Line: {["Thin", "Medium", "Thick"][lineWidthIndex]}</span>
          <span
            className="w-6 h-6 rounded-full border border-zinc-600 shrink-0"
            style={{ backgroundColor: color }}
          />
          <label className="flex items-center gap-2 shrink-0">
            <span className="whitespace-nowrap">Smoothness</span>
            <input
              type="range"
              min={0}
              max={100}
              value={smoothness}
              onChange={(e) => setSmoothness(Number(e.target.value))}
              className="w-24 h-2 accent-zinc-500 bg-zinc-700 rounded-full appearance-none cursor-pointer"
            />
          </label>
          <button
            type="button"
            onClick={startRecalibrate}
            className="px-3 py-1.5 rounded bg-zinc-700 hover:bg-zinc-600 text-zinc-300 text-sm font-medium transition-colors"
          >
            Recalibrate
          </button>
          <button
            type="button"
            onClick={() => canvasRef.current?.download()}
            className="px-3 py-1.5 rounded bg-zinc-700 hover:bg-zinc-600 text-zinc-300 text-sm font-medium transition-colors"
          >
            Download
          </button>
        </div>
      )}
      <div className="absolute bottom-4 right-4 px-2 py-1 rounded bg-[#1a1a2e]/80 text-zinc-500 text-sm tabular-nums pointer-events-none">
        Next reset: {Math.floor(resetCountdown / 60)}:{(resetCountdown % 60).toString().padStart(2, "0")}
      </div>
    </div>
  );
}
