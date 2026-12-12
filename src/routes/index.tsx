import { lazy, Suspense, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";

const TimberdellGameLazy = lazy(() =>
  import("@/components/TimberdellGame").then((mod) => ({
    default: mod.TimberdellGame,
  }))
);

export const Route = createFileRoute("/")({
  component: HomePage,
});

function LoadingSplash() {
  return (
    <main className="flex h-screen w-screen items-center justify-center bg-[#140f0a] text-[#f5d76e]">
      <div className="osrs-panel px-6 py-4 text-center">
        <div className="text-lg font-extrabold tracking-wide">TIMBERDELL</div>
        <div className="mt-1 text-xs text-[#cbbba0]">Preparing the Lands of Shiloh…</div>
      </div>
    </main>
  );
}

function HomePage() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return <LoadingSplash />;
  }

  return (
    <Suspense fallback={<LoadingSplash />}>
      <TimberdellGameLazy />
    </Suspense>
  );
}
