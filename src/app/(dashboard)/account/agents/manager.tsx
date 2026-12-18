"use client";

import { useState, type FormEvent } from "react";
import { Bot, Copy, KeyRound, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { manageAgent } from "@/lib/actions/agents";
import type { Agent, AgentCommand } from "@/lib/mcp/agents";

type Project = { id: string; name: string };
type Panel =
  | { action: "create" }
  | { action: "projects" | "toggle" | "write" | "token"; agent: Agent }
  | { action: "revoke"; agent: Agent; tokenId: string }
  | { action: "issued"; token: string };

const titles = {
  create: "New agent", projects: "Edit projects", token: "Generate token",
  revoke: "Revoke token", issued: "Save your token", write: "Write access",
};

function date(value: Date) {
  return value.toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

export function AgentManager({ agents, projects, now }: { agents: Agent[]; projects: Project[]; now: number }) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const names = new Map(projects.map(p => [p.id, p.name]));
  const title = !panel ? "" : panel.action === "toggle"
    ? panel.agent.enabled ? "Disable agent" : "Enable agent"
    : panel.action === "write" ? panel.agent.canWrite ? "Disable writes" : "Enable writes"
    : titles[panel.action];

  function open(next: Panel | null) {
    setError("");
    setCopied(false);
    setPanel(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!panel || busy || panel.action === "issued") return;
    const data = new FormData(event.currentTarget);
    const name = panel.action === "create" ? String(data.get("name")).trim() : panel.agent.name;
    let command: AgentCommand;
    switch (panel.action) {
      case "projects":
      case "create": {
        const ids = data.getAll("project").map(String);
        if (!ids.length || ids.length > 100) return setError("Select 1–100 projects.");
        command = { action: panel.action, name, projects: ids };
        break;
      }
      case "write":
        command = { action: "write", name, enabled: !panel.agent.canWrite };
        break;
      case "toggle":
        command = { action: "toggle", name, enabled: !panel.agent.enabled };
        break;
      case "token":
        command = { action: "token", name, days: Number(data.get("days")) };
        break;
      case "revoke":
        command = { action: "revoke", tokenId: panel.tokenId };
        break;
    }
    setBusy(true);
    setError("");
    try {
      const result = await manageAgent(command);
      if (result.error) return setError(result.error);
      open(result.issued ? { action: "issued", token: result.issued.token } : null);
    } catch {
      setError("Could not confirm this change. Refresh before retrying.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Registered agents ({agents.length})</h2>
        <Button size="sm" disabled={!projects.length} onClick={() => open({ action: "create" })}>
          <Plus />New agent
        </Button>
      </div>
      {!projects.length && <p className="text-sm text-muted-foreground">Create a project before assigning access.</p>}
      {!agents.length && <Card className="space-y-2 p-8 text-center">
        <Bot className="mx-auto size-7 text-brass" />
        <h3 className="font-semibold">No agents yet</h3>
        <p className="text-sm text-muted-foreground">Create an agent, choose its projects and generate a token for your MCP client.</p>
      </Card>}
      {agents.map(agent => (
        <Card key={agent.id} className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <Bot className="size-5 shrink-0 text-brass" />
              <h3 className="break-all font-semibold">{agent.name}</h3>
              <span className={agent.enabled ? "text-xs text-emerald-400" : "text-xs text-muted-foreground"}>
                {agent.enabled ? "Enabled" : "Disabled"}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => open({ action: "toggle", agent })}>
                {agent.enabled ? "Disable" : "Enable"}
              </Button>
              <Button size="sm" variant="outline" onClick={() => open({ action: "write", agent })}>
                {agent.canWrite ? "Disable writes" : "Enable writes"}
              </Button>
              <Button size="sm" variant="brass" disabled={!agent.enabled || !agent.grants.length}
                onClick={() => open({ action: "token", agent })}><KeyRound />Generate token</Button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">Projects</span>
            {agent.grants.map(g => <span key={g.projectId} className="break-all rounded-sm bg-secondary px-2 py-1 text-xs">
              {names.get(g.projectId) ?? g.projectId}
            </span>)}
            {!agent.grants.length && "None"}
            <Button size="sm" variant="link" disabled={!projects.length}
              onClick={() => open({ action: "projects", agent })}>Edit projects</Button>
          </div>
          <div className="divide-y divide-border border-t border-border text-xs">
            {!agent.tokens.length && <p className="pt-4 text-muted-foreground">No tokens issued.</p>}
            {agent.tokens.map(t => (
              <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 pt-3 [&:not(:last-child)]:pb-3">
                <div className="space-y-1">
                  <code className="break-all">{t.id}</code>
                  <p className="text-muted-foreground">{t.lastUsedAt ? "Last used " + date(t.lastUsedAt) : "Never used"}</p>
                </div>
                <span>{t.revokedAt ? "Revoked " + date(t.revokedAt) :
                  (+t.expiresAt <= now ? "Expired " : "Expires ") + date(t.expiresAt)}</span>
                {!t.revokedAt && +t.expiresAt > now && <Button variant="outline" size="sm"
                  onClick={() => open({ action: "revoke", agent, tokenId: t.id })}>Revoke</Button>}
              </div>
            ))}
          </div>
        </Card>
      ))}
      <Dialog open={Boolean(panel)} onOpenChange={value => { if (!value && !busy) open(null); }}>
        {panel && <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription className="break-words">
              {panel.action === "issued" ? "Copy this secret now. You won’t be able to view it again." :
                panel.action === "create" ? "Choose a name and grant read-only access to selected projects." : panel.agent.name}
            </DialogDescription>
          </DialogHeader>
          {panel.action === "issued" ? <>
            <Input aria-label="New token" className="font-mono" readOnly value={panel.token} onFocus={e => e.target.select()} />
            <DialogFooter>
              <Button variant="outline" onClick={async () => {
                try { await navigator.clipboard.writeText(panel.token); setCopied(true); }
                catch { setError("Select the token and copy it manually."); }
              }}><Copy />{copied ? "Copied" : "Copy token"}</Button>
              <Button onClick={() => open(null)}>Done</Button>
            </DialogFooter>
          </> : <form onSubmit={submit} className="space-y-4 text-sm">
            {panel.action === "create" && <label className="block">Agent name
              <Input className="mt-2" name="name" required maxLength={80} placeholder="Codex" />
            </label>}
            {(panel.action === "create" || panel.action === "projects") && <fieldset>
              <legend className="mb-2">Projects</legend>
              <div className="max-h-56 overflow-auto rounded-md border border-border p-2">
                {projects.map(p => <label key={p.id} className="flex cursor-pointer items-center gap-3 rounded-sm p-2 hover:bg-secondary">
                  <input name="project" type="checkbox" value={p.id} className="accent-brass"
                    defaultChecked={panel.action === "projects" && panel.agent.grants.some(g => g.projectId === p.id)} />
                  <span className="break-all">{p.name}</span>
                </label>)}
              </div>
            </fieldset>}
            {panel.action === "token" && <label className="block">Lifetime in days (1–365)
              <Input className="mt-2" type="number" name="days" min={1} max={365} required defaultValue={30} />
            </label>}
            {panel.action === "write" && <p>{panel.agent.canWrite ?
              "This agent will keep read access but lose permission to change project data." :
              "This agent will be able to create findings and services, update statuses and append notes in its assigned projects. Changes are logged."}</p>}
            {panel.action === "toggle" && <p>{panel.agent.enabled ?
              "All tokens will stop working until you enable this agent again." :
              "Unexpired tokens that have not been revoked will work again."}</p>}
            {panel.action === "revoke" && <p className="break-all">Permanently revoke token <code>{panel.tokenId}</code>? Clients using it will lose access.</p>}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy} onClick={() => open(null)}>Cancel</Button>
              <Button type="submit" disabled={busy} variant={panel.action === "revoke" ? "destructive" : "default"}>
                {busy ? "Saving…" : panel.action === "projects" ? "Save projects" : panel.action === "create" ? "Create agent" : title}
              </Button>
            </DialogFooter>
          </form>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </DialogContent>}
      </Dialog>
    </div>
  );
}
