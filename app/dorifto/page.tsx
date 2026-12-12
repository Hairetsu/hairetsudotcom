import { Suspense } from "react";
import DoriftoGame from "@/components/dorifto/DoriftoGame";

export default function DoriftoPage() {
  return (
    <Suspense
      fallback={
        <div
          style={{
            position: "fixed",
            inset: 0,
            display: "grid",
            placeItems: "center",
            background: "#111218",
            color: "#fff",
            fontWeight: 900,
            fontStyle: "italic",
            fontSize: "26px",
            letterSpacing: "4px",
          }}
        >
          LOADING
        </div>
      }
    >
      <DoriftoGame />
    </Suspense>
  );
}
