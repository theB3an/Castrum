"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { setMcpEnabled } from "@/lib/actions/mcp-settings";

export function McpToggle({ enabled, origin }: { enabled: boolean; origin: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function change() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await setMcpEnabled(!enabled);
      if (result.error) setError(result.error);
      else router.refresh();
    } catch {
      setError("Could not confirm the MCP setting. Refresh before retrying.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-lg border border-border bg-secondary/40 px-4 py-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <p><strong>MCP {enabled ? origin ? "enabled" : "misconfigured" : "disabled"}</strong></p>
          {origin ? <code className="break-all text-brass">{origin}/mcp</code> :
            <p className="text-muted-foreground">Set a valid MCP_ORIGIN before enabling MCP.</p>}
        </div>
        <Button type="button" size="sm" variant="outline" onClick={change} disabled={busy || (!enabled && !origin)}>
          {busy ? "Saving…" : enabled ? "Disable MCP" : "Enable MCP"}
        </Button>
      </div>
      {enabled && <p className="mt-2 text-xs text-muted-foreground">Disabling MCP immediately blocks connections and agent uploads. Existing tokens will work again if MCP is re-enabled.</p>}
      {error && <p role="alert" className="mt-2 text-destructive">{error}</p>}
    </div>
  );
}
