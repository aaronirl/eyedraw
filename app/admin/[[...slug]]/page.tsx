"use client";

import { useParams } from "next/navigation";
import { useState, useCallback } from "react";

export default function AdminPage() {
  const params = useParams();
  const slug = (params?.slug as string[] | undefined) || [];
  const [resetting, setResetting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const secretFromUrl = slug[0];
  const hasSecretInUrl = slug.length >= 1 && !!secretFromUrl;

  const resetBoard = useCallback(async () => {
    if (!secretFromUrl) return;
    setResetting(true);
    setMessage(null);
    try {
      const res = await fetch(
        `/api/canvas/reset?secret=${encodeURIComponent(secretFromUrl)}`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Reset failed");
      setMessage("Board reset successfully.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Reset failed");
    } finally {
      setResetting(false);
    }
  }, [secretFromUrl]);

  if (typeof window === "undefined") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-900 text-zinc-300">
        Loading...
      </div>
    );
  }

  if (!hasSecretInUrl) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-900 text-zinc-400">
        <p>Use the secret admin URL, e.g. /admin/your-secret-word</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-6 bg-zinc-900 text-zinc-200">
      <h1 className="text-xl font-semibold">Eyedraw Admin</h1>
      <button
        onClick={resetBoard}
        disabled={resetting || !secretFromUrl}
        className="px-4 py-2 rounded bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-medium"
      >
        {resetting ? "Resetting…" : "Reset board"}
      </button>
      {message && (
        <p className={message.includes("success") ? "text-green-400" : "text-rose-400"}>
          {message}
        </p>
      )}
      <a href="/" className="text-sm text-zinc-500 hover:text-zinc-400">
        Back to canvas
      </a>
    </div>
  );
}
