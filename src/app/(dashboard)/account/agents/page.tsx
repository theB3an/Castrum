import { AccountLink } from "@/components/layout/account-link";
import { requireSession } from "@/lib/auth/server";
import { listAgents } from "@/lib/mcp/agents";
import { mcpOrigin } from "@/lib/mcp/config";
import { prisma } from "@/lib/prisma";
import { AgentManager } from "./manager";

export const metadata = { title: "Agents" };

export default async function AgentsPage() {
  const { userId } = await requireSession();
  const [agents, projects] = await Promise.all([
    listAgents(userId),
    prisma.project.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const origin = mcpOrigin();
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8">
      <div>
        <AccountLink href="/account" className="text-sm text-brass hover:underline">← Account settings</AccountLink>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight">Agents</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Agents can read assigned project data, including host, service and finding notes. Enable writes for an agent to permit finding, service and review changes. Stored credentials and raw scan output remain unavailable.
        </p>
      </div>
      <div className="rounded-lg border border-border bg-secondary/40 px-4 py-3 text-sm">
        <strong className="mr-3">MCP {origin ? "enabled" : "unavailable"}</strong>
        {origin ? <code className="break-all text-brass">{origin.origin}/mcp</code> :
          <span>Check MCP_ENABLED and MCP_ORIGIN in .env and recreate the app container.</span>}
      </div>
      <AgentManager now={Date.now()} agents={agents} projects={projects} />
    </div>
  );
}
