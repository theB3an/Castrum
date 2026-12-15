"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { authRequest, returnToLogin, signOut } from "./client";

export function SessionMonitor() {
  const [warning, setWarning] = useState<{ seconds: number; absolute: boolean } | null>(null);
  const [error, setError] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const extendSession = useRef<() => void>(() => {});

  useEffect(() => {
    let deadline = Infinity;
    let absolute = false;
    let warningMs = 0;
    let nextTouch = 0;
    let pending = false;
    let queuedTouch = false;
    let stopped = false;

    function tick() {
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        // Another tab may have extended the session.
        void refresh(false);
      } else if (remaining <= warningMs) {
        setWarning({ seconds: Math.ceil(remaining / 1000), absolute });
      } else {
        setWarning(null);
        setDismissed(false);
      }
    }

    async function refresh(extend: boolean) {
      if (pending) {
        queuedTouch ||= extend;
        return;
      }
      pending = true;
      try {
        const session = await authRequest(extend ? "touch" : "session");
        if (stopped) return;
        if (session.mustChange !== (location.pathname === "/change-password")) {
          location.reload();
          return;
        }
        deadline = Date.now() + (session.idleExpiresAt - session.serverNow);
        absolute = session.idleExpiresAt >= session.absoluteExpiresAt;
        warningMs = session.warningMs;
        setError(false);
        tick();
      } catch {
        if (Date.now() >= deadline) returnToLogin();
        else setError(true);
      } finally {
        pending = false;
        if (queuedTouch && !stopped) {
          queuedTouch = false;
          void refresh(true);
        }
      }
    }

    function activity(event: Event) {
      // The warning needs an explicit choice. Upload progress still counts.
      const now = Date.now();
      if (now < nextTouch || (deadline - now <= warningMs && event.type !== "castrum:upload")) return;
      nextTouch = now + 10_000;
      void refresh(true);
    }

    const check = () => void refresh(false);
    extendSession.current = () => void refresh(true);
    const channel = "BroadcastChannel" in window ? new BroadcastChannel("castrum:session") : null;
    if (channel) channel.onmessage = check;
    const activityEvents = ["keydown", "pointerdown", "input", "wheel", "castrum:upload"];
    const checkEvents = ["focus", "pageshow", "castrum:session-changed"];
    check();
    const clock = setInterval(tick, 1000);
    const sync = setInterval(check, 30_000);
    activityEvents.forEach(name => window.addEventListener(name, activity, { passive: true }));
    checkEvents.forEach(name => window.addEventListener(name, check));
    return () => {
      stopped = true;
      clearInterval(clock);
      clearInterval(sync);
      activityEvents.forEach(name => window.removeEventListener(name, activity));
      checkEvents.forEach(name => window.removeEventListener(name, check));
      channel?.close();
    };
  }, []);

  if (!warning || (warning.absolute && dismissed)) return null;
  const { seconds, absolute } = warning;
  return (
    <Dialog open>
      <DialogContent className="max-w-sm [&>button]:hidden">
        <DialogHeader>
          <DialogTitle>Session expiring soon</DialogTitle>
          <DialogDescription>
            You’ll be signed out in <span className="font-mono text-foreground">
              {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
            </span>. {absolute
              ? "Your session cannot be extended. Save your work before signing in again."
              : "Extend your session to keep working."}
          </DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="text-sm text-red-400">Could not reach Castrum. Please try again.</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => signOut()}>Sign out</Button>
          {absolute ? (
            <Button onClick={() => setDismissed(true)}>Return to work</Button>
          ) : (
            <Button onClick={() => extendSession.current()}>Extend session</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
