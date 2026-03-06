"use client";

import { useState, useCallback } from "react";

const CALIBRATION_POINTS = [
  { x: 10, y: 10 },
  { x: 50, y: 10 },
  { x: 90, y: 10 },
  { x: 10, y: 50 },
  { x: 50, y: 50 },
  { x: 90, y: 50 },
  { x: 10, y: 90 },
  { x: 50, y: 90 },
  { x: 90, y: 90 },
];

export default function CalibrationOverlay({
  onComplete,
}: {
  onComplete: () => void;
}) {
  const [clicked, setClicked] = useState<Set<number>>(new Set());

  const handleClick = useCallback(
    (index: number) => {
      setClicked((prev) => {
        const next = new Set(prev);
        next.add(index);
        if (next.size >= CALIBRATION_POINTS.length) {
          setTimeout(onComplete, 300);
        }
        return next;
      });
    },
    [onComplete]
  );

  const remaining = CALIBRATION_POINTS.length - clicked.size;

  return (
    <div className="absolute inset-0 z-50">
      <div className="absolute top-6 left-0 right-0 text-center pointer-events-none">
        <p className="text-zinc-300 text-lg font-medium">
          Look at each dot, then click it
        </p>
        <p className="text-zinc-500 text-sm mt-1">
          {remaining > 0
            ? `${remaining} point${remaining === 1 ? "" : "s"} remaining`
            : "Calibration complete!"}
        </p>
      </div>
      {CALIBRATION_POINTS.map((pt, i) => (
        <button
          key={i}
          onClick={() => handleClick(i)}
          disabled={clicked.has(i)}
          className="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-300"
          style={{
            left: `${pt.x}%`,
            top: `${pt.y}%`,
          }}
        >
          <span
            className={`block rounded-full transition-all duration-300 ${
              clicked.has(i)
                ? "w-3 h-3 bg-emerald-500 opacity-50"
                : "w-5 h-5 bg-amber-400 animate-pulse cursor-pointer hover:scale-150"
            }`}
          />
        </button>
      ))}
      <div className="absolute bottom-6 left-0 right-0 text-center pointer-events-none">
        <p className="text-zinc-600 text-xs">
          Quick blink = cycle line width &middot; Long blink = new colour
        </p>
      </div>
    </div>
  );
}
