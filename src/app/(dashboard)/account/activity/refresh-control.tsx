"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function RefreshControl() {
  const router = useRouter();
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) router.refresh();
    }, 10000);
    return () => window.clearInterval(timer);
  }, [paused, router]);
  return (
    <Button size="sm" variant="outline" onClick={() => {
      if (paused) router.refresh();
      setPaused(!paused);
    }}>
      {paused ? "Resume updates" : "Pause updates (10s)"}
    </Button>
  );
}
