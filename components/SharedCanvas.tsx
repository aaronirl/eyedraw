"use client";

import { useCallback, useEffect, useImperativeHandle, useRef, useState, forwardRef } from "react";
import type { Stroke, Point } from "@/lib/types";
import { StoredStroke } from "@/lib/kv";

export interface SharedCanvasHandle {
  download: () => void;
}

function drawStroke(
  ctx: CanvasRenderingContext2D,
  stroke: Stroke | StoredStroke,
  scale: number
) {
  const points = stroke.points;
  if (points.length < 2) return;
  ctx.strokeStyle = stroke.color;
  ctx.lineWidth = stroke.width * scale;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(points[0].x * scale, points[0].y * scale);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x * scale, points[i].y * scale);
  }
  ctx.stroke();
}

const SharedCanvas = forwardRef<SharedCanvasHandle, {
  strokes: (Stroke | StoredStroke)[];
  currentStroke: Point[] | null;
  currentColor?: string;
  currentWidth?: number;
  scale?: number;
}>(function SharedCanvas({
  strokes,
  currentStroke,
  currentColor = "#fff",
  currentWidth = 6,
  scale = 1,
}, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const s = scale * dpr;
    strokes.forEach((stroke) => drawStroke(ctx, stroke, s));
    if (currentStroke && currentStroke.length >= 2) {
      ctx.strokeStyle = currentColor;
      ctx.lineWidth = currentWidth * s;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(currentStroke[0].x * s, currentStroke[0].y * s);
      for (let i = 1; i < currentStroke.length; i++) {
        ctx.lineTo(currentStroke[i].x * s, currentStroke[i].y * s);
      }
      ctx.stroke();
    }
  }, [strokes, currentStroke, currentColor, currentWidth, scale]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === "undefined") return;
    const dpr = window.devicePixelRatio || 1;
    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      redraw();
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [redraw]);

  useImperativeHandle(ref, () => ({
    download() {
      const canvas = canvasRef.current;
      if (!canvas) return;
      redraw();
      const dataUrl = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `eyedraw-${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, "")}.png`;
      a.click();
    },
  }), [redraw]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full block"
      style={{ width: "100%", height: "100%" }}
    />
  );
});

export default SharedCanvas;

export function useCanvasSize() {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const update = () =>
      setSize({ w: window.innerWidth, h: window.innerHeight });
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return size;
}
