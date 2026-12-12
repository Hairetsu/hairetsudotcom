"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import "./dorifto.css";

export default function DoriftoGame() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const lobbyParam = searchParams.get("lobby");

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const onOpenLobby = useCallback(() => {
    router.push("/dorifto?lobby");
  }, [router]);

  const onExitToSolo = useCallback(() => {
    router.push("/dorifto");
  }, [router]);

  const onReload = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  const onExitToSite = useCallback(() => {
    router.push("/");
  }, [router]);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;

    const controller = new AbortController();
    let cleanup: (() => void) | undefined;

    setError(null);
    const loadingEl = root.querySelector("#loading");
    if (loadingEl) loadingEl.removeAttribute("hidden");

    void (async () => {
      try {
        const { run } = await import("./run");
        if (controller.signal.aborted) return;
        const dispose = await run({
          root,
          canvas,
          lobbyParam,
          signal: controller.signal,
          onOpenLobby,
          onExitToSolo,
          onReload,
          onExitToSite,
        });
        if (controller.signal.aborted) {
          dispose();
          return;
        }
        cleanup = dispose;
      } catch (err) {
        if (controller.signal.aborted) return;
        console.error("[dorifto] Failed to initialize game:", err);
        setError(
          err instanceof Error
            ? err.message
            : "WebGL failed to initialize. Check hardware acceleration and try again."
        );
      }
    })();

    return () => {
      controller.abort();
      cleanup?.();
    };
  }, [lobbyParam, reloadNonce, onOpenLobby, onExitToSolo, onReload, onExitToSite]);

  return (
    <div className="dr-root" ref={rootRef}>
      <div id="loading">
        {error ? (
          <div style={{ textAlign: "center", padding: "24px", maxWidth: "460px" }}>
            <div style={{ fontSize: "24px", marginBottom: "12px" }}>DORIFTO</div>
            <p
              style={{
                font: "600 15px/1.5 var(--barlow)",
                letterSpacing: 0,
                color: "#d4d8e2",
                margin: "0 0 20px",
              }}
            >
              {error}
            </p>
            <div style={{ display: "flex", gap: "12px", justifyContent: "center" }}>
              <button
                type="button"
                className="primary"
                style={{ padding: "10px 20px", borderRadius: "8px", font: "800 14px var(--barlow)" }}
                onClick={onReload}
              >
                Retry
              </button>
              <Link
                href="/"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  padding: "10px 20px",
                  borderRadius: "8px",
                  border: "1px solid #ffffff3d",
                  background: "#292d34",
                  color: "#fff",
                  textDecoration: "none",
                  font: "800 14px var(--barlow)",
                  letterSpacing: 0,
                }}
              >
                Back to hairetsu.com
              </Link>
            </div>
          </div>
        ) : (
          "LOADING"
        )}
      </div>
      <canvas id="track" ref={canvasRef} />
      <div id="hud" />
    </div>
  );
}
